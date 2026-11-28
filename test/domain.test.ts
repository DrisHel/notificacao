import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAndNormalizeContact } from '../src/domain/contact.js';
import { DomainError } from '../src/domain/errors.js';
import { EmailChannelPolicy, FakeChannelPolicy, PushChannelPolicy, SmsChannelPolicy } from '../src/domain/channelPolicy.js';
import type { Contact } from '../src/domain/types.js';

function contact(overrides: Partial<Contact> = {}): Contact {
  return {
    id: 1,
    name: 'Ana',
    email: 'ana@ifrs.edu.br',
    phone: '+5551999998888',
    optOut: [],
    createdAt: new Date('2026-10-21T12:00:00.000Z'),
    ...overrides,
  };
}

test('domínio normaliza um contato válido', () => {
  const contact = validateAndNormalizeContact({
    name: ' Ana ',
    email: 'ana@ifrs.edu.br',
    phone: '+5551999998888',
    optOut: ['sms'],
  });
  assert.equal(contact.name, 'Ana');
  assert.deepEqual(contact.optOut, ['sms']);
});

test('domínio rejeita dados inválidos de contato', () => {
  const invalidInputs = [
    { name: 'A', email: 'ana@ifrs.edu.br' },
    { name: 'Ana', email: 'email-invalido' },
    { name: 'Ana', phone: '51999998888' },
    { name: 'Ana' },
    { name: 'Ana', email: 'ana@ifrs.edu.br', optOut: ['fax'] },
  ];

  for (const input of invalidInputs) {
    assert.throws(() => validateAndNormalizeContact(input), (error) =>
      error instanceof DomainError && error.code === 'VALIDATION' && error.status === 400,
    );
  }
});

test('SMS aceita 160 caracteres e rejeita mensagens maiores no envio inicial', () => {
  const policy = new SmsChannelPolicy();
  const recipient = contact();

  assert.equal(policy.validateForCreate(recipient, null, 'x'.repeat(160)), null);
  assert.equal(
    policy.validateForCreate(recipient, null, 'x'.repeat(161)),
    'mensagem de SMS não pode passar de 160 caracteres',
  );
  assert.equal(policy.validateForRetry(recipient, null, 'x'.repeat(161)), null);
});

test('política de SMS verifica opt-out e telefone', () => {
  const policy = new SmsChannelPolicy();
  assert.equal(
    policy.validateForCreate(contact({ phone: null }), null, 'ok'),
    'contato não possui telefone',
  );
  assert.equal(
    policy.validateForCreate(contact({ optOut: ['sms'], phone: null }), null, 'ok'),
    'contato optou por não receber sms',
  );
});

test('política de e-mail exige endereço e assunto ao enviar, mas mantém regras originais de retry', () => {
  const policy = new EmailChannelPolicy();

  assert.equal(policy.validateForCreate(contact(), null, 'Olá'), 'email exige subject');
  assert.equal(policy.validateForCreate(contact({ email: null }), 'Aviso', 'Olá'), 'contato não possui email');
  assert.equal(policy.validateForRetry(contact(), null, 'Olá'), null);
  assert.equal(
    policy.validateForRetry(contact({ optOut: ['email'] }), 'Aviso', 'Olá'),
    'contato optou por não receber email',
  );
});

test('canais fake e push respeitam opt-out', () => {
  assert.equal(new FakeChannelPolicy().validateForCreate(contact(), null, 'Olá'), null);
  assert.equal(
    new FakeChannelPolicy().validateForCreate(contact({ optOut: ['fake'] }), null, 'Olá'),
    'contato optou por não receber fake',
  );
  assert.equal(
    new PushChannelPolicy().validateForCreate(contact({ optOut: ['push'] }), null, 'Olá'),
    'contato optou por não receber push',
  );
});
