# Sổ Chi Tiêu – Hướng dẫn cài lên iPhone (làm trên Windows)

App: quản lý nhiều ví/tài khoản, ghi chi tiêu / thu nhập / chuyển tiền, biểu đồ theo tháng, lưu offline (SQLite), sao lưu JSON lên Google Drive.

> Trong PowerShell trên máy này, dùng `npx.cmd` / `npm.cmd` (không dùng `npx`/`npm`) vì PowerShell chặn script `.ps1`.

## Bước 1 – Tạo khung dự án Expo
```powershell
cd C:\Users\HP\.gemini\antigravity\scratch
npx.cmd create-expo-app@latest so-chi-tieu --template blank-typescript
cd so-chi-tieu
```

## Bước 2 – Cài thư viện
```powershell
npx.cmd expo install expo-sqlite expo-file-system expo-sharing expo-document-picker react-native-svg react-native-safe-area-context react-native-screens @react-navigation/native @react-navigation/bottom-tabs @expo/vector-icons
```

## Bước 3 – Đưa mã nguồn vào dự án
```powershell
$src = "C:\Users\HP\.gemini\antigravity\scratch\chi-tieu-ios"
$dst = "C:\Users\HP\.gemini\antigravity\scratch\so-chi-tieu"
Copy-Item "$src\App.tsx" "$dst\App.tsx" -Force
Copy-Item "$src\eas.json" "$dst\eas.json" -Force
Copy-Item "$src\src" "$dst\src" -Recurse -Force
```
Sau đó mở `so-chi-tieu\app.json`, đối chiếu với `app.config.sample.json`:
- `name`: `Sổ Chi Tiêu`, `slug`: `so-chi-tieu`
- `ios.bundleIdentifier`: `com.sochitieu.app`
- thêm `"expo-sqlite"` vào `plugins`

## Bước 4 – Chạy thử trên iPhone (Expo Go, miễn phí)
1. Cài **Expo Go** từ App Store.
2. Trên Windows: `npx.cmd expo start` (cùng Wi‑Fi với iPhone). Khác mạng: `npx.cmd expo start --tunnel`.
3. Mở Camera iPhone, quét mã QR → app chạy ngay.

## Bước 5 – Build bản cài thật (.ipa) không cần Mac (EAS Build)
```powershell
npx.cmd eas-cli login
npx.cmd eas-cli build:configure
npx.cmd eas-cli build --platform ios --profile preview
```
- Cần tài khoản Expo (miễn phí) và **Apple Developer (99 USD/năm)** để ký app, cài qua link nội bộ hoặc TestFlight/App Store.
- Không có tài khoản Apple Developer: dùng Expo Go ở Bước 4.

## Bước 6 – Sao lưu / khôi phục bằng Google Drive
- **Sao lưu**: tab **Cài đặt → Xuất file sao lưu** → trong bảng chia sẻ iOS chọn **Drive** (hoặc **Lưu vào Tệp**).
- **Khôi phục**: tab **Cài đặt → Khôi phục từ file** → chọn file `.json` từ Google Drive / iCloud Drive / Tệp.
- Dữ liệu khôi phục sẽ **thay thế** dữ liệu hiện tại.
