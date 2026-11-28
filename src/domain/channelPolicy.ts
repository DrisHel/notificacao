import type { Channel, Contact } from './types.js';

export interface ChannelPolicy {
  readonly channel: Channel;
  validateForCreate(contact: Contact, subject: string | null, message: string): string | null;
  validateForRetry(contact: Contact, subject: string | null, message: string): string | null;
}

export class FakeChannelPolicy implements ChannelPolicy {
  readonly channel = 'fake' as const;
  validateForCreate(contact: Contact, _subject: string | null, _message: string): string | null {
    return contact.optOut.includes(this.channel) ? 'contato optou por não receber fake' : null;
  }
  validateForRetry = this.validateForCreate;
}

export class SmsChannelPolicy implements ChannelPolicy {
  readonly channel = 'sms' as const;
  validateForCreate(contact: Contact, _subject: string | null, message: string): string | null {
    if (contact.optOut.includes(this.channel)) return 'contato optou por não receber sms';
    if (!contact.phone) return 'contato não possui telefone';
    if (message.length > 160) return 'mensagem de SMS não pode passar de 160 caracteres';
    return null;
  }
  validateForRetry(contact: Contact, _subject: string | null, _message: string): string | null {
    if (contact.optOut.includes(this.channel)) return 'contato optou por não receber sms';
    if (!contact.phone) return 'contato não possui telefone';
    return null;
  }
}

export class EmailChannelPolicy implements ChannelPolicy {
  readonly channel = 'email' as const;
  validateForCreate(contact: Contact, subject: string | null, _message: string): string | null {
    if (contact.optOut.includes(this.channel)) return 'contato optou por não receber email';
    if (!contact.email) return 'contato não possui email';
    if (!subject) return 'email exige subject';
    return null;
  }
  validateForRetry(contact: Contact, _subject: string | null, _message: string): string | null {
    if (contact.optOut.includes(this.channel)) return 'contato optou por não receber email';
    if (!contact.email) return 'contato não possui email';
    return null;
  }
}

export class PushChannelPolicy implements ChannelPolicy {
  readonly channel = 'push' as const;
  validateForCreate(contact: Contact, _subject: string | null, _message: string): string | null {
    return contact.optOut.includes(this.channel) ? 'contato optou por não receber push' : null;
  }
  validateForRetry = this.validateForCreate;
}

