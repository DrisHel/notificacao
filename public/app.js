const contactForm = document.querySelector('#contact-form');
const notificationForm = document.querySelector('#notification-form');
const contactsTable = document.querySelector('#contacts-table');
const notificationsTable = document.querySelector('#notifications-table');
const notificationContact = document.querySelector('#notification-contact');
const inboxContact = document.querySelector('#inbox-contact');
const inboxList = document.querySelector('#inbox-list');
const connectionLabel = document.querySelector('#connection-label');
const toast = document.querySelector('#toast');

let contacts = [];
let notifications = [];
let toastTimeout;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

async function api(path, options) {
  const response = await fetch(path, options);
  const body = await response.text();
  let data;
  try {
    data = body ? JSON.parse(body) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw new Error(data?.error || `A solicitação falhou (${response.status}).`);
  }
  return data;
}

function showToast(message, isError = false) {
  window.clearTimeout(toastTimeout);
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.classList.add('visible');
  toastTimeout = window.setTimeout(() => toast.classList.remove('visible'), 3600);
}

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
}

function initials(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase();
}

function renderSelects() {
  const currentNotificationContact = notificationContact.value;
  const currentInboxContact = inboxContact.value;
  const options = contacts.map((contact) =>
    `<option value="${contact.id}">${escapeHtml(contact.name)} · #${contact.id}</option>`,
  ).join('');
  notificationContact.innerHTML = `<option value="">Selecione um contato</option>${options}`;
  inboxContact.innerHTML = `<option value="">Selecione um contato</option>${options}`;
  if (contacts.some((contact) => String(contact.id) === currentNotificationContact)) {
    notificationContact.value = currentNotificationContact;
  }
  if (contacts.some((contact) => String(contact.id) === currentInboxContact)) {
    inboxContact.value = currentInboxContact;
  }
}

function renderContacts() {
  document.querySelector('#contact-count').textContent = String(contacts.length);
  document.querySelector('#contacts-chip').textContent = `${contacts.length} ${contacts.length === 1 ? 'contato' : 'contatos'}`;
  if (!contacts.length) {
    contactsTable.innerHTML = '<tr><td class="empty-cell" colspan="4">Nenhum contato cadastrado. Crie o primeiro acima.</td></tr>';
    return;
  }
  contactsTable.innerHTML = contacts.map((contact) => {
    const optOut = contact.optOut?.length
      ? contact.optOut.map((channel) => `<span class="tag">${escapeHtml(channel)}</span>`).join('')
      : '<span class="subtle">Nenhum</span>';
    return `<tr>
      <td><div class="contact-cell"><span class="avatar">${escapeHtml(initials(contact.name))}</span><span>${escapeHtml(contact.name)}</span></div></td>
      <td>${escapeHtml(contact.email || '—')}</td>
      <td>${escapeHtml(contact.phone || '—')}</td>
      <td><div class="tag-list">${optOut}</div></td>
    </tr>`;
  }).join('');
}

function renderNotifications() {
  const failedCount = notifications.filter((notification) => notification.status === 'FAILED').length;
  document.querySelector('#notification-count').textContent = String(notifications.length);
  document.querySelector('#failed-count').textContent = String(failedCount);
  document.querySelector('#notifications-chip').textContent = `${notifications.length} ${notifications.length === 1 ? 'registro' : 'registros'}`;
  if (!notifications.length) {
    notificationsTable.innerHTML = '<tr><td class="empty-cell" colspan="6">Ainda não há notificações enviadas.</td></tr>';
    return;
  }
  const contactNames = new Map(contacts.map((contact) => [contact.id, contact.name]));
  notificationsTable.innerHTML = notifications.map((notification) => {
    const status = String(notification.status || '').toLowerCase();
    const retry = status === 'failed' && notification.attempts < 3
      ? `<button class="retry-button" type="button" data-retry="${notification.id}">Tentar novamente</button>`
      : '';
    return `<tr>
      <td><div class="contact-cell"><span class="avatar">${escapeHtml(initials(contactNames.get(notification.contactId) || `#${notification.contactId}`))}</span><span>${escapeHtml(contactNames.get(notification.contactId) || `Contato #${notification.contactId}`)}<small class="subtle"> · ${escapeHtml(formatDate(notification.createdAt))}</small></span></div></td>
      <td><span class="channel-badge">${escapeHtml(notification.channel)}</span></td>
      <td><span class="message-preview" title="${escapeHtml(notification.message)}">${escapeHtml(notification.message)}</span></td>
      <td><span class="status-badge status-${escapeHtml(status)}">${escapeHtml(notification.status)}</span></td>
      <td>${escapeHtml(notification.attempts)}</td>
      <td>${retry}</td>
    </tr>`;
  }).join('');
}

async function renderInbox() {
  const contactId = inboxContact.value;
  if (!contactId) {
    inboxList.innerHTML = '<p class="empty-state">Selecione um contato para ver as mensagens recebidas.</p>';
    return;
  }
  inboxList.innerHTML = '<p class="empty-state">Carregando mensagens...</p>';
  try {
    const messages = await api(`/fake-inbox/${encodeURIComponent(contactId)}`);
    if (!messages.length) {
      inboxList.innerHTML = '<p class="empty-state">Nenhuma mensagem fake recebida por este contato.</p>';
      return;
    }
    inboxList.innerHTML = messages.slice().reverse().map((message) => `
      <article class="inbox-item">
        <div class="inbox-item-head"><span>ID ${escapeHtml(message.id)}</span><time>${escapeHtml(formatDate(message.receivedAt))}</time></div>
        ${message.subject ? `<strong>${escapeHtml(message.subject)}</strong>` : ''}
        <p>${escapeHtml(message.message)}</p>
      </article>
    `).join('');
  } catch (error) {
    inboxList.innerHTML = '<p class="empty-state">Não foi possível carregar a caixa de entrada.</p>';
    showToast(error.message, true);
  }
}

async function refreshData() {
  const refreshButton = document.querySelector('#refresh-button');
  refreshButton.disabled = true;
  try {
    const [contactList, notificationList] = await Promise.all([
      api('/contacts'),
      api('/notifications'),
    ]);
    contacts = contactList;
    notifications = notificationList;
    connectionLabel.textContent = 'API conectada';
    document.querySelector('.state-dot').classList.remove('offline');
    renderSelects();
    renderContacts();
    renderNotifications();
    await renderInbox();
  } catch (error) {
    connectionLabel.textContent = 'API indisponível';
    document.querySelector('.state-dot').classList.add('offline');
    showToast(error.message, true);
  } finally {
    refreshButton.disabled = false;
  }
}

contactForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(contactForm);
  const optOut = formData.getAll('optOut');
  const payload = {
    name: formData.get('name'),
    email: formData.get('email') || undefined,
    phone: formData.get('phone') || undefined,
    optOut,
  };
  const button = contactForm.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await api('/contacts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    contactForm.reset();
    await refreshData();
    showToast('Contato adicionado com sucesso.');
  } catch (error) {
    showToast(error.message, true);
  } finally {
    button.disabled = false;
  }
});

notificationForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(notificationForm);
  const channels = formData.getAll('channels');
  if (!channels.length) {
    showToast('Selecione pelo menos um canal de envio.', true);
    return;
  }
  const payload = {
    contactId: Number(formData.get('contactId')),
    channels,
    subject: formData.get('subject') || undefined,
    message: formData.get('message'),
  };
  const button = notificationForm.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const results = await api('/notifications', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    notificationForm.reset();
    await refreshData();
    const sent = results.filter((item) => item.status === 'SENT').length;
    showToast(`Solicitação concluída: ${sent} enviada(s), ${results.length - sent} com falha.`);
  } catch (error) {
    showToast(error.message, true);
  } finally {
    button.disabled = false;
  }
});

notificationsTable.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-retry]');
  if (!button) return;
  button.disabled = true;
  try {
    const response = await fetch(`/notifications/${button.dataset.retry}/retry`, { method: 'POST' });
    const result = await response.json();
    await refreshData();
    if (response.status === 502) {
      showToast(`Reenvio falhou: ${result.lastError || 'verifique o status da notificação.'}`, true);
    } else if (!response.ok) {
      showToast(result.error || 'Não foi possível reenviar.', true);
    } else {
      showToast('Notificação reenviada com sucesso.');
    }
  } catch (error) {
    showToast(error.message, true);
  } finally {
    button.disabled = false;
  }
});

document.querySelector('#refresh-button').addEventListener('click', refreshData);
inboxContact.addEventListener('change', renderInbox);
notificationForm.elements.message.addEventListener('input', (event) => {
  document.querySelector('#message-count').textContent = String(event.target.value.length);
});

refreshData();
