import assert from 'node:assert/strict';
import {
  formatVND, formatShortVND, parseAmountInput, shiftDateISO, shiftMonthKey,
  formatMonthLabel, getMonthKey, isValidISODate, daysInMonth,
} from '../src/utils/format.ts';
import { validateBackupPayload } from '../src/utils/backupValidation.ts';
import { extractTextFromDeepLink, parseNotificationText } from '../src/utils/txParser.ts';

assert.equal(formatVND(1500000), '1.500.000 ₫');
assert.equal(formatVND(-250000), '-250.000 ₫');
assert.equal(formatVND(1000, true), '+1.000 ₫');
assert.equal(formatVND(0), '0 ₫');
assert.equal(formatShortVND(1500000), '1,5tr');
assert.equal(formatShortVND(250000), '250k');
assert.equal(formatShortVND(900), '900');
assert.equal(parseAmountInput('1.234.567 ₫'), 1234567);
assert.equal(parseAmountInput(''), 0);
assert.equal(shiftDateISO('2026-03-01', -1), '2026-02-28');
assert.equal(shiftDateISO('2026-12-31', 1), '2027-01-01');
assert.equal(shiftMonthKey('2026-01', -1), '2025-12');
assert.equal(shiftMonthKey('2026-11', 3), '2027-02');
assert.equal(formatMonthLabel('2026-11'), 'Tháng 11/2026');
assert.equal(getMonthKey(new Date(2026, 10, 30)), '2026-11');
assert.equal(isValidISODate('2026-02-30'), false);
assert.equal(isValidISODate('2026-02-28'), true);
assert.equal(daysInMonth('2024-02'), 29);

const good = {
  app: 'so-chi-tieu', version: 1, exportedAt: '2026-11-30T00:00:00Z',
  wallets: [{ id: 1, name: 'A', type: 'cash', initial_balance: 0, color: '#fff', icon: 'cash', archived: 0 },
            { id: 2, name: 'B', type: 'bank', initial_balance: 5, color: '#fff', icon: 'cash', archived: 0 }],
  categories: [{ id: 1, name: 'Ăn', type: 'expense', icon: 'x', color: '#000' }],
  transactions: [{ id: 1, type: 'transfer', amount: 10, fee: 1, wallet_id: 1, to_wallet_id: 2, category_id: 1, note: '', date: '2026-11-01' }],
};
const out = validateBackupPayload(good);
assert.equal(out.transactions[0].fee, 1);
assert.throws(() => validateBackupPayload(null));
assert.throws(() => validateBackupPayload({ ...good, app: 'other' }));
assert.throws(() => validateBackupPayload({ ...good, version: 2 }));
assert.throws(() => validateBackupPayload({ ...good, transactions: [{ ...good.transactions[0], wallet_id: 99 }] }));
assert.throws(() => validateBackupPayload({ ...good, transactions: [{ ...good.transactions[0], date: 'bad' }] }));
assert.throws(() => validateBackupPayload({ ...good, wallets: [{ id: 1 }] }));

const wallets = [
  { id: 1, name: 'Tiền mặt', type: 'cash', initial_balance: 0, color: '#fff', icon: 'cash', archived: 0, balance: 0 },
  { id: 2, name: 'Vietcombank', type: 'bank', initial_balance: 0, color: '#fff', icon: 'card', archived: 0, balance: 0 },
  { id: 3, name: 'MoMo', type: 'ewallet', initial_balance: 0, color: '#fff', icon: 'phone-portrait', archived: 0, balance: 0 },
];
const cats = [
  { id: 10, name: 'Ăn uống', type: 'expense', icon: 'restaurant', color: '#f00' },
  { id: 11, name: 'Lương', type: 'income', icon: 'cash', color: '#0f0' },
];
const p1 = parseNotificationText('MoMo: Thanh toán thành công -55.000đ tại Highlands Coffee', wallets, cats);
assert.equal(p1.type, 'expense');
assert.equal(p1.amount, 55000);
assert.equal(p1.wallet_id, 3);
assert.equal(p1.category_id, 10);

const p2 = parseNotificationText('TK VCB 1012345678 +15,000,000 VND. So du 20,000,000 VND. ND: Luong thang 11', wallets, cats);
assert.equal(p2.type, 'income');
assert.equal(p2.amount, 15000000);
assert.equal(p2.wallet_id, 2);
assert.equal(p2.category_id, 11);

const dl = extractTextFromDeepLink('exp://192.168.1.5:8081/--/auto?text=MoMo%20-45.000d&save=1');
assert.equal(dl?.text, 'MoMo -45.000d');
assert.equal(dl?.autoSave, true);
console.log('ALL TESTS PASSED');
