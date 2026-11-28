import { PrismaClient } from '@prisma/client';
import type { Channel, Contact, Notification } from '../../domain/types.js';
import type { ContactRepository, NotificationRepository, NotificationFilters } from '../../ports/ports.js';

function toContact(row: { id: number; name: string; email: string | null; phone: string | null; optOut: string; createdAt: Date }): Contact {
  return { ...row, optOut: row.optOut ? row.optOut.split(',').filter(Boolean) as Channel[] : [] };
}

function toNotification(row: {
  id: number; contactId: number; channel: string; subject: string | null; message: string;
  status: string; attempts: number; lastError: string | null; providerId: string | null;
  createdAt: Date; sentAt: Date | null;
}): Notification {
  return { ...row, channel: row.channel as Channel, status: row.status as Notification['status'] };
}

export class PrismaContactRepository implements ContactRepository {
  constructor(private readonly prisma: PrismaClient) {}
  async create(input: { name: string; email: string | null; phone: string | null; optOut: Channel[] }) {
    const row = await this.prisma.contact.create({
      data: { name: input.name, email: input.email, phone: input.phone, optOut: input.optOut.join(',') },
    });
    return toContact(row);
  }
  async findMany() {
    const rows = await this.prisma.contact.findMany({ orderBy: { id: 'asc' } });
    return rows.map(toContact);
  }
  async findById(id: number) {
    const row = await this.prisma.contact.findUnique({ where: { id } });
    return row ? toContact(row) : null;
  }
}

export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly prisma: PrismaClient) {}
  async create(input: { contactId: number; channel: Channel; subject: string | null; message: string; status: Notification['status']; lastError: string | null }) {
    const row = await this.prisma.notification.create({
      data: { contactId: input.contactId, channel: input.channel, subject: input.subject, message: input.message, status: input.status, lastError: input.lastError },
    });
    return toNotification(row);
  }
  async update(id: number, input: Partial<{ status: Notification['status']; attempts: number; lastError: string | null; providerId: string | null; sentAt: Date | null }>) {
    const row = await this.prisma.notification.update({ where: { id }, data: input });
    return toNotification(row);
  }
  async findMany(filters: NotificationFilters) {
    const where: { status?: string; channel?: string; contactId?: number } = {};
    if (filters.status) where.status = filters.status;
    if (filters.channel) where.channel = filters.channel;
    if (filters.contactId) where.contactId = filters.contactId;
    const rows = await this.prisma.notification.findMany({ where, orderBy: { id: 'desc' } });
    return rows.map(toNotification);
  }
  async findById(id: number) {
    const row = await this.prisma.notification.findUnique({ where: { id }, include: { contact: true } });
    if (!row) return null;
    const notification = toNotification(row);
    notification.contact = toContact(row.contact);
    return notification;
  }
  async countSince(contactId: number, since: Date) {
    return this.prisma.notification.count({ where: { contactId, createdAt: { gte: since } } });
  }
}
