import { Rng } from './rng.js';
import { MENU_SEED, type MenuSeedItem } from './menu-seed.js';

/**
 * Planejador da demonstração (lógica pura, sem banco).
 *
 * Tudo é derivado de uma semente (dia + horário do pedido), então a mesma
 * situação gera sempre os mesmos pedidos: duas chamadas da API nunca "sorteiam"
 * coisas diferentes para o mesmo momento.
 */

/** Quanto tempo de histórico é criado no reset diário (e o máximo recuperado depois de um período sem acessos). */
export const HISTORY_MS = 3 * 60 * 60 * 1000;
/** Intervalo entre pedidos automáticos. */
export const MIN_GAP_MS = 45 * 1000;
export const MAX_GAP_MS = 120 * 1000;

/** Observações que fazem sentido para cada tipo de item. */
const ITEM_NOTES: Record<MenuSeedItem['course'], readonly string[]> = {
  principal: ['sem cebola', 'sem tomate', 'molho à parte', 'capricha no queijo', 'sem glúten no pão', 'alergia a amendoim'],
  acompanhamento: ['molho à parte', 'bem crocante', 'pouco sal', 'alergia a amendoim'],
  bebida: ['sem gelo', 'pouco açúcar', 'com gelo e limão', 'sem açúcar'],
  sobremesa: ['sem calda', 'duas colheres', 'alergia a amendoim', 'servir com a conta'],
};
/** Itens com carne vermelha: podem pedir o ponto. */
const MEAT_KEYS = new Set(['hamburguer', 'smash', 'picanha']);
const MEAT_NOTES = ['ponto da carne: mal passado', 'ponto da carne: ao ponto', 'ponto da carne: bem passado'] as const;

function noteFor(rng: Rng, item: MenuSeedItem): string {
  if (MEAT_KEYS.has(item.key) && rng.chance(0.5)) return rng.pick(MEAT_NOTES);
  return rng.pick(ITEM_NOTES[item.course]);
}

const ORDER_NOTES = [
  'Cliente com pressa',
  'Aniversário na mesa: levar vela',
  'Servir tudo junto',
  'Criança na mesa: trazer prato extra',
  'Mesa preferencial',
] as const;

export interface PlannedItem {
  menuKey: string;
  quantity: number;
  notes: string | null;
}

export interface PlannedOrder {
  createdAt: Date;
  tableNumber: number;
  notes: string | null;
  items: PlannedItem[];
  /** Tempo-alvo do pedido: o maior tempo-alvo entre os itens. */
  targetMinutes: number;
  /** Quando a "cozinha virtual" vai avançar o pedido, se ninguém fizer antes. */
  autoStartAt: Date;
  autoReadyAt: Date;
  autoDeliverAt: Date;
}

const byKey = new Map(MENU_SEED.map((m) => [m.key, m]));

export function menuByKey(key: string): MenuSeedItem {
  const item = byKey.get(key);
  if (!item) throw new Error(`Item de cardápio desconhecido: ${key}`);
  return item;
}

/** Intervalo até o próximo pedido, a partir de um pedido criado em `at`. */
export function gapAfter(day: string, at: Date): number {
  const rng = new Rng(`${day}|gap|${at.toISOString()}`);
  return rng.int(MIN_GAP_MS, MAX_GAP_MS);
}

/** Monta o pedido da demonstração que chega no instante `at`. */
export function planOrder(day: string, at: Date): PlannedOrder {
  const rng = new Rng(`${day}|order|${at.toISOString()}`);
  const pickCourse = (course: MenuSeedItem['course']) =>
    rng.weighted(
      MENU_SEED.filter((m) => m.course === course),
      (m) => m.popularity,
    );

  const chosen = new Map<string, PlannedItem>();
  const add = (item: MenuSeedItem, maxQty: number) => {
    const existing = chosen.get(item.key);
    if (existing) {
      existing.quantity = Math.min(existing.quantity + 1, 6);
      return;
    }
    chosen.set(item.key, {
      menuKey: item.key,
      quantity: rng.int(1, maxQty),
      notes: rng.chance(0.18) ? noteFor(rng, item) : null,
    });
  };

  // Perfil do pedido: refeição completa, só petiscos, só bebidas ou só sobremesa.
  const profile = rng.weighted(
    [
      { kind: 'refeicao', w: 60 },
      { kind: 'petisco', w: 20 },
      { kind: 'bebidas', w: 10 },
      { kind: 'sobremesa', w: 10 },
    ] as const,
    (p) => p.w,
  ).kind;

  if (profile === 'refeicao') {
    add(pickCourse('principal'), 3);
    if (rng.chance(0.35)) add(pickCourse('principal'), 2);
    if (rng.chance(0.55)) add(pickCourse('acompanhamento'), 2);
    if (rng.chance(0.7)) add(pickCourse('bebida'), 3);
  } else if (profile === 'petisco') {
    add(pickCourse('acompanhamento'), 2);
    if (rng.chance(0.5)) add(pickCourse('acompanhamento'), 2);
    add(pickCourse('bebida'), 3);
  } else if (profile === 'bebidas') {
    add(pickCourse('bebida'), 3);
    if (rng.chance(0.5)) add(pickCourse('bebida'), 2);
  } else {
    add(pickCourse('sobremesa'), 2);
    if (rng.chance(0.4)) add(pickCourse('bebida'), 2);
  }

  const items = [...chosen.values()];
  const targetMinutes = Math.max(...items.map((i) => menuByKey(i.menuKey).targetMinutes));

  // Ritmo da cozinha virtual: a maioria no prazo, alguns no limite e alguns atrasados.
  const pace = rng.weighted(
    [
      { min: 0.5, max: 0.8, w: 68 }, // no prazo (verde)
      { min: 0.8, max: 1.0, w: 17 }, // perto do limite (amarelo)
      { min: 1.05, max: 1.6, w: 15 }, // atrasado (vermelho)
    ] as const,
    (p) => p.w,
  );
  const factor = pace.min + rng.next() * (pace.max - pace.min);
  const t0 = at.getTime();
  // Espera na coluna "Novo" proporcional ao prato (15% a 35% do tempo-alvo, no mínimo 20 s).
  const queueMs = Math.max(20_000, Math.round(targetMinutes * 60_000 * (0.15 + rng.next() * 0.2)));
  const autoStartAt = new Date(t0 + queueMs);
  const autoReadyAt = new Date(
    Math.max(autoStartAt.getTime() + 45_000, t0 + Math.round(targetMinutes * 60_000 * factor)),
  );
  // Fica em "Pronto" (painel de retirada) de 2 a 6 minutos até o garçom levar.
  const autoDeliverAt = new Date(autoReadyAt.getTime() + rng.int(120, 360) * 1000);

  return {
    createdAt: at,
    tableNumber: rng.int(1, 30),
    notes: rng.chance(0.12) ? rng.pick(ORDER_NOTES) : null,
    items,
    targetMinutes,
    autoStartAt,
    autoReadyAt,
    autoDeliverAt,
  };
}

/**
 * Lista os horários dos pedidos que deveriam ter chegado entre `from` (inclusive) e `now` (inclusive).
 * Devolve também quando chega o próximo pedido depois de `now`.
 * Se `from` for muito antigo, começa no máximo HISTORY_MS antes de `now`.
 */
export function dueArrivals(day: string, from: Date, now: Date): { arrivals: Date[]; nextAt: Date } {
  let t = new Date(Math.max(from.getTime(), now.getTime() - HISTORY_MS));
  const arrivals: Date[] = [];
  while (t.getTime() <= now.getTime()) {
    arrivals.push(t);
    t = new Date(t.getTime() + gapAfter(day, t));
  }
  return { arrivals, nextAt: t };
}

/** O que o planejador precisa saber de um item do cardápio no banco. */
export interface MenuStockItem {
  id: string;
  station: MenuSeedItem['station'];
  targetMinutes: number;
  available: boolean;
}

export interface FittedItem extends PlannedItem {
  menuItem: MenuStockItem;
}

/**
 * Ajusta um pedido planejado ao cardápio de agora: tira os itens esgotados (ou que saíram do cardápio)
 * e recalcula o tempo-alvo com o que sobrou. Devolve null se não sobrar nenhum item.
 */
export function fitToMenu(
  planned: PlannedOrder,
  menu: ReadonlyMap<string, MenuStockItem>,
): { targetMinutes: number; items: FittedItem[] } | null {
  const items = planned.items.flatMap((it) => {
    const menuItem = menu.get(it.menuKey);
    return menuItem?.available ? [{ ...it, menuItem }] : [];
  });
  if (items.length === 0) return null;
  return { targetMinutes: Math.max(...items.map((it) => it.menuItem.targetMinutes)), items };
}
