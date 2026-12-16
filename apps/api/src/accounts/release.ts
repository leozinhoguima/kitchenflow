import type { EntityManager } from 'typeorm';

/**
 * Mesa "paga · aguardando entrega": a conta já foi paga, mas ainda há pedido novo, em preparo ou pronto.
 * Quando o último pedido é entregue ou cancelado, a conta vira `paga` e a mesa fica livre.
 *
 * Roda dentro da transação que mudou o pedido, então a mesa nunca fica livre com comida na cozinha
 * nem presa depois da última entrega. `released_at` = horário da última entrega ou cancelamento.
 */
const RELEASE_SQL = (filter: string) => `
  UPDATE accounts a
     SET status = 'paga',
         released_at = GREATEST(
           a.closed_at,
           COALESCE((SELECT max(COALESCE(o.delivered_at, o.cancelled_at)) FROM orders o WHERE o.account_id = a.id), a.closed_at)
         )
   WHERE a.status = 'aguardando' AND ${filter}
     AND NOT EXISTS (
       SELECT 1 FROM orders o WHERE o.account_id = a.id AND o.status IN ('novo','preparando','pronto')
     )
  RETURNING a.table_number`;

/** Libera a mesa da conta do pedido, se ele era o último pendente. Devolve o número da mesa liberada. */
export async function releaseAccountOfOrder(m: EntityManager, orderId: string): Promise<number | null> {
  const [rows]: [{ table_number: number }[]] = await m.query(
    RELEASE_SQL(`a.id = (SELECT account_id FROM orders WHERE id = $1)`),
    [orderId],
  );
  return rows[0]?.table_number ?? null;
}

/** Libera todas as mesas pagas que não têm mais pedido pendente (usado pela cozinha virtual). */
export async function releaseDoneAccounts(m: EntityManager): Promise<number[]> {
  const [rows]: [{ table_number: number }[]] = await m.query(RELEASE_SQL('true'));
  return rows.map((r) => r.table_number);
}
