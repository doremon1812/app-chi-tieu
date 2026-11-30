# Hướng dẫn build & cài Sổ Chi Tiêu lên iPhone MIỄN PHÍ (Windows, không cần Mac)

## Bước 1 — Đẩy dự án lên GitHub để tự build file `.ipa`
1. Tạo 1 repository mới trên [GitHub](https://github.com/new) (đặt tên `app-chi-tieu`, chọn **Public** hoặc **Private** đều được — nên chọn **Public** để GitHub Actions macOS miễn phí không giới hạn phút).
2. Mở PowerShell trên Windows và chạy lần lượt (thay `<TEN_GITHUB>` bằng username GitHub của bạn):
   ```powershell
   cd C:\Users\HP\Desktop\Code\app-chi-tieu
   git init
   git branch -M main
   git add .
   git commit -m "Initial app-chi-tieu"
   git remote add origin https://github.com/<TEN_GITHUB>/app-chi-tieu.git
   git push -u origin main
   ```
3. Mở repo trên GitHub → vào tab **Actions** → chọn workflow **Build iOS IPA (Unsigned for Sideloadly / AltStore)** đang chạy.
4. Chờ khoảng 10–15 phút cho đến khi hiện dấu tick xanh ✅ → kéo xuống mục **Artifacts** → bấm tải **`SoChiTieu-iOS-IPA`** rồi giải nén để lấy file **`SoChiTieu.ipa`**.

## Bước 2 — Cài `SoChiTieu.ipa` lên iPhone bằng Sideloadly (Windows)
1. Tải & cài trên Windows:
   - **iTunes** bản cài trực tiếp từ web Apple *(không dùng bản Microsoft Store)*
   - **iCloud for Windows** bản trực tiếp từ web Apple
   - **Sideloadly** từ https://sideloadly.io
2. Cắm iPhone vào máy tính bằng dây cáp → chọn **Tin cậy máy tính này (Trust)** trên iPhone.
3. Mở **Sideloadly**:
   - Kéo file **`SoChiTieu.ipa`** thả vào ô IPA.
   - Nhập **Apple ID** thường (miễn phí) của bạn.
   - Bấm **Start** (nhập mật khẩu Apple ID + mã 2FA nếu được hỏi) → chờ báo **Done**.

## Bước 3 — Tin cậy chứng chỉ trên iPhone (làm 1 lần)
1. Trên iPhone, vào **Cài đặt → Cài đặt chung → Quản lý VPN & Thiết bị** → chạm vào Apple ID của bạn → bấm **Tin cậy (Trust)**.
2. Nếu iOS yêu cầu bật Chế độ nhà phát triển: **Cài đặt → Quyền riêng tư & Bảo mật → Chế độ nhà phát triển (Developer Mode)** → Bật và khởi động lại máy.
3. Mở app **Sổ Chi Tiêu** ngay trên màn hình chính iPhone!

## Bước 4 — Cập nhật Phím tắt "Gõ 2 lần mặt lưng" cho app thật
- Sau khi cài app thật, mở app **Phím tắt (Shortcuts)** → sửa bước **Mở URL** từ `exp://...` thành:
  ```
  sochitieu://auto?text=[Văn bản URL đã mã hóa]&save=1
  ```
- Từ giờ dùng hoàn toàn offline, không cần mở máy tính hay Expo Go nữa!

## Lưu ý gia hạn 7 ngày (giới hạn Apple ID miễn phí)
- Mỗi 7 ngày, chỉ cần mở Sideloadly trên Windows (bật sẵn chế độ **Wi-Fi Refresh** trong Sideloadly) để nó tự gia hạn lại chứng chỉ — toàn bộ dữ liệu thu chi trong app vẫn được giữ nguyên.
