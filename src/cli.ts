import { createMemoryApplication } from './composition.js';

async function main() {
  const [contactIdText, channel, message, subject] = process.argv.slice(2);
  if (!contactIdText || !channel || !message) {
    console.error('Uso: npm run cli -- <contactId> <fake|sms|email|push> <message> [subject]');
    process.exitCode = 1;
    return;
  }

  const application = createMemoryApplication();
  const contact = await application.useCases.createContact.execute({
    name: 'Contato CLI',
    email: 'cli@ifrs.edu.br',
    phone: '+5551999998888',
  });
  const result = await application.useCases.sendNotifications.execute({
    contactId: contactIdText,
    channels: [channel],
    message,
    subject,
  });
  console.log(JSON.stringify(result, null, 2));
  void contact;
}

void main();
