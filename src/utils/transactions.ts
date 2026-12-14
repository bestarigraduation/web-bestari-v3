import type { ClientBooking, Transaction } from '../types';

/**
 * Transaksi milik klien ini? Dicocokkan lewat client_id. Order ID hanya dipakai untuk transaksi lama
 * yang tidak punya client_id, karena Order ID bisa terpakai ulang setelah klien dihapus.
 */
export function isTransactionOfClient(
  t: Pick<Transaction, 'client_id' | 'order_id'>,
  c: Pick<ClientBooking, 'id' | 'order_id'>
): boolean {
  if (t.client_id) return t.client_id === c.id;
  return Boolean(t.order_id) && t.order_id === c.order_id;
}

/** Transaksi yang kliennya sudah tidak ada di database. */
export function findOrphanTransactions(
  transactions: Transaction[],
  clients: Array<Pick<ClientBooking, 'id' | 'order_id'>>
): Transaction[] {
  return transactions.filter(t => !clients.some(c => isTransactionOfClient(t, c)));
}
