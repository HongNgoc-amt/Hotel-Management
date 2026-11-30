from eapp import db
from eapp.models import DichVu, LoaiPhong, LoaiKhach, QuyDinhKhachSan, NguoiQuanTri
from eapp.services.admin.base import AdminBaseService


class AdminRuleMixin(AdminBaseService):
    @classmethod
    def get_rules_and_categories(cls):
        cls._sync_room_type_counts()
        db.session.commit()

        qd = QuyDinhKhachSan.query.first()
        if not qd:
            qd = QuyDinhKhachSan(
                maQuyDinh="QD01",
                soNgayDatTruocToiDa=30,
                soKhachToiDa=4,
                tyLePhuThu=25
            )
            db.session.add(qd)
            db.session.commit()

        raw_pt = float(qd.tyLePhuThu or 25)
        ty_le_phu_thu_pct = raw_pt * 100.0 if 0 < raw_pt <= 1 else raw_pt

        return {
            "quy_dinh": {
                "maQuyDinh": qd.maQuyDinh,
                "soNgayDatTruocToiDa": int(qd.soNgayDatTruocToiDa or 30),
                "soKhachToiDa": int(qd.soKhachToiDa or 4),
                "tyLePhuThu": round(ty_le_phu_thu_pct, 2)
            },
            "loai_phongs": LoaiPhong.query.order_by(LoaiPhong.maLoaiPhong.asc()).all(),
            "loai_khachs": LoaiKhach.query.order_by(LoaiKhach.maLoaiKhach.asc()).all(),
            "dich_vus": DichVu.query.order_by(DichVu.maDichVu.asc()).all()
        }

    @classmethod
    def update_general_rules(cls, admin_user, so_khach_toi_da, ty_le_phu_thu, so_ngay_dat_truoc=30):
        try:
            max_guests = max(1, min(20, int(so_khach_toi_da)))
            surcharge_pct = max(0.0, min(500.0, float(ty_le_phu_thu)))
            max_days = max(1, min(365, int(so_ngay_dat_truoc or 30)))

            qd = QuyDinhKhachSan.query.first()
            ma_nv = admin_user.nhan_vien.maNV if getattr(admin_user, "nhan_vien", None) else None
            if ma_nv and not db.session.get(NguoiQuanTri, ma_nv):
                db.session.add(NguoiQuanTri(maNV=ma_nv))
                db.session.flush()

            if not qd:
                qd = QuyDinhKhachSan(maQuyDinh="QD01")
                db.session.add(qd)

            qd.maNV = ma_nv or qd.maNV
            qd.soKhachToiDa = max_guests
            qd.tyLePhuThu = surcharge_pct
            qd.soNgayDatTruocToiDa = max_days

            for lp in LoaiPhong.query.all():
                if not lp.sucChuaToiDa or lp.sucChuaToiDa > max_guests:
                    lp.sucChuaToiDa = max_guests

            db.session.commit()
            return True, f"Đã cập nhật quy định chung (Tối đa {max_guests} khách/phòng, Phụ thu {surcharge_pct:g}%)."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi cập nhật quy định: {str(e)}"

    @classmethod
    def save_room_type(cls, data):
        ma_lp = (data.get("maLoaiPhong") or "").strip().upper()
        ten_loai = (data.get("tenLoai") or "").strip()
        if not ten_loai:
            return False, "Vui lòng nhập tên loại phòng!"

        try:
            don_gia = max(0, round(float(data.get("donGia") or 0)))
            qd = QuyDinhKhachSan.query.first()
            max_rule = int(qd.soKhachToiDa) if (qd and qd.soKhachToiDa) else 4
            suc_chua = max(1, min(max_rule, int(data.get("sucChuaToiDa") or max_rule)))
            dien_tich = max(10, int(data.get("dienTich") or 25))
            loai_giuong = (data.get("loaiGiuong") or "1 giường đôi").strip()
            mo_ta = (data.get("moTa") or "").strip()

            lp = db.session.get(LoaiPhong, ma_lp) if ma_lp else None
            if lp:
                lp.tenLoai = ten_loai
                lp.donGia = don_gia
                lp.sucChuaToiDa = suc_chua
                lp.dienTich = dien_tich
                lp.loaiGiuong = loai_giuong
                lp.moTa = mo_ta
                msg = f"Đã cập nhật loại phòng {lp.maLoaiPhong} - {ten_loai}."
            else:
                new_id = ma_lp or cls._next_seq_id(LoaiPhong.maLoaiPhong, "LP", width=2)
                if db.session.get(LoaiPhong, new_id):
                    return False, f"Mã loại phòng {new_id} đã tồn tại!"
                lp = LoaiPhong(
                    maLoaiPhong=new_id,
                    tenLoai=ten_loai,
                    soLuong=0,
                    donGia=don_gia,
                    sucChuaToiDa=suc_chua,
                    dienTich=dien_tich,
                    loaiGiuong=loai_giuong,
                    moTa=mo_ta
                )
                db.session.add(lp)
                msg = f"Đã thêm loại phòng mới {new_id} - {ten_loai}."

            db.session.flush()
            cls._sync_room_type_counts()
            db.session.commit()
            return True, msg
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi lưu loại phòng: {str(e)}"

    @classmethod
    def delete_room_type(cls, ma_lp):
        lp = db.session.get(LoaiPhong, ma_lp)
        if not lp:
            return False, "Không tìm thấy loại phòng!"
        if lp.ds_phong:
            return False, f"Không thể xóa {lp.tenLoai} vì đang có {len(lp.ds_phong)} phòng thuộc loại này!"
        if lp.ds_dat_phong_chi_tiet:
            return False, f"Không thể xóa {lp.tenLoai} vì đã phát sinh lịch sử đặt phòng!"
        try:
            db.session.delete(lp)
            db.session.commit()
            return True, f"Đã xóa loại phòng {lp.tenLoai}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xóa loại phòng: {str(e)}"

    @classmethod
    def save_customer_type(cls, data):
        ma_lk = (data.get("maLoaiKhach") or "").strip().upper()
        ten_lk = (data.get("tenLoaiKhach") or "").strip()
        if not ten_lk:
            return False, "Vui lòng nhập tên loại khách!"

        try:
            he_so = max(0.1, round(float(data.get("heSo") or 1.0), 2))
            ty_le_pt = max(0.0, round(float(data.get("tyLePhuThu") or 0.0), 2))

            lk = db.session.get(LoaiKhach, ma_lk) if ma_lk else None
            if lk:
                lk.tenLoaiKhach = ten_lk
                lk.heSo = he_so
                lk.tyLePhuThu = ty_le_pt
                msg = f"Đã cập nhật loại khách {lk.maLoaiKhach} - {ten_lk} (Hệ số {he_so})."
            else:
                new_id = ma_lk or cls._next_seq_id(LoaiKhach.maLoaiKhach, "LK", width=2)
                if db.session.get(LoaiKhach, new_id):
                    return False, f"Mã loại khách {new_id} đã tồn tại!"
                db.session.add(LoaiKhach(
                    maLoaiKhach=new_id,
                    tenLoaiKhach=ten_lk,
                    heSo=he_so,
                    tyLePhuThu=ty_le_pt
                ))
                msg = f"Đã thêm loại khách {new_id} - {ten_lk}."

            db.session.commit()
            return True, msg
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi lưu loại khách: {str(e)}"

    @classmethod
    def delete_customer_type(cls, ma_lk):
        lk = db.session.get(LoaiKhach, ma_lk)
        if not lk:
            return False, "Không tìm thấy loại khách!"
        if lk.ds_khach_hang:
            return False, f"Không thể xóa '{lk.tenLoaiKhach}' vì đang có {len(lk.ds_khach_hang)} khách hàng thuộc nhóm này!"
        try:
            db.session.delete(lk)
            db.session.commit()
            return True, f"Đã xóa loại khách {lk.tenLoaiKhach}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xóa loại khách: {str(e)}"