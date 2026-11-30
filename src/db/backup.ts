import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { getAllForBackup, restoreFromPayload, setLastBackupTime } from './database';
import { validateBackupPayload } from '../utils/backupValidation';

const pad = (n: number) => String(n).padStart(2, '0');

export async function exportBackupToShareSheet(): Promise<void> {
  const payload = await getAllForBackup();
  const d = new Date();
  const name = `so-chi-tieu-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(payload, null, 2));
  if (!(await Sharing.isAvailableAsync())) throw new Error('Thiết bị không hỗ trợ chia sẻ file.');
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Sao lưu Sổ Chi Tiêu lên Google Drive / Tệp',
    UTI: 'public.json',
  });
  await setLastBackupTime(new Date().toISOString());
}

/** Trả về true nếu đã khôi phục, false nếu người dùng hủy. */
export async function importBackupFromPicker(): Promise<boolean> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'public.json', '*/*'],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets || res.assets.length === 0) return false;
  const file = new File(res.assets[0].uri);
  const text = await file.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('File sao lưu không hợp lệ: không đọc được JSON');
  }
  const payload = validateBackupPayload(data);
  await restoreFromPayload(payload);
  return true;
}
