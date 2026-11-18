from flask import Flask
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.engine import URL

app = Flask(__name__)

# ==============================
# KẾT NỐI SQL SERVER
# ==============================
connection_url = URL.create(
    "mssql+pyodbc",
    host=r"LAPTOP-QOBGOUKS\SQLEXPRESS",
    database="quanlykhachsan",
    query={
        "driver": "ODBC Driver 17 for SQL Server",
        "Trusted_Connection": "yes",
        "TrustServerCertificate": "yes"
    }
)

app.config["SQLALCHEMY_DATABASE_URI"] = connection_url
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

db = SQLAlchemy(app)


# ==============================
# 1. TÀI KHOẢN
# ==============================
class TaiKhoan(db.Model):
    __tablename__ = "TaiKhoan"

    maTaiKhoan = db.Column(db.String(20), primary_key=True)
    tenDangNhap = db.Column(db.String(100))
    matKhau = db.Column(db.String(255))
    email = db.Column(db.String(100))
    vaiTro = db.Column(db.String(50))


# ==============================
# 2. LOẠI KHÁCH
# ==============================
class LoaiKhach(db.Model):
    __tablename__ = "LoaiKhach"

    maLoaiKhach = db.Column(db.String(20), primary_key=True)
    tenLoaiKhach = db.Column(db.String(100))
    heSo = db.Column(db.Numeric(10, 2))
    tyLePhuThu = db.Column(db.Numeric(10, 2))


# ==============================
# 3. LOẠI PHÒNG
# ==============================
class LoaiPhong(db.Model):
    __tablename__ = "LoaiPhong"

    maLoaiPhong = db.Column(db.String(20), primary_key=True)
    tenLoai = db.Column(db.String(100))
    soLuong = db.Column(db.Integer)
    donGia = db.Column(db.Numeric(15, 2))
    moTa = db.Column(db.String(255))


# ==============================
# 4. NHÂN VIÊN
# ==============================
class NhanVien(db.Model):
    __tablename__ = "NhanVien"

    maNV = db.Column(db.String(20), primary_key=True)
    maTaiKhoan = db.Column(
        db.String(20),
        db.ForeignKey("TaiKhoan.maTaiKhoan"),
        unique=True
    )
    tenNV = db.Column(db.String(100))


# ==============================
# 5. NGƯỜI QUẢN TRỊ
# ==============================
class NguoiQuanTri(db.Model):
    __tablename__ = "NguoiQuanTri"

    maNV = db.Column(
        db.String(20),
        db.ForeignKey("NhanVien.maNV"),
        primary_key=True
    )


# ==============================
# 6. KHÁCH HÀNG
# ==============================
class KhachHang(db.Model):
    __tablename__ = "KhachHang"

    maKhachHang = db.Column(db.String(20), primary_key=True)
    maTaiKhoan = db.Column(
        db.String(20),
        db.ForeignKey("TaiKhoan.maTaiKhoan"),
        unique=True
    )
    hoTen = db.Column(db.String(100))
    cmnd = db.Column(db.String(20))
    soDienThoai = db.Column(db.String(20))
    email = db.Column(db.String(100))
    diaChi = db.Column(db.String(255))
    maLoaiKhach = db.Column(
        db.String(20),
        db.ForeignKey("LoaiKhach.maLoaiKhach")
    )


# ==============================
# 7. PHÒNG
# ==============================
class Phong(db.Model):
    __tablename__ = "Phong"

    maPhong = db.Column(db.String(20), primary_key=True)
    tenPhong = db.Column(db.String(100))
    tinhTrang = db.Column(db.String(50))
    ghiChu = db.Column(db.String(255))
    maLoaiPhong = db.Column(
        db.String(20),
        db.ForeignKey("LoaiPhong.maLoaiPhong")
    )


# ==============================
# 8. PHIẾU ĐẶT PHÒNG
# ==============================
class PhieuDatPhong(db.Model):
    __tablename__ = "PhieuDatPhong"

    maPhieuDat = db.Column(db.String(20), primary_key=True)
    maKhachHang = db.Column(
        db.String(20),
        db.ForeignKey("KhachHang.maKhachHang")
    )
    ngayDat = db.Column(db.Date)
    ngayNhan = db.Column(db.Date)
    ngayTra = db.Column(db.Date)
    tongTien = db.Column(db.Numeric(15, 2))
    trangThai = db.Column(db.BigInteger)


# ==============================
# 9. ĐẶT PHÒNG CHI TIẾT
# ==============================
class DatPhongChiTiet(db.Model):
    __tablename__ = "DatPhongChiTiet"

    maChiTietDat = db.Column(db.String(20), primary_key=True)
    maPhieuDat = db.Column(
        db.String(20),
        db.ForeignKey("PhieuDatPhong.maPhieuDat")
    )
    maLoaiPhong = db.Column(
        db.String(20),
        db.ForeignKey("LoaiPhong.maLoaiPhong")
    )
    soLuong = db.Column(db.Integer)
    donGia = db.Column(db.Numeric(15, 2))


# ==============================
# 10. PHIẾU THUÊ PHÒNG
# ==============================
class PhieuThuePhong(db.Model):
    __tablename__ = "PhieuThuePhong"

    maPhieuThue = db.Column(db.String(20), primary_key=True)
    maPhieuDat = db.Column(
        db.String(20),
        db.ForeignKey("PhieuDatPhong.maPhieuDat"),
        unique=True
    )
    ngayNhanPhong = db.Column(db.Date)
    ngayTraPhong = db.Column(db.Date)
    trangThai = db.Column(db.String(50))


# ==============================
# 11. CHI TIẾT PHIẾU THUÊ
# ==============================
class ChiTietPhieuThue(db.Model):
    __tablename__ = "ChiTietPhieuThue"

    maChiTietPhieuThue = db.Column(
        db.String(20),
        primary_key=True
    )
    maPhieuThue = db.Column(
        db.String(20),
        db.ForeignKey("PhieuThuePhong.maPhieuThue")
    )
    maPhong = db.Column(
        db.String(20),
        db.ForeignKey("Phong.maPhong")
    )


# ==============================
# 12. KHÁCH THUÊ CHI TIẾT
# ==============================
class KhachThueChiTiet(db.Model):
    __tablename__ = "KhachThueChiTiet"

    maChiTietPhieuThue = db.Column(
        db.String(20),
        db.ForeignKey("ChiTietPhieuThue.maChiTietPhieuThue"),
        primary_key=True
    )
    maKhachHang = db.Column(
        db.String(20),
        db.ForeignKey("KhachHang.maKhachHang"),
        primary_key=True
    )


# ==============================
# 13. HÓA ĐƠN
# ==============================
class HoaDon(db.Model):
    __tablename__ = "HoaDon"

    maHoaDon = db.Column(db.String(20), primary_key=True)
    maPhieuThue = db.Column(
        db.String(20),
        db.ForeignKey("PhieuThuePhong.maPhieuThue"),
        unique=True
    )
    ngayThanhToan = db.Column(db.Date)
    tienPhong = db.Column(db.Numeric(15, 2))
    tienPhuThu = db.Column(db.Numeric(15, 2))
    tongTien = db.Column(db.Numeric(15, 2))
    trangThai = db.Column(db.String(50))


# ==============================
# 14. BÁO CÁO
# ==============================
class BaoCao(db.Model):
    __tablename__ = "BaoCao"

    maBaoCao = db.Column(db.String(20), primary_key=True)
    maNV = db.Column(
        db.String(20),
        db.ForeignKey("NguoiQuanTri.maNV")
    )
    loaiBaoCao = db.Column(db.String(100))
    thang = db.Column(db.Integer)
    nam = db.Column(db.Integer)
    ngayLap = db.Column(db.Date)
    duLieuBaoCao = db.Column(db.Text)


# ==============================
# 15. QUY ĐỊNH KHÁCH SẠN
# ==============================
class QuyDinhKhachSan(db.Model):
    __tablename__ = "QuyDinhKhachSan"

    maQuyDinh = db.Column(db.String(20), primary_key=True)
    maNV = db.Column(
        db.String(20),
        db.ForeignKey("NguoiQuanTri.maNV")
    )
    soNgayDatTruocToiDa = db.Column(db.Integer)
    soKhachToiDa = db.Column(db.Integer)
    tyLePhuThu = db.Column(db.Numeric(10, 2))


# ==============================
# TẠO CƠ SỞ DỮ LIỆU
# ==============================
with app.app_context():
    try:
        db.create_all()
        print("Da tao 15 bang thanh cong!")
    except Exception as e:
        print("Loi ket noi hoac tao bang:")
        print(e)
        raise


# ==============================
# CHẠY FLASK
# ==============================
@app.route("/")
def home():
    return "He thong quan ly khach san dang hoat dong!"


if __name__ == "__main__":
    app.run(debug=True)
