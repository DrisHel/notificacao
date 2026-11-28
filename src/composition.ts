import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import { PrismaContactRepository, PrismaNotificationRepository } from './adapters/secondary/PrismaRepositories.js';
import { InMemoryContactRepository, InMemoryNotificationRepository, InMemoryFakeInbox } from './adapters/secondary/InMemoryRepositories.js';
import { CompositeDeliveryAdapter, ConsoleEmailDeliveryAdapter, FakeDeliveryAdapter, PushDeliveryAdapter, SmsDeliveryAdapter, SmtpEmailDeliveryAdapter, SystemClock, SystemIdGenerator } from './adapters/secondary/DeliveryAdapters.js';
import { createHttpApp, type HttpUseCases } from './adapters/primary/HttpAdapter.js';
import { CreateContactUseCase, GetContactUseCase, GetNotificationUseCase, ListContactsUseCase, ListNotificationsUseCase, RetryNotificationUseCase, SendNotificationsUseCase } from './usecases/UseCases.js';
import type { ContactRepository, NotificationRepository, FakeInboxRepository, Clock, IdGenerator } from './ports/ports.js';

export interface Application {
  app: ReturnType<typeof createHttpApp>;
  useCases: HttpUseCases;
  clock: Clock;
  ids: IdGenerator;
  fakeInbox: FakeInboxRepository;
  contacts: ContactRepository;
  notifications: NotificationRepository;
}

export function getServerPort(): number {
  return process.env.PORT ? Number(process.env.PORT) : 3008;
}

function buildUseCases(
  contacts: ContactRepository,
  notifications: NotificationRepository,
  fakeInbox: FakeInboxRepository,
  clock: Clock,
  ids: IdGenerator,
  smsFailureRate: number,
  random: () => number = Math.random,
) {
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const emailAdapter = process.env.EMAIL_PROVIDER === 'smtp' && smtpHost && smtpUser && smtpPass
    ? new SmtpEmailDeliveryAdapter(smtpHost, smtpPort, smtpUser, smtpPass)
    : new ConsoleEmailDeliveryAdapter(ids);
  const delivery = new CompositeDeliveryAdapter([
    new FakeDeliveryAdapter(fakeInbox, ids, clock),
    new SmsDeliveryAdapter(ids, smsFailureRate, random),
    emailAdapter,
    new PushDeliveryAdapter(ids),
  ]);
  const useCases: HttpUseCases = {
    createContact: new CreateContactUseCase(contacts),
    listContacts: new ListContactsUseCase(contacts),
    getContact: new GetContactUseCase(contacts),
    sendNotifications: new SendNotificationsUseCase(contacts, notifications, delivery, clock),
    listNotifications: new ListNotificationsUseCase(notifications),
    getNotification: new GetNotificationUseCase(notifications),
    retryNotification: new RetryNotificationUseCase(notifications, delivery, clock),
  };
  return useCases;
}

export function createPrismaApplication(options?: { random?: () => number; smsFailureRate?: number }): Application {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL não definida');
  const smsFailureRate = options?.smsFailureRate ?? (process.env.SMS_FAILURE_RATE ? Number(process.env.SMS_FAILURE_RATE) : 0.2);
  const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url: databaseUrl }) });
  const contacts = new PrismaContactRepository(prisma);
  const notifications = new PrismaNotificationRepository(prisma);
  const fakeInbox = new InMemoryFakeInbox();
  const clock = new SystemClock();
  const ids = new SystemIdGenerator();
  const useCases = buildUseCases(contacts, notifications, fakeInbox, clock, ids, smsFailureRate, options?.random);
  return { app: createHttpApp(useCases, fakeInbox), useCases, clock, ids, fakeInbox, contacts, notifications };
}

export function createMemoryApplication(options?: { random?: () => number; clock?: Clock; ids?: IdGenerator }): Application {
  const contacts = new InMemoryContactRepository();
  const fakeInbox = new InMemoryFakeInbox();
  const clock = options?.clock ?? new SystemClock();
  const ids = options?.ids ?? new SystemIdGenerator();
  const notifications = new InMemoryNotificationRepository(clock);
  notifications.attachContacts(contacts);
  const useCases = buildUseCases(contacts, notifications, fakeInbox, clock, ids, 0, options?.random);
  return { app: createHttpApp(useCases, fakeInbox), useCases, clock, ids, fakeInbox, contacts, notifications };
}

