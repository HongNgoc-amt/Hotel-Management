from flask_login import UserMixin
from eapp import db, app


# ==============================
# 1. TÀI KHOẢN
# ==============================
class TaiKhoan(db.Model, UserMixin):
    __tablename__ = "TaiKhoan"

    maTaiKhoan = db.Column(db.String(20), primary_key=True)
    tenDangNhap = db.Column(db.String(100), unique=True, nullable=False)
    matKhau = db.Column(db.String(255))
    email = db.Column(db.String(100), unique=True, nullable=True)
    vaiTro = db.Column(db.String(50))

    nhan_vien = db.relationship("NhanVien", back_populates="tai_khoan", uselist=False)
    khach_hang = db.relationship("KhachHang", back_populates="tai_khoan", uselist=False)

    def get_id(self):
        return self.maTaiKhoan


# ==============================
# 2. LOẠI KHÁCH
# ==============================
class LoaiKhach(db.Model):
    __tablename__ = "LoaiKhach"

    maLoaiKhach = db.Column(db.String(20), primary_key=True)
    tenLoaiKhach = db.Column(db.String(100))
    heSo = db.Column(db.Numeric(10, 2))
    tyLePhuThu = db.Column(db.Numeric(10, 2))

    ds_khach_hang = db.relationship("KhachHang", back_populates="loai_khach")


# ==============================
# 3. LOẠI PHÒNG
# ==============================
class LoaiPhong(db.Model):
    __tablename__ = "LoaiPhong"

    maLoaiPhong = db.Column(db.String(20), primary_key=True)
    tenLoai = db.Column(db.String(100))
    soLuong = db.Column(db.Integer)
    donGia = db.Column(db.Numeric(15, 2))
    moTa = db.Column(db.Text)
    hinhAnh = db.Column(db.String(500))
    danhSachAnh = db.Column(db.JSON, default=list)
    dienTich = db.Column(db.Integer, default=25)
    loaiGiuong = db.Column(db.String(100), default="1 giường đôi")
    sucChuaToiDa = db.Column(db.Integer, default=2)
    thuocTinh = db.Column(db.JSON, default=dict)

    ds_phong = db.relationship("Phong", back_populates="loai_phong")
    ds_dat_phong_chi_tiet = db.relationship("DatPhongChiTiet", back_populates="loai_phong")


# ==============================
# 4. NHÂN VIÊN
# ==============================
class NhanVien(db.Model):
    __tablename__ = "NhanVien"

    maNV = db.Column(db.String(20), primary_key=True)
    maTaiKhoan = db.Column(db.String(20), db.ForeignKey("TaiKhoan.maTaiKhoan"), unique=True)
    tenNV = db.Column(db.String(100))

    tai_khoan = db.relationship("TaiKhoan", back_populates="nhan_vien")
    nguoi_quan_tri = db.relationship("NguoiQuanTri", back_populates="nhan_vien", uselist=False)
    ds_phieu_thue = db.relationship("PhieuThuePhong", back_populates="nhan_vien")
    ds_hoa_don = db.relationship("HoaDon", back_populates="nhan_vien")


# ==============================
# 5. NGƯỜI QUẢN TRỊ
# ==============================
class NguoiQuanTri(db.Model):
    __tablename__ = "NguoiQuanTri"

    maNV = db.Column(db.String(20), db.ForeignKey("NhanVien.maNV"), primary_key=True)

    nhan_vien = db.relationship("NhanVien", back_populates="nguoi_quan_tri")
    ds_bao_cao = db.relationship("BaoCao", back_populates="nguoi_quan_tri")
    ds_quy_dinh = db.relationship("QuyDinhKhachSan", back_populates="nguoi_quan_tri")


# ==============================
# 6. KHÁCH HÀNG
# ==============================
class KhachHang(db.Model):
    __tablename__ = "KhachHang"

    maKhachHang = db.Column(db.String(20), primary_key=True)
    maTaiKhoan = db.Column(db.String(20), db.ForeignKey("TaiKhoan.maTaiKhoan"), unique=True, nullable=True)
    hoTen = db.Column(db.String(100), nullable=False)
    cmnd = db.Column(db.String(20), nullable=True)
    soDienThoai = db.Column(db.String(20), nullable=True)
    email = db.Column(db.String(100), nullable=True)
    diaChi = db.Column(db.String(255))
    maLoaiKhach = db.Column(db.String(20), db.ForeignKey("LoaiKhach.maLoaiKhach"))

    tai_khoan = db.relationship("TaiKhoan", back_populates="khach_hang")
    loai_khach = db.relationship("LoaiKhach", back_populates="ds_khach_hang")
    ds_phieu_dat = db.relationship("PhieuDatPhong", back_populates="khach_hang")
    ds_khach_thue_chi_tiet = db.relationship("KhachThueChiTiet", back_populates="khach_hang")


# ==============================
# 7. PHÒNG
# ==============================
class Phong(db.Model):
    __tablename__ = "Phong"

    maPhong = db.Column(db.String(20), primary_key=True)
    tenPhong = db.Column(db.String(100))
    tinhTrang = db.Column(db.String(50))
    ghiChu = db.Column(db.String(255))
    maLoaiPhong = db.Column(db.String(20), db.ForeignKey("LoaiPhong.maLoaiPhong"))

    loai_phong = db.relationship("LoaiPhong", back_populates="ds_phong")
    ds_chi_tiet_phieu_thue = db.relationship("ChiTietPhieuThue", back_populates="phong")


# ==============================
# 8. PHIẾU ĐẶT PHÒNG
# ==============================
class PhieuDatPhong(db.Model):
    __tablename__ = "PhieuDatPhong"

    maPhieuDat = db.Column(db.String(20), primary_key=True)
    maKhachHang = db.Column(db.String(20), db.ForeignKey("KhachHang.maKhachHang"))
    ngayDat = db.Column(db.Date)
    ngayNhan = db.Column(db.Date)
    ngayTra = db.Column(db.Date)
    nguon = db.Column(db.String(100), default="Đặt trực tiếp")
    loaiHinh = db.Column(db.String(50), default="Tự động")
    datTruoc = db.Column(db.Numeric(15, 2), default=0)
    chietKhau = db.Column(db.Numeric(15, 2), default=0)
    chietKhauLoai = db.Column(db.String(10), default="VND")
    ghiChu = db.Column(db.Text)
    tongTien = db.Column(db.Numeric(15, 2))
    trangThai = db.Column(db.BigInteger)

    khach_hang = db.relationship("KhachHang", back_populates="ds_phieu_dat")
    ds_dat_phong_chi_tiet = db.relationship("DatPhongChiTiet", back_populates="phieu_dat", cascade="all, delete-orphan")
    phieu_thue = db.relationship("PhieuThuePhong", back_populates="phieu_dat", uselist=False)


# ==============================
# 9. ĐẶT PHÒNG CHI TIẾT
# ==============================
class DatPhongChiTiet(db.Model):
    __tablename__ = "DatPhongChiTiet"

    maChiTietDat = db.Column(db.String(20), primary_key=True)
    maPhieuDat = db.Column(db.String(20), db.ForeignKey("PhieuDatPhong.maPhieuDat"))
    maLoaiPhong = db.Column(db.String(20), db.ForeignKey("LoaiPhong.maLoaiPhong"))
    maPhong = db.Column(db.String(20), db.ForeignKey("Phong.maPhong"), nullable=True)
    soLuong = db.Column(db.Integer, default=1)
    donGia = db.Column(db.Numeric(15, 2))
    nguoiLon = db.Column(db.Integer, default=1)
    treEm = db.Column(db.Integer, default=0)
    ngayDen = db.Column(db.Date, nullable=True)
    ngayDi = db.Column(db.Date, nullable=True)
    tenKhachPhong = db.Column(db.String(100), nullable=True)

    phieu_dat = db.relationship("PhieuDatPhong", back_populates="ds_dat_phong_chi_tiet")
    loai_phong = db.relationship("LoaiPhong", back_populates="ds_dat_phong_chi_tiet")
    phong = db.relationship("Phong")
    ds_dat_dich_vu = db.relationship("DatDichVu", back_populates="chi_tiet_dat", cascade="all, delete-orphan")


# ==============================
# 10. PHIẾU THUÊ PHÒNG
# ==============================
class PhieuThuePhong(db.Model):
    __tablename__ = "PhieuThuePhong"

    maPhieuThue = db.Column(db.String(20), primary_key=True)
    maPhieuDat = db.Column(db.String(20), db.ForeignKey("PhieuDatPhong.maPhieuDat"), unique=True)
    maNV = db.Column(db.String(20), db.ForeignKey("NhanVien.maNV"))
    ngayNhanPhong = db.Column(db.Date)
    ngayTraPhong = db.Column(db.Date)
    trangThai = db.Column(db.String(50))

    phieu_dat = db.relationship("PhieuDatPhong", back_populates="phieu_thue")
    nhan_vien = db.relationship("NhanVien", back_populates="ds_phieu_thue")
    ds_chi_tiet_phieu_thue = db.relationship("ChiTietPhieuThue", back_populates="phieu_thue")
    hoa_don = db.relationship("HoaDon", back_populates="phieu_thue", uselist=False)


# ==============================
# 11. CHI TIẾT PHIẾU THUÊ
# ==============================
class ChiTietPhieuThue(db.Model):
    __tablename__ = "ChiTietPhieuThue"

    maChiTietPhieuThue = db.Column(db.String(20), primary_key=True)
    maPhieuThue = db.Column(db.String(20), db.ForeignKey("PhieuThuePhong.maPhieuThue"))
    maPhong = db.Column(db.String(20), db.ForeignKey("Phong.maPhong"))

    phieu_thue = db.relationship("PhieuThuePhong", back_populates="ds_chi_tiet_phieu_thue")
    phong = db.relationship("Phong", back_populates="ds_chi_tiet_phieu_thue")
    ds_khach_thue_chi_tiet = db.relationship("KhachThueChiTiet", back_populates="chi_tiet_phieu_thue")
    ds_su_dung_dich_vu = db.relationship("SuDungDichVu", back_populates="chi_tiet_phieu_thue", cascade="all, delete-orphan")


# ==============================
# 12. KHÁCH THUÊ CHI TIẾT
# ==============================
class KhachThueChiTiet(db.Model):
    __tablename__ = "KhachThueChiTiet"

    maChiTietPhieuThue = db.Column(db.String(20), db.ForeignKey("ChiTietPhieuThue.maChiTietPhieuThue"), primary_key=True)
    maKhachHang = db.Column(db.String(20), db.ForeignKey("KhachHang.maKhachHang"), primary_key=True)

    chi_tiet_phieu_thue = db.relationship("ChiTietPhieuThue", back_populates="ds_khach_thue_chi_tiet")
    khach_hang = db.relationship("KhachHang", back_populates="ds_khach_thue_chi_tiet")


# ==============================
# 13. HÓA ĐƠN
# ==============================
class HoaDon(db.Model):
    __tablename__ = "HoaDon"

    maHoaDon = db.Column(db.String(20), primary_key=True)
    maPhieuThue = db.Column(db.String(20), db.ForeignKey("PhieuThuePhong.maPhieuThue"), unique=True)
    maNV = db.Column(db.String(20), db.ForeignKey("NhanVien.maNV"))
    ngayThanhToan = db.Column(db.Date)
    tienPhong = db.Column(db.Numeric(15, 2))
    tienDichVu = db.Column(db.Numeric(15, 2), default=0)
    tienPhuThu = db.Column(db.Numeric(15, 2))
    tongTien = db.Column(db.Numeric(15, 2))
    trangThai = db.Column(db.String(50))

    phieu_thue = db.relationship("PhieuThuePhong", back_populates="hoa_don")
    nhan_vien = db.relationship("NhanVien", back_populates="ds_hoa_don")


# ==============================
# 14. BÁO CÁO
# ==============================
class BaoCao(db.Model):
    __tablename__ = "BaoCao"

    maBaoCao = db.Column(db.String(20), primary_key=True)
    maNV = db.Column(db.String(20), db.ForeignKey("NguoiQuanTri.maNV"))
    loaiBaoCao = db.Column(db.String(100))
    thang = db.Column(db.Integer)
    nam = db.Column(db.Integer)
    ngayLap = db.Column(db.Date)
    duLieuBaoCao = db.Column(db.Text)

    nguoi_quan_tri = db.relationship("NguoiQuanTri", back_populates="ds_bao_cao")


# ==============================
# 15. QUY ĐỊNH KHÁCH SẠN
# ==============================
class QuyDinhKhachSan(db.Model):
    __tablename__ = "QuyDinhKhachSan"

    maQuyDinh = db.Column(db.String(20), primary_key=True)
    maNV = db.Column(db.String(20), db.ForeignKey("NguoiQuanTri.maNV"))
    soNgayDatTruocToiDa = db.Column(db.Integer)
    soKhachToiDa = db.Column(db.Integer)
    tyLePhuThu = db.Column(db.Numeric(10, 2))

    nguoi_quan_tri = db.relationship("NguoiQuanTri", back_populates="ds_quy_dinh")


# ==============================
# 16. DỊCH VỤ / TIỆN ÍCH BỔ SUNG
# ==============================
class DichVu(db.Model):
    __tablename__ = "DichVu"

    maDichVu = db.Column(db.String(20), primary_key=True)
    tenDichVu = db.Column(db.String(150), nullable=False)
    danhMuc = db.Column(db.String(80), default="Đồ ăn và Thức uống")
    donGia = db.Column(db.Numeric(15, 2), default=0)
    donViTinh = db.Column(db.String(30), default="đêm")
    moTa = db.Column(db.Text)
    hinhAnh = db.Column(db.String(500))
    trangThai = db.Column(db.Boolean, default=True)

    ds_dat_dich_vu = db.relationship("DatDichVu", back_populates="dich_vu")
    ds_su_dung_dich_vu = db.relationship("SuDungDichVu", back_populates="dich_vu")


# ==============================
# 17. CHI TIẾT DỊCH VỤ ĐẶT KÈM (THEO TỪNG PHÒNG ĐẶT)
# ==============================
class DatDichVu(db.Model):
    __tablename__ = "DatDichVu"

    maDatDichVu = db.Column(db.String(20), primary_key=True)
    maChiTietDat = db.Column(db.String(20), db.ForeignKey("DatPhongChiTiet.maChiTietDat"))
    maDichVu = db.Column(db.String(20), db.ForeignKey("DichVu.maDichVu"))
    soLuong = db.Column(db.Integer, default=1)
    donGia = db.Column(db.Numeric(15, 2))
    thanhTien = db.Column(db.Numeric(15, 2))

    chi_tiet_dat = db.relationship("DatPhongChiTiet", back_populates="ds_dat_dich_vu")
    dich_vu = db.relationship("DichVu", back_populates="ds_dat_dich_vu")


# ==============================
# 18. CHI TIẾT SỬ DỤNG DỊCH VỤ (THEO TỪNG PHÒNG THUÊ)
# ==============================
class SuDungDichVu(db.Model):
    __tablename__ = "SuDungDichVu"

    maSuDungDV = db.Column(db.String(20), primary_key=True)
    maChiTietPhieuThue = db.Column(db.String(20), db.ForeignKey("ChiTietPhieuThue.maChiTietPhieuThue"))
    maDichVu = db.Column(db.String(20), db.ForeignKey("DichVu.maDichVu"))
    soLuong = db.Column(db.Integer, default=1)
    donGia = db.Column(db.Numeric(15, 2))
    thanhTien = db.Column(db.Numeric(15, 2))

    chi_tiet_phieu_thue = db.relationship("ChiTietPhieuThue", back_populates="ds_su_dung_dich_vu")
    dich_vu = db.relationship("DichVu", back_populates="ds_su_dung_dich_vu")


if __name__ == "__main__":
    with app.app_context():
        db.drop_all()
        db.create_all()
        print("Da tao lai 18 bang thanh cong!")