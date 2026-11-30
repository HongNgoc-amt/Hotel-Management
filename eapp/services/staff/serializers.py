from datetime import date, timedelta
from eapp.models import PhieuThuePhong


class StaffSerializerMixin:
    @staticmethod
    def _serialize_bookings(all_bookings_raw, meta_all, rooms_by_booking, today):
        result = []
        for b in all_bookings_raw:
            m = meta_all.get(b.maPhieuDat, {})
            kh = b.khach_hang
            assigned_rooms = rooms_by_booking.get(b.maPhieuDat, [])
            phong_text = (
                ", ".join(rm.tenPhong or rm.maPhong for rm in assigned_rooms)
                if assigned_rooms else ", ".join(
                    f"{ct.phong.tenPhong if ct.phong else (ct.loai_phong.tenLoai if ct.loai_phong else ct.maLoaiPhong)} (x{ct.soLuong})"
                    for ct in b.ds_dat_phong_chi_tiet
                )
            )

            s_iso = b.ngayNhan.isoformat() if b.ngayNhan else today.isoformat()
            e_iso = b.ngayTra.isoformat() if b.ngayTra else (today + timedelta(days=1)).isoformat()

            pre_services, pre_services_raw, db_lines = [], [], []
            for ct in b.ds_dat_phong_chi_tiet:
                ct_sv = []
                for ddv in ct.ds_dat_dich_vu:
                    if ddv.dich_vu:
                        ct_sv.append(f"{ddv.dich_vu.tenDichVu} (x{ddv.soLuong})")
                        pre_services_raw.append({
                            "maDichVu": ddv.maDichVu,
                            "tenDichVu": ddv.dich_vu.tenDichVu,
                            "donGia": round(float(ddv.donGia or ddv.dich_vu.donGia or 0)),
                            "soLuong": int(ddv.soLuong or 1)
                        })
                pre_services.extend(ct_sv)
                db_lines.append({
                    "maChiTietDat": ct.maChiTietDat,
                    "maLoaiPhong": ct.maLoaiPhong,
                    "maPhong": ct.maPhong or "",
                    "soLuong": ct.soLuong or 1,
                    "donGia": round(float(ct.donGia or 0)),
                    "nguoiLon": ct.nguoiLon or 1,
                    "treEm": ct.treEm or 0,
                    "ngayDen": ct.ngayDen.isoformat() if ct.ngayDen else s_iso,
                    "ngayDi": ct.ngayDi.isoformat() if ct.ngayDi else e_iso,
                    "tenKhachPhong": ct.tenKhachPhong or "",
                    "services": ct_sv
                })

            saved_lines = db_lines if db_lines else (m.get("lines") or [])
            nguoi_lon = sum(x["nguoiLon"] for x in saved_lines) if saved_lines else int(m.get("nguoiLon") or 2)
            tre_em = sum(x["treEm"] for x in saved_lines) if saved_lines else int(m.get("treEm") or 0)
            has_specific_room = any(x.get("maPhong") for x in saved_lines) or bool(assigned_rooms)

            dat_truoc_val = round(float(b.datTruoc)) if b.datTruoc is not None else round(float(m.get("datTruoc") or 0))
            nguon_val = b.nguon or m.get("nguon") or "Đặt trực tiếp"
            loai_hinh_val = b.loaiHinh or m.get("loaiHinh") or "Tự động"
            ck_val = float(b.chietKhau) if b.chietKhau is not None else float(m.get("chietKhau") or 0)
            ck_loai_val = b.chietKhauLoai or m.get("chietKhauLoai") or "VND"
            ghi_chu_val = b.ghiChu if b.ghiChu is not None else (m.get("ghiChu") or "")

            display_guest = next((x["tenKhachPhong"] for x in saved_lines if x.get("tenKhachPhong")), "") or (kh.hoTen if kh else "")
            loai_khach_code = "NUOC_NGOAI" if (kh and kh.loai_khach and float(kh.loai_khach.heSo or 1) > 1) else "NOI_DIA"

            result.append({
                "maPhieuDat": b.maPhieuDat,
                "ngayLap": b.ngayDat.strftime("%d/%m/%Y") if b.ngayDat else "",
                "ngayDatISO": b.ngayDat.isoformat() if b.ngayDat else "",
                "maKhachHang": kh.maKhachHang if kh else "",
                "khachHang": display_guest,
                "soDienThoai": kh.soDienThoai if kh else "",
                "email": kh.email if kh else "",
                "diaChi": kh.diaChi if kh else "",
                "cmnd": kh.cmnd if kh else "",
                "maLoaiKhach": kh.maLoaiKhach if kh else "",
                "loaiKhach": loai_khach_code,
                "phongText": phong_text,
                "firstMaPhong": assigned_rooms[0].maPhong if assigned_rooms else next((x["maPhong"] for x in saved_lines if x.get("maPhong")), ""),
                "nguoiLon": nguoi_lon,
                "treEm": tre_em,
                "nguoiText": f"{nguoi_lon}/{tre_em}",
                "ngayDen": b.ngayNhan.strftime("%d/%m/%Y") if b.ngayNhan else "",
                "ngayDi": b.ngayTra.strftime("%d/%m/%Y") if b.ngayTra else "",
                "ngayNhanISO": s_iso,
                "ngayTraISO": e_iso,
                "tongTien": round(float(b.tongTien or 0)),
                "datTruoc": dat_truoc_val,
                "nguon": nguon_val,
                "loaiHinh": loai_hinh_val,
                "chietKhau": ck_val,
                "chietKhauLoai": ck_loai_val,
                "byRoomType": bool(m.get("byRoomType", not has_specific_room)),
                "ghiChu": ghi_chu_val,
                "services": pre_services,
                "servicesText": ", ".join(pre_services),
                "services_raw": pre_services_raw,
                "trangThai": b.trangThai,
                "trangThaiLabel": {1: "Chưa nhận", 2: "Đã nhận", 0: "Đã hủy"}.get(b.trangThai, "Đã hủy"),
                "lines": saved_lines
            })
        return result

    @staticmethod
    def _serialize_invoices(meta_all, hotel_rules):
        today = date.today()
        result = []
        rentals = PhieuThuePhong.query.order_by(
            PhieuThuePhong.ngayNhanPhong.desc(),
            PhieuThuePhong.maPhieuThue.desc()
        ).all()

        for pt in rentals:
            hd = pt.hoa_don
            pd = pt.phieu_dat
            meta_pd = meta_all.get(pt.maPhieuDat, {}) if pt.maPhieuDat else {}
            meta_inv = meta_all.get(f"INV_{hd.maHoaDon}", {}) if hd else {}
            is_checked_out = (hd is not None) or ((pt.trangThai or "").strip().lower() in ("đã trả", "da tra"))

            rooms_arr, room_ids, rooms_detail, services_detail, guests_detail = [], [], [], [], []
            rep_name = rep_phone = rep_cmnd = rep_addr = ""
            total_guests = 0
            has_foreign = False
            calc_tien_phong = calc_tien_dv = 0.0

            n_den = pt.ngayNhanPhong or today
            hd_pay_date = None
            if hd and hd.ngayThanhToan:
                hd_pay_date = hd.ngayThanhToan.date() if hasattr(hd.ngayThanhToan, "date") else hd.ngayThanhToan
            n_di = (hd_pay_date or pt.ngayTraPhong) or (n_den + timedelta(days=1))
            so_dem = max(1, (n_di - n_den).days)

            for ct in pt.ds_chi_tiet_phieu_thue:
                p_obj = ct.phong
                ten_p = (p_obj.tenPhong or p_obj.maPhong) if p_obj else ct.maPhong
                if p_obj:
                    rooms_arr.append(ten_p)
                    room_ids.append(p_obj.maPhong)
                    rooms_detail.append({
                        "maPhong": p_obj.maPhong,
                        "tenPhong": ten_p
                    })

                ct_guests = ct.ds_khach_thue_chi_tiet or []
                cnt_g = max(1, len(ct_guests))
                total_guests += len(ct_guests)
                ct_foreign = False
                for kt in ct_guests:
                    kh_item = kt.khach_hang
                    if not kh_item:
                        continue
                    is_nn = bool(kh_item.loai_khach and float(kh_item.loai_khach.heSo or 1) > 1)
                    loai_kh_label = (
                        kh_item.loai_khach.tenLoaiKhach
                        if (kh_item.loai_khach and getattr(kh_item.loai_khach, "tenLoaiKhach", None))
                        else ("Khách nước ngoài" if is_nn else "Khách nội địa")
                    )
                    guests_detail.append({
                        "maKhachHang": kh_item.maKhachHang or "",
                        "maPhong": p_obj.maPhong if p_obj else ct.maPhong,
                        "tenPhong": ten_p,
                        "hoTen": kh_item.hoTen or "",
                        "loaiKhach": loai_kh_label,
                        "loaiKhachCode": "NUOC_NGOAI" if is_nn else "NOI_DIA",
                        "cmnd": kh_item.cmnd or "",
                        "diaChi": kh_item.diaChi or "",
                        "sdt": kh_item.soDienThoai or ""
                    })
                    if not rep_name and kh_item.hoTen:
                        rep_name = kh_item.hoTen
                        rep_phone = kh_item.soDienThoai or ""
                        rep_cmnd = kh_item.cmnd or ""
                        rep_addr = kh_item.diaChi or ""
                    if is_nn:
                        ct_foreign = True
                        has_foreign = True

                dg = float(p_obj.loai_phong.donGia or 0) if (p_obj and p_obj.loai_phong) else 0.0
                tp_line = so_dem * dg
                if cnt_g > hotel_rules["soKhachChuan"]:
                    tp_line *= (1 + hotel_rules["tyLePhuThuRatio"])
                if ct_foreign:
                    tp_line *= hotel_rules["heSoNuocNgoai"]
                calc_tien_phong += tp_line

                for sddv in ct.ds_su_dung_dich_vu:
                    tt = round(float(sddv.thanhTien or 0))
                    calc_tien_dv += tt
                    services_detail.append({
                        "maSuDungDV": sddv.maSuDungDV,
                        "tenDichVu": sddv.dich_vu.tenDichVu if sddv.dich_vu else sddv.maDichVu,
                        "soLuong": int(sddv.soLuong or 1),
                        "donGia": round(float(sddv.donGia or 0)),
                        "thanhTien": tt
                    })

            if not rep_name and pd and pd.khach_hang:
                rep_name = pd.khach_hang.hoTen or "Khách lẻ"
                rep_phone = pd.khach_hang.soDienThoai or ""
                rep_cmnd = pd.khach_hang.cmnd or ""
                rep_addr = pd.khach_hang.diaChi or ""
            rep_name = rep_name or "Khách lẻ"
            total_guests = max(1, total_guests)

            dat_truoc = round(float(pd.datTruoc)) if (pd and pd.datTruoc is not None) else round(float(meta_pd.get("datTruoc") or 0))
            nguon = (pd.nguon if pd and pd.nguon else meta_pd.get("nguon")) or "Khách vãng lai"
            chiet_khau = round(float(pd.chietKhau or 0)) if pd else round(float(meta_inv.get("chietKhau") or 0))

            if hd:
                so_phieu = hd.maHoaDon
                ngay_lap_dt = hd.ngayThanhToan
                if hasattr(ngay_lap_dt, "hour"):
                    ngay_lap_str = ngay_lap_dt.strftime("%d/%m/%Y %H:%M")
                    ngay_lap_iso = ngay_lap_dt.date().isoformat()
                elif ngay_lap_dt:
                    ngay_lap_str = ngay_lap_dt.strftime("%d/%m/%Y")
                    ngay_lap_iso = ngay_lap_dt.isoformat()
                else:
                    ngay_lap_str = n_di.strftime("%d/%m/%Y")
                    ngay_lap_iso = n_di.isoformat()

                tien_phong = round(float(hd.tienPhong if hd.tienPhong is not None else calc_tien_phong))
                tien_dv = round(float(hd.tienDichVu if hd.tienDichVu is not None else calc_tien_dv))
                tien_phu_thu = round(float(hd.tienPhuThu or 0))
                tong_tien = round(float(hd.tongTien if hd.tongTien is not None else (tien_phong + tien_dv + tien_phu_thu)))
                ghi_chu = meta_inv.get("ghiChu") or (pd.ghiChu if pd and pd.ghiChu else "") or ""
            else:
                so_phieu = pt.maPhieuThue
                ngay_lap_str = n_den.strftime("%d/%m/%Y")
                ngay_lap_iso = n_den.isoformat()
                tien_phong = round(calc_tien_phong)
                tien_dv = round(calc_tien_dv)
                tien_phu_thu = 0
                tong_tien = tien_phong + tien_dv
                ghi_chu = (pd.ghiChu if pd and pd.ghiChu else "") or ""

            con_no = max(0, tong_tien - chiet_khau - dat_truoc) if not is_checked_out else 0

            result.append({
                "id": so_phieu,
                "soPhieu": so_phieu,
                "maHoaDon": hd.maHoaDon if hd else "",
                "maPhieuThue": pt.maPhieuThue,
                "maPhieuDat": pt.maPhieuDat or "",
                "ngayLap": ngay_lap_str,
                "ngayLapISO": ngay_lap_iso,
                "khachHang": rep_name,
                "soDienThoai": rep_phone,
                "cmnd": rep_cmnd,
                "diaChi": rep_addr,
                "phongText": ", ".join(rooms_arr) or "-",
                "firstMaPhong": room_ids[0] if room_ids else "",
                "nguoiLon": total_guests,
                "treEm": 0,
                "nguoiText": f"{total_guests}/0",
                "ngayDen": n_den.strftime("%d/%m/%Y"),
                "ngayDi": n_di.strftime("%d/%m/%Y"),
                "ngayDenISO": n_den.isoformat(),
                "ngayDiISO": n_di.isoformat(),
                "soDem": so_dem,
                "tienPhong": tien_phong,
                "tienDichVu": tien_dv,
                "tienPhuThu": tien_phu_thu,
                "tongTien": tong_tien,
                "chietKhau": chiet_khau,
                "datTruoc": dat_truoc,
                "conNo": con_no,
                "nguon": nguon,
                "hasForeign": has_foreign,
                "ghiChu": ghi_chu,
                "rooms": rooms_detail,
                "guests": guests_detail,
                "services": services_detail,
                "trangThai": "DA_TRA" if is_checked_out else "DANG_O",
                "trangThaiLabel": "Đã trả" if is_checked_out else "Đang ở"
            })

        return result