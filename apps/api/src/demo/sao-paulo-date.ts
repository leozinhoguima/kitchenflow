import { TIMEZONE } from '@kitchenflow/shared';

/** Data (AAAA-MM-DD) de um instante no fuso de São Paulo. */
export function saoPauloDate(at: Date): string {
  // en-CA formata como AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}
