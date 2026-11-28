export type Channel = 'fake' | 'sms' | 'email' | 'push';
export type NotificationStatus = 'PENDING' | 'SENT' | 'FAILED';

export interface Contact {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  optOut: Channel[];
  createdAt: Date;
}

export interface Notification {
  id: number;
  contactId: number;
  channel: Channel;
  subject: string | null;
  message: string;
  status: NotificationStatus;
  attempts: number;
  lastError: string | null;
  providerId: string | null;
  createdAt: Date;
  sentAt: Date | null;
  contact?: Contact;
}

