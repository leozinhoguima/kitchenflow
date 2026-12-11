/**
 * Relógio sincronizado com o servidor: o relógio do aparelho pode estar adiantado ou atrasado,
 * e isso bagunçaria os cronômetros. Guardamos a diferença a cada resposta da API.
 */
let offsetMs = 0;

export function syncServerClock(serverNowIso: string) {
  const server = Date.parse(serverNowIso);
  if (!Number.isNaN(server)) offsetMs = server - Date.now();
}

export function serverNow(): Date {
  return new Date(Date.now() + offsetMs);
}
