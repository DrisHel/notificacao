import { DomainError } from './errors.js';
import type { Channel } from './types.js';

export interface CreateContactInput {
  name: unknown;
  email?: unknown;
  phone?: unknown;
  optOut?: unknown;
}

export function validateAndNormalizeContact(input: CreateContactInput): {
  name: string;
  email: string | null;
  phone: string | null;
  optOut: Channel[];
} {
  const { name, email, phone, optOut } = input;
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    throw new DomainError('VALIDATION', 'name é obrigatório (mínimo 2 caracteres)', 400);
  }
  if (email && (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new DomainError('VALIDATION', 'email inválido', 400);
  }
  if (phone && (typeof phone !== 'string' || !/^\+\d{10,15}$/.test(phone))) {
    throw new DomainError('VALIDATION', 'phone deve estar no formato E.164 (ex.: +5551999998888)', 400);
  }
  if (!email && !phone) {
    throw new DomainError('VALIDATION', 'informe ao menos email ou phone', 400);
  }
  if (optOut && (!Array.isArray(optOut) || optOut.some((channel) =>
    !['fake', 'sms', 'email', 'push'].includes(channel),
  ))) {
    throw new DomainError('VALIDATION', 'optOut deve ser uma lista com: fake, sms, email', 400);
  }
  return {
    name: name.trim(),
    email: typeof email === 'string' ? email : null,
    phone: typeof phone === 'string' ? phone : null,
    optOut: (optOut as Channel[] | undefined) ?? [],
  };
}
