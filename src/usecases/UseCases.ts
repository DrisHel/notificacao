import type { Channel, Notification } from '../domain/types.js';
import { DomainError } from '../domain/errors.js';
import { validateAndNormalizeContact } from '../domain/contact.js';
import { FakeChannelPolicy, SmsChannelPolicy, EmailChannelPolicy, PushChannelPolicy, type ChannelPolicy } from '../domain/channelPolicy.js';
import type { ContactRepository, NotificationRepository, NotificationFilters, DeliveryPort, Clock } from '../ports/ports.js';

export class CreateContactUseCase {
  constructor(private readonly contacts: ContactRepository) {}
  async execute(input: { name: unknown; email?: unknown; phone?: unknown; optOut?: unknown }) {
    const normalized = validateAndNormalizeContact(input);
    return this.contacts.create(normalized);
  }
}

export class ListContactsUseCase {
  constructor(private readonly contacts: ContactRepository) {}
  execute() { return this.contacts.findMany(); }
}

export class GetContactUseCase {
  constructor(private readonly contacts: ContactRepository) {}
  async execute(id: number) {
    const contact = await this.contacts.findById(id);
    if (!contact) throw new DomainError('NOT_FOUND', 'contato não encontrado', 404);
    return contact;
  }
}

export class ChannelPolicyRegistry {
  readonly policies: Record<Channel, ChannelPolicy>;
  constructor() {
    this.policies = {
      fake: new FakeChannelPolicy(),
      sms: new SmsChannelPolicy(),
      email: new EmailChannelPolicy(),
      push: new PushChannelPolicy(),
    };
  }
  policy(channel: Channel) { return this.policies[channel]; }
}

export class SendNotificationsUseCase {
  constructor(
    private readonly contacts: ContactRepository,
    private readonly notifications: NotificationRepository,
    private readonly delivery: DeliveryPort,
    private readonly clock: Clock,
  ) {}

  async execute(input: { contactId: unknown; channels: unknown; subject: unknown; message: unknown }) {
    const { contactId, channels, subject, message } = input;
    if (!contactId || !Array.isArray(channels) || channels.length === 0 || !message) {
      throw new DomainError('VALIDATION', 'contactId, channels (lista) e message são obrigatórios', 400);
    }
    for (const channel of channels) {
      if (!['fake', 'sms', 'email', 'push'].includes(channel)) {
        throw new DomainError('UNKNOWN_CHANNEL', `canal desconhecido: ${channel}`, 400);
      }
    }
    const contact = await this.contacts.findById(Number(contactId));
    if (!contact) throw new DomainError('NOT_FOUND', 'contato não encontrado', 404);

    const now = this.clock.now();
    const recent = await this.notifications.countSince(contact.id, new Date(now.getTime() - 60 * 1000));
    if (recent + channels.length > 5) {
      throw new DomainError('RATE_LIMIT', 'limite de 5 notificações por minuto para este contato', 429);
    }

    const registry = new ChannelPolicyRegistry();
    const results: Notification[] = [];
    for (const channel of new Set<Channel>(channels as Channel[])) {
      const policy = registry.policy(channel);
      const validationError = policy.validateForCreate(contact, typeof subject === 'string' ? subject : null, String(message));
      let notification = await this.notifications.create({
        contactId: contact.id,
        channel,
        subject: typeof subject === 'string' ? subject : null,
        message: String(message),
        status: validationError ? 'FAILED' : 'PENDING',
        lastError: validationError,
      });

      if (!validationError) {
        try {
          const delivered = await this.delivery.send({
            contact,
            channel,
            subject: typeof subject === 'string' ? subject : null,
            message: String(message),
          });
          notification = await this.notifications.update(notification.id, {
            status: 'SENT',
            attempts: 1,
            providerId: delivered.providerId,
            sentAt: this.clock.now(),
            lastError: null,
          });
        } catch (error) {
          notification = await this.notifications.update(notification.id, {
            status: 'FAILED',
            attempts: 1,
            lastError: error instanceof Error ? error.message : 'erro interno',
          });
        }
      }
      results.push(notification);
    }
    return results;
  }
}

export class ListNotificationsUseCase {
  constructor(private readonly notifications: NotificationRepository) {}
  execute(filters: NotificationFilters) { return this.notifications.findMany(filters); }
}

export class GetNotificationUseCase {
  constructor(private readonly notifications: NotificationRepository) {}
  async execute(id: number) {
    const notification = await this.notifications.findById(id);
    if (!notification) throw new DomainError('NOT_FOUND', 'notificação não encontrada', 404);
    return notification;
  }
}

export class RetryNotificationUseCase {
  constructor(
    private readonly notifications: NotificationRepository,
    private readonly delivery: DeliveryPort,
    private readonly clock: Clock,
  ) {}

  async execute(id: number) {
    const notification = await this.notifications.findById(id);
    if (!notification) throw new DomainError('NOT_FOUND', 'notificação não encontrada', 404);
    if (notification.status === 'SENT') throw new DomainError('ALREADY_SENT', 'notificação já foi enviada', 409);
    if (notification.attempts >= 3) throw new DomainError('MAX_ATTEMPTS', 'número máximo de tentativas (3) atingido', 409);
    const contact = notification.contact;
    if (!contact) throw new DomainError('NOT_FOUND', 'contato não encontrado', 404);

    const policy = new ChannelPolicyRegistry().policy(notification.channel);
    const validationError = policy.validateForRetry(contact, notification.subject, notification.message);
    if (validationError) throw new DomainError('CHANNEL_UNAVAILABLE', validationError, 422);

    try {
      const delivered = await this.delivery.send({ contact, channel: notification.channel, subject: notification.subject, message: notification.message });
      return await this.notifications.update(notification.id, {
        status: 'SENT',
        attempts: notification.attempts + 1,
        providerId: delivered.providerId,
        sentAt: this.clock.now(),
        lastError: null,
      });
    } catch (error) {
      const updated = await this.notifications.update(notification.id, {
        status: 'FAILED',
        attempts: notification.attempts + 1,
        lastError: error instanceof Error ? error.message : 'erro interno',
      });
      throw new RetryFailedError(updated);
    }
  }
}

export class RetryFailedError extends Error {
  constructor(public readonly notification: Notification) {
    super('falha ao reenviar');
  }
}

