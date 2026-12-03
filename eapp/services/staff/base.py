import os
import json
import re
from datetime import date, timedelta
from sqlalchemy import func
from eapp import db
from eapp.models import (
    PhieuDatPhong, PhieuThuePhong, ChiTietPhieuThue,
    KhachHang, LoaiKhach, QuyDinhKhachSan
)


class StaffBaseService:
    META_FILE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "booking_meta.json"))
    DAT_TAG_RE = re.compile(r"\[DAT:([A-Za-z0-9_-]+)(?::(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2}))?\]")
    PHONE_REGEX = re.compile(r"^(0|\+84)(3|5|7|8|9)\d{8}$")
    EMAIL_REGEX = re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")

    @staticmethod
    def _get_hotel_rules():
        qd = QuyDinhKhachSan.query.first()
        lk_nn = LoaiKhach.query.filter(
            (LoaiKhach.maLoaiKhach == "LK02")
            | (LoaiKhach.heSo > 1)
            | (LoaiKhach.tenLoaiKhach.ilike("%nước ngoài%"))
        ).first()

        raw_pt = float(qd.tyLePhuThu) if (qd and qd.tyLePhuThu is not None) else 25.0
        ty_le_phu_thu_pct = raw_pt * 100.0 if 0 < raw_pt <= 1 else raw_pt
        he_so_nn = float(lk_nn.heSo) if (lk_nn and lk_nn.heSo is not None) else 1.5
        so_khach_toi_da = int(qd.soKhachToiDa) if (qd and qd.soKhachToiDa) else 3

        raw_max_advance = getattr(qd, "soNgayDatTruoc", None) if qd else None
        if raw_max_advance is None and qd:
            raw_max_advance = getattr(qd, "soNgayDatTruocToiDa", None)
        so_ngay_dat_truoc = int(raw_max_advance) if raw_max_advance is not None else None

        return {
            "tyLePhuThu": round(ty_le_phu_thu_pct, 2),
            "tyLePhuThuRatio": round(ty_le_phu_thu_pct / 100.0, 4),
            "heSoNuocNgoai": round(he_so_nn, 2),
            "soKhachToiDa": so_khach_toi_da,
            "soKhachChuan": 2,
            "soNgayDatTruoc": so_ngay_dat_truoc
        }

    @classmethod
    def _validate_contact(cls, phone="", email="", require_phone=True, require_email=False):
        clean_phone = re.sub(r"[\s.-]", "", (phone or "").strip())
        clean_email = (email or "").strip()

        if require_phone and not clean_phone:
            return False, "Vui lòng nhập số điện thoại khách hàng!", clean_phone, clean_email
        if clean_phone and not cls.PHONE_REGEX.match(clean_phone):
            return False, "Số điện thoại không hợp lệ (cần đúng 10 số bắt đầu bằng 03, 05, 07, 08, 09 hoặc +84)!", clean_phone, clean_email
        if require_email and not clean_email:
            return False, "Vui lòng nhập địa chỉ email!", clean_phone, clean_email
        if clean_email and not cls.EMAIL_REGEX.match(clean_email):
            return False, "Địa chỉ email không đúng định dạng!", clean_phone, clean_email

        return True, "", clean_phone, clean_email

    @classmethod
    def _find_or_create_customer(
        cls, ho_ten, sdt, email=None, dia_chi=None, cmnd=None,
        loai_khach_code="NOI_DIA", ma_kh=None, update_name=True
    ):
        clean_sdt = (sdt or "").strip() or None
        clean_email = (email or "").strip() or None
        clean_cmnd = (cmnd or "").strip() or None

        kh = db.session.get(KhachHang, ma_kh) if ma_kh else None
        matched_by_contact = False

        if not kh and clean_sdt:
            kh = KhachHang.query.filter_by(soDienThoai=clean_sdt).first()
            matched_by_contact = bool(kh)
        if not kh and clean_email:
            kh = KhachHang.query.filter_by(email=clean_email).first()
            matched_by_contact = bool(kh)
        if not kh and clean_cmnd:
            kh = KhachHang.query.filter_by(cmnd=clean_cmnd).first()
            matched_by_contact = bool(kh)

        lk = LoaiKhach.query.filter(
            LoaiKhach.heSo > 1 if loai_khach_code == "NUOC_NGOAI" else LoaiKhach.heSo <= 1
        ).first()

        if kh:
            if update_name and ho_ten and (ma_kh or not matched_by_contact):
                kh.hoTen = ho_ten
            if clean_sdt and not KhachHang.query.filter(
                KhachHang.soDienThoai == clean_sdt, KhachHang.maKhachHang != kh.maKhachHang
            ).first():
                kh.soDienThoai = clean_sdt
            if clean_email and not KhachHang.query.filter(
                KhachHang.email == clean_email, KhachHang.maKhachHang != kh.maKhachHang
            ).first():
                kh.email = clean_email
            if dia_chi:
                kh.diaChi = dia_chi
            if clean_cmnd and not kh.cmnd and not KhachHang.query.filter(
                KhachHang.cmnd == clean_cmnd, KhachHang.maKhachHang != kh.maKhachHang
            ).first():
                kh.cmnd = clean_cmnd
            if lk and ma_kh:
                kh.maLoaiKhach = lk.maLoaiKhach
        else:
            kh = KhachHang(
                maKhachHang=cls._next_seq_id(KhachHang.maKhachHang, "KH", width=2),
                hoTen=ho_ten,
                soDienThoai=clean_sdt,
                email=clean_email,
                diaChi=dia_chi,
                cmnd=clean_cmnd,
                maLoaiKhach=lk.maLoaiKhach if lk else None
            )
            db.session.add(kh)
            db.session.flush()
        return kh

    @classmethod
    def _load_booking_meta(cls):
        if not os.path.exists(cls.META_FILE):
            return {}
        try:
            with open(cls.META_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}

    @classmethod
    def _save_booking_meta(cls, data):
        try:
            with open(cls.META_FILE, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
        except Exception:
            pass

    @staticmethod
    def _next_seq_id(column, prefix, width=2):
        max_num = db.session.query(
            func.max(func.cast(func.substr(column, len(prefix) + 1), db.Integer))
        ).filter(column.like(f"{prefix}%")).scalar()
        return f"{prefix}{(max_num or 0) + 1:0{width}d}"

    @staticmethod
    def _extract_floor(phong):
        m_tag = re.search(r"Tầng\s*(\d+)", phong.ghiChu or "", re.IGNORECASE)
        if m_tag:
            return int(m_tag.group(1))
        m_num = re.search(r"(\d{3,4})", (phong.tenPhong or phong.maPhong or "").strip())
        return int(m_num.group(1)[:-2]) if m_num else 1

    @classmethod
    def _parse_room_note(cls, raw_note):
        note = raw_note or ""
        assignments = [
            {"maPhieuDat": m.group(1), "start": m.group(2), "end": m.group(3)}
            for m in cls.DAT_TAG_RE.finditer(note)
        ]
        clean_note = re.sub(r"\s*" + cls.DAT_TAG_RE.pattern, "", note).strip()
        return assignments, clean_note

    @staticmethod
    def _build_room_note(clean_note, assignments):
        tags = [
            f"[DAT:{a['maPhieuDat']}:{a['start']}:{a['end']}]" if a.get("start") and a.get("end")
            else f"[DAT:{a['maPhieuDat']}]"
            for a in assignments
        ]
        return f"{clean_note} {' '.join(tags)}".strip()

    @staticmethod
    def _get_active_ctpt(ma_phong):
        return (
            ChiTietPhieuThue.query.join(PhieuThuePhong)
            .filter(
                ChiTietPhieuThue.maPhong == ma_phong,
                PhieuThuePhong.trangThai.in_(["Đang thuê", "DANG_THUE", "1"])
            )
            .first()
        )

    @classmethod
    def _check_room_conflict(cls, phong, start_date, end_date, ignore_pd_id=None):
        active_ctpt = cls._get_active_ctpt(phong.maPhong)
        if active_ctpt:
            pt = active_ctpt.phieu_thue
            pt_start = pt.ngayNhanPhong or date.today()
            pt_end = pt.ngayTraPhong or (pt_start + timedelta(days=1))
            if start_date < pt_end and end_date > pt_start:
                return f"Phòng {phong.tenPhong or phong.maPhong} đang có khách đến {pt_end.strftime('%d/%m/%Y')}!"

        assignments, _ = cls._parse_room_note(phong.ghiChu)
        for a in assignments:
            if ignore_pd_id and a["maPhieuDat"] == ignore_pd_id:
                continue
            b = db.session.get(PhieuDatPhong, a["maPhieuDat"])
            if not b or b.trangThai != 1:
                continue
            b_start = date.fromisoformat(a["start"]) if a.get("start") else b.ngayNhan
            b_end = date.fromisoformat(a["end"]) if a.get("end") else b.ngayTra
            if b_start and b_end and start_date < b_end and end_date > b_start:
                return (
                    f"Phòng {phong.tenPhong or phong.maPhong} đã trùng lịch với phiếu "
                    f"{b.maPhieuDat} ({b_start.strftime('%d/%m')} - {b_end.strftime('%d/%m')})!"
                )
        return None