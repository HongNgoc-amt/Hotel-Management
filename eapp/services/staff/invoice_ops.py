from datetime import date, timedelta
from eapp import db
from eapp.models import PhieuThuePhong, HoaDon
from eapp.services.staff.base import StaffBaseService


class InvoiceOpsMixin(StaffBaseService):
    @classmethod
    def checkout_rental(cls, ma_phieu_thue, staff_user, so_khach=2, co_khach_nuoc_ngoai=False):
        pt = db.session.get(PhieuThuePhong, ma_phieu_thue)
        if not pt or pt.hoa_don is not None:
            return False, "Phiếu thuê không tồn tại hoặc đã xuất hóa đơn!"

        ngay_tra = date.today()
        so_dem = max(1, (ngay_tra - (pt.ngayNhanPhong or ngay_tra)).days)
        rules = cls._get_hotel_rules()
        ty_le_phu_thu = rules["tyLePhuThuRatio"]
        he_so_nn = rules["heSoNuocNgoai"]
        so_khach_chuan = rules["soKhachChuan"]

        tien_phong_goc = 0.0
        tong_phu_thu = 0.0
        ds_ctpt = list(pt.ds_chi_tiet_phieu_thue)

        for ct in ds_ctpt:
            base_ct = so_dem * (float(ct.phong.loai_phong.donGia or 0) if (ct.phong and ct.phong.loai_phong) else 0.0)
            tien_phong_goc += base_ct

            db_guests = [kt.khach_hang for kt in ct.ds_khach_thue_chi_tiet if kt.khach_hang]
            room_guests = so_khach if (len(ds_ctpt) == 1 and so_khach) else max(len(db_guests), 1)
            room_foreign = co_khach_nuoc_ngoai if len(ds_ctpt) == 1 else any(
                kh.loai_khach and float(kh.loai_khach.heSo or 1) > 1 for kh in db_guests
            )

            pt_khach = base_ct * ty_le_phu_thu if room_guests > so_khach_chuan else 0.0
            pt_nn = (base_ct + pt_khach) * (he_so_nn - 1.0) if room_foreign else 0.0
            tong_phu_thu += (pt_khach + pt_nn)

        tien_dich_vu = sum(float(sddv.thanhTien or 0) for ct in ds_ctpt for sddv in ct.ds_su_dung_dich_vu)

        tien_phong = round(tien_phong_goc)
        tien_dich_vu = round(tien_dich_vu)
        tien_phu_thu = round(tong_phu_thu)
        tong_tien = tien_phong + tien_dich_vu + tien_phu_thu
        ma_nv = staff_user.nhan_vien.maNV if getattr(staff_user, "nhan_vien", None) else None

        try:
            hd_id = cls._next_seq_id(HoaDon.maHoaDon, "HD")
            db.session.add(HoaDon(
                maHoaDon=hd_id,
                maPhieuThue=pt.maPhieuThue,
                maNV=ma_nv,
                ngayThanhToan=ngay_tra,
                tienPhong=tien_phong,
                tienDichVu=tien_dich_vu,
                tienPhuThu=tien_phu_thu,
                tongTien=tong_tien,
                trangThai="Đã thanh toán"
            ))
            pt.ngayTraPhong, pt.trangThai = ngay_tra, "Đã trả"
            for ctpt in ds_ctpt:
                if ctpt.phong:
                    ctpt.phong.tinhTrang = "Phòng bẩn"

            db.session.commit()
            return True, f"Trả phòng & lập hóa đơn {hd_id} thành công! Tổng thu: {tong_tien:,.0f} VNĐ (Phụ thu: {tien_phu_thu:,.0f} VNĐ)."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xuất hóa đơn: {str(e)}"

    @classmethod
    def update_invoice(cls, ma_hoa_don, data):
        hd = db.session.get(HoaDon, ma_hoa_don)
        if not hd:
            return False, "Không tìm thấy hóa đơn cần sửa!"
        try:
            tien_phu_thu = max(0, round(float(data.get("tienPhuThu") or 0)))
            giam_gia = max(0, round(float(data.get("giamGia") or 0)))
            ghi_chu = (data.get("ghiChu") or "").strip()

            hd.tienPhuThu = tien_phu_thu
            hd.tongTien = max(0, round(float(hd.tienPhong or 0)) + round(float(hd.tienDichVu or 0)) + tien_phu_thu - giam_gia)

            if hd.phieu_thue and hd.phieu_thue.phieu_dat:
                hd.phieu_thue.phieu_dat.chietKhau = giam_gia
                hd.phieu_thue.phieu_dat.ghiChu = ghi_chu

            meta_all = cls._load_booking_meta()
            meta_all[f"INV_{ma_hoa_don}"] = {"chietKhau": giam_gia, "ghiChu": ghi_chu}
            cls._save_booking_meta(meta_all)

            db.session.commit()
            return True, f"Đã cập nhật hóa đơn {ma_hoa_don}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi cập nhật hóa đơn: {str(e)}"

    @classmethod
    def reopen_invoice_stay(cls, ma_hoa_don):
        """Ở lại: mở lại hóa đơn khi khách trả nhầm hoặc muốn ở tiếp."""
        hd = db.session.get(HoaDon, ma_hoa_don)
        if not hd:
            return False, "Không tìm thấy hóa đơn!"
        pt = hd.phieu_thue
        if not pt:
            return False, "Hóa đơn không gắn với phiếu thuê hợp lệ!"

        try:
            for ct in pt.ds_chi_tiet_phieu_thue:
                p_obj = ct.phong
                if not p_obj:
                    continue
                other_active = cls._get_active_ctpt(p_obj.maPhong)
                if other_active and other_active.maPhieuThue != pt.maPhieuThue:
                    return False, f"Phòng {p_obj.tenPhong or p_obj.maPhong} hiện đã có khách khác nhận phòng, không thể mở lại!"

            for ct in pt.ds_chi_tiet_phieu_thue:
                if ct.phong:
                    ct.phong.tinhTrang = "Có khách"

            pt.trangThai = "Đang thuê"
            if pt.ngayTraPhong and pt.ngayTraPhong <= date.today():
                pt.ngayTraPhong = date.today() + timedelta(days=1)

            db.session.delete(hd)
            db.session.commit()
            return True, f"Đã mở lại phiếu thuê {pt.maPhieuThue} sang trạng thái Đang ở."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi mở lại hóa đơn: {str(e)}"

    @classmethod
    def delete_invoices(cls, invoice_ids):
        """Xóa các hóa đơn đã trả (khôi phục phiếu thuê về Đang thuê để lễ tân xử lý lại)."""
        if not invoice_ids:
            return False, "Vui lòng tích chọn ít nhất một hóa đơn đã trả để xóa!"
        try:
            deleted = 0
            meta_all = cls._load_booking_meta()
            for hd_id in invoice_ids:
                hd = db.session.get(HoaDon, hd_id)
                if not hd:
                    continue
                pt = hd.phieu_thue
                if pt:
                    busy = any(
                        cls._get_active_ctpt(ct.maPhong) and cls._get_active_ctpt(ct.maPhong).maPhieuThue != pt.maPhieuThue
                        for ct in pt.ds_chi_tiet_phieu_thue if ct.maPhong
                    )
                    if busy:
                        return False, f"Không thể xóa {hd_id} vì phòng của phiếu này đang có khách khác ở!"
                    for ct in pt.ds_chi_tiet_phieu_thue:
                        if ct.phong:
                            ct.phong.tinhTrang = "Có khách"
                    pt.trangThai = "Đang thuê"
                db.session.delete(hd)
                meta_all.pop(f"INV_{hd_id}", None)
                deleted += 1

            db.session.commit()
            cls._save_booking_meta(meta_all)
            return True, f"Đã xóa {deleted} hóa đơn phòng."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xóa hóa đơn: {str(e)}"