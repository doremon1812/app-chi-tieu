import { Category, TransactionType, WalletWithBalance } from '../types';
import { getNowTimeHHMM, getTodayISO, isValidISODate, isValidTimeHHMM } from './format';

export interface ParsedTx {
  type: TransactionType;
  amount: number | null;
  wallet_id: number | null;
  category_id: number | null;
  note: string;
  date: string;
  time: string;
}

const INCOME_KEYWORDS = [
  'nhận tiền', 'nhận được', 'vừa nhận', 'tiền vào', 'cộng tiền', 'được cộng',
  'hoàn tiền', 'lương', 'thưởng', 'nạp tiền thành công', 'chuyển đến bạn',
  'credited', 'received', 'refund',
];

const EXPENSE_KEYWORDS = [
  'thanh toán', 'chuyển tiền thành công', 'chuyển khoản thành công', 'đã chuyển',
  'trừ tiền', 'chi tiêu', 'mua hàng', 'rút tiền', 'tiền ra', 'đã thanh toán',
  'chuyển thêm', 'debited', 'paid', 'payment',
];

const BANK_ALIASES: { keywords: string[]; walletMatch: string[]; fallbackType: 'ewallet' | 'bank' }[] = [
  { keywords: ['momo', 'mo mo', 'chuyển thêm', 'giao dịch hoàn thành chỉ trong'], walletMatch: ['momo'], fallbackType: 'ewallet' },
  { keywords: ['zalopay', 'zalo pay'], walletMatch: ['zalo'], fallbackType: 'ewallet' },
  { keywords: ['vnpay', 'shopeepay'], walletMatch: ['vnpay', 'shopee'], fallbackType: 'ewallet' },
  { keywords: ['vietcombank', 'vcb'], walletMatch: ['vietcombank', 'vcb'], fallbackType: 'bank' },
  { keywords: ['mbbank', 'mb bank', 'mb '], walletMatch: ['mb'], fallbackType: 'bank' },
  { keywords: ['techcombank', 'tcb'], walletMatch: ['techcombank', 'tcb'], fallbackType: 'bank' },
  { keywords: ['bidv'], walletMatch: ['bidv'], fallbackType: 'bank' },
  { keywords: ['vietinbank', 'ipay'], walletMatch: ['vietin'], fallbackType: 'bank' },
  { keywords: ['acb'], walletMatch: ['acb'], fallbackType: 'bank' },
  { keywords: ['tpbank', 'tp bank'], walletMatch: ['tpbank', 'tp '], fallbackType: 'bank' },
  { keywords: ['vpbank', 'vp bank'], walletMatch: ['vpbank', 'vp '], fallbackType: 'bank' },
  { keywords: ['agribank'], walletMatch: ['agri'], fallbackType: 'bank' },
  { keywords: ['sacombank'], walletMatch: ['sacom'], fallbackType: 'bank' },
  { keywords: ['vib', 'ocb', 'shb', 'timo', 'hdbank', 'eximbank', 'msb'], walletMatch: ['vib', 'ocb', 'shb', 'timo', 'hd', 'exim', 'msb'], fallbackType: 'bank' },
];

const CATEGORY_HINTS: { categoryNames: string[]; keywords: string[] }[] = [
  {
    categoryNames: ['ăn uống'],
    keywords: ['ăn uống', 'ăn sáng', 'ăn trưa', 'ăn tối', 'cafe', 'coffee', 'highlands', 'phúc long', 'trà sữa', 'grabfood', 'shopeefood', 'befood', 'quán ăn', 'nhà hàng', 'cơm', 'phở', 'bún', 'kfc', 'lotteria', 'circle k', 'gs25', 'winmart', 'bách hóa', 'mixue', 'starbucks'],
  },
  {
    categoryNames: ['đi lại'],
    keywords: ['đi lại', 'grab', 'xanh sm', 'taxi', 'xăng', 'petrolimex', 'gửi xe', 'vé xe', 'máy bay', 'vietjet', 'vietnam airlines', 'be car', 'be bike'],
  },
  {
    categoryNames: ['mua sắm'],
    keywords: ['mua sắm', 'shopee', 'lazada', 'tiki', 'tiktok', 'siêu thị', 'coopmart', 'aeon', 'uniqlo', 'zara', 'cellphones', 'thế giới di động'],
  },
  {
    categoryNames: ['hóa đơn', 'nhà cửa'],
    keywords: ['hóa đơn', 'tiền điện', 'tiền nước', 'evn', 'internet', 'fpt', 'viettel', 'vnpt', 'mobifone', 'vinaphone', 'tiền nhà', 'thuê nhà', 'điện nước', 'cước'],
  },
  {
    categoryNames: ['giải trí'],
    keywords: ['giải trí', 'cgv', 'lotte cinema', 'galaxy', 'netflix', 'spotify', 'youtube', 'game', 'steam', 'xem phim'],
  },
  {
    categoryNames: ['sức khỏe'],
    keywords: ['sức khỏe', 'thuốc', 'long châu', 'pharmacity', 'bệnh viện', 'khám', 'nha khoa', 'y tế'],
  },
  {
    categoryNames: ['lương'],
    keywords: ['lương', 'salary'],
  },
  {
    categoryNames: ['thưởng'],
    keywords: ['thưởng', 'bonus', 'hoàn tiền', 'cashback'],
  },
];

function isIgnoredNumberContext(textBefore: string): boolean {
  const tail = textBefore.slice(-36).toLowerCase();
  return /(số dư cuối|so du cuoi|số dư|so du|\bsd\s*:|\bsd\s+|còn lại|con lai|balance|khả dụng|kha dung|tổng chi|tong chi|cùng kỳ|cung ky|chi cho danh mục|nhận đến|\btk\b|\bstk\b|tài khoản thanh toán|tai khoan thanh toan|tài khoản|tai khoan|số tk|so tk|mã gd|ma gd|mã giao dịch|ma giao dich|ref|sđt|sdt|#)\s*[:.]?\s*$/i.test(tail);
}

function parseDigits(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits || digits.startsWith('0')) return null;
  const n = parseInt(digits, 10);
  if (!Number.isFinite(n) || n <= 0 || n > 100_000_000_000) return null;
  return n;
}

export function extractAmountAndSign(rawText: string): { amount: number | null; sign: '+' | '-' | null } {
  const text = rawText.replace(/\u00A0/g, ' ');

  // 0. Ưu tiên dòng tổng tiền trên hóa đơn giấy (Tổng cộng / Thành tiền / Tổng thanh toán / Total)
  const receiptTotalRe = /(?:tổng\s*cộng|tổng\s*thanh\s*toán|tổng\s*tiền|thành\s*tiền|tổng\s*hóa\s*đơn|grand\s*total|total\s*amount|\btotal\b)[^\d\n]{0,20}([1-9]\d{0,2}(?:[., ]\d{3})+|[1-9]\d{3,})/gi;
  let m: RegExpExecArray | null;
  let lastReceiptTotal: number | null = null;
  while ((m = receiptTotalRe.exec(text)) !== null) {
    const val = parseDigits(m[1]);
    if (val != null && val >= 1000) lastReceiptTotal = val;
  }
  if (lastReceiptTotal != null) {
    return { amount: lastReceiptTotal, sign: '-' };
  }

  // 1. Ưu tiên cao nhất: số tiền có dấu +/- VÀ có đơn vị tiền (VD: -55.000đ, +15,000,000 VND)
  const signedCurrencyRe = /([+-])\s*([1-9]\d{0,2}(?:[., ]\d{3})+|[1-9]\d{3,})\s*(?:vnđ|vnd|đ|₫)(?![a-zA-ZÀ-ỹ])/gi;
  while ((m = signedCurrencyRe.exec(text)) !== null) {
    const before = text.slice(0, m.index);
    if (isIgnoredNumberContext(before)) continue;
    const val = parseDigits(m[2]);
    if (val != null) return { amount: val, sign: m[1] === '+' ? '+' : '-' };
  }

  // 2. Số tiền có đơn vị tiền đ / ₫ / VND / VNĐ (VD: biên lai MoMo "1.000 đ")
  const currencyRe = /([1-9]\d{0,2}(?:[., ]\d{3})+|[1-9]\d{3,})\s*(?:vnđ|vnd|đ|₫)(?![a-zA-ZÀ-ỹ])/gi;
  while ((m = currencyRe.exec(text)) !== null) {
    const before = text.slice(0, m.index);
    if (isIgnoredNumberContext(before)) continue;
    const val = parseDigits(m[1]);
    if (val != null) return { amount: val, sign: null };
  }

  // 3. Số tiền có dấu +/- và có phân tách hàng nghìn (tránh nhầm SĐT như "MoMo - 0384151549")
  const signedGroupedRe = /(?:^|[\s:])([+-])\s*([1-9]\d{0,2}(?:[.,]\d{3})+)(?!\d)/gm;
  while ((m = signedGroupedRe.exec(text)) !== null) {
    const before = text.slice(0, m.index);
    if (isIgnoredNumberContext(before)) continue;
    const val = parseDigits(m[2]);
    if (val != null) return { amount: val, sign: m[1] === '+' ? '+' : '-' };
  }

  // 4. Fallback: số có dấu chấm/phẩy hàng nghìn (VD: 150.000 hoặc 1,200,000)
  const groupedRe = /\b([1-9]\d{0,2}(?:[.,]\d{3})+)\b/g;
  while ((m = groupedRe.exec(text)) !== null) {
    const before = text.slice(0, m.index);
    if (isIgnoredNumberContext(before)) continue;
    const val = parseDigits(m[1]);
    if (val != null) return { amount: val, sign: null };
  }

  return { amount: null, sign: null };
}

function detectWalletId(lower: string, wallets: WalletWithBalance[]): number | null {
  if (wallets.length === 0) return null;

  for (const w of wallets) {
    const wName = w.name.trim().toLowerCase();
    if (wName.length >= 2 && lower.includes(wName)) return w.id;
  }

  for (const entry of BANK_ALIASES) {
    if (entry.keywords.some((k) => lower.includes(k))) {
      const exact = wallets.find((w) => entry.walletMatch.some((m) => w.name.toLowerCase().includes(m)));
      if (exact) return exact.id;
      const byType = wallets.find((w) => w.type === entry.fallbackType);
      if (byType) return byType.id;
    }
  }

  return wallets[0].id;
}

function detectCategoryId(lower: string, type: TransactionType, categories: Category[]): number | null {
  const scoped = categories.filter((c) => c.type === type);

  // 1. Khớp trực tiếp tên danh mục hiển thị trên màn hình (VD: MoMo hiện "Giải trí", "Ăn uống")
  for (const c of scoped) {
    const cname = c.name.trim().toLowerCase();
    if (cname.length >= 3 && cname !== 'khác' && lower.includes(cname)) {
      return c.id;
    }
  }

  // 2. Khớp theo từ khóa gợi ý
  for (const hint of CATEGORY_HINTS) {
    if (hint.keywords.some((k) => lower.includes(k))) {
      const cat = scoped.find((c) => hint.categoryNames.some((n) => c.name.toLowerCase().includes(n)));
      if (cat) return cat.id;
    }
  }
  return null;
}

function isBoilerplateLine(line: string): boolean {
  if (line.length < 3) return true;
  if (/^\d{1,2}:\d{2}$/.test(line)) return true; // đồng hồ trên status bar: 15:46
  if (/^\d{1,3}%?$/.test(line)) return true; // % pin: 85, 84%
  if (/^[+-]?\s*[\d., ]+\s*(đ|₫|vnd|vnđ)?$/i.test(line)) return true;
  if (/^(số dư|sd)\b/i.test(line)) return true;
  if (/^(giao dịch thành công|chuyển tiền thành công|thanh toán thành công|biến động số dư|thông báo|chia sẻ|ảnh|momo|từ|tới|đến|chuyển thêm|trò chuyện|quản lý chi tiêu)$/i.test(line)) {
    return true;
  }
  if (/^\d{1,2}:\d{2}\s*-\s*\d{1,2}\/\d{1,2}/.test(line)) return true; // "15:30 - 30/11/2026 ..."
  return false;
}

function extractNote(rawText: string): string {
  // Bắt kiểu biên lai MoMo: "Tới\nNguyễn Thị Huỳnh Giao"
  const toLine = rawText.match(/(?:^|\n)\s*(?:tới|đến)\s*\n\s*([^\n\r]{2,60})/i);
  if (toLine && toLine[1]) {
    return `Tới ${toLine[1].trim()}`.slice(0, 70);
  }
  const explicit = rawText.match(/(?:nội dung giao dịch|noi dung giao dich|nội dung|noi dung|lời nhắn|loi nhan|\bnd\b|tại|tai|đến|den|từ|tu)\s*[:.]\s*([^\n\r]{2,70})/i);
  if (explicit && explicit[1]) {
    return explicit[1].trim().replace(/\s+/g, ' ').slice(0, 70);
  }
  const lines = rawText
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter((l) => !isBoilerplateLine(l));
  return (lines[0] ?? '').slice(0, 70);
}

function extractDateAndTime(rawText: string): { date: string; time: string } {
  const pad2 = (s: string) => s.padStart(2, '0');

  const parsePair = (chunk: string): { date: string; time: string } | null => {
    // Dạng MoMo: "15:30 - 30/11/2026" hoặc "15:30 30/11/2026"
    let m = chunk.match(/(\d{1,2}):(\d{2})\s*[-–—,\s]+\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (m) {
      const time = `${pad2(m[1])}:${m[2]}`;
      const date = `${m[5]}-${pad2(m[4])}-${pad2(m[3])}`;
      if (isValidISODate(date) && isValidTimeHHMM(time)) return { date, time };
    }
    // Dạng ngược: "30/11/2026 - 15:30" hoặc "30/11/2026 15:30"
    m = chunk.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s*[-–—,\s]+\s*(\d{1,2}):(\d{2})/);
    if (m) {
      const date = `${m[3]}-${pad2(m[2])}-${pad2(m[1])}`;
      const time = `${pad2(m[4])}:${m[5]}`;
      if (isValidISODate(date) && isValidTimeHHMM(time)) return { date, time };
    }
    return null;
  };

  // 1. Ưu tiên lấy ngày & giờ đứng ngay trước chữ "Mã giao dịch" (biên lai MoMo / ngân hàng)
  const maGdMatch = rawText.match(/(?:mã giao dịch|ma giao dich|mã gd|ma gd)/i);
  if (maGdMatch && maGdMatch.index != null) {
    const before = rawText.slice(Math.max(0, maGdMatch.index - 45), maGdMatch.index);
    const found = parsePair(before);
    if (found) return found;
  }

  // 2. Fallback: tìm cặp ngày giờ bất kỳ trong toàn bộ văn bản
  const anywhere = parsePair(rawText);
  if (anywhere) return anywhere;

  // 3. Mặc định lấy ngày & giờ hiện tại của điện thoại
  return { date: getTodayISO(), time: getNowTimeHHMM() };
}

export function parseNotificationText(
  rawText: string,
  wallets: WalletWithBalance[],
  categories: Category[],
  hints?: { appName?: string; walletName?: string },
): ParsedTx {
  const clean = rawText.trim();
  const lower = clean.toLowerCase();
  const { amount, sign } = extractAmountAndSign(clean);
  const { date, time } = extractDateAndTime(clean);

  let type: TransactionType = 'expense';
  if (sign === '+') {
    type = 'income';
  } else if (sign === '-') {
    type = 'expense';
  } else if (INCOME_KEYWORDS.some((k) => lower.includes(k)) && !EXPENSE_KEYWORDS.some((k) => lower.includes(k))) {
    type = 'income';
  } else {
    type = 'expense';
  }

  let walletId: number | null = null;
  const walletHint = hints?.walletName?.trim().toLowerCase();
  if (walletHint) {
    const direct = wallets.find(
      (w) => w.name.toLowerCase() === walletHint || w.name.toLowerCase().includes(walletHint) || walletHint.includes(w.name.toLowerCase()),
    );
    if (direct) walletId = direct.id;
  }
  if (walletId == null && hints?.appName?.trim()) {
    const appLower = hints.appName.trim().toLowerCase();
    const directApp = wallets.find(
      (w) => appLower.includes(w.name.toLowerCase()) || w.name.toLowerCase().includes(appLower),
    );
    if (directApp) walletId = directApp.id;
    else walletId = detectWalletId(`${appLower} ${lower}`, wallets);
  }
  if (walletId == null) {
    walletId = detectWalletId(lower, wallets);
  }

  return {
    type,
    amount,
    wallet_id: walletId,
    category_id: detectCategoryId(lower, type, categories),
    note: extractNote(clean),
    date,
    time,
  };
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
}

export interface ApplePayDeepLink {
  amountRaw: string;
  merchant: string;
  card: string;
  name: string;
  autoSave: boolean;
}

function parseQueryParams(url: string): Map<string, string> {
  const params = new Map<string, string>();
  const qIndex = url.indexOf('?');
  if (qIndex === -1) return params;
  const query = url.slice(qIndex + 1);
  for (const pair of query.split('&')) {
    const eq = pair.indexOf('=');
    if (eq === -1) continue;
    const k = safeDecode(pair.slice(0, eq)).toLowerCase().trim();
    const v = safeDecode(pair.slice(eq + 1));
    params.set(k, v);
  }
  return params;
}

export function extractApplePayFromDeepLink(url: string): ApplePayDeepLink | null {
  if (!url) return null;
  const qIndex = url.indexOf('?');
  if (qIndex === -1) return null;
  const pathPart = url.slice(0, qIndex).toLowerCase();
  const params = parseQueryParams(url);
  const isApplePayPath = pathPart.includes('applepay') || pathPart.includes('apple-pay');
  const hasAmount = params.has('amount') || params.has('so_tien');
  if (!isApplePayPath && !hasAmount) return null;

  const amountRaw = (params.get('amount') ?? params.get('so_tien') ?? '').trim();
  const merchant = (params.get('merchant') ?? params.get('store') ?? '').trim();
  const card = (params.get('card') ?? params.get('wallet') ?? '').trim();
  const name = (params.get('name') ?? '').trim();
  const autoSave = params.get('save') === '1' || params.get('autosave') === '1';

  if (!amountRaw && !merchant && !name) return null;
  return { amountRaw, merchant, card, name, autoSave };
}

function parseApplePayAmount(raw: string): number | null {
  if (!raw) return null;
  // Loại bỏ phần thập phân .00 hoặc ,00 ở cuối (VD: "55,000.00" hoặc "55.000,00 ₫")
  const cleaned = raw
    .replace(/\u00A0/g, ' ')
    .replace(/[.,]00\b/g, '')
    .trim();
  const digits = cleaned.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const val = parseInt(digits, 10);
  return Number.isFinite(val) && val > 0 ? val : null;
}

export function parseApplePayPayload(
  ap: ApplePayDeepLink,
  wallets: WalletWithBalance[],
  categories: Category[],
): ParsedTx {
  const amount = parseApplePayAmount(ap.amountRaw);
  const cardLower = ap.card.toLowerCase();
  const merchantText = [ap.merchant, ap.name].filter(Boolean).join(' ').trim();
  const merchantLower = merchantText.toLowerCase();

  // 1. Ưu tiên khớp tên ví trùng với tên thẻ Apple Pay
  let walletId: number | null = null;
  if (cardLower) {
    const direct = wallets.find(
      (w) => cardLower.includes(w.name.toLowerCase()) || w.name.toLowerCase().includes(cardLower),
    );
    if (direct) walletId = direct.id;
    else walletId = detectWalletId(cardLower, wallets);
  }
  if (walletId == null) {
    const fallback =
      wallets.find((w) => w.type === 'credit') ??
      wallets.find((w) => w.type === 'bank') ??
      wallets[0];
    walletId = fallback?.id ?? null;
  }

  // 2. Đoán danh mục từ tên cửa hàng / điểm bán hàng
  const categoryId = detectCategoryId(merchantLower, 'expense', categories);

  // 3. Ghi chú gọn đẹp
  const note = (ap.merchant || ap.name || 'Apple Pay').slice(0, 70);

  return {
    type: 'expense',
    amount,
    wallet_id: walletId,
    category_id: categoryId,
    note,
    date: getTodayISO(),
    time: getNowTimeHHMM(),
  };
}

export function extractTextFromDeepLink(
  url: string,
): { text: string; appName?: string; walletName?: string; autoSave: boolean } | null {
  if (!url) return null;
  const qIndex = url.indexOf('?');
  const pathPart = qIndex === -1 ? url.toLowerCase() : url.slice(0, qIndex).toLowerCase();
  const params = parseQueryParams(url);
  const text = (params.get('text') ?? params.get('msg') ?? params.get('raw') ?? params.get('notification') ?? '').trim();
  if (!text) return null;
  let appName = (params.get('app') ?? params.get('source') ?? '').trim() || undefined;
  if (!appName) {
    if (pathPart.includes('momo')) appName = 'momo';
    else if (pathPart.includes('vcb')) appName = 'vietcombank';
    else if (pathPart.includes('bidv')) appName = 'bidv';
  }
  const walletName = (params.get('wallet') ?? '').trim() || undefined;
  const autoSave = params.get('save') === '1' || params.get('autosave') === '1';
  return { text, appName, walletName, autoSave };
}

export async function scanReceiptImageBase64(base64: string, mimeType = 'image/jpeg'): Promise<string> {
  const form = new FormData();
  form.append('apikey', 'helloworld');
  form.append('base64Image', `data:${mimeType};base64,${base64}`);
  form.append('OCREngine', '2');
  form.append('scale', 'true');
  form.append('isTable', 'true');

  const res = await fetch('https://api.ocr.space/parse/image', {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    throw new Error(`Lỗi máy chủ OCR (${res.status}). Vui lòng thử lại.`);
  }
  const json = await res.json();
  if (json?.IsErroredOnProcessing) {
    const msg = Array.isArray(json.ErrorMessage) ? json.ErrorMessage.join(', ') : String(json.ErrorMessage || 'Không đọc được ảnh');
    throw new Error(msg);
  }
  const text = (json?.ParsedResults ?? [])
    .map((r: any) => String(r?.ParsedText ?? ''))
    .join('\n')
    .trim();
  return text;
}
