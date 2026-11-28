import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import type { Channel } from '../../domain/types.js';
import type { DeliveryPayload, DeliveryPort, DeliveryResult, FakeInboxRepository, IdGenerator } from '../../ports/ports.js';

export class SystemIdGenerator implements IdGenerator {
  uuid(): string { return crypto.randomUUID(); }
}

export class SystemClock {
  now(): Date { return new Date(); }
}

export class FakeDeliveryAdapter implements DeliveryPort {
  constructor(private readonly inbox: FakeInboxRepository, private readonly ids: IdGenerator, private readonly clock: { now(): Date }) {}
  isSupported(channel: Channel) { return channel === 'fake'; }
  async send(payload: DeliveryPayload): Promise<DeliveryResult> {
    const providerId = `fake-${this.ids.uuid()}`;
    await this.inbox.add({
      id: providerId, contactId: payload.contact.id,
      subject: payload.subject, message: payload.message, receivedAt: this.clock.now(),
    });
    return { providerId };
  }
}

export class SmsDeliveryAdapter implements DeliveryPort {
  constructor(private readonly ids: IdGenerator, private readonly failureRate: number, private readonly random: () => number = Math.random) {}
  isSupported(channel: Channel) { return channel === 'sms'; }
  async send(payload: DeliveryPayload): Promise<DeliveryResult> {
    await new Promise((resolve) => setTimeout(resolve, 150));
    if (this.random() < this.failureRate) throw new Error('operadora de SMS indisponível');
    const providerId = `sms-${this.ids.uuid().slice(0, 8)}`;
    console.log(`[SMS] para ${payload.contact.phone}: ${payload.message}`);
    return { providerId };
  }
}

export class ConsoleEmailDeliveryAdapter implements DeliveryPort {
  constructor(private readonly ids: IdGenerator) {}
  isSupported(channel: Channel) { return channel === 'email'; }
  async send(payload: DeliveryPayload): Promise<DeliveryResult> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const providerId = `<${this.ids.uuid()}@notificacoes.local>`;
    console.log(`[EMAIL] From: no-reply@notificacoes.local\n        To: ${payload.contact.name} <${payload.contact.email}>\n        Subject: ${payload.subject}\n\n        ${payload.message}`);
    return { providerId };
  }
}

export class PushDeliveryAdapter implements DeliveryPort {
  constructor(private readonly ids: IdGenerator) {}
  isSupported(channel: Channel) { return channel === 'push'; }
  async send(payload: DeliveryPayload): Promise<DeliveryResult> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const providerId = `push-${this.ids.uuid().slice(0, 12)}`;
    console.log(`[PUSH] para ${payload.contact.name}: ${payload.message}`);
    return { providerId };
  }
}

export class SmtpEmailDeliveryAdapter implements DeliveryPort {
  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly user: string,
    private readonly pass: string,
  ) {}
  isSupported(channel: Channel) { return channel === 'email'; }
  async send(payload: DeliveryPayload): Promise<DeliveryResult> {
    const transporter = nodemailer.createTransport({
      host: this.host,
      port: this.port,
      secure: this.port === 465,
      auth: { user: this.user, pass: this.pass },
    });
    const sent = await transporter.sendMail({
      from: this.user,
      to: payload.contact.email ?? undefined,
      subject: payload.subject ?? undefined,
      text: payload.message,
    });
    return { providerId: sent.messageId };
  }
}

export class CompositeDeliveryAdapter implements DeliveryPort {
  constructor(private readonly adapters: DeliveryPort[]) {}
  isSupported(channel: Channel) { return this.adapters.some((adapter) => adapter.isSupported(channel)); }
  async send(payload: DeliveryPayload): Promise<DeliveryResult> {
    const adapter = this.adapters.find((item) => item.isSupported(payload.channel));
    if (!adapter) throw new Error(`canal de entrega não configurado: ${payload.channel}`);
    return adapter.send(payload);
  }
}
