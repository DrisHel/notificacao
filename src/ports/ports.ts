import type { Channel, Contact, Notification, NotificationStatus } from '../domain/types.js';

export interface ContactRepository {
  create(input: { name: string; email: string | null; phone: string | null; optOut: Channel[] }): Promise<Contact>;
  findMany(): Promise<Contact[]>;
  findById(id: number): Promise<Contact | null>;
}

export interface NotificationFilters {
  status?: NotificationStatus;
  channel?: Channel;
  contactId?: number;
}

export interface NotificationRepository {
  create(input: {
    contactId: number;
    channel: Channel;
    subject: string | null;
    message: string;
    status: NotificationStatus;
    lastError: string | null;
  }): Promise<Notification>;
  update(id: number, input: Partial<{
    status: NotificationStatus;
    attempts: number;
    lastError: string | null;
    providerId: string | null;
    sentAt: Date | null;
  }>): Promise<Notification>;
  findMany(filters: NotificationFilters): Promise<Notification[]>;
  findById(id: number): Promise<Notification | null>;
  countSince(contactId: number, since: Date): Promise<number>;
}

export interface DeliveryPayload {
  contact: Contact;
  channel: Channel;
  subject: string | null;
  message: string;
}

export interface DeliveryResult {
  providerId: string;
}

export interface DeliveryPort {
  send(payload: DeliveryPayload): Promise<DeliveryResult>;
  isSupported(channel: Channel): boolean;
}

export interface FakeInboxRepository {
  add(entry: { id: string; contactId: number; subject: string | null; message: string; receivedAt: Date }): Promise<void>;
  findByContactId(contactId: number): Promise<Array<{ id: string; contactId: number; subject: string | null; message: string; receivedAt: Date }>>;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  uuid(): string;
}

