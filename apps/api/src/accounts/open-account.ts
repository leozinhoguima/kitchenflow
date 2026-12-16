import { ConflictException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

/**
 * Conta ativa da mesa para um pedido do Salão, dentro da transação do pedido (com trava na conta).
 * - Mesa livre: abre uma conta.
 * - Mesa fechando a conta: recusa (409) até alguém reabrir a mesa.
 * - Mesa paga aguardando a entrega: recusa (409); ela fica livre quando o último pedido for entregue.
 * - Conta aberta pela demonstração: passa a ser do Salão (a demo não fecha mais essa conta sozinha).
 */
export async function accountForSalonOrder(m: EntityManager, tableNumber: number, at: Date): Promise<string> {
  // ON CONFLICT espera outra transação que esteja abrindo a mesma mesa e, se ela abriu, não duplica.
  await m.query(
    `INSERT INTO accounts (table_number, status, source, opened_at) VALUES ($1, 'aberta', 'salao', $2)
     ON CONFLICT (table_number) WHERE status IN ('aberta','fechando','aguardando') DO NOTHING`,
    [tableNumber, at],
  );
  const [account]: { id: string; status: string; source: string }[] = await m.query(
    `SELECT id, status, source FROM accounts WHERE table_number = $1 AND status IN ('aberta','fechando','aguardando') FOR UPDATE`,
    [tableNumber],
  );
  if (account.status === 'aguardando') {
    throw new ConflictException(
      `A mesa ${tableNumber} já pagou a conta e aguarda a entrega dos pedidos. Ela fica livre quando tudo for entregue.`,
    );
  }
  if (account.status === 'fechando') {
    throw new ConflictException(`A mesa ${tableNumber} está fechando a conta. Reabra a mesa para lançar pedidos.`);
  }
  if (account.source === 'demo') {
    await m.query(`UPDATE accounts SET source = 'salao', auto_bill_at = NULL, auto_close_at = NULL WHERE id = $1`, [account.id]);
  }
  return account.id;
}
