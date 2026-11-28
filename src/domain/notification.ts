import type { Channel } from './types.js';
import { ChannelPolicy } from './channelPolicy.js';

export function validateChannels(channels: unknown): channels is Channel[] {
  return Array.isArray(channels) && channels.every((channel) =>
    ['fake', 'sms', 'email', 'push'].includes(channel),
  );
}

export function validateNotification(
  notification: { channel: Channel; subject: string | null; message: string },
  contact: { optOut: Channel[]; phone: string | null; email: string | null },
  policy: ChannelPolicy,
  retry = false,
): string | null {
  void notification;
  return retry
    ? policy.validateForRetry(contact as never, notification.subject, notification.message)
    : policy.validateForCreate(contact as never, notification.subject, notification.message);
}
