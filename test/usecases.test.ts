import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryApplication } from '../src/composition.js';
import { DomainError } from '../src/domain/errors.js';
import { RetryFailedError, RetryNotificationUseCase } from '../src/usecases/UseCases.js';

test('envia pelo canal fake e registra a mensagem na caixa de entrada', async () => {
  const app = createMemoryApplication({ random: () => 0.5 });
  const contact = await app.useCases.createContact.execute({
    name: 'Ana',
    email: 'ana@ifrs.edu.br',
    phone: '+5551999998888',
  });
  const sent = await app.useCases.sendNotifications.execute({
    contactId: contact.id,
    channels: ['fake'],
    subject: null,
    message: 'Olá',
  });

  assert.equal(sent[0].status, 'SENT');
  assert.equal(sent[0].attempts, 1);
  assert.equal((await app.fakeInbox.findByContactId(contact.id)).length, 1);
});

test('impõe limite de cinco por minuto e libera novas notificações após a janela', async () => {
  let now = new Date('2026-10-21T12:00:00.000Z');
  const app = createMemoryApplication({
    clock: { now: () => new Date(now) },
    random: () => 0.5,
  });
  const contact = await app.useCases.createContact.execute({ name: 'Beto', email: 'beto@ifrs.edu.br' });

  for (let index = 0; index < 5; index += 1) {
    await app.useCases.sendNotifications.execute({
      contactId: contact.id,
      channels: ['fake'],
      subject: null,
      message: `Mensagem ${index}`,
    });
  }

  await assert.rejects(
    app.useCases.sendNotifications.execute({
      contactId: contact.id,
      channels: ['fake'],
      subject: null,
      message: 'Limite excedido',
    }),
    (error) => error instanceof DomainError && error.code === 'RATE_LIMIT' && error.status === 429,
  );

  now = new Date(now.getTime() + 60_001);
  const sent = await app.useCases.sendNotifications.execute({
    contactId: contact.id,
    channels: ['fake'],
    subject: null,
    message: 'Nova janela',
  });
  assert.equal(sent[0].status, 'SENT');
});

test('rejeita entrada inválida, canal desconhecido e contato inexistente', async () => {
  const app = createMemoryApplication();

  await assert.rejects(
    app.useCases.sendNotifications.execute({ contactId: 1, channels: [], subject: null, message: 'Olá' }),
    (error) => error instanceof DomainError && error.code === 'VALIDATION',
  );
  await assert.rejects(
    app.useCases.sendNotifications.execute({ contactId: 1, channels: ['fax'], subject: null, message: 'Olá' }),
    (error) => error instanceof DomainError && error.code === 'UNKNOWN_CHANNEL',
  );
  await assert.rejects(
    app.useCases.sendNotifications.execute({ contactId: 99, channels: ['fake'], subject: null, message: 'Olá' }),
    (error) => error instanceof DomainError && error.code === 'NOT_FOUND',
  );
});

test('persiste falha de validação sem tentar entregar', async () => {
  const app = createMemoryApplication();
  const contact = await app.useCases.createContact.execute({ name: 'Caio', email: 'caio@ifrs.edu.br' });

  const [notification] = await app.useCases.sendNotifications.execute({
    contactId: contact.id,
    channels: ['email'],
    subject: null,
    message: 'Sem assunto',
  });

  assert.equal(notification.status, 'FAILED');
  assert.equal(notification.attempts, 0);
  assert.equal(notification.lastError, 'email exige subject');
});

test('retry envia novamente uma notificação falha e incrementa tentativas', async () => {
  const app = createMemoryApplication();
  const contact = await app.useCases.createContact.execute({ name: 'Dora', email: 'dora@ifrs.edu.br' });
  const notification = await app.notifications.create({
    contactId: contact.id,
    channel: 'fake',
    subject: null,
    message: 'Reenviar',
    status: 'FAILED',
    lastError: 'falha anterior',
  });
  await app.notifications.update(notification.id, { attempts: 1 });

  const retried = await app.useCases.retryNotification.execute(notification.id);

  assert.equal(retried.status, 'SENT');
  assert.equal(retried.attempts, 2);
  assert.equal(retried.lastError, null);
});

test('retry rejeita notificação enviada e limite de tentativas', async () => {
  const app = createMemoryApplication();
  const contact = await app.useCases.createContact.execute({ name: 'Eva', email: 'eva@ifrs.edu.br' });
  const sent = await app.notifications.create({
    contactId: contact.id,
    channel: 'fake',
    subject: null,
    message: 'Já enviada',
    status: 'SENT',
    lastError: null,
  });
  const maxed = await app.notifications.create({
    contactId: contact.id,
    channel: 'fake',
    subject: null,
    message: 'Limite atingido',
    status: 'FAILED',
    lastError: 'falha',
  });
  await app.notifications.update(maxed.id, { attempts: 3 });

  await assert.rejects(
    app.useCases.retryNotification.execute(sent.id),
    (error) => error instanceof DomainError && error.code === 'ALREADY_SENT' && error.status === 409,
  );
  await assert.rejects(
    app.useCases.retryNotification.execute(maxed.id),
    (error) => error instanceof DomainError && error.code === 'MAX_ATTEMPTS' && error.status === 409,
  );
});

test('retry registra falha do provedor e devolve o estado atualizado', async () => {
  const app = createMemoryApplication();
  const contact = await app.useCases.createContact.execute({ name: 'Flora', email: 'flora@ifrs.edu.br' });
  const notification = await app.notifications.create({
    contactId: contact.id,
    channel: 'fake',
    subject: null,
    message: 'Falha ao reenviar',
    status: 'FAILED',
    lastError: 'falha anterior',
  });
  const retry = new RetryNotificationUseCase(
    app.notifications,
    {
      isSupported: () => true,
      send: async () => { throw new Error('provedor indisponível'); },
    },
    app.clock,
  );

  await assert.rejects(
    retry.execute(notification.id),
    (error) => error instanceof RetryFailedError
      && error.notification.status === 'FAILED'
      && error.notification.attempts === 1
      && error.notification.lastError === 'provedor indisponível',
  );
});
