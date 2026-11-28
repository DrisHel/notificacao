import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createMemoryApplication } from '../src/composition.js';

async function startApi() {
  const app = createMemoryApplication({ random: () => 0.5 });
  const server = app.app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address() as AddressInfo;
  return { app, server, base: `http://127.0.0.1:${address.port}` };
}

test('API preserva criação e validação de contatos', async () => {
  const { server, base } = await startApi();
  try {
    const created = await fetch(`${base}/contacts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Ana', email: 'ana@ifrs.edu.br', phone: '+5551999998888' }),
    });
    assert.equal(created.status, 201);
    assert.deepEqual((await created.json()).optOut, []);

    const invalid = await fetch(`${base}/contacts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'A' }),
    });
    assert.equal(invalid.status, 400);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('raiz entrega a interface visual da aplicação', async () => {
  const { server, base } = await startApi();
  try {
    const response = await fetch(base);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/html/);
    const html = await response.text();
    assert.match(html, /Nexo — Central de notificações/);
    assert.match(html, /notification-form/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('API envia o canal fake e expõe sua caixa', async () => {
  const { server, base } = await startApi();
  try {
    await fetch(`${base}/contacts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Ana', email: 'ana@ifrs.edu.br' }),
    });
    const sent = await fetch(`${base}/notifications`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ contactId: 1, channels: ['fake'], message: 'Olá' }),
    });
    assert.equal(sent.status, 201);
    const inbox = await fetch(`${base}/fake-inbox/1`);
    assert.equal(inbox.status, 200);
    assert.equal((await inbox.json()).length, 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
