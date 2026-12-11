import { useEffect, useState } from 'react';
import { serverNow } from '@/lib/server-clock';

/** Horário do servidor, atualizado a cada segundo (para os cronômetros andarem sozinhos). */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
