import { describe, expect, it } from 'vitest';
import { canCancel, computeTiming, elapsedSecondsFor, findNewOrders, NEXT_STATUS } from '@kitchenflow/shared';
import { MENU_SEED } from '../src/demo/menu-seed.js';
import {
  dueArrivals,
  fitToMenu,
  gapAfter,
  HISTORY_MS,
  MAX_GAP_MS,
  menuByKey,
  MIN_GAP_MS,
  planOrder,
  type MenuStockItem,
  type PlannedOrder,
} from '../src/demo/planner.js';
import { Rng } from '../src/demo/rng.js';
import { saoPauloDate } from '../src/demo/sao-paulo-date.js';

describe('situação do pedido (cores)', () => {
  it('fica verde até 80% do tempo-alvo', () => {
    expect(computeTiming(0, 10)).toBe('no_prazo');
    expect(computeTiming(479, 10)).toBe('no_prazo');
  });
  it('fica amarelo de 80% até 100% do tempo-alvo', () => {
    expect(computeTiming(480, 10)).toBe('atencao');
    expect(computeTiming(600, 10)).toBe('atencao');
  });
  it('fica vermelho depois do tempo-alvo', () => {
    expect(computeTiming(601, 10)).toBe('atrasado');
  });
  it('o cronômetro para quando o pedido fica pronto', () => {
    const order = { createdAt: '2026-12-11T15:00:00Z', readyAt: '2026-12-11T15:07:30Z' };
    expect(elapsedSecondsFor(order, new Date('2026-12-11T18:00:00Z'))).toBe(450);
    expect(elapsedSecondsFor({ ...order, readyAt: null }, new Date('2026-12-11T15:01:00Z'))).toBe(60);
  });
});

describe('fluxo de status', () => {
  it('só anda para frente', () => {
    expect(NEXT_STATUS.novo).toBe('preparando');
    expect(NEXT_STATUS.preparando).toBe('pronto');
    expect(NEXT_STATUS.pronto).toBe('entregue');
    expect(NEXT_STATUS.entregue).toBeNull();
  });
  it('pedido cancelado não avança mais', () => {
    expect(NEXT_STATUS.cancelado).toBeNull();
  });
});

describe('regras de cancelamento', () => {
  it('só cancela pedidos novos ou em preparo', () => {
    expect(canCancel('novo')).toBe(true);
    expect(canCancel('preparando')).toBe(true);
    expect(canCancel('pronto')).toBe(false);
    expect(canCancel('entregue')).toBe(false);
    expect(canCancel('cancelado')).toBe(false);
  });
  it('o cronômetro para no cancelamento', () => {
    const order = { createdAt: '2026-12-11T15:00:00Z', readyAt: null, cancelledAt: '2026-12-11T15:02:00Z' };
    expect(elapsedSecondsFor(order, new Date('2026-12-11T18:00:00Z'))).toBe(120);
  });
});

describe('gerador determinístico', () => {
  it('a mesma semente gera a mesma sequência', () => {
    const a = new Rng('2026-12-11');
    const b = new Rng('2026-12-11');
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });
  it('sementes diferentes geram sequências diferentes', () => {
    expect(new Rng('a').next()).not.toBe(new Rng('b').next());
  });
});

describe('fuso de São Paulo', () => {
  it('usa a data de São Paulo, não a UTC', () => {
    // 01:30 UTC do dia 12 ainda é 22:30 do dia 11 em São Paulo (UTC-3)
    expect(saoPauloDate(new Date('2026-12-12T01:30:00Z'))).toBe('2026-12-11');
    expect(saoPauloDate(new Date('2026-12-12T03:00:00Z'))).toBe('2026-12-12');
  });
});

describe('pedidos da demonstração', () => {
  const day = '2026-12-11';
  const at = new Date('2026-12-11T15:00:00Z');

  it('o mesmo momento gera sempre o mesmo pedido', () => {
    expect(planOrder(day, at)).toEqual(planOrder(day, at));
  });

  it('monta pedidos válidos em centenas de sorteios', () => {
    for (let i = 0; i < 500; i++) {
      const p = planOrder(day, new Date(at.getTime() + i * 61_000));
      expect(p.items.length).toBeGreaterThan(0);
      expect(p.tableNumber).toBeGreaterThanOrEqual(1);
      expect(p.tableNumber).toBeLessThanOrEqual(30);
      // tempo-alvo do pedido = maior tempo-alvo entre os itens
      expect(p.targetMinutes).toBe(Math.max(...p.items.map((it) => menuByKey(it.menuKey).targetMinutes)));
      // a cozinha virtual anda na ordem certa
      expect(p.autoStartAt.getTime()).toBeGreaterThan(p.createdAt.getTime());
      expect(p.autoReadyAt.getTime()).toBeGreaterThan(p.autoStartAt.getTime());
      expect(p.autoDeliverAt.getTime()).toBeGreaterThan(p.autoReadyAt.getTime());
      // itens não se repetem dentro do pedido
      expect(new Set(p.items.map((it) => it.menuKey)).size).toBe(p.items.length);
    }
  });

  it('as observações combinam com o item (ponto só para carne, gelo só para bebida)', () => {
    for (let i = 0; i < 1000; i++) {
      for (const it of planOrder(day, new Date(at.getTime() + i * 61_000)).items) {
        const menu = menuByKey(it.menuKey);
        if (it.notes?.startsWith('ponto da carne')) expect(['hamburguer', 'smash', 'picanha']).toContain(it.menuKey);
        if (it.notes?.includes('gelo')) expect(menu.course).toBe('bebida');
      }
    }
  });

  it('tem uma mistura de pedidos no prazo e atrasados', () => {
    let late = 0;
    const n = 1000;
    for (let i = 0; i < n; i++) {
      const p = planOrder(day, new Date(at.getTime() + i * 61_000));
      if (p.autoReadyAt.getTime() - p.createdAt.getTime() > p.targetMinutes * 60_000) late++;
    }
    expect(late / n).toBeGreaterThan(0.08);
    expect(late / n).toBeLessThan(0.3);
  });

  it('o intervalo entre pedidos fica entre 45 segundos e 2 minutos', () => {
    for (let i = 0; i < 200; i++) {
      const gap = gapAfter(day, new Date(at.getTime() + i * 1000));
      expect(gap).toBeGreaterThanOrEqual(MIN_GAP_MS);
      expect(gap).toBeLessThanOrEqual(MAX_GAP_MS);
    }
  });

  it('o cardápio tem todas as estações e chaves únicas', () => {
    expect(new Set(MENU_SEED.map((m) => m.station)).size).toBe(5);
    expect(new Set(MENU_SEED.map((m) => m.key)).size).toBe(MENU_SEED.length);
  });
});

describe('pedidos que "deveriam ter chegado"', () => {
  const day = '2026-12-11';
  const now = new Date('2026-12-11T18:00:00Z');

  it('gera os pedidos do período e diz quando chega o próximo', () => {
    const from = new Date(now.getTime() - 10 * 60_000);
    const { arrivals, nextAt } = dueArrivals(day, from, now);
    expect(arrivals[0]).toEqual(from);
    expect(arrivals.length).toBeGreaterThanOrEqual(5); // 10 min / 2 min
    expect(arrivals.length).toBeLessThanOrEqual(14); // 10 min / 45 s + 1
    expect(arrivals.every((a) => a <= now)).toBe(true);
    expect(nextAt.getTime()).toBeGreaterThan(now.getTime());
  });

  it('não gera nada se o próximo pedido ainda não chegou', () => {
    const { arrivals } = dueArrivals(day, new Date(now.getTime() + 5_000), now);
    expect(arrivals).toHaveLength(0);
  });

  it('depois de muitas horas sem acesso, recupera no máximo 3 horas', () => {
    const { arrivals } = dueArrivals(day, new Date(now.getTime() - 20 * 3600_000), now);
    expect(arrivals[0].getTime()).toBe(now.getTime() - HISTORY_MS);
    expect(arrivals.length).toBeLessThanOrEqual(HISTORY_MS / MIN_GAP_MS + 1);
  });

  it('é determinístico: a mesma situação gera os mesmos horários', () => {
    const from = new Date(now.getTime() - 30 * 60_000);
    expect(dueArrivals(day, from, now)).toEqual(dueArrivals(day, from, now));
  });
});

describe('pedidos da demo com itens esgotados', () => {
  const plan: PlannedOrder = {
    createdAt: new Date('2026-12-11T15:00:00Z'),
    tableNumber: 4,
    notes: null,
    targetMinutes: 18,
    autoStartAt: new Date('2026-12-11T15:01:00Z'),
    autoReadyAt: new Date('2026-12-11T15:15:00Z'),
    autoDeliverAt: new Date('2026-12-11T15:17:00Z'),
    items: [
      { menuKey: 'picanha', quantity: 1, notes: null },
      { menuKey: 'batata', quantity: 2, notes: 'bem crocante' },
    ],
  };
  const stock = (overrides: Record<string, boolean> = {}) =>
    new Map<string, MenuStockItem>(
      ['picanha', 'batata'].map((key) => [
        key,
        { id: `id-${key}`, station: menuByKey(key).station, targetMinutes: menuByKey(key).targetMinutes, priceCents: menuByKey(key).priceCents, available: overrides[key] ?? true },
      ]),
    );

  it('com tudo disponível, mantém o pedido como planejado', () => {
    const fitted = fitToMenu(plan, stock());
    expect(fitted?.items.map((i) => i.menuKey)).toEqual(['picanha', 'batata']);
    expect(fitted?.targetMinutes).toBe(18);
  });
  it('tira o item esgotado e recalcula o tempo-alvo com o que sobrou', () => {
    const fitted = fitToMenu(plan, stock({ picanha: false }));
    expect(fitted?.items.map((i) => i.menuKey)).toEqual(['batata']);
    expect(fitted?.items[0]).toMatchObject({ quantity: 2, notes: 'bem crocante', menuItem: { id: 'id-batata' } });
    expect(fitted?.targetMinutes).toBe(menuByKey('batata').targetMinutes);
  });
  it('não cria pedido se todos os itens estiverem esgotados', () => {
    expect(fitToMenu(plan, stock({ picanha: false, batata: false }))).toBeNull();
  });
  it('ignora item que saiu do cardápio', () => {
    const menu = stock();
    menu.delete('batata');
    expect(fitToMenu(plan, menu)?.items.map((i) => i.menuKey)).toEqual(['picanha']);
  });
});

describe('aviso de pedido novo na cozinha', () => {
  const o = (id: string, status: 'novo' | 'preparando' = 'novo') => ({ id, status });

  it('na primeira carga da tela não avisa nada', () => {
    expect(findNewOrders(null, [o('a'), o('b')])).toEqual([]);
  });
  it('avisa só os pedidos que não estavam na fila', () => {
    expect(findNewOrders(new Set(['a']), [o('a'), o('b'), o('c')]).map((x) => x.id)).toEqual(['b', 'c']);
  });
  it('a mesma atualização recebida de novo não avisa duas vezes', () => {
    const orders = [o('a'), o('b')];
    const known = new Set(['a']);
    expect(findNewOrders(known, orders)).toHaveLength(1);
    for (const x of orders) known.add(x.id);
    expect(findNewOrders(known, orders)).toEqual([]);
  });
  it('pedido que já está em preparo não é novidade', () => {
    expect(findNewOrders(new Set(), [o('a', 'preparando')])).toEqual([]);
  });
});
