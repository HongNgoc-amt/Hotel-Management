import re
from eapp import db
from eapp.models import DichVu, Phong, LoaiPhong
from eapp.services.admin.base import AdminBaseService


class AdminCatalogMixin(AdminBaseService):
    @classmethod
    def get_rooms_list(cls, keyword="", ma_loai_phong="", tinh_trang=""):
        query = Phong.query
        if ma_loai_phong:
            query = query.filter(Phong.maLoaiPhong == ma_loai_phong)
        if tinh_trang:
            query = query.filter(Phong.tinhTrang == tinh_trang)

        rooms = query.order_by(Phong.maPhong.asc()).all()
        kw = (keyword or "").strip().lower()
        result = []

        for r in rooms:
            clean_note = re.sub(r"\s*\[DAT:[^\]]+\]", "", r.ghiChu or "").strip()
            lp_name = r.loai_phong.tenLoai if r.loai_phong else (r.maLoaiPhong or "")
            don_gia = round(float(r.loai_phong.donGia or 0)) if r.loai_phong else 0

            if kw and kw not in f"{r.maPhong} {r.tenPhong} {lp_name} {r.tinhTrang} {clean_note}".lower():
                continue

            result.append({
                "maPhong": r.maPhong,
                "tenPhong": r.tenPhong or r.maPhong,
                "maLoaiPhong": r.maLoaiPhong or "",
                "tenLoaiPhong": lp_name,
                "donGia": don_gia,
                "tinhTrang": r.tinhTrang or "Trống",
                "ghiChu": clean_note
            })
        return result

    @classmethod
    def save_room(cls, data, is_edit=False):
        ma_phong = (data.get("maPhong") or "").strip().upper()
        ten_phong = (data.get("tenPhong") or "").strip()
        ma_lp = (data.get("maLoaiPhong") or "").strip()
        tinh_trang = (data.get("tinhTrang") or "Trống").strip()
        ghi_chu_moi = (data.get("ghiChu") or "").strip()

        if not ten_phong or not ma_lp:
            return False, "Vui lòng nhập đầy đủ Tên phòng và Loại phòng!"
        if not db.session.get(LoaiPhong, ma_lp):
            return False, "Loại phòng không tồn tại!"

        try:
            if is_edit:
                phong = db.session.get(Phong, ma_phong)
                if not phong:
                    return False, f"Không tìm thấy phòng {ma_phong}!"
                dat_tags = re.findall(r"\[DAT:[^\]]+\]", phong.ghiChu or "")
                phong.tenPhong = ten_phong
                phong.maLoaiPhong = ma_lp
                phong.tinhTrang = tinh_trang
                phong.ghiChu = f"{ghi_chu_moi} {' '.join(dat_tags)}".strip()
                msg = f"Đã cập nhật phòng {ten_phong} ({ma_phong})."
            else:
                new_id = ma_phong or cls._next_seq_id(Phong.maPhong, "P", width=3)
                if db.session.get(Phong, new_id):
                    return False, f"Mã phòng {new_id} đã tồn tại!"
                db.session.add(Phong(
                    maPhong=new_id,
                    tenPhong=ten_phong,
                    maLoaiPhong=ma_lp,
                    tinhTrang=tinh_trang,
                    ghiChu=ghi_chu_moi
                ))
                msg = f"Đã thêm phòng mới {ten_phong} ({new_id})."

            db.session.flush()
            cls._sync_room_type_counts()
            db.session.commit()
            return True, msg
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi lưu phòng: {str(e)}"

    @classmethod
    def delete_room(cls, ma_phong):
        phong = db.session.get(Phong, ma_phong)
        if not phong:
            return False, "Không tìm thấy phòng cần xóa!"
        if (phong.tinhTrang or "").strip().lower() in ("có khách", "đang thuê") or phong.ds_chi_tiet_phieu_thue:
            return False, f"Không thể xóa {phong.tenPhong or ma_phong} vì phòng đang có khách hoặc đã có lịch sử thuê phòng!"
        if "[DAT:" in (phong.ghiChu or ""):
            return False, f"Phòng {phong.tenPhong or ma_phong} đang có phiếu đặt trước, vui lòng hủy gán trước khi xóa!"

        try:
            ten = phong.tenPhong or ma_phong
            db.session.delete(phong)
            db.session.flush()
            cls._sync_room_type_counts()
            db.session.commit()
            return True, f"Đã xóa phòng {ten}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xóa phòng: {str(e)}"

    @classmethod
    def save_service(cls, data):
        ma_dv = (data.get("maDichVu") or "").strip().upper()
        ten_dv = (data.get("tenDichVu") or "").strip()
        if not ten_dv:
            return False, "Vui lòng nhập tên dịch vụ!"

        try:
            danh_muc = (data.get("danhMuc") or "Đồ ăn và Thức uống").strip()
            don_gia = max(0, round(float(data.get("donGia") or 0)))
            don_vi_tinh = (data.get("donViTinh") or "Lượt").strip()
            mo_ta = (data.get("moTa") or "").strip()
            trang_thai = bool(data.get("trangThai", True))

            dv = db.session.get(DichVu, ma_dv) if ma_dv else None
            if dv:
                dv.tenDichVu = ten_dv
                dv.danhMuc = danh_muc
                dv.donGia = don_gia
                dv.donViTinh = don_vi_tinh
                dv.moTa = mo_ta
                dv.trangThai = trang_thai
                msg = f"Đã cập nhật dịch vụ {dv.maDichVu} - {ten_dv}."
            else:
                new_id = ma_dv or cls._next_seq_id(DichVu.maDichVu, "DV", width=2)
                if db.session.get(DichVu, new_id):
                    return False, f"Mã dịch vụ {new_id} đã tồn tại!"
                db.session.add(DichVu(
                    maDichVu=new_id,
                    tenDichVu=ten_dv,
                    danhMuc=danh_muc,
                    donGia=don_gia,
                    donViTinh=don_vi_tinh,
                    moTa=mo_ta,
                    trangThai=trang_thai
                ))
                msg = f"Đã thêm dịch vụ mới {new_id} - {ten_dv}."

            db.session.commit()
            return True, msg
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi lưu dịch vụ: {str(e)}"

    @classmethod
    def delete_service(cls, ma_dv):
        dv = db.session.get(DichVu, ma_dv)
        if not dv:
            return False, "Không tìm thấy dịch vụ cần xóa!"
        if dv.ds_dat_dich_vu or dv.ds_su_dung_dich_vu:
            return False, f"Không thể xóa '{dv.tenDichVu}' vì đã phát sinh dữ liệu đặt/sử dụng (bạn có thể chuyển trạng thái sang Ngừng cung cấp)."

        try:
            ten = dv.tenDichVu
            db.session.delete(dv)
            db.session.commit()
            return True, f"Đã xóa dịch vụ {ten}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xóa dịch vụ: {str(e)}"