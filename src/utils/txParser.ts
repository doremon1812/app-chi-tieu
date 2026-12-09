import { Category, LearnedCategoryHint, TransactionType, WalletWithBalance } from '../types';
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
  'về túi thần tài', 'về ví momo', 'về ví của bạn',
  'tiền lời', 'tien loi', 'lợi nhuận thực nhận', 'loi nhuan thuc nhan',
  'credited', 'received', 'refund',
];

const EXPENSE_KEYWORDS = [
  'thanh toán', 'chuyển tiền thành công', 'chuyển khoản thành công', 'đã chuyển',
  'trừ tiền', 'chi tiêu', 'mua hàng', 'rút tiền', 'tiền ra', 'đã thanh toán',
  'chuyển thêm', 'debited', 'paid', 'payment',
];

const BANK_ALIASES: { keywords: string[]; walletMatch: string[]; fallbackType: 'ewallet' | 'bank' }[] = [
  {
    keywords: [
      'momo', 'mo mo', 'momoqr', 'túi thần tài', 'tui than tai', 'ví trả sau', 'vi tra sau',
      'thưởng xu', 'thuong xu', 'trúng xu', 'trung xu', 'quá trình giao dịch', 'qua trinh giao dich',
      'chia tiền', 'chia tien', 'rút về ví', 'rut ve vi', 'chuyển thêm', 'giao dịch hoàn thành chỉ trong',
      'cách tính tiền lời', 'cach tinh tien loi', 'lợi nhuận thực nhận', 'loi nhuan thuc nhan',
      'lợi nhuận trước thuế', 'loi nhuan truoc thue', 'yêu cầu hỗ trợ', 'yeu cau ho tro',
    ],
    walletMatch: ['momo'],
    fallbackType: 'ewallet',
  },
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
    keywords: ['ăn uống', 'ăn sáng', 'ăn trưa', 'ăn tối', 'cafe', 'coffee', 'highlands', 'phúc long', 'trà sữa', 'grabfood', 'shopeefood', 'befood', 'quán ăn', 'nhà hàng', 'cơm', 'phở', 'bún', 'kfc', 'lotteria', 'mixue', 'starbucks'],
  },
  {
    categoryNames: ['đi lại'],
    keywords: ['đi lại', 'grab', 'xanh sm', 'taxi', 'xăng', 'petrolimex', 'gửi xe', 'vé xe', 'máy bay', 'vietjet', 'vietnam airlines', 'be car', 'be bike'],
  },
  {
    categoryNames: ['mua sắm'],
    keywords: ['mua sắm', 'chợ, siêu thị', 'siêu thị', 'bách hóa xanh', 'bách hóa', '7-eleven', 'circle k', 'gs25', 'winmart', 'shopee', 'lazada', 'tiki', 'tiktok', 'coopmart', 'aeon', 'uniqlo', 'zara', 'cellphones', 'thế giới di động'],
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

const IGNORE_IMMEDIATE_PREFIX_RE = /(?:^|[^a-zA-ZÀ-ỹ])(số dư cuối|so du cuoi|số dư khả dụng|so du kha dung|số dư ví|so du vi|số dư|so du|sd|còn lại|con lai|balance|khả dụng|kha dung|tổng chi|tong chi|cùng kỳ|cung ky|chi cho danh mục|chi cho danh muc|nhận đến|nhan den|tk|stk|tài khoản thanh toán|tai khoan thanh toan|tài khoản|tai khoan|số tk|so tk|mã gd|ma gd|mã giao dịch|ma giao dich|mã tham chiếu|ma tham chieu|ref|sđt|sdt|số điện thoại|so dien thoai|phí giao dịch|phi giao dich|phí chuyển|phi chuyen|phí dịch vụ|phi dich vu|phí|phi|fee|thuế|thue|lợi nhuận trước thuế|loi nhuan truoc thue|hạn mức|han muc|tiền khách đưa|tien khach dua|khách đưa|khach dua|tiền thừa|tien thua|tiền thối|tien thoi|trả lại|tra lai|#)(?=$|[^a-zA-ZÀ-ỹ])[^0-9\n]{0,24}$/i;

const IGNORE_PROMO_OR_WIDGET_LINE_RE = /(?:^|[^a-zA-ZÀ-ỹ])(hoàn ngay|hoan ngay|hoàn đến|hoan den|hoàn tối đa|hoan toi da|nhận ngay|nhan ngay|nhận đến|nhan den|ưu đãi|uu dai|giảm ngay|giam ngay|giảm đến|giam den|giảm tối đa|giam toi da|giảm|giam|voucher|khuyến mãi|khuyen mai|lì xì|li xi|rinh ngay|rinh|trúng thưởng|trung thuong|trúng ngay|trung ngay|trúng|trung|chỉ từ|chi tu|lên đến|len den|tối đa|toi da|cho đơn|cho don|đơn từ|don tu|tặng ngay|tang ngay|tặng đến|tang den|quà tặng|qua tang|nhận quà|nhan qua|giới thiệu bạn|gioi thieu ban|điểm tin cậy|diem tin cay|momo xu|xu|heo vàng|heo vang|thẻ quà|the qua|mã giảm|ma giam|tiết kiệm|tiet kiem|ví trả sau|vi tra sau|túi thần tài|tui than tai|sinh lời|sinh loi|lãi suất|lai suat|tích lũy|tich luy|đầu tư|dau tu|vay nhanh|fastmoney|trả góp|tra gop|tổng chi|tong chi|chi tiêu tháng|chi tieu thang|cùng kỳ|cung ky|chi cho danh mục|chi cho danh muc|ngân sách|ngan sach|đã chi|da chi|so với tháng|so voi thang|hạn mức|han muc|tiền khách đưa|tien khach dua|khách đưa|khach dua|tiền thừa|tien thua|tiền thối|tien thoi)(?=$|[^a-zA-ZÀ-ỹ])/i;

const IGNORE_AFTER_IN_LINE_RE = /^\s*(?:\/\s*(?:tháng|thang|năm|nam|ngày|ngay|lần|lan|đơn|don|giao dịch|gd|người|nguoi)|(?:cho đơn|cho don|đơn từ|don tu|voucher|ưu đãi|uu dai|lì xì|li xi|momo xu|heo vàng|điểm tin cậy|tiền thưởng|quà tặng)(?=$|[^a-zA-ZÀ-ỹ]))/i;

const SOFT_REWARD_CONTEXT_RE = /(?:^|[^a-zA-ZÀ-ỹ])(hoàn tiền|hoan tien|thưởng|thuong|tặng|tang|quà|qua|cashback|bonus)(?=$|[^a-zA-ZÀ-ỹ])/i;

const RECEIPT_SCREEN_RE = /(giao dịch thành công|chuyển tiền thành công|chuyển khoản thành công|thanh toán thành công|nhận tiền thành công|nạp tiền thành công|rút tiền thành công|chi tiết giao dịch|biên lai giao dịch|mã giao dịch|nguồn tiền|phí giao dịch|quản lý chi tiêu|tổng thanh toán|tổng cộng|thành tiền)/i;

const TX_TOTAL_LABEL_RE = /(?:^|[^a-zA-ZÀ-ỹ])(tổng\s*cộng|tong\s*cong|tổng\s*thanh\s*toán|tong\s*thanh\s*toan|tổng\s*tiền|tong\s*tien|thành\s*tiền|thanh\s*tien|tổng\s*hóa\s*đơn|tong\s*hoa\s*don|grand\s*total|total\s*amount|total)(?=$|[^a-zA-ZÀ-ỹ])(?![^0-9\n]{0,16}(?:hoàn|hoan|thưởng|thuong|ưu đãi|uu dai|giảm|giam|chi|tiết kiệm|tiet kiem|tích lũy|tich luy|lời|loi|lãi|lai|hạn mức|han muc|khách đưa|khach dua))[^0-9\n]{0,20}$/i;

const TX_AMOUNT_LABEL_RE = /(?:^|[^a-zA-ZÀ-ỹ])(số\s*tiền(?:\s*(?:giao\s*dịch|giao\s*dich|gd|chuyển|chuyen|thanh\s*toán|thanh\s*toan))?|so\s*tien(?:\s*(?:giao\s*dich|gd|chuyen|thanh\s*toan))?|lợi\s*nhuận\s*thực\s*nhận|loi\s*nhuan\s*thuc\s*nhan)(?=$|[^a-zA-ZÀ-ỹ])(?![^0-9\n]{0,16}(?:hoàn|hoan|thưởng|thuong|giảm|giam|tối thiểu|toi thieu|tối đa|toi da|còn lại|con lai))[^0-9\n]{0,16}$/i;

const TX_STATUS_HEADER_RE = /(?:giao dịch|chuyển tiền|chuyển khoản|thanh toán|nhận tiền|nạp tiền|rút tiền)\s*thành công|chi tiết giao dịch|biên lai giao dịch/i;

const TX_ACTION_VERB_RE = /(?:vừa\s*(?:thanh toán|chuyển|nhận|nạp|rút|được)|đã\s*(?:thanh toán|chuyển|nhận)|thanh toán\s*thành công|chuyển tiền\s*thành công|nhận được)[^0-9\n]{0,24}$/i;

function isIgnoredNumberContext(
  textBefore: string,
  line?: string,
  afterInLine?: string,
  prevLine?: string,
): boolean {
  const beforeInLine = line != null ? textBefore.slice(textBefore.lastIndexOf('\n') + 1) : textBefore.slice(-36);
  if (IGNORE_IMMEDIATE_PREFIX_RE.test(beforeInLine)) return true;

  if (afterInLine && IGNORE_AFTER_IN_LINE_RE.test(afterInLine)) return true;

  if (line) {
    // Bank notifications ("SD TK 001100... -150,000VND") and MoMo notifications
    // ("Số tiền: 1.000 đ về Túi Thần Tài") are real transaction lines, not promo banners.
    const hasBankAcctPrefix = /(?:^|[^a-zA-ZÀ-ỹ])(sd\s*tk|tk|stk|tài khoản|tai khoan)(?=$|[^a-zA-ZÀ-ỹ])\s*\d/i.test(beforeInLine);
    const hasExplicitTxLabel = TX_AMOUNT_LABEL_RE.test(beforeInLine) || TX_TOTAL_LABEL_RE.test(beforeInLine);
    if (!hasBankAcctPrefix && !hasExplicitTxLabel && IGNORE_PROMO_OR_WIDGET_LINE_RE.test(line)) {
      return true;
    }
  }

  // Label on previous line (e.g. "Phí giao dịch\n3.300đ" or "Số dư ví\n1.250.000đ")
  if (beforeInLine.trim() === '' && prevLine) {
    if (IGNORE_IMMEDIATE_PREFIX_RE.test(prevLine) || IGNORE_PROMO_OR_WIDGET_LINE_RE.test(prevLine)) {
      return true;
    }
  }

  return false;
}

function parseDigits(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits || digits.startsWith('0')) return null;
  const n = parseInt(digits, 10);
  if (!Number.isFinite(n) || n <= 0 || n > 100_000_000_000) return null;
  return n;
}

interface AmountCandidate {
  amount: number;
  sign: '+' | '-' | null;
  start: number;
  end: number;
  score: number;
  isTotalLabel: boolean;
}

function getLineContext(text: string, start: number, end: number) {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  const nextNl = text.indexOf('\n', end);
  const lineEnd = nextNl === -1 ? text.length : nextNl;
  const line = text.slice(lineStart, lineEnd).trim();
  const beforeInLine = text.slice(lineStart, start);
  const afterInLine = text.slice(end, lineEnd);

  const prevLines: string[] = [];
  let cursor = lineStart - 1;
  while (cursor > 0 && prevLines.length < 2) {
    const prevStart = text.lastIndexOf('\n', cursor - 1) + 1;
    const content = text.slice(prevStart, cursor).trim();
    if (content) prevLines.push(content);
    cursor = prevStart - 1;
  }

  const isStandaloneLine = /^[+\-−–—]?\s*[\d., ]+\s*(?:vnđ|vnd|đ|₫)?\s*$/i.test(line);

  return {
    line,
    beforeInLine,
    afterInLine,
    prevLine: prevLines[0] ?? '',
    prev2Line: prevLines[1] ?? '',
    isStandaloneLine,
  };
}

export function extractAmountAndSign(rawText: string): { amount: number | null; sign: '+' | '-' | null } {
  const text = rawText.replace(/\u00A0/g, ' ').replace(/\r\n?/g, '\n');
  const nonEmptyLines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const isReceiptScreen = nonEmptyLines.length >= 3 && RECEIPT_SCREEN_RE.test(text);

  const candidates: AmountCandidate[] = [];
  const coveredSpans: { start: number; end: number }[] = [];

  const isCovered = (start: number, end: number) =>
    coveredSpans.some((s) => start >= s.start && end <= s.end);

  const addCandidate = (
    rawNumber: string,
    sign: '+' | '-' | null,
    start: number,
    end: number,
    baseScore: number,
    hasCurrencyOrSign: boolean,
  ) => {
    if (isCovered(start, end)) return;
    const amount = parseDigits(rawNumber);
    if (amount == null) return;

    const ctx = getLineContext(text, start, end);
    const textBefore = text.slice(0, start);
    if (isIgnoredNumberContext(textBefore, ctx.line, ctx.afterInLine, ctx.prevLine)) {
      return;
    }

    let score = baseScore;
    let resolvedSign = sign;
    let isTotalLabel = false;

    const emptyBefore = ctx.beforeInLine.trim() === '';
    const hasTotalLabel =
      TX_TOTAL_LABEL_RE.test(ctx.beforeInLine) ||
      (emptyBefore && TX_TOTAL_LABEL_RE.test(ctx.prevLine));
    const hasAmountLabel =
      TX_AMOUNT_LABEL_RE.test(ctx.beforeInLine) ||
      (emptyBefore && TX_AMOUNT_LABEL_RE.test(ctx.prevLine));

    if (hasTotalLabel) {
      score += 95;
      isTotalLabel = true;
      if (resolvedSign == null) resolvedSign = '-';
    } else if (hasAmountLabel) {
      score += 80;
    }

    if (
      TX_STATUS_HEADER_RE.test(ctx.beforeInLine) ||
      (ctx.isStandaloneLine && TX_STATUS_HEADER_RE.test(ctx.prevLine))
    ) {
      score += 75;
    } else if (!hasTotalLabel && !hasAmountLabel && ctx.isStandaloneLine && TX_STATUS_HEADER_RE.test(ctx.prev2Line)) {
      score += 55;
    }

    if (ctx.isStandaloneLine && hasCurrencyOrSign) {
      score += 35;
    }

    if (TX_ACTION_VERB_RE.test(ctx.beforeInLine)) {
      score += 50;
    }

    const hasSoftReward =
      SOFT_REWARD_CONTEXT_RE.test(ctx.line) ||
      (emptyBefore && SOFT_REWARD_CONTEXT_RE.test(ctx.prevLine));
    if (hasSoftReward && isReceiptScreen) {
      score -= 150;
    }

    if (!ctx.isStandaloneLine && ctx.line.length > 45 && !hasTotalLabel && !hasAmountLabel && !TX_ACTION_VERB_RE.test(ctx.beforeInLine)) {
      score -= 15;
    }

    // Reject heavily penalized promo/reward candidates on receipt screens
    if (score <= 0) return;

    coveredSpans.push({ start, end });
    candidates.push({ amount, sign: resolvedSign, start, end, score, isTotalLabel });
  };

  let m: RegExpExecArray | null;

  // 1. Số tiền có dấu +/- VÀ có đơn vị tiền (VD: -55.000đ, +230đ, +15,000,000 VND)
  const signedCurrencyRe = /([+\-−–—])\s*([1-9]\d{0,2}(?:[., ]\d{3})+|[1-9]\d*)\s*(?:vnđ|vnd|đ|₫)(?![a-zA-ZÀ-ỹ])/gi;
  while ((m = signedCurrencyRe.exec(text)) !== null) {
    addCandidate(m[2], m[1] === '+' ? '+' : '-', m.index, m.index + m[0].length, 60, true);
  }

  // 2. Số tiền có đơn vị tiền đ / ₫ / VND / VNĐ (VD: biên lai MoMo "55.000 đ", "230đ")
  const currencyRe = /([1-9]\d{0,2}(?:[., ]\d{3})+|[1-9]\d*)\s*(?:vnđ|vnd|đ|₫)(?![a-zA-ZÀ-ỹ])/gi;
  while ((m = currencyRe.exec(text)) !== null) {
    addCandidate(m[1], null, m.index, m.index + m[0].length, 45, true);
  }

  // 3. Số tiền có dấu +/- và có phân tách hàng nghìn (tránh nhầm SĐT như "MoMo - 0384151549")
  const signedGroupedRe = /(?:^|[\s:])([+\-−–—])\s*([1-9]\d{0,2}(?:[.,]\d{3})+)(?!\d)/gm;
  while ((m = signedGroupedRe.exec(text)) !== null) {
    const signOffset = m[0].indexOf(m[1]);
    const start = m.index + signOffset;
    addCandidate(m[2], m[1] === '+' ? '+' : '-', start, m.index + m[0].length, 35, true);
  }

  // 4. Số có dấu chấm/phẩy hàng nghìn (VD: 150.000 hoặc 1,200,000)
  const groupedRe = /\b([1-9]\d{0,2}(?:[.,]\d{3})+)\b/g;
  while ((m = groupedRe.exec(text)) !== null) {
    addCandidate(m[1], null, m.index, m.index + m[0].length, 15, false);
  }

  // 5. Số nguyên >= 1000 không có dấu phân tách nhưng đi ngay sau nhãn Tổng cộng / Số tiền trên hóa đơn
  const labeledPlainRe = /(?:tổng\s*cộng|tong\s*cong|tổng\s*thanh\s*toán|tong\s*thanh\s*toan|tổng\s*tiền|tong\s*tien|thành\s*tiền|thanh\s*tien|tổng\s*hóa\s*đơn|số\s*tiền(?:\s*(?:giao\s*dịch|gd|chuyển|thanh\s*toán))?|grand\s*total|total\s*amount|\btotal\b)[^\d\n]{0,20}([1-9]\d{3,})(?!\d)/gi;
  while ((m = labeledPlainRe.exec(text)) !== null) {
    const numOffset = m[0].lastIndexOf(m[1]);
    const start = m.index + numOffset;
    addCandidate(m[1], null, start, start + m[1].length, 15, false);
  }

  if (candidates.length === 0) {
    return { amount: null, sign: null };
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    // For paper receipts with multiple totals (e.g. subtotal + grand total), prefer the later total
    if (a.isTotalLabel && b.isTotalLabel) return b.start - a.start;
    // Otherwise prefer the earlier candidate in the text
    return a.start - b.start;
  });

  return { amount: candidates[0].amount, sign: candidates[0].sign };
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

function detectCategoryId(
  lower: string,
  type: TransactionType,
  categories: Category[],
  note?: string,
  learnedHints?: LearnedCategoryHint[],
): number | null {
  const scoped = categories.filter((c) => c.type === type);

  // 0. Ưu tiên cao nhất: học từ các giao dịch trước đây của người dùng
  if (learnedHints && learnedHints.length > 0) {
    const validHints = learnedHints.filter(
      (h) => h.type === type && scoped.some((c) => c.id === h.category_id),
    );
    const noteNorm = note?.trim().toLowerCase() ?? '';

    if (noteNorm) {
      const exact = validHints.find((h) => h.note.trim().toLowerCase() === noteNorm);
      if (exact) return exact.category_id;
    }

    let bestCategoryId: number | null = null;
    let bestScore = -1;
    for (const h of validHints) {
      const hintNote = h.note.trim().toLowerCase();
      if (hintNote.length < 3) continue;
      const matchesNote =
        Boolean(noteNorm) &&
        (noteNorm.includes(hintNote) || (noteNorm.length >= 3 && hintNote.includes(noteNorm)));
      const matchesLower = lower.includes(hintNote);
      if (matchesNote || matchesLower) {
        const score = h.count * 10 + hintNote.length;
        if (score > bestScore) {
          bestScore = score;
          bestCategoryId = h.category_id;
        }
      }
    }
    if (bestCategoryId != null) return bestCategoryId;
  }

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
  if (/^#?\d[\d\s-]{5,}$/.test(line)) return true; // mã đơn hàng / mã GD toàn số
  if (/^(mobifone|viettel|vinaphone|vietnamobile|itelecom|wintel|lte|4g|5g|wifi)$/i.test(line)) return true;
  if (line.length <= 18 && /(?:^|[^a-zA-ZÀ-ỹ])(5g|4g|3g|lte|wi-?fi)(?=$|[^a-zA-ZÀ-ỹ])/i.test(line)) return true; // status bar: "•ll 5G", "••• 4G 77"
  if (/^ăn uống\s*&\s*mua/i.test(line)) return true; // nhãn banner ưu đãi MoMo bị ngắt dòng
  if (/^[+\-−–—]?\s*[\d., ]+\s*(đ|₫|vnd|vnđ|xu)$/i.test(line)) return true;
  if (/người theo dõi$/i.test(line)) return true;
  if (/^\*?tiền từ túi thần tài/i.test(line)) return true;
  if (/^(số dư|so du|sd|số tiền|so tien|tài khoản thanh toán|tai khoan thanh toan|tài khoản\/thẻ|tai khoan\/the|mã giao dịch|ma giao dich|mã gd|ma gd|mã đơn hàng|ma don hang|thời gian|thoi gian|nguồn tiền|nguon tien|phí giao dịch|phi giao dich|tổng phí|tong phi|miễn phí|mien phi|thưởng xu|thuong xu|trạng thái|trang thai|danh mục|danh muc|dịch vụ|dich vu)\b/i.test(line)) return true;
  if (/^(giao dịch thành công|chuyển tiền thành công|chuyển khoản thành công|thanh toán thành công|nhận tiền thành công|nạp tiền thành công|chi tiết giao dịch|biên lai giao dịch|biến động số dư|quá trình giao dịch|quản lý giao dịch|thành công|thông báo|thông báo vcb|thông báo bidv|chia sẻ|chia sẻ biên lai|ảnh|momo|từ|tới|đến|người nhận|tên người nhận|người gửi|chuyển thêm|trò chuyện|quản lý chi tiêu|hoàn tất|về trang chủ|lưu ảnh|chụp màn hình|liên hệ cskh|chia tiền|quét mã|theo dõi|thu thập|xem ngay|chợ, siêu thị|ăn uống & mua sắm)$/i.test(line)) {
    return true;
  }
  if (/^\d{1,2}:\d{2}\s*[-–—]\s*\d{1,2}\/\d{1,2}/.test(line)) return true; // "15:30 - 30/11/2026 ..."
  if (IGNORE_PROMO_OR_WIDGET_LINE_RE.test(line)) return true;
  return false;
}

function cleanNoteText(s: string): string {
  return s
    .replace(/\s*\.?\s*vào\s*chat\s*để\s*phản\s*hồi\s*nhanh\s*nhé\.?/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 70);
}

function extractNote(rawText: string): string {
  const normalized = rawText.replace(/\r\n?/g, '\n');

  // 1. Nhãn Dịch vụ / tên cửa hàng trên Chi Tiết Giao Dịch MoMo (VD: "Dịch vụ\nBÁCH HÓA XANH" hoặc "Dịch vụ: BÁCH HÓA XANH")
  const serviceMatch = normalized.match(/(?:^|\n)\s*(?:dịch vụ|dich vu)\s*(?::\s*|\n\s*)([^\n]{2,70})/i);
  if (serviceMatch && serviceMatch[1]) {
    const cleaned = cleanNoteText(serviceMatch[1]);
    if (cleaned && !isBoilerplateLine(cleaned)) return cleaned;
  }

  // 2. Nhãn nội dung / lời nhắn cùng dòng (bỏ qua nếu chỉ là mã đơn hàng toàn số)
  const explicitSameLine = normalized.match(
    /(?:nội dung giao dịch|noi dung giao dich|nội dung chuyển tiền|noi dung chuyen tien|nội dung|noi dung|lời nhắn|loi nhan|ghi chú|ghi chu|\bnd\b)\s*[:.]\s*([^\n]{2,70})/i,
  );
  if (explicitSameLine && explicitSameLine[1]) {
    const cleaned = cleanNoteText(explicitSameLine[1]);
    if (cleaned && !isBoilerplateLine(cleaned)) return cleaned;
  }

  // 3. Nhãn lời nhắn / nội dung ở dòng trên, giá trị ở dòng kế tiếp (biên lai MoMo)
  const explicitNextLine = normalized.match(
    /(?:^|\n)\s*(?:lời nhắn|loi nhan|nội dung giao dịch|noi dung giao dich|nội dung|noi dung|ghi chú|ghi chu)\s*:?\s*\n\s*([^\n]{2,70})/i,
  );
  if (explicitNextLine && explicitNextLine[1]) {
    const cleaned = cleanNoteText(explicitNextLine[1]);
    if (cleaned && !isBoilerplateLine(cleaned)) return cleaned;
  }

  // 4. Thông báo MoMo: "Nhận tiền từ ..." / "Chuyển tiền đến ..." / "Thanh toán ..."
  const momoAction = normalized.match(
    /(?:nhận tiền từ|nhan tien tu|chuyển tiền (?:đến|tới|cho)|chuyen tien (?:den|toi|cho)|thanh toán (?:cho|tại)?|thanh toan (?:cho|tai)?)\s+([^\n.,]{2,60})/i,
  );
  if (momoAction && momoAction[0]) {
    const cleaned = cleanNoteText(momoAction[0]);
    if (cleaned && !isBoilerplateLine(cleaned)) return cleaned;
  }

  // 4b. Màn hình "Giao dịch thành công" MoMo: tên cửa hàng nằm ngay sau dòng "Mã giao dịch: #..." (VD: "7-ELEVEN")
  const afterMaGd = normalized.match(/(?:mã giao dịch|ma giao dich|mã gd|ma gd)[^\n]*\n\s*([^\n]{2,60})/i);
  if (afterMaGd && afterMaGd[1]) {
    const cleaned = cleanNoteText(afterMaGd[1]);
    if (cleaned && !isBoilerplateLine(cleaned)) return cleaned;
  }

  // 4. Kiểu biên lai MoMo: "Tới\nNguyễn Thị Huỳnh Giao" hoặc "Người nhận\n..."
  const toLine = normalized.match(/(?:^|\n)\s*(?:tới|đến|người nhận|tên người nhận|người gửi|từ)\s*:?\s*\n\s*([^\n]{2,60})/i);
  if (toLine && toLine[1]) {
    const cleaned = cleanNoteText(toLine[1]);
    if (cleaned && !isBoilerplateLine(cleaned)) return `Tới ${cleaned}`.slice(0, 70);
  }

  // 5. Fallback các nhãn tại/đến/từ cùng dòng có dấu ':'
  const placeMatch = normalized.match(/(?:tại|tai|đến|den|từ|tu)\s*[:.]\s*([^\n]{2,70})/i);
  if (placeMatch && placeMatch[1]) {
    const cleaned = cleanNoteText(placeMatch[1]);
    if (cleaned && !isBoilerplateLine(cleaned)) return cleaned;
  }

  // 6. Dòng có nghĩa đầu tiên (đã bỏ boilerplate & quảng cáo)
  const lines = normalized
    .split('\n')
    .map((l) => cleanNoteText(l))
    .filter((l) => l && !isBoilerplateLine(l));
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
  hints?: { appName?: string; walletName?: string; learnedHints?: LearnedCategoryHint[] },
): ParsedTx {
  const clean = rawText.trim();
  const lower = clean.toLowerCase();
  const { amount, sign } = extractAmountAndSign(clean);
  const { date, time } = extractDateAndTime(clean);

  const nonPromoLower = clean
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => !/^ăn uống\s*&\s*mua/i.test(l.trim()) && (TX_AMOUNT_LABEL_RE.test(l) || !IGNORE_PROMO_OR_WIDGET_LINE_RE.test(l)))
    .join('\n')
    .toLowerCase();

  let type: TransactionType = 'expense';
  if (sign === '+') {
    type = 'income';
  } else if (sign === '-') {
    type = 'expense';
  } else if (INCOME_KEYWORDS.some((k) => nonPromoLower.includes(k)) && !EXPENSE_KEYWORDS.some((k) => nonPromoLower.includes(k))) {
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

  const extractedNote = extractNote(clean);

  return {
    type,
    amount,
    wallet_id: walletId,
    category_id: detectCategoryId(nonPromoLower, type, categories, extractedNote, hints?.learnedHints),
    note: extractedNote,
    date,
    time,
  };
}

function safeDecode(s: string): string {
  // iOS Shortcuts URL-encodes spaces as %20 and leaves '+' literal (e.g. "+10,000 VND").
  // Never replace '+' with space when %20 is present or when '+' precedes a digit!
  const normalized = /%20/i.test(s) ? s : s.replace(/\+(?!\s*\d)/g, ' ');
  try {
    return decodeURIComponent(normalized);
  } catch {
    return normalized;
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
  learnedHints?: LearnedCategoryHint[],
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

  // 2. Ghi chú gọn đẹp
  const note = (ap.merchant || ap.name || 'Apple Pay').slice(0, 70);

  // 3. Đoán danh mục từ tên cửa hàng / điểm bán hàng (ưu tiên lịch sử đã học)
  const categoryId = detectCategoryId(merchantLower, 'expense', categories, note, learnedHints);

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
