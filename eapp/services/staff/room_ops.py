from datetime import date
from eapp import db
from eapp.models import Phong, PhieuThuePhong, SuDungDichVu, DichVu
from eapp.services.staff.base import StaffBaseService


class RoomOpsMixin(StaffBaseService):
    @classmethod
    def update_room_status(cls, ma_phong, action, note=""):
        phong = db.session.get(Phong, ma_phong)
        if not phong:
            return False, "Không tìm thấy phòng!"
        ten = phong.tenPhong or ma_phong
        try:
            if action == "DIRTY":
                phong.tinhTrang = "Phòng bẩn"
                msg = f"Đã đánh dấu {ten} là Phòng bẩn."
            elif action == "CLEAN":
                has_guest = bool(cls._get_active_ctpt(ma_phong))
                phong.tinhTrang = "Có khách" if has_guest else "Trống"
                msg = f"Đã dọn sạch {ten} ({'Khách đang ở' if has_guest else 'Sẵn sàng đón khách'})."
            elif action == "MAINTENANCE":
                if cls._get_active_ctpt(ma_phong):
                    return False, "Phòng đang có khách, không thể chuyển sang Phòng sửa!"
                phong.tinhTrang = "Phòng sửa"
                if note:
                    assignments, _ = cls._parse_room_note(phong.ghiChu)
                    phong.ghiChu = cls._build_room_note(note.strip(), assignments)
                msg = f"Đã chuyển {ten} sang trạng thái Phòng sửa."
            else:
                return False, "Thao tác không hợp lệ!"

            db.session.commit()
            return True, msg
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi cập nhật trạng thái: {str(e)}"

    @classmethod
    def update_room_info(cls, ma_phong, ten_phong, ma_loai_phong, ghi_chu, tinh_trang):
        phong = db.session.get(Phong, ma_phong)
        if not phong:
            return False, "Không tìm thấy phòng!"
        try:
            assignments, _ = cls._parse_room_note(phong.ghiChu)
            if ten_phong:
                phong.tenPhong = ten_phong.strip()
            if ma_loai_phong:
                phong.maLoaiPhong = ma_loai_phong
            phong.ghiChu = cls._build_room_note((ghi_chu or "").strip(), assignments)
            if tinh_trang:
                phong.tinhTrang = tinh_trang
            db.session.commit()
            return True, f"Đã cập nhật thông tin phòng {phong.tenPhong or ma_phong}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi cập nhật thông tin phòng: {str(e)}"

    @classmethod
    def add_room_service(cls, ma_phong, ma_dich_vu, so_luong):
        ctpt = cls._get_active_ctpt(ma_phong)
        dv = db.session.get(DichVu, ma_dich_vu)
        if not ctpt or not dv:
            return False, "Phòng chưa nhận khách hoặc dịch vụ không tồn tại!"

        qty = max(1, int(so_luong or 1))
        don_gia = float(dv.donGia or 0)
        try:
            db.session.add(SuDungDichVu(
                maSuDungDV=cls._next_seq_id(SuDungDichVu.maSuDungDV, "SDDV"),
                maChiTietPhieuThue=ctpt.maChiTietPhieuThue,
                maDichVu=dv.maDichVu,
                soLuong=qty,
                donGia=don_gia,
                thanhTien=round(qty * don_gia)
            ))
            db.session.commit()
            return True, f"Đã thêm {qty} x {dv.tenDichVu} vào phòng."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi thêm dịch vụ: {str(e)}"

    @staticmethod
    def delete_room_service(ma_sd_dv):
        item = db.session.get(SuDungDichVu, ma_sd_dv)
        if not item:
            return False, "Không tìm thấy phiếu dịch vụ!"
        try:
            db.session.delete(item)
            db.session.commit()
            return True, "Đã xóa dịch vụ khỏi phòng."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xóa dịch vụ: {str(e)}"

    @classmethod
    def transfer_or_update_stay(cls, ma_phong, target_ma_phong, new_checkout_iso, guest_name=""):
        ctpt = cls._get_active_ctpt(ma_phong)
        if not ctpt:
            return False, "Không tìm thấy phiếu thuê đang hoạt động!"

        pt, old_phong = ctpt.phieu_thue, ctpt.phong
        try:
            if new_checkout_iso:
                pt.ngayTraPhong = date.fromisoformat(new_checkout_iso)
            if guest_name and ctpt.ds_khach_thue_chi_tiet:
                kh = ctpt.ds_khach_thue_chi_tiet[0].khach_hang
                if kh:
                    kh.hoTen = guest_name.strip()

            if target_ma_phong and target_ma_phong != ma_phong:
                new_phong = db.session.get(Phong, target_ma_phong)
                if not new_phong or cls._get_active_ctpt(target_ma_phong):
                    return False, "Phòng chuyển đến không hợp lệ hoặc đang có khách!"
                ctpt.maPhong = new_phong.maPhong
                if old_phong:
                    old_phong.tinhTrang = "Phòng bẩn"
                new_phong.tinhTrang = "Có khách"
                db.session.commit()
                return True, f"Đã chuyển khách sang {new_phong.tenPhong or target_ma_phong}!"

            db.session.commit()
            return True, "Đã cập nhật thông tin lưu trú thành công!"
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi cập nhật lưu trú: {str(e)}"

    @classmethod
    def group_action(cls, ma_phong, mode, target_ma_phong=""):
        ctpt = cls._get_active_ctpt(ma_phong)
        if not ctpt:
            return False, "Phòng chưa có khách!"
        pt = ctpt.phieu_thue
        try:
            if mode == "SPLIT":
                if len(pt.ds_chi_tiet_phieu_thue) <= 1:
                    return False, "Phòng này không nằm trong đoàn nhiều phòng!"
                new_pt_id = cls._next_seq_id(PhieuThuePhong.maPhieuThue, "PT")
                db.session.add(PhieuThuePhong(
                    maPhieuThue=new_pt_id,
                    maNV=pt.maNV,
                    ngayNhanPhong=pt.ngayNhanPhong,
                    ngayTraPhong=pt.ngayTraPhong,
                    trangThai="Đang thuê"
                ))
                db.session.flush()
                ctpt.maPhieuThue = new_pt_id
                db.session.commit()
                return True, f"Đã tách phòng thành phiếu riêng {new_pt_id}."

            if mode == "MERGE":
                target_ctpt = cls._get_active_ctpt(target_ma_phong)
                if not target_ctpt or target_ctpt.maPhieuThue == pt.maPhieuThue:
                    return False, "Vui lòng chọn một phòng đang có khách khác để gộp đoàn!"
                old_pt = target_ctpt.phieu_thue
                for item in list(old_pt.ds_chi_tiet_phieu_thue):
                    item.maPhieuThue = pt.maPhieuThue
                db.session.flush()
                db.session.delete(old_pt)
                db.session.commit()
                return True, f"Đã gộp đoàn vào phiếu {pt.maPhieuThue}!"

            return False, "Thao tác đoàn không hợp lệ!"
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi thao tác đoàn: {str(e)}"