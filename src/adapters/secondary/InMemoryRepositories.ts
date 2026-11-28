import type { Channel, Contact, Notification, NotificationStatus } from '../../domain/types.js';
import type { ContactRepository, NotificationRepository, NotificationFilters, FakeInboxRepository, Clock } from '../../ports/ports.js';

export class InMemoryContactRepository implements ContactRepository {
  private contacts: Contact[] = [];
  private nextId = 1;
  async create(input: { name: string; email: string | null; phone: string | null; optOut: Channel[] }): Promise<Contact> {
    const contact: Contact = { id: this.nextId++, ...input, createdAt: new Date() };
    this.contacts.push(contact);
    return { ...contact };
  }
  async findMany() { return this.contacts.map((contact) => ({ ...contact, optOut: [...contact.optOut] })).sort((a, b) => a.id - b.id); }
  async findById(id: number) {
    const contact = this.contacts.find((item) => item.id === id);
    return contact ? { ...contact, optOut: [...contact.optOut] } : null;
  }
}

export class InMemoryNotificationRepository implements NotificationRepository {
  private notifications: Notification[] = [];
  private nextId = 1;
  constructor(private readonly clock: Clock = { now: () => new Date() }) {}
  async create(input: { contactId: number; channel: Channel; subject: string | null; message: string; status: NotificationStatus; lastError: string | null }) {
    const notification: Notification = {
      id: this.nextId++, contactId: input.contactId, channel: input.channel,
      subject: input.subject, message: input.message, status: input.status,
      attempts: 0, lastError: input.lastError, providerId: null,
      createdAt: this.clock.now(), sentAt: null,
    };
    this.notifications.push(notification);
    return { ...notification };
  }
  async update(id: number, input: Partial<{ status: NotificationStatus; attempts: number; lastError: string | null; providerId: string | null; sentAt: Date | null }>) {
    const notification = this.notifications.find((item) => item.id === id);
    if (!notification) throw new Error('notificação não encontrada');
    Object.assign(notification, input);
    return { ...notification };
  }
  async findMany(filters: NotificationFilters) {
    return this.notifications.filter((item) =>
      (!filters.status || item.status === filters.status) &&
      (!filters.channel || item.channel === filters.channel) &&
      (!filters.contactId || item.contactId === filters.contactId),
    ).sort((a, b) => b.id - a.id).map((item) => ({ ...item }));
  }
  async findById(id: number) {
    const notification = this.notifications.find((item) => item.id === id);
    return notification ? { ...notification } : null;
  }
  async countSince(contactId: number, since: Date) {
    return this.notifications.filter((item) => item.contactId === contactId && item.createdAt >= since).length;
  }
  attachContacts(contacts: ContactRepository) {
    const findById = contacts.findById.bind(contacts);
    const originalFindById = this.findById.bind(this);
    this.findById = async (id: number) => {
      const notification = await originalFindById(id);
      if (!notification) return null;
      notification.contact = await findById(notification.contactId) ?? undefined;
      return notification;
    };
  }
}

export class InMemoryFakeInbox implements FakeInboxRepository {
  private entries: Array<{ id: string; contactId: number; subject: string | null; message: string; receivedAt: Date }> = [];
  async add(entry: { id: string; contactId: number; subject: string | null; message: string; receivedAt: Date }) { this.entries.push({ ...entry }); }
  async findByContactId(contactId: number) {
    return this.entries.filter((entry) => entry.contactId === contactId).map((entry) => ({ ...entry }));
  }
}

