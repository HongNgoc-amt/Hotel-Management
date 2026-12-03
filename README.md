# Hệ Thống Quản Lý Khách Sạn (Hotel Management System)

Ứng dụng web tin học hóa toàn diện quy trình vận hành khách sạn từ khâu đặt phòng trực tuyến, tiếp đón nhận phòng tại quầy, quản lý dịch vụ phát sinh cho đến thanh toán và thống kê doanh thu. Hệ thống giúp giảm thiểu sai sót trong quá trình xếp phòng, cung cấp công cụ theo dõi tình trạng phòng theo thời gian thực và hỗ trợ ban quản trị đưa ra quyết định kinh doanh chính xác.

---

## Tính năng hệ thống

### 1. Phân hệ Khách hàng (Đặt phòng trực tuyến)
* **Tìm kiếm & Kiểm tra quỹ phòng:** Chọn ngày nhận/trả phòng trên lịch trực quan, nhập số lượng phòng, người lớn và trẻ em để hệ thống lọc các hạng phòng khả dụng kèm diện tích, sức chứa và đơn giá.
* **Tùy chọn tiện ích bổ sung:** Thêm các dịch vụ đi kèm (đồ ăn, thức uống, tiện ích phòng) với bảng tóm tắt tự động tính tiền phòng, dịch vụ và thuế VAT.
* **Xác nhận đặt phòng & Giữ phòng:** Tích hợp đồng hồ đếm ngược thời gian giữ phòng (15 phút), kiểm tra hợp lệ thông tin liên hệ và tự động áp dụng quy định đặt phòng (ngày nhận không nhỏ hơn ngày hiện tại, không vượt quá số ngày đặt trước tối đa).

### 2. Phân hệ Nhân viên Lễ tân
* **Sơ đồ phòng & Lịch lưu trú (Timeline):**
  * Xem trạng thái phòng theo từng tầng theo thời gian thực (`Phòng trống`, `Có khách`, `Phòng bẩn`, `Phòng sửa`, `Phòng đặt`) kèm bộ lọc nhanh.
  * Theo dõi lịch đặt và lưu trú của từng phòng theo trục thời gian 15, 21 hoặc 30 ngày.
* **Quản lý đặt phòng:** Tra cứu, lọc phiếu đặt phòng theo khoảng ngày, trạng thái hoặc tên khách hàng; hỗ trợ thêm mới phiếu đặt trực tiếp tại quầy/qua điện thoại cho khách vãng lai.
* **Nhận khách & Lập phiếu thuê phòng (Check-in):** Hỗ trợ lập phiếu thuê nhiều phòng cùng lúc (theo phiếu đặt trước hoặc khách vãng lai), ghi nhận danh sách khách lưu trú thực tế tại từng phòng và tự động gỡ thẻ đặt trước.
* **Thanh toán trả phòng (Check-out) & Xuất chứng từ:** Tự động tổng hợp tiền phòng, dịch vụ phát sinh trong quá trình lưu trú, phụ thu vượt số khách, hệ số đơn giá khách nước ngoài và hỗ trợ xuất/in các biểu mẫu (Phiếu đặt phòng, Phiếu thuê phòng, Hóa đơn thanh toán).

### 3. Phân hệ Quản trị hệ thống
* **Thống kê & Lập báo cáo:**
  * Báo cáo doanh thu theo từng hạng phòng (số lượt thuê, doanh thu, tỷ trọng đóng góp).
  * Báo cáo mật độ / công suất sử dụng phòng (số ngày thuê thực tế, tỷ lệ lấp đầy).
  * Báo cáo doanh thu và tần suất sử dụng từng dịch vụ.
  * Lọc dữ liệu theo tháng hoặc quý, hiển thị biểu đồ trực quan, lưu kết quả báo cáo vào cơ sở dữ liệu và xuất/in biểu mẫu.
* **Quản lý danh mục:** Tìm kiếm, lọc, thêm, sửa, xóa phòng vật lý (tự động đồng bộ số lượng phòng theo từng hạng), quản lý hạng phòng và danh mục dịch vụ tiện ích.
* **Cấu hình quy định vận hành:** Cập nhật số lượng khách tối đa mỗi phòng, tỷ lệ phụ thu vượt chuẩn, số ngày đặt trước tối đa và hệ số đơn giá theo phân loại khách hàng.

---

## Kiến trúc & Cơ sở dữ liệu

* **Kiến trúc:** Phân tầng (`UI` – `Controller` – `Service` – `DAO` – `Model`).
* **Cơ sở dữ liệu quan hệ:** Gồm **18 bảng thực thể** ánh xạ qua ORM SQLAlchemy, chia làm 4 nhóm nghiệp vụ:
  * **Người dùng & Phân quyền:** `TaiKhoan`, `NhanVien`, `NguoiQuanTri`, `KhachHang`, `LoaiKhach`.
  * **Tài nguyên lưu trú & Dịch vụ:** `LoaiPhong`, `Phong`, `DichVu`.
  * **Đặt – Thuê – Thanh toán:** `PhieuDatPhong`, `DatPhongChiTiet`, `DatDichVu`, `PhieuThuePhong`, `ChiTietPhieuThue`, `KhachThueChiTiet`, `SuDungDichVu`, `HoaDon`.
  * **Báo cáo & Cấu hình:** `BaoCao`, `QuyDinhKhachSan`.

---

## Công nghệ sử dụng

* **Backend:** Python, Flask, Flask-Login, SQLAlchemy
* **Cơ sở dữ liệu:** Hệ quản trị CSDL quan hệ (MySQL / SQLite)
* **Frontend:** HTML5, CSS3, JavaScript

---

## Hướng dẫn cài đặt và chạy dự án

1. **Clone mã nguồn về máy:**
   ```bash
   git clone <link-repository-cua-ban>
   cd <ten-thu-muc-du-an>
## Tạo môi trường ảo và cài đặt thư viện
python -m venv venv
* **Kích hoạt trên Windows:**
venv\Scripts\activate
* **Kích hoạt trên macOS/Linux:**
source venv/bin/activate

pip install -r requirements.txt

## Khởi tạo cơ sở dữ liệu và dữ liệu mẫu
python seed.py

## Khởi chạy ứng dụng
python eapp.index