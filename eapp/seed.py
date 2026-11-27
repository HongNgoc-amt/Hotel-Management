from datetime import date, timedelta
from werkzeug.security import generate_password_hash
from eapp import app, db
from eapp.models import (
    TaiKhoan, LoaiKhach, LoaiPhong, NhanVien, NguoiQuanTri,
    KhachHang, Phong, PhieuDatPhong, DatPhongChiTiet,
    PhieuThuePhong, ChiTietPhieuThue, KhachThueChiTiet,
    HoaDon, QuyDinhKhachSan, DichVu, DatDichVu, SuDungDichVu
)


def seed_data():
    with app.app_context():
        db.drop_all()
        db.create_all()

        today = date.today()
        yesterday = today - timedelta(days=1)
        two_days_ago = today - timedelta(days=2)
        four_days_ago = today - timedelta(days=4)
        tomorrow = today + timedelta(days=1)
        in_two_days = today + timedelta(days=2)
        in_four_days = today + timedelta(days=4)

        # Mật khẩu chung cho tất cả tài khoản test: 123456
        mat_khau_mac_dinh = generate_password_hash("123456")

        # 1. TÀI KHOẢN
        ds_tai_khoan = [
            TaiKhoan(maTaiKhoan="TK01", tenDangNhap="admin", matKhau=mat_khau_mac_dinh, email="admin@hotel.vn", vaiTro="ADMIN"),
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
            LoaiPhong(
                maLoaiPhong="LP01",
                tenLoai="Standard",
                soLuong=4,
                donGia=500000,
                moTa="Phòng 1 giường đôi, đầy đủ tiện nghi cơ bản",
                hinhAnh="https://res.cloudinary.com/vlksypff/image/upload/v1795235858/p1_3.avif",
                danhSachAnh=[
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795235858/p1_4.avif",
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795235857/p1_1.avif",
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795235858/p1_2.avif"
                ],
                dienTich=25,
                loaiGiuong="1 giường đôi",
                sucChuaToiDa=2,
                thuocTinh={
                    "huongNhin": "Hướng sân vườn",
                    "tienIch": ["Miễn phí ăn sáng", "Wi-Fi tốc độ cao", "TV thông minh", "Điều hòa"]
                }
            ),
            LoaiPhong(
                maLoaiPhong="LP02",
                tenLoai="Deluxe",
                soLuong=3,
                donGia=850000,
                moTa="Phòng rộng view thành phố, có ban công",
                hinhAnh="https://res.cloudinary.com/vlksypff/image/upload/v1795235859/p2_1.avif",
                danhSachAnh=[
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795235859/p2_2.avif",
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795236388/p2_3.avif",
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795236526/p2_5.avif"
                ],
                dienTich=35,
                loaiGiuong="1 giường đôi lớn hoặc 2 giường đơn",
                sucChuaToiDa=3,
                thuocTinh={
                    "huongNhin": "View thành phố",
                    "tienIch": ["Ban công riêng", "Miễn phí ăn sáng", "Minibar", "Bàn làm việc"]
                }
            ),
            LoaiPhong(
                maLoaiPhong="LP03",
                tenLoai="Suite",
                soLuong=2,
                donGia=1500000,
                moTa="Phòng VIP phòng khách riêng, bồn tắm nằm",
                hinhAnh="https://res.cloudinary.com/vlksypff/image/upload/v1795235857/p4_1.avif",
                danhSachAnh=[
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795235859/p4_3.webp",
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795235859/p4_4.avif",
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795235858/p4_2.avif"
                ],
                dienTich=55,
                loaiGiuong="1 giường King cỡ lớn",
                sucChuaToiDa=4,
                thuocTinh={
                    "huongNhin": "View toàn cảnh thung lũng",
                    "tienIch": ["Phòng khách riêng", "Bồn tắm nằm", "Ban công rộng", "Miễn phí ăn sáng"]
                }
            ),
            LoaiPhong(
                maLoaiPhong="LP04",
                tenLoai="Suite Executive",
                soLuong=2,
                donGia=1800000,
                moTa="Phòng VIP hạng sang 2 giường King, phòng khách riêng",
                hinhAnh="https://res.cloudinary.com/vlksypff/image/upload/v1795235857/p3_4.avif",
                danhSachAnh=[
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795235859/p3_1avif.avif",
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795235860/p3_2.avif",
                    "https://res.cloudinary.com/vlksypff/image/upload/v1795235860/p3_3.avif"
                ],
                dienTich=60,
                loaiGiuong="2 giường King cỡ lớn",
                sucChuaToiDa=4,
                thuocTinh={
                    "huongNhin": "View toàn cảnh thung lũng",
                    "tienIch": ["Phòng khách riêng", "Bồn tắm nằm", "Ban công rộng", "Miễn phí ăn sáng"]
                }
            ),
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

        db.session.add(NguoiQuanTri(maNV="NV01"))
        db.session.flush()

        # 5. QUY ĐỊNH KHÁCH SẠN
        db.session.add(QuyDinhKhachSan(
            maQuyDinh="QD01",
            maNV="NV01",
            soNgayDatTruocToiDa=28,
            soKhachToiDa=4,
            tyLePhuThu=0.25
        ))

        # 6. KHÁCH HÀNG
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
            KhachHang(
                maKhachHang="KH04", maTaiKhoan=None, hoTen="Lê Hoàng Nam",
                cmnd="079195008899", soDienThoai="0938112233", email="nam.le@gmail.com",
                diaChi="Thủ Đức, TP.HCM", maLoaiKhach="LK03"
            ),
            KhachHang(
                maKhachHang="KH05", maTaiKhoan=None, hoTen="Trần Thu Thảo",
                cmnd=None, soDienThoai="0977445566", email="thao.tran@gmail.com",
                diaChi="Đà Lạt, Lâm Đồng", maLoaiKhach="LK01"
            ),
        ]
        db.session.add_all(ds_khach_hang)
        db.session.flush()

        # 7. PHÒNG
        ds_phong = [
            Phong(maPhong="P101", tenPhong="Phòng 101", tinhTrang="Phòng đặt", ghiChu=f"Tầng 1 [DAT:PD000003:{today.isoformat()}:{in_two_days.isoformat()}]", maLoaiPhong="LP01"),
            Phong(maPhong="P102", tenPhong="Phòng 102", tinhTrang="Trống", ghiChu="Tầng 1", maLoaiPhong="LP01"),
            Phong(maPhong="P103", tenPhong="Phòng 103", tinhTrang="Phòng bẩn", ghiChu="Tầng 1 - Chờ dọn phòng", maLoaiPhong="LP01"),
            Phong(maPhong="P104", tenPhong="Phòng 104", tinhTrang="Phòng sửa", ghiChu="Tầng 1 - Bảo trì máy lạnh", maLoaiPhong="LP01"),
            Phong(maPhong="P201", tenPhong="Phòng 201", tinhTrang="Trống", ghiChu="Tầng 2 - View phố", maLoaiPhong="LP02"),
            Phong(maPhong="P202", tenPhong="Phòng 202", tinhTrang="Có khách", ghiChu="Tầng 2 - View phố", maLoaiPhong="LP02"),
            Phong(maPhong="P203", tenPhong="Phòng 203", tinhTrang="Trống", ghiChu="Tầng 2", maLoaiPhong="LP02"),
            Phong(maPhong="P301", tenPhong="Phòng VIP 301", tinhTrang="Trống", ghiChu=f"Tầng 3 - Penthouse [DAT:PD000004:{tomorrow.isoformat()}:{in_four_days.isoformat()}]", maLoaiPhong="LP03"),
            Phong(maPhong="P302", tenPhong="Phòng VIP 302", tinhTrang="Trống", ghiChu="Tầng 3", maLoaiPhong="LP03"),
            Phong(maPhong="P401", tenPhong="Phòng VIP 401", tinhTrang="Trống", ghiChu="Tầng 4", maLoaiPhong="LP04"),
            Phong(maPhong="P402", tenPhong="Phòng VIP 402", tinhTrang="Trống", ghiChu="Tầng 4", maLoaiPhong="LP04"),
        ]
        db.session.add_all(ds_phong)
        db.session.flush()

        # 8. DỊCH VỤ
        ds_dich_vu = [
            DichVu(
                maDichVu="DV01", tenDichVu="Rượu sâm panh", danhMuc="Đồ ăn và Thức uống",
                donGia=1850000, donViTinh="lần",
                moTa="Nuông chiều bản thân bằng một chai rượu sâm panh ướp lạnh trong phòng khi đến nơi hoặc khi yêu cầu.",
                hinhAnh="https://images.unsplash.com/photo-1594372365401-3b5ff14eaaed?auto=format&fit=crop&w=900&q=80",
                trangThai=True
            ),
            DichVu(
                maDichVu="DV02", tenDichVu="Giỏ trái cây tươi Đà Lạt", danhMuc="Đồ ăn và Thức uống",
                donGia=350000, donViTinh="lần",
                moTa="Tuyển chọn dâu tây, hồng giòn và trái cây đặc sản Đà Lạt theo mùa chuẩn bị sẵn tại phòng.",
                hinhAnh="https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=800&q=80",
                trangThai=True
            ),
            DichVu(
                maDichVu="DV03", tenDichVu="Rượu vang đỏ", danhMuc="Đồ ăn và Thức uống",
                donGia=950000, donViTinh="lần",
                moTa="Chai rượu vang đỏ cao cấp kèm ly pha lê phục vụ buổi tối lãng mạn.",
                hinhAnh="https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?auto=format&fit=crop&w=800&q=80",
                trangThai=True
            ),
            DichVu(
                maDichVu="DV04", tenDichVu="Rượu vang trắng", danhMuc="Đồ ăn và Thức uống",
                donGia=890000, donViTinh="lần",
                moTa="Vang trắng ướp lạnh hương trái cây thanh mát, lý tưởng cho bữa tối nhẹ.",
                hinhAnh="https://images.unsplash.com/photo-1558001373-7b93ee48ffa0?auto=format&fit=crop&w=800&q=80",
                trangThai=True
            ),
            DichVu(
                maDichVu="DV05", tenDichVu="Trang trí phòng kỷ niệm", danhMuc="Tuỳ chọn về Phòng",
                donGia=1200000, donViTinh="lần",
                moTa="Trang trí hoa tươi, nến thơm và thiệp chúc mừng cho dịp sinh nhật hoặc kỷ niệm.",
                hinhAnh="https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80",
                trangThai=True
            ),
            DichVu(
                maDichVu="DV06", tenDichVu="Giường phụ (Extra Bed)", danhMuc="Tuỳ chọn về Phòng",
                donGia=600000, donViTinh="đêm",
                moTa="Bổ sung giường phụ êm ái chuẩn 5 sao kèm bộ chăn ga cao cấp trong phòng.",
                hinhAnh="https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=800&q=80",
                trangThai=True
            ),
        ]
        db.session.add_all(ds_dich_vu)
        db.session.flush()

        # 9. PHIẾU ĐẶT PHÒNG (Mã PD000001..PD000005 đồng bộ toàn hệ thống)
        pdp1 = PhieuDatPhong(
            maPhieuDat="PD000001", maKhachHang="KH01",
            ngayDat=four_days_ago - timedelta(days=2), ngayNhan=four_days_ago, ngayTra=two_days_ago,
            nguon="Đặt trực tiếp", loaiHinh="Tự động", datTruoc=500000,
            chietKhau=0, chietKhauLoai="VND", ghiChu="Khách quen công tác",
            tongTien=1000000, trangThai=2
        )
        pdp2 = PhieuDatPhong(
            maPhieuDat="PD000002", maKhachHang="KH02",
            ngayDat=two_days_ago - timedelta(days=1), ngayNhan=two_days_ago, ngayTra=tomorrow,
            nguon="Booking.com", loaiHinh="Tự động", datTruoc=1000000,
            chietKhau=0, chietKhauLoai="VND", ghiChu="Khách yêu cầu phòng tầng cao",
            tongTien=2550000, trangThai=2
        )
        pdp3 = PhieuDatPhong(
            maPhieuDat="PD000003", maKhachHang="KH03",
            ngayDat=yesterday, ngayNhan=today, ngayTra=in_two_days,
            nguon="Đặt trực tiếp", loaiHinh="Tự động", datTruoc=500000,
            chietKhau=0, chietKhauLoai="VND", ghiChu="Check-in hôm nay khoảng 14h",
            tongTien=1000000, trangThai=1
        )
        pdp4 = PhieuDatPhong(
            maPhieuDat="PD000004", maKhachHang="KH04",
            ngayDat=yesterday, ngayNhan=tomorrow, ngayTra=in_four_days,
            nguon="Khách quen", loaiHinh="Tự động", datTruoc=1500000,
            chietKhau=10, chietKhauLoai="%", ghiChu="Đặt hộ gia đình anh Minh",
            tongTien=4050000, trangThai=1
        )
        pdp5 = PhieuDatPhong(
            maPhieuDat="PD000005", maKhachHang="KH05",
            ngayDat=today, ngayNhan=today, ngayTra=in_two_days,
            nguon="Website / Online", loaiHinh="Theo loại phòng", datTruoc=850000,
            chietKhau=0, chietKhauLoai="VND", ghiChu="Đặt online chờ lễ tân phân phòng",
            tongTien=1700000, trangThai=1
        )
        db.session.add_all([pdp1, pdp2, pdp3, pdp4, pdp5])
        db.session.flush()

        # 10. ĐẶT PHÒNG CHI TIẾT
        ds_ctd = [
            DatPhongChiTiet(
                maChiTietDat="CTD01", maPhieuDat="PD000001", maLoaiPhong="LP01", maPhong="P102",
                soLuong=1, donGia=500000, nguoiLon=1, treEm=0,
                ngayDen=four_days_ago, ngayDi=two_days_ago, tenKhachPhong=None
            ),
            DatPhongChiTiet(
                maChiTietDat="CTD02", maPhieuDat="PD000002", maLoaiPhong="LP02", maPhong="P202",
                soLuong=1, donGia=850000, nguoiLon=2, treEm=0,
                ngayDen=two_days_ago, ngayDi=tomorrow, tenKhachPhong=None
            ),
            DatPhongChiTiet(
                maChiTietDat="CTD03", maPhieuDat="PD000003", maLoaiPhong="LP01", maPhong="P101",
                soLuong=1, donGia=500000, nguoiLon=2, treEm=1,
                ngayDen=today, ngayDi=in_two_days, tenKhachPhong=None
            ),
            DatPhongChiTiet(
                maChiTietDat="CTD04", maPhieuDat="PD000004", maLoaiPhong="LP03", maPhong="P301",
                soLuong=1, donGia=1500000, nguoiLon=2, treEm=2,
                ngayDen=tomorrow, ngayDi=in_four_days, tenKhachPhong="Nguyễn Quang Minh"
            ),
            DatPhongChiTiet(
                maChiTietDat="CTD05", maPhieuDat="PD000005", maLoaiPhong="LP02", maPhong=None,
                soLuong=1, donGia=850000, nguoiLon=2, treEm=0,
                ngayDen=today, ngayDi=in_two_days, tenKhachPhong=None
            ),
        ]
        db.session.add_all(ds_ctd)
        db.session.flush()

        # 11. DỊCH VỤ ĐẶT KÈM
        db.session.add_all([
            DatDichVu(maDatDichVu="DDV01", maChiTietDat="CTD01", maDichVu="DV02", soLuong=1, donGia=350000, thanhTien=350000),
            DatDichVu(maDatDichVu="DDV02", maChiTietDat="CTD02", maDichVu="DV05", soLuong=1, donGia=1200000, thanhTien=1200000),
        ])
        db.session.flush()

        # 12. PHIẾU THUÊ PHÒNG
        ptp1 = PhieuThuePhong(
            maPhieuThue="PT01", maPhieuDat="PD000001", maNV="NV02",
            ngayNhanPhong=four_days_ago, ngayTraPhong=two_days_ago,
            trangThai="Đã trả"
        )
        ptp2 = PhieuThuePhong(
            maPhieuThue="PT02", maPhieuDat="PD000002", maNV="NV02",
            ngayNhanPhong=two_days_ago, ngayTraPhong=tomorrow,
            trangThai="Đang thuê"
        )
        db.session.add_all([ptp1, ptp2])
        db.session.flush()

        # 13. CHI TIẾT PHIẾU THUÊ, KHÁCH Ở THỰC TẾ & SỬ DỤNG DỊCH VỤ
        ctpt1 = ChiTietPhieuThue(maChiTietPhieuThue="CTPT01", maPhieuThue="PT01", maPhong="P102")
        ctpt2 = ChiTietPhieuThue(maChiTietPhieuThue="CTPT02", maPhieuThue="PT02", maPhong="P202")
        db.session.add_all([ctpt1, ctpt2])
        db.session.flush()

        db.session.add_all([
            KhachThueChiTiet(maChiTietPhieuThue="CTPT01", maKhachHang="KH01"),
            KhachThueChiTiet(maChiTietPhieuThue="CTPT02", maKhachHang="KH02"),
            KhachThueChiTiet(maChiTietPhieuThue="CTPT02", maKhachHang="KH03"),
        ])

        db.session.add_all([
            SuDungDichVu(maSuDungDV="SDDV01", maChiTietPhieuThue="CTPT01", maDichVu="DV02", soLuong=1, donGia=350000, thanhTien=350000),
            SuDungDichVu(maSuDungDV="SDDV02", maChiTietPhieuThue="CTPT02", maDichVu="DV03", soLuong=1, donGia=950000, thanhTien=950000),
        ])
        db.session.flush()

        # 14. HÓA ĐƠN CHO PHIẾU ĐÃ TRẢ (PT01)
        db.session.add(HoaDon(
            maHoaDon="HD01", maPhieuThue="PT01", maNV="NV02",
            ngayThanhToan=two_days_ago,
            tienPhong=1000000, tienDichVu=350000, tienPhuThu=0, tongTien=1350000,
            trangThai="Đã thanh toán"
        ))

        db.session.commit()
        print("Da tao lai 18 bang va sinh du lieu mau thanh cong!")


if __name__ == "__main__":
    seed_data()