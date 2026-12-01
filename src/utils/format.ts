const pad = (n: number) => String(n).padStart(2, '0');

export function formatVND(amount: number, showSign = false): string {
  const abs = Math.abs(Math.round(amount));
  const s = String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = amount < 0 ? '-' : showSign && amount > 0 ? '+' : '';
  return `${sign}${s} ₫`;
}

export function formatShortVND(amount: number): string {
  const a = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const trim = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
  if (a >= 1_000_000_000) return `${sign}${trim(a / 1_000_000_000)}tỷ`;
  if (a >= 1_000_000) return `${sign}${trim(a / 1_000_000)}tr`;
  if (a >= 1_000) return `${sign}${trim(a / 1_000)}k`;
  return `${sign}${a}`;
}

export function parseAmountInput(text: string): number {
  const digits = text.replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function getTodayISO(): string {
  return toISO(new Date());
}

export function getNowTimeHHMM(): string {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function isValidTimeHHMM(t: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}

export function shiftDateISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return toISO(dt);
}

export function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  return getMonthKey(new Date(y, m - 1 + delta, 1));
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  return `Tháng ${m}/${y}`;
}

export function daysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function isValidISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function formatFullDateVN(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  const names = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return `${names[dow]}, ${d} Tháng ${m}, ${y}`;
}

export function formatDateSectionHeader(iso: string): { primary: string; secondary?: string } {
  const today = getTodayISO();
  const full = formatFullDateVN(iso);
  if (iso === today) return { primary: 'Hôm nay', secondary: full };
  if (iso === shiftDateISO(today, -1)) return { primary: 'Hôm qua', secondary: full };
  return { primary: full };
}

export function formatDateHeader(iso: string): string {
  const today = getTodayISO();
  if (iso === today) return 'Hôm nay';
  if (iso === shiftDateISO(today, -1)) return 'Hôm qua';
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  const names = ['CN', 'Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7'];
  return `${names[dow]}, ${pad(d)}/${pad(m)}`;
}
