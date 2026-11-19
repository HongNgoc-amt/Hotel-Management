from datetime import datetime
import hashlib
import uuid
from sqlalchemy import func, or_
from werkzeug.security import check_password_hash, generate_password_hash
from eapp import db
from eapp.models import (
    TaiKhoan, LoaiPhong, Phong, PhieuDatPhong,
    DatPhongChiTiet, QuyDinhKhachSan
)


# ================= 1. TÀI KHOẢN & XÁC THỰC =================
def get_user_by_id(user_id):
    return TaiKhoan.query.get(user_id)


def auth_user(identifier, password):
    if not identifier or not password:
        return None

    identifier = identifier.strip()
    raw_pw = password.strip()

    conditions = [TaiKhoan.tenDangNhap == identifier]
    if hasattr(TaiKhoan, "email"):
        conditions.append(TaiKhoan.email == identifier)

    user = TaiKhoan.query.filter(or_(*conditions)).first()
    if user and check_password_hash(user.matKhau, raw_pw):
        return user

    return None


def check_user_exists(email):
    email = email.strip()
    conditions = [TaiKhoan.tenDangNhap == email]
    if hasattr(TaiKhoan, "email"):
        conditions.append(TaiKhoan.email == email)
    return TaiKhoan.query.filter(or_(*conditions)).first() is not None


def register_user(first_name, last_name, phone, email, password):
    if check_user_exists(email):
        return None, "Email này đã được đăng ký tài khoản!"

    hashed_pw = generate_password_hash(password.strip())
    full_name = f"{first_name.strip()} {last_name.strip()}".strip()

    user_data = {
        "maTaiKhoan": f"TK{uuid.uuid4().hex[:8].upper()}",
        "tenDangNhap": email.strip(),
        "matKhau": hashed_pw
    }
    if hasattr(TaiKhoan, "hoTen"):
        user_data["hoTen"] = full_name
    if hasattr(TaiKhoan, "email"):
        user_data["email"] = email.strip()
    if hasattr(TaiKhoan, "soDienThoai"):
        user_data["soDienThoai"] = f"+84{phone.strip().lstrip('0')}"
    if hasattr(TaiKhoan, "vaiTro"):
        user_data["vaiTro"] = "KhachHang"

    try:
        new_user = TaiKhoan(**user_data)
        db.session.add(new_user)
        db.session.commit()
        return new_user, ""
    except Exception as ex:
        db.session.rollback()
        return None, f"Lỗi lưu tài khoản: {str(ex)}"

def update_user_profile(user, form_data):
    first_name = form_data.get("first_name", "").strip()
    middle_name = form_data.get("middle_name", "").strip()
    last_name = form_data.get("last_name", "").strip()
    full_name = " ".join(part for part in [last_name, middle_name, first_name] if part).strip()

    email = form_data.get("email", "").strip()
    raw_phone = form_data.get("phone", "").strip().lstrip("0")
    phone = f"+84{raw_phone}" if raw_phone else ""
    country = form_data.get("country", "").strip()

    if email and hasattr(TaiKhoan, "email") and email != user.email:
        existed = TaiKhoan.query.filter(
            TaiKhoan.email == email,
            TaiKhoan.maTaiKhoan != user.maTaiKhoan
        ).first()
        if existed:
            return False, "Email này đã được sử dụng bởi tài khoản khác!"
        user.email = email

    if hasattr(user, "hoTen") and full_name:
        user.hoTen = full_name
    if hasattr(user, "soDienThoai") and phone:
        user.soDienThoai = phone

    kh = getattr(user, "khach_hang", None)
    if kh:
        if hasattr(kh, "hoTen") and full_name:
            kh.hoTen = full_name
        if hasattr(kh, "email") and email:
            kh.email = email
        if hasattr(kh, "soDienThoai") and phone:
            kh.soDienThoai = phone
        if hasattr(kh, "quocTich") and country:
            kh.quocTich = country
        elif hasattr(kh, "diaChi") and country:
            kh.diaChi = country

    try:
        db.session.commit()
        return True, "Cập nhật thông tin cá nhân thành công!"
    except Exception as ex:
        db.session.rollback()
        return False, f"Lỗi cập nhật hồ sơ: {str(ex)}"


def update_user_password(user, new_password, confirm_password):
    new_pw = new_password.strip()
    confirm_pw = confirm_password.strip()

    if len(new_pw) < 6:
        return False, "Mật khẩu mới phải có ít nhất 6 ký tự!"
    if new_pw != confirm_pw:
        return False, "Mật khẩu xác nhận không khớp!"

    try:
        user.matKhau = generate_password_hash(new_pw)
        db.session.commit()
        return True, "Đổi mật khẩu thành công!"
    except Exception as ex:
        db.session.rollback()
        return False, f"Lỗi đổi mật khẩu: {str(ex)}"


# ================= 2. LOẠI PHÒNG & PHÒNG =================
def load_loai_phong():
    return LoaiPhong.query.all()


def get_loai_phong_by_id(ma_loai_phong):
    return LoaiPhong.query.get(ma_loai_phong)


def load_phong(ma_loai_phong=None, tinh_trang=None):
    query = Phong.query
    if ma_loai_phong:
        query = query.filter(Phong.maLoaiPhong == ma_loai_phong)
    if tinh_trang:
        query = query.filter(Phong.tinhTrang == tinh_trang)
    return query.all()


def dem_tong_phong_kha_dung(ma_loai_phong):
    return Phong.query.filter(
        Phong.maLoaiPhong == ma_loai_phong,
        Phong.tinhTrang != "Bảo trì"
    ).count()


def cap_nhat_tinh_trang_phong(ma_phong, tinh_trang_moi):
    phong = Phong.query.get(ma_phong)
    if phong:
        phong.tinhTrang = tinh_trang_moi
        db.session.commit()
    return phong


# ================= 3. ĐẶT PHÒNG =================
def dem_so_phong_da_dat(ma_loai_phong, checkin, checkout):
    so_luong = db.session.query(
        func.coalesce(func.sum(DatPhongChiTiet.soLuong), 0)
    ).join(
        PhieuDatPhong, DatPhongChiTiet.maPhieuDat == PhieuDatPhong.maPhieuDat
    ).filter(
        DatPhongChiTiet.maLoaiPhong == ma_loai_phong,
        PhieuDatPhong.trangThai.in_([0, 1]),  # 0: Đã đặt, 1: Đang thuê
        PhieuDatPhong.ngayNhan < checkout,
        PhieuDatPhong.ngayTra > checkin
    ).scalar()
    return int(so_luong)


def luu_phieu_dat_phong(phieu_dat, ds_chi_tiet):
    try:
        db.session.add(phieu_dat)
        db.session.flush()  # Lấy maPhieuDat vừa sinh ra trước khi commit

        for ct in ds_chi_tiet:
            ct.maPhieuDat = phieu_dat.maPhieuDat
            db.session.add(ct)

        db.session.commit()
        return phieu_dat
    except Exception as ex:
        db.session.rollback()
        raise ex


# ================= 4. QUY ĐỊNH KHÁCH SẠN =================
def get_quy_dinh():
    return QuyDinhKhachSan.query.first()

