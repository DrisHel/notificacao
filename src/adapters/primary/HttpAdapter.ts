import express, { type NextFunction, type Request, type Response } from 'express';
import { fileURLToPath } from 'node:url';
import { DomainError } from '../../domain/errors.js';
import { RetryFailedError, type CreateContactUseCase, type ListContactsUseCase, type GetContactUseCase, type SendNotificationsUseCase, type ListNotificationsUseCase, type GetNotificationUseCase, type RetryNotificationUseCase } from '../../usecases/UseCases.js';
import type { Channel } from '../../domain/types.js';
import type { FakeInboxRepository } from '../../ports/ports.js';

export interface HttpUseCases {
  createContact: CreateContactUseCase;
  listContacts: ListContactsUseCase;
  getContact: GetContactUseCase;
  sendNotifications: SendNotificationsUseCase;
  listNotifications: ListNotificationsUseCase;
  getNotification: GetNotificationUseCase;
  retryNotification: RetryNotificationUseCase;
}

export function createHttpApp(useCases: HttpUseCases, fakeInbox: FakeInboxRepository) {
  const app = express();
  app.use(express.json());
  app.use(express.static(fileURLToPath(new URL('../../../public/', import.meta.url))));

  const asyncRoute = (handler: (req: Request, res: Response) => Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction) => {
      Promise.resolve(handler(req, res)).catch(next);
    };

  app.get('/', (_req, res) => {
    res.json({
      service: 'notificacoes',
      status: 'ok',
      endpoints: {
        contacts: '/contacts',
        notifications: '/notifications',
        fakeInbox: '/fake-inbox/:contactId',
      },
    });
  });

  app.post('/contacts', asyncRoute(async (req, res) => {
    const contact = await useCases.createContact.execute(req.body ?? {});
    res.status(201).json({ ...contact, optOut: contact.optOut });
  }));

  app.get('/contacts', asyncRoute(async (_req, res) => {
    res.json(await useCases.listContacts.execute());
  }));

  app.get('/contacts/:id', asyncRoute(async (req, res) => {
    res.json(await useCases.getContact.execute(Number(req.params.id)));
  }));

  app.post('/notifications', asyncRoute(async (req, res) => {
    const { contactId, channels, subject, message } = req.body ?? {};
    res.status(201).json(await useCases.sendNotifications.execute({ contactId, channels, subject, message }));
  }));

  app.get('/notifications', asyncRoute(async (req, res) => {
    const status = req.query.status ? String(req.query.status).toUpperCase() as 'PENDING' | 'SENT' | 'FAILED' : undefined;
    const channel = req.query.channel ? String(req.query.channel) as Channel : undefined;
    const contactId = req.query.contactId ? Number(req.query.contactId) : undefined;
    res.json(await useCases.listNotifications.execute({ status, channel, contactId }));
  }));

  app.get('/notifications/:id', asyncRoute(async (req, res) => {
    res.json(await useCases.getNotification.execute(Number(req.params.id)));
  }));

  app.post('/notifications/:id/retry', asyncRoute(async (req, res) => {
    try {
      res.json(await useCases.retryNotification.execute(Number(req.params.id)));
    } catch (error) {
      if (error instanceof RetryFailedError) {
        res.status(502).json(error.notification);
      } else {
        throw error;
      }
    }
  }));

  app.get('/fake-inbox/:contactId', asyncRoute(async (req, res) => {
    res.json(await fakeInbox.findByContactId(Number(req.params.contactId)));
  }));

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof DomainError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error(error);
    res.status(500).json({ error: 'erro interno do servidor' });
  });

  return app;
}
