from datetime import date
from werkzeug.security import generate_password_hash
from eapp import app, db
from eapp.models import (
    TaiKhoan, LoaiKhach, LoaiPhong, NhanVien, NguoiQuanTri,
    KhachHang, Phong, PhieuDatPhong, DatPhongChiTiet,
    PhieuThuePhong, ChiTietPhieuThue, KhachThueChiTiet,
    HoaDon, QuyDinhKhachSan
)


def seed_data():
    with app.app_context():
        # Tránh chạy trùng nếu đã có dữ liệu
        if TaiKhoan.query.first():
            print("Du lieu mau da ton tai trong database!")
            return

        # Mật khẩu chung cho tất cả tài khoản test là: 123456
        mat_khau_mac_dinh = generate_password_hash("123456")

        # 1. TÀI KHOẢN
        ds_tai_khoan = [
            TaiKhoan(maTaiKhoan="TK01", tenDangNhap="admin", matKhau=mat_khau_mac_dinh, email="admin@hotel.vn", vaiTro="QUAN_TRI"),
            TaiKhoan(maTaiKhoan="TK02", tenDangNhap="nhanvien1", matKhau=mat_khau_mac_dinh, email="nhanvien1@hotel.vn", vaiTro="NHAN_VIEN"),
            TaiKhoan(maTaiKhoan="TK03", tenDangNhap="khach1", matKhau=mat_khau_mac_dinh, email="an.nguyen@gmail.com", vaiTro="KHACH_HANG"),
            TaiKhoan(maTaiKhoan="TK04", tenDangNhap="khach2", matKhau=mat_khau_mac_dinh, email="john.smith@gmail.com", vaiTro="KHACH_HANG"),
        ]
        db.session.add_all(ds_tai_khoan)
        db.session.flush()

        # 2. LOẠI KHÁCH
        ds_loai_khach = [
            LoaiKhach(maLoaiKhach="LK01", tenLoaiKhach="Khách nội địa", heSo=1.00, tyLePhuThu=0.25),
            LoaiKhach(maLoaiKhach="LK02", tenLoaiKhach="Khách nước ngoài", heSo=1.50, tyLePhuThu=0.25),
            LoaiKhach(maLoaiKhach="LK03", tenLoaiKhach="Khách thân thiết (VIP)", heSo=0.90, tyLePhuThu=0.15),
        ]
        db.session.add_all(ds_loai_khach)
        db.session.flush()

        # 3. LOẠI PHÒNG
        ds_loai_phong = [
            LoaiPhong(maLoaiPhong="LP01", tenLoai="Standard (Tiêu chuẩn)", soLuong=4, donGia=500000, moTa="Phòng 1 giường đôi, đầy đủ tiện nghi cơ bản"),
            LoaiPhong(maLoaiPhong="LP02", tenLoai="Deluxe (Cao cấp)", soLuong=3, donGia=850000, moTa="Phòng rộng view thành phố, có ban công"),
            LoaiPhong(maLoaiPhong="LP03", tenLoai="Suite (Hạng sang)", soLuong=2, donGia=1500000, moTa="Phòng VIP phòng khách riêng, bồn tắm nằm"),
        ]
        db.session.add_all(ds_loai_phong)
        db.session.flush()

        # 4. NHÂN VIÊN & NGƯỜI QUẢN TRỊ
        ds_nhan_vien = [
            NhanVien(maNV="NV01", maTaiKhoan="TK01", tenNV="Trần Minh Quản Lý"),
            NhanVien(maNV="NV02", maTaiKhoan="TK02", tenNV="Lê Thị Thu Ngân"),
        ]
        db.session.add_all(ds_nhan_vien)
        db.session.flush()

        admin = NguoiQuanTri(maNV="NV01")
        db.session.add(admin)
        db.session.flush()

        # 5. QUY ĐỊNH KHÁCH SẠN
        quy_dinh = QuyDinhKhachSan(
            maQuyDinh="QD01",
            maNV="NV01",
            soNgayDatTruocToiDa=28,
            soKhachToiDa=3,
            tyLePhuThu=0.25
        )
        db.session.add(quy_dinh)

        # 6. KHÁCH HÀNG (bao gồm khách có tài khoản và khách vãng lai maTaiKhoan=None)
        ds_khach_hang = [
            KhachHang(
                maKhachHang="KH01", maTaiKhoan="TK03", hoTen="Nguyễn Văn An",
                cmnd="079203001234", soDienThoai="0901234567", email="an.nguyen@gmail.com",
                diaChi="Quận 1, TP.HCM", maLoaiKhach="LK01"
            ),
            KhachHang(
                maKhachHang="KH02", maTaiKhoan="TK04", hoTen="John Smith",
                cmnd="B12345678", soDienThoai="0912345678", email="john.smith@gmail.com",
                diaChi="New York, USA", maLoaiKhach="LK02"
            ),
            KhachHang(
                maKhachHang="KH03", maTaiKhoan=None, hoTen="Phạm Thị Bình",
                cmnd="075199005678", soDienThoai="0987654321", email="binh.pham@gmail.com",
                diaChi="Biên Hòa, Đồng Nai", maLoaiKhach="LK01"
            ),
        ]
        db.session.add_all(ds_khach_hang)
        db.session.flush()

        # 7. PHÒNG (9 phòng tương ứng tổng số lượng của 3 loại phòng)
        ds_phong = [
            Phong(maPhong="P101", tenPhong="Phòng 101", tinhTrang="Trống", ghiChu="Tầng 1", maLoaiPhong="LP01"),
            Phong(maPhong="P102", tenPhong="Phòng 102", tinhTrang="Đang thuê", ghiChu="Tầng 1", maLoaiPhong="LP01"),
            Phong(maPhong="P103", tenPhong="Phòng 103", tinhTrang="Trống", ghiChu="Tầng 1", maLoaiPhong="LP01"),
            Phong(maPhong="P104", tenPhong="Phòng 104", tinhTrang="Bảo trì", ghiChu="Sửa máy lạnh", maLoaiPhong="LP01"),
            Phong(maPhong="P201", tenPhong="Phòng 201", tinhTrang="Trống", ghiChu="Tầng 2 - View phố", maLoaiPhong="LP02"),
            Phong(maPhong="P202", tenPhong="Phòng 202", tinhTrang="Đang thuê", ghiChu="Tầng 2 - View phố", maLoaiPhong="LP02"),
            Phong(maPhong="P203", tenPhong="Phòng 203", tinhTrang="Trống", ghiChu="Tầng 2", maLoaiPhong="LP02"),
            Phong(maPhong="P301", tenPhong="Phòng VIP 301", tinhTrang="Trống", ghiChu="Tầng 3 - Penthouse", maLoaiPhong="LP03"),
            Phong(maPhong="P302", tenPhong="Phòng VIP 302", tinhTrang="Trống", ghiChu="Tầng 3", maLoaiPhong="LP03"),
        ]
        db.session.add_all(ds_phong)
        db.session.flush()

        # 8. DỮ LIỆU ĐẶT PHÒNG - THUÊ PHÒNG - HÓA ĐƠN MẪU
        # Phiếu đặt 1: Đã hoàn tất thanh toán (để test thống kê doanh thu)
        pdp1 = PhieuDatPhong(
            maPhieuDat="PDP01", maKhachHang="KH01",
            ngayDat=date(2026, 11, 10), ngayNhan=date(2026, 11, 12), ngayTra=date(2026, 11, 14),
            tongTien=1000000, trangThai=2  # 2: Đã hoàn tất
        )
        # Phiếu đặt 2: Khách đang thuê tại phòng P202
        pdp2 = PhieuDatPhong(
            maPhieuDat="PDP02", maKhachHang="KH02",
            ngayDat=date(2026, 11, 15), ngayNhan=date(2026, 11, 18), ngayTra=date(2026, 11, 21),
            tongTien=2550000, trangThai=1  # 1: Đã nhận phòng
        )
        db.session.add_all([pdp1, pdp2])
        db.session.flush()

        db.session.add_all([
            DatPhongChiTiet(maChiTietDat="CTD01", maPhieuDat="PDP01", maLoaiPhong="LP01", soLuong=1, donGia=500000),
            DatPhongChiTiet(maChiTietDat="CTD02", maPhieuDat="PDP02", maLoaiPhong="LP02", soLuong=1, donGia=850000),
        ])
        db.session.flush()

        # Phiếu thuê phòng
        ptp1 = PhieuThuePhong(
            maPhieuThue="PTP01", maPhieuDat="PDP01", maNV="NV02",
            ngayNhanPhong=date(2026, 11, 12), ngayTraPhong=date(2026, 11, 14),
            trangThai="Đã thanh toán"
        )
        ptp2 = PhieuThuePhong(
            maPhieuThue="PTP02", maPhieuDat="PDP02", maNV="NV02",
            ngayNhanPhong=date(2026, 11, 18), ngayTraPhong=date(2026, 11, 21),
            trangThai="Đang thuê"
        )
        db.session.add_all([ptp1, ptp2])
        db.session.flush()

        # Chi tiết phiếu thuê & Khách ở cùng phòng
        ctpt1 = ChiTietPhieuThue(maChiTietPhieuThue="CTPT01", maPhieuThue="PTP01", maPhong="P101")
        ctpt2 = ChiTietPhieuThue(maChiTietPhieuThue="CTPT02", maPhieuThue="PTP02", maPhong="P202")
        db.session.add_all([ctpt1, ctpt2])
        db.session.flush()

        db.session.add_all([
            KhachThueChiTiet(maChiTietPhieuThue="CTPT01", maKhachHang="KH01"),
            KhachThueChiTiet(maChiTietPhieuThue="CTPT02", maKhachHang="KH02"),
            KhachThueChiTiet(maChiTietPhieuThue="CTPT02", maKhachHang="KH03"),
        ])
        db.session.flush()

        # Hóa đơn cho phiếu thuê đã trả phòng (PTP01)
        hd1 = HoaDon(
            maHoaDon="HD01", maPhieuThue="PTP01", maNV="NV02",
            ngayThanhToan=date(2026, 11, 14),
            tienPhong=1000000, tienPhuThu=0, tongTien=1000000,
            trangThai="Đã thanh toán"
        )
        db.session.add(hd1)

        db.session.commit()
        print("Them du lieu mau thanh cong!")


if __name__ == "__main__":
    seed_data()