from datetime import datetime
import hashlib
import re
import uuid
from sqlalchemy import func, or_
from werkzeug.security import check_password_hash, generate_password_hash
from eapp import db
from eapp.models import (
    KhachHang, TaiKhoan, LoaiPhong, Phong, PhieuDatPhong,
    DatPhongChiTiet, QuyDinhKhachSan, DichVu, DatDichVu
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


def _next_seq_id(col, prefix, width=2):
    rows = db.session.query(col).filter(col.like(f"{prefix}%")).all()
    nums = [
        int(val[len(prefix):])
        for (val,) in rows
        if val and val.startswith(prefix) and val[len(prefix):].isdigit() and len(val[len(prefix):]) <= 4
    ]
    return f"{prefix}{max(nums, default=0) + 1:0{width}d}"



EMAIL_REGEX = r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$"
PHONE_REGEX = r"^0[35789][0-9]{8}$"


def register_user(first_name, last_name, phone, email, password):
    first_name = (first_name or "").strip()
    last_name = (last_name or "").strip()
    if not first_name or not last_name:
        return None, "Vui lòng nhập đầy đủ Họ và Tên."

    full_name = f"{last_name} {first_name}".strip()
    email = (email or "").strip().lower()
    if not re.match(EMAIL_REGEX, email):
        return None, "Địa chỉ email không hợp lệ! Vui lòng nhập đúng định dạng (VD: ten@gmail.com)."

    # Chuẩn hóa SĐT về dạng 10 số bắt đầu bằng 0 (VD: 901342635 hoặc +84901342635 -> 0901342635)
    raw_phone = re.sub(r"[\s.\-]+", "", phone or "")
    if raw_phone.startswith("+84"):
        raw_phone = "0" + raw_phone[3:]
    elif raw_phone.startswith("84") and len(raw_phone) == 11:
        raw_phone = "0" + raw_phone[2:]
    elif len(raw_phone) == 9 and raw_phone[0] in "35789":
        raw_phone = "0" + raw_phone

    if not re.match(PHONE_REGEX, raw_phone):
        return None, "Số điện thoại không hợp lệ! Vui lòng nhập đúng số di động Việt Nam."

    if len(password or "") < 6:
        return None, "Mật khẩu phải có ít nhất 6 ký tự."

    if TaiKhoan.query.filter((TaiKhoan.email == email) | (TaiKhoan.tenDangNhap == email)).first():
        return None, "Email này đã được đăng ký tài khoản!"

    # Ràng buộc 1 người = 1 số điện thoại (chặn cả trùng với hội viên lẫn khách vãng lai khác người)
    kh_by_phone = KhachHang.query.filter_by(soDienThoai=raw_phone).first()
    if kh_by_phone:
        if kh_by_phone.maTaiKhoan is not None:
            return None, "Số điện thoại này đã được sử dụng cho một tài khoản khác!"

        same_email = (kh_by_phone.email or "").strip().lower() == email
        same_name = (kh_by_phone.hoTen or "").strip().lower() == full_name.lower()
        if not (same_email or same_name):
            return None, f"Số điện thoại {raw_phone} đã thuộc về khách hàng '{kh_by_phone.hoTen}' trong hệ thống!"

    try:
        ma_tk = _next_seq_id(TaiKhoan.maTaiKhoan, "TK")
        user = TaiKhoan(
            maTaiKhoan=ma_tk,
            tenDangNhap=email,
            matKhau=generate_password_hash(password),
            email=email,
            vaiTro="KHACH_HANG"
        )
        db.session.add(user)
        db.session.flush()

        # Chỉ gộp hồ sơ khách vãng lai nếu khớp SĐT (đã xác thực cùng người ở trên) hoặc khớp email + họ tên
        existing_walkin = kh_by_phone
        if not existing_walkin:
            walkin_by_email = KhachHang.query.filter_by(email=email, maTaiKhoan=None).first()
            if walkin_by_email and (walkin_by_email.hoTen or "").strip().lower() == full_name.lower():
                existing_walkin = walkin_by_email

        if existing_walkin:
            existing_walkin.maTaiKhoan = ma_tk
            existing_walkin.hoTen = full_name
            existing_walkin.soDienThoai = raw_phone
            existing_walkin.email = email
            existing_walkin.maLoaiKhach = existing_walkin.maLoaiKhach or "LK01"
        else:
            kh = KhachHang(
                maKhachHang=_next_seq_id(KhachHang.maKhachHang, "KH"),
                maTaiKhoan=ma_tk,
                hoTen=full_name,
                soDienThoai=raw_phone,
                email=email,
                diaChi="Việt Nam",
                maLoaiKhach="LK01"
            )
            db.session.add(kh)

        db.session.commit()
        return user, None
    except Exception as e:
        db.session.rollback()
        print("LỖI ĐĂNG KÝ TÀI KHOẢN:", e)
        return None, "Không thể tạo tài khoản lúc này. Vui lòng thử lại!"


def update_user_profile(user, form_data):
    first_name = form_data.get("first_name", "").strip()
    middle_name = form_data.get("middle_name", "").strip()
    last_name = form_data.get("last_name", "").strip()
    if not first_name or not last_name:
        return False, "Vui lòng nhập đầy đủ Họ và Tên!"

    full_name = " ".join(part for part in [last_name, middle_name, first_name] if part).strip()

    email = form_data.get("email", "").strip().lower()
    if not re.match(EMAIL_REGEX, email):
        return False, "Địa chỉ email không hợp lệ! Vui lòng nhập đúng định dạng (VD: ten@gmail.com)."

    # Chuẩn hóa SĐT về dạng 10 số bắt đầu bằng 0 (route /profile sẽ tự cắt số 0 đầu khi hiển thị)
    raw_phone = re.sub(r"[\s.\-]+", "", form_data.get("phone", ""))
    if raw_phone.startswith("+84"):
        raw_phone = "0" + raw_phone[3:]
    elif raw_phone.startswith("84") and len(raw_phone) == 11:
        raw_phone = "0" + raw_phone[2:]
    elif len(raw_phone) == 9 and raw_phone[0] in "35789":
        raw_phone = "0" + raw_phone

    if not re.match(PHONE_REGEX, raw_phone):
        return False, "Số điện thoại không hợp lệ! Vui lòng nhập đúng 10 số di động Việt Nam."

    country = form_data.get("country", "").strip() or "Vietnam"
    ma_loai_khach = "LK01" if country in ("Vietnam", "Việt Nam") else "LK02"

    # Kiểm tra trùng email với tài khoản khác
    if email != (user.email or "").lower():
        existed_email = TaiKhoan.query.filter(
            (TaiKhoan.email == email) | (TaiKhoan.tenDangNhap == email),
            TaiKhoan.maTaiKhoan != user.maTaiKhoan
        ).first()
        if existed_email:
            return False, "Email này đã được sử dụng bởi tài khoản khác!"

        if (user.tenDangNhap or "").lower() == (user.email or "").lower():
            user.tenDangNhap = email
        user.email = email

    kh = getattr(user, "khach_hang", None)

    # Ràng buộc 1 người = 1 số điện thoại trên toàn bộ bảng KhachHang (kể cả khách vãng lai)
    existed_phone = KhachHang.query.filter(
        KhachHang.soDienThoai == raw_phone,
        KhachHang.maKhachHang != (kh.maKhachHang if kh else "")
    ).first()

    if existed_phone:
        if kh is not None or existed_phone.maTaiKhoan is not None:
            return False, f"Số điện thoại {raw_phone} đã thuộc về khách hàng '{existed_phone.hoTen}' trong hệ thống!"

        # Trường hợp tài khoản chưa có hồ sơ KhachHang và trùng SĐT với khách vãng lai cùng người
        same_email = (existed_phone.email or "").strip().lower() == email
        same_name = (existed_phone.hoTen or "").strip().lower() == full_name.lower()
        if not (same_email or same_name):
            return False, f"Số điện thoại {raw_phone} đã thuộc về khách hàng '{existed_phone.hoTen}' trong hệ thống!"

        kh = existed_phone
        kh.maTaiKhoan = user.maTaiKhoan

    if kh:
        kh.hoTen = full_name
        kh.email = email
        kh.soDienThoai = raw_phone
        kh.diaChi = country
        kh.maLoaiKhach = ma_loai_khach
    elif getattr(user, "vaiTro", "") == "KHACH_HANG":
        kh = KhachHang(
            maKhachHang=_next_seq_id(KhachHang.maKhachHang, "KH"),
            maTaiKhoan=user.maTaiKhoan,
            hoTen=full_name,
            soDienThoai=raw_phone,
            email=email,
            diaChi=country,
            maLoaiKhach=ma_loai_khach
        )
        db.session.add(kh)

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


def cap_nhat_anh_loai_phong(ma_loai_phong, hinh_anh_chinh=None, danh_sach_anh=None):
    """Cập nhật ảnh đại diện và danh sách ảnh Cloudinary cho một hạng phòng."""
    lp = LoaiPhong.query.get(ma_loai_phong)
    if not lp:
        return None

    if danh_sach_anh is not None:
        lp.danhSachAnh = danh_sach_anh
        # Nếu chưa truyền ảnh bìa riêng thì lấy ảnh đầu tiên trong danh sách
        if not hinh_anh_chinh and len(danh_sach_anh) > 0:
            lp.hinhAnh = danh_sach_anh[0]

    if hinh_anh_chinh:
        lp.hinhAnh = hinh_anh_chinh

    db.session.commit()
    return lp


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


def count_rooms_by_type(ma_loai_phong):
    return Phong.query.filter(
        Phong.maLoaiPhong == ma_loai_phong,
        Phong.tinhTrang != "Bảo trì"
    ).count()


def count_booked_rooms(ma_loai_phong, checkin, checkout):
    return (
        db.session.query(func.coalesce(func.sum(DatPhongChiTiet.soLuong), 0))
        .join(PhieuDatPhong, PhieuDatPhong.maPhieuDat == DatPhongChiTiet.maPhieuDat)
        .filter(
            DatPhongChiTiet.maLoaiPhong == ma_loai_phong,
            PhieuDatPhong.ngayNhan < checkout,
            PhieuDatPhong.ngayTra > checkin,
            db.or_(PhieuDatPhong.trangThai != 0, PhieuDatPhong.trangThai.is_(None))
        )
        .scalar() or 0
    )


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

def load_dich_vu():
    return DichVu.query.filter_by(trangThai=True).all()