import { File, Paths } from 'expo-file-system';

export const PENDING_QUEUE_FILENAME = 'pending-tx.txt';

export interface PendingTxEntry {
  appName?: string;
  text: string;
  fingerprint: string;
}

const PREFIX_RE = /^(momo|vcb|bidv|applepay|auto)\s*\|\s*(.*)$/i;
const SEP_RE = /^={3,}\s*(momo|vcb|bidv|applepay|auto)?\s*={3,}$/i;
const CONTINUATION_RE = /^(số tiền gd|so tien gd|số dư cuối|so du cuoi|nội dung giao dịch|noi dung giao dich|ref\b|số dư\b|so du\b|vào chat|vao chat)/i;

export function normalizeTxFingerprint(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse nội dung file pending-tx.txt do iOS Shortcuts "Nối vào tệp văn bản" ghi vào.
 * Hỗ trợ:
 *  - Tiền tố theo nguồn: `vcb|<nội dung>`, `momo|<nội dung>`, `bidv|<nội dung>` (kể cả thông báo nhiều dòng như BIDV)
 *  - Dấu phân cách `===vcb===` / `===`
 *  - Nội dung thô không có tiền tố
 */
export function parsePendingQueueText(raw: string): PendingTxEntry[] {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const records: { appName?: string; lines: string[] }[] = [];
  let current: { appName?: string; lines: string[] } | null = null;

  const pushCurrent = () => {
    if (!current) return;
    const text = current.lines.join('\n').trim();
    if (text) records.push({ appName: current.appName, lines: [text] });
    current = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      // Dòng trống tách 2 thông báo khi không có tiền tố
      if (current && !current.appName) pushCurrent();
      continue;
    }

    const sepMatch = line.match(SEP_RE);
    if (sepMatch) {
      pushCurrent();
      current = { appName: sepMatch[1]?.toLowerCase(), lines: [] };
      continue;
    }

    const prefixMatch = line.match(PREFIX_RE);
    if (prefixMatch) {
      pushCurrent();
      const appName = prefixMatch[1].toLowerCase();
      const rest = prefixMatch[2].trim();
      current = { appName, lines: rest ? [rest] : [] };
      continue;
    }

    if (!current) {
      current = { lines: [line] };
      continue;
    }

    // Nếu record hiện tại có appName (vd `bidv|...`) hoặc dòng tiếp theo là dòng phụ của BIDV/VCB/MoMo
    if (current.appName || CONTINUATION_RE.test(line)) {
      current.lines.push(line);
    } else {
      // Không có tiền tố & không phải dòng phụ -> coi là thông báo mới
      pushCurrent();
      current = { lines: [line] };
    }
  }
  pushCurrent();

  const seen = new Set<string>();
  const out: PendingTxEntry[] = [];
  for (const r of records) {
    const text = r.lines[0];
    const fp = normalizeTxFingerprint(text);
    if (!fp || seen.has(fp)) continue;
    seen.add(fp);
    out.push({ appName: r.appName, text, fingerprint: fp });
  }
  return out;
}

export async function readPendingQueueFile(): Promise<PendingTxEntry[]> {
  try {
    const file = new File(Paths.document, PENDING_QUEUE_FILENAME);
    if (!file.exists) return [];
    const content = await file.text();
    if (!content.trim()) {
      try { file.delete(); } catch {}
      return [];
    }
    return parsePendingQueueText(content);
  } catch {
    return [];
  }
}

export async function writePendingQueueFile(entries: PendingTxEntry[]): Promise<void> {
  try {
    const file = new File(Paths.document, PENDING_QUEUE_FILENAME);
    if (entries.length === 0) {
      if (file.exists) file.delete();
      return;
    }
    const serialized = entries
      .map((e) => `${e.appName || 'auto'}|${e.text}`)
      .join('\n');
    if (file.exists) file.delete();
    file.create();
    await file.write(serialized);
  } catch {
    // Bỏ qua lỗi I/O để không làm gián đoạn trải nghiệm
  }
}
