import { TransactionWithDetails } from '../types';
import { createTransaction, deleteTransaction } from '../db/database';
import { getNowTimeHHMM, getTodayISO } from './format';
import { impactLight, notificationSuccess } from './haptics';

export async function duplicateTransaction(tx: TransactionWithDetails): Promise<void> {
  await createTransaction({
    type: tx.type,
    amount: tx.amount,
    fee: tx.fee ?? 0,
    wallet_id: tx.wallet_id,
    to_wallet_id: tx.to_wallet_id ?? null,
    category_id: tx.category_id ?? null,
    note: tx.note ?? '',
    date: getTodayISO(),
    time: getNowTimeHHMM(),
    location_name: tx.location_name ?? '',
    location_lat: tx.location_lat ?? null,
    location_lng: tx.location_lng ?? null,
  });
  notificationSuccess();
}

export async function removeTransaction(tx: TransactionWithDetails): Promise<void> {
  await deleteTransaction(tx.id);
  impactLight();
}
