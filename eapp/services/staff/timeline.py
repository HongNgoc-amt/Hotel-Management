from datetime import timedelta
from eapp.models import PhieuThuePhong


class TimelineMixin:
    @staticmethod
    def _build_booking_timeline_event(b, r, b_start, b_end, don_gia, meta_all):
        meta_b = meta_all.get(b.maPhieuDat, {})
        tien_phong_b = round(max(1, (b_end - b_start).days) * don_gia)
        tien_dv_b = sum(
            round(float(ddv.thanhTien or 0))
            for ctd in b.ds_dat_phong_chi_tiet
            if not ctd.maPhong or ctd.maPhong == r.maPhong
            for ddv in ctd.ds_dat_dich_vu
        )
        return {
            "id": f"BK-{b.maPhieuDat}-{r.maPhong}",
            "type": "BOOKING",
            "code": b.maPhieuDat,
            "maPhieuDat": b.maPhieuDat,
            "maPhong": r.maPhong,
            "maLoaiPhong": r.maLoaiPhong,
            "guest": b.khach_hang.hoTen if b.khach_hang else "Khách đặt trước",
            "ngayLap": b.ngayDat.strftime("%d/%m/%Y") if b.ngayDat else "-",
            "startISO": b_start.isoformat(),
            "endISO": b_end.isoformat(),
            "ngayDen": b_start.strftime("%d/%m/%Y"),
            "ngayDi": b_end.strftime("%d/%m/%Y"),
            "datTruoc": round(float(b.datTruoc if b.datTruoc is not None else (meta_b.get("datTruoc") or 0))), #Không sài
            "tienPhong": tien_phong_b,
            "tienDichVu": tien_dv_b,
            "tongTien": round(float(b.tongTien or (tien_phong_b + tien_dv_b))),
            "ghiChu": b.ghiChu or meta_b.get("ghiChu") or ""
        }

    @staticmethod
    def _build_maint_timeline_event(r, today, clean_note):
        end_maint = today + timedelta(days=2)
        return {
            "id": f"MAINT-{r.maPhong}",
            "type": "MAINTENANCE",
            "code": r.maPhong,
            "maPhong": r.maPhong,
            "maLoaiPhong": r.maLoaiPhong,
            "guest": clean_note or "Đang bảo trì / sửa chữa",
            "ngayLap": today.strftime("%d/%m/%Y"),
            "startISO": today.isoformat(),
            "endISO": end_maint.isoformat(),
            "ngayDen": today.strftime("%d/%m/%Y"),
            "ngayDi": end_maint.strftime("%d/%m/%Y"),
            "datTruoc": 0,
            "tienPhong": 0,
            "tienDichVu": 0,
            "tongTien": 0,
            "ghiChu": clean_note or "Phòng sửa"
        }

    @staticmethod
    def _build_stay_timeline_event(pt, r, guest_name, n_den, n_di, ngay_den_str, ngay_di_str, dat_truoc, tien_phong, tien_dich_vu, clean_note):
        return {
            "id": f"STAY-{pt.maPhieuThue}-{r.maPhong}",
            "type": "STAY",
            "code": pt.maPhieuThue,
            "maPhieuThue": pt.maPhieuThue,
            "maPhong": r.maPhong,
            "maLoaiPhong": r.maLoaiPhong,
            "guest": guest_name or "Khách đang ở",
            "ngayLap": pt.phieu_dat.ngayDat.strftime("%d/%m/%Y") if (pt.phieu_dat and pt.phieu_dat.ngayDat) else ngay_den_str,
            "startISO": n_den.isoformat(),
            "endISO": max(n_di, n_den + timedelta(days=1)).isoformat(),
            "ngayDen": ngay_den_str,
            "ngayDi": ngay_di_str,
            "datTruoc": dat_truoc,
            "tienPhong": tien_phong,
            "tienDichVu": tien_dich_vu,
            "tongTien": tien_phong + tien_dich_vu,
            "ghiChu": clean_note
        }

    @staticmethod
    def _get_checked_out_timeline_events(today):
        events = []
        checked_out_rentals = (
            PhieuThuePhong.query.filter_by(trangThai="Đã trả")
            .order_by(PhieuThuePhong.ngayTraPhong.desc())
            .limit(60)
            .all()
        )
        for pt in checked_out_rentals:
            hd = pt.hoa_don
            kh_name = pt.phieu_dat.khach_hang.hoTen if (pt.phieu_dat and pt.phieu_dat.khach_hang) else "Khách đã trả"
            for ct in pt.ds_chi_tiet_phieu_thue:
                if ct.ds_khach_thue_chi_tiet and ct.ds_khach_thue_chi_tiet[0].khach_hang:
                    kh_name = ct.ds_khach_thue_chi_tiet[0].khach_hang.hoTen or kh_name
                n_den = pt.ngayNhanPhong or today
                n_di = pt.ngayTraPhong or n_den
                events.append({
                    "id": f"OUT-{pt.maPhieuThue}-{ct.maPhong}",
                    "type": "CHECKED_OUT",
                    "code": hd.maHoaDon if hd else pt.maPhieuThue,
                    "maPhieuThue": pt.maPhieuThue,
                    "maPhong": ct.maPhong,
                    "maLoaiPhong": ct.phong.maLoaiPhong if ct.phong else "",
                    "guest": kh_name,
                    "ngayLap": hd.ngayThanhToan.strftime("%d/%m/%Y") if (hd and hd.ngayThanhToan) else n_di.strftime("%d/%m/%Y"),
                    "startISO": n_den.isoformat(),
                    "endISO": (n_di if n_di > n_den else (n_den + timedelta(days=1))).isoformat(),
                    "ngayDen": n_den.strftime("%d/%m/%Y"),
                    "ngayDi": n_di.strftime("%d/%m/%Y"),
                    "datTruoc": round(float(pt.phieu_dat.datTruoc or 0)) if pt.phieu_dat else 0,
                    "tienPhong": round(float(hd.tienPhong or 0)) if hd else 0,
                    "tienDichVu": round(float(hd.tienDichVu or 0)) if hd else 0,
                    "tienPhuThu": round(float(hd.tienPhuThu or 0)) if hd else 0,
                    "tongTien": round(float(hd.tongTien or 0)) if hd else 0,
                    "ghiChu": "Đã thanh toán & trả phòng"
                })
        return events