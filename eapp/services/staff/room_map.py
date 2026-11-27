from datetime import date, timedelta
from eapp import db
from eapp.models import (
    Phong, LoaiPhong, PhieuDatPhong, PhieuThuePhong,
    DichVu, KhachHang
)
from eapp.services.staff.base import StaffBaseService


class RoomMapMixin(StaffBaseService):
    @classmethod
    def _release_expired_bookings(cls):
        """Tự động hủy & giải phóng phòng đối với các phiếu đặt quá ngày nhận mà khách không đến (No-show)."""
        today = date.today()
        expired_bookings = PhieuDatPhong.query.filter(
            PhieuDatPhong.trangThai == 1,
            PhieuDatPhong.ngayNhan < today
        ).all()

        if not expired_bookings:
            return

        expired_ids = {b.maPhieuDat for b in expired_bookings}
        for b in expired_bookings:
            b.trangThai = 0
            note_old = b.ghiChu or ""
            if "[Quá hạn nhận]" not in note_old:
                b.ghiChu = f"{note_old} [Quá hạn nhận - Tự động hủy]".strip()

        tagged_rooms = Phong.query.filter(Phong.ghiChu.ilike("%[DAT:%")).all()
        for r in tagged_rooms:
            assignments, clean_note = cls._parse_room_note(r.ghiChu)
            new_assignments = [a for a in assignments if a.get("maPhieuDat") not in expired_ids]
            if len(new_assignments) != len(assignments):
                r.ghiChu = cls._build_room_note(clean_note, new_assignments)
                if not new_assignments and (r.tinhTrang or "").strip().lower() in ("phòng đặt", "phong dat"):
                    r.tinhTrang = "Trống"

        db.session.commit()

    @classmethod
    def get_room_map_data(cls, keyword="", status_filter="", floor_filter=""):
        cls._release_expired_bookings()
        today = date.today()
        hotel_rules = cls._get_hotel_rules()

        all_rooms = Phong.query.order_by(Phong.maPhong.asc()).all()
        loai_phongs = LoaiPhong.query.all()
        dich_vus = DichVu.query.filter_by(trangThai=True).all()
        customers = KhachHang.query.order_by(KhachHang.hoTen.asc()).all()
        meta_all = cls._load_booking_meta()

        pending_bookings = PhieuDatPhong.query.filter_by(trangThai=1).order_by(PhieuDatPhong.ngayNhan.asc()).all()
        pending_map = {b.maPhieuDat: b for b in pending_bookings}
        assigned_booking_ids, rooms_by_booking = set(), {}

        counts = {"ALL": len(all_rooms), "TRONG": 0, "CO_KHACH": 0, "PHONG_BAN": 0, "DANG_SUA": 0, "DA_DAT": 0}
        floors_dict, timeline_events = {}, []

        for r in all_rooms:
            active_ctpt = cls._get_active_ctpt(r.maPhong)
            assignments, clean_note = cls._parse_room_note(r.ghiChu)
            today_booking = None
            don_gia = float(r.loai_phong.donGia or 0) if r.loai_phong else 0.0
            max_cap = int(getattr(r.loai_phong, "sucChuaToiDa", None) or hotel_rules["soKhachToiDa"] or 4)

            # 1. Sự kiện Đặt phòng chưa nhận
            for a in assignments:
                b = pending_map.get(a["maPhieuDat"])
                if not b:
                    continue
                assigned_booking_ids.add(b.maPhieuDat)
                rooms_by_booking.setdefault(b.maPhieuDat, []).append(r)

                b_start = date.fromisoformat(a["start"]) if a.get("start") else b.ngayNhan
                b_end = date.fromisoformat(a["end"]) if a.get("end") else b.ngayTra
                if b_start and b_end:
                    if b_start <= today <= b_end and not today_booking:
                        today_booking = b
                    meta_b = meta_all.get(b.maPhieuDat, {})
                    tien_phong_b = round(max(1, (b_end - b_start).days) * don_gia)
                    tien_dv_b = sum(
                        round(float(ddv.thanhTien or 0))
                        for ctd in b.ds_dat_phong_chi_tiet
                        if not ctd.maPhong or ctd.maPhong == r.maPhong
                        for ddv in ctd.ds_dat_dich_vu
                    )
                    timeline_events.append({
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
                        "datTruoc": round(float(b.datTruoc if b.datTruoc is not None else (meta_b.get("datTruoc") or 0))),
                        "tienPhong": tien_phong_b,
                        "tienDichVu": tien_dv_b,
                        "tongTien": round(float(b.tongTien or (tien_phong_b + tien_dv_b))),
                        "ghiChu": b.ghiChu or meta_b.get("ghiChu") or ""
                    })

            raw_status = (r.tinhTrang or "Trống").strip().lower()
            if raw_status in ("phòng bẩn", "phong ban", "ban"):
                state_code, state_label = "PHONG_BAN", "Phòng bẩn"
            elif raw_status in ("phòng sửa", "phong sua", "dang sua", "đang sửa"):
                state_code, state_label = "DANG_SUA", "Phòng sửa"
            elif active_ctpt or raw_status in ("có khách", "co khach", "đang thuê", "dang thue"):
                state_code, state_label = "CO_KHACH", "Có khách"
            elif today_booking or raw_status in ("phòng đặt", "phong dat", "da dat", "đã đặt"):
                state_code, state_label = "DA_DAT", "Phòng đặt"
            else:
                state_code, state_label = "TRONG", "Phòng trống"

            counts[state_code] += 1

            # 2. Sự kiện Phòng sửa
            if state_code == "DANG_SUA":
                end_maint = today + timedelta(days=2)
                timeline_events.append({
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
                    "datTruoc": 0, "tienPhong": 0, "tienDichVu": 0, "tongTien": 0,
                    "ghiChu": clean_note or "Phòng sửa"
                })

            guest_name = guest_phone = date_badge = ngay_den_iso = ngay_di_iso = ma_phieu_thue = ma_ctpt = ma_phieu_dat_active = ""
            ngay_den_str = ngay_di_str = "-"
            tien_phong = tien_dich_vu = dat_truoc = 0
            is_group_member = is_group_lead = has_foreign_guest = False
            so_khach = 1
            services_list = []

            if active_ctpt:
                pt = active_ctpt.phieu_thue
                ma_phieu_thue = pt.maPhieuThue
                ma_ctpt = active_ctpt.maChiTietPhieuThue
                ma_phieu_dat_active = pt.maPhieuDat or ""
                so_khach = max(1, len(active_ctpt.ds_khach_thue_chi_tiet))

                for kt in active_ctpt.ds_khach_thue_chi_tiet:
                    kh_item = kt.khach_hang
                    if kh_item and kh_item.loai_khach and float(kh_item.loai_khach.heSo or 1) > 1:
                        has_foreign_guest = True
                        break

                all_ct = pt.ds_chi_tiet_phieu_thue
                if len(all_ct) > 1:
                    is_group_lead = all_ct[0].maChiTietPhieuThue == ma_ctpt
                    is_group_member = not is_group_lead

                kh = (
                    active_ctpt.ds_khach_thue_chi_tiet[0].khach_hang if active_ctpt.ds_khach_thue_chi_tiet
                    else (pt.phieu_dat.khach_hang if pt.phieu_dat else None)
                )
                if kh:
                    guest_name, guest_phone = kh.hoTen or "", kh.soDienThoai or ""
                if is_group_lead or is_group_member:
                    guest_name = f"Đoàn {guest_name}" if guest_name else f"Đoàn {pt.maPhieuThue}"

                n_den = pt.ngayNhanPhong or today
                n_di = pt.ngayTraPhong or (n_den + timedelta(days=1))
                so_dem = max(1, (n_di - n_den).days)
                base_tp = so_dem * don_gia
                if so_khach > hotel_rules["soKhachChuan"]:
                    base_tp *= (1 + hotel_rules["tyLePhuThuRatio"])
                if has_foreign_guest:
                    base_tp *= hotel_rules["heSoNuocNgoai"]
                tien_phong = round(base_tp)

                ngay_den_str, ngay_di_str = n_den.strftime("%d/%m/%Y"), n_di.strftime("%d/%m/%Y")
                ngay_den_iso = n_den.isoformat()
                ngay_di_iso = n_di.isoformat()
                date_badge = f"{n_den.strftime('%d')}-{n_di.strftime('%d/%m')}"

                if pt.phieu_dat and pt.phieu_dat.datTruoc is not None:
                    dat_truoc = round(float(pt.phieu_dat.datTruoc))
                elif pt.maPhieuDat and pt.maPhieuDat in meta_all:
                    dat_truoc = round(float(meta_all[pt.maPhieuDat].get("datTruoc") or 0))

                for sddv in active_ctpt.ds_su_dung_dich_vu:
                    tt = round(float(sddv.thanhTien or 0))
                    tien_dich_vu += tt
                    services_list.append({
                        "maSuDungDV": sddv.maSuDungDV,
                        "tenDichVu": sddv.dich_vu.tenDichVu if sddv.dich_vu else sddv.maDichVu,
                        "soLuong": sddv.soLuong,
                        "donGia": round(float(sddv.donGia or 0)),
                        "thanhTien": tt
                    })

                # 3. Sự kiện Phòng đang ở
                timeline_events.append({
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
                })

            assigned_booking_info = None
            if state_code == "DA_DAT" and today_booking:
                kh = today_booking.khach_hang
                guest_name = kh.hoTen if kh else "Khách đặt trước"
                guest_phone = kh.soDienThoai if kh else ""
                ngay_den_str = today_booking.ngayNhan.strftime("%d/%m/%Y") if today_booking.ngayNhan else "-"
                ngay_di_str = today_booking.ngayTra.strftime("%d/%m/%Y") if today_booking.ngayTra else "-"
                date_badge = today_booking.ngayNhan.strftime("%d/%m") if today_booking.ngayNhan else ""
                dat_truoc = round(float(
                    today_booking.datTruoc if today_booking.datTruoc is not None
                    else (meta_all.get(today_booking.maPhieuDat, {}).get("datTruoc") or 0)
                ))
                pre_sv = [
                    f"{ddv.dich_vu.tenDichVu} (x{ddv.soLuong})"
                    for ctd in today_booking.ds_dat_phong_chi_tiet
                    for ddv in ctd.ds_dat_dich_vu
                    if ddv.dich_vu
                ]
                assigned_booking_info = {
                    "maPhieuDat": today_booking.maPhieuDat,
                    "khachHang": guest_name,
                    "soDienThoai": guest_phone,
                    "ngayNhan": ngay_den_str,
                    "ngayTra": ngay_di_str,
                    "ngayTraISO": today_booking.ngayTra.isoformat() if today_booking.ngayTra else "",
                    "services": pre_sv
                }

            floor_num = cls._extract_floor(r)
            floors_dict.setdefault(floor_num, []).append({
                "maPhong": r.maPhong,
                "tenPhong": r.tenPhong or r.maPhong,
                "maLoaiPhong": r.maLoaiPhong,
                "tenLoaiPhong": r.loai_phong.tenLoai if r.loai_phong else r.maLoaiPhong,
                "soNguoiToiDa": max_cap,
                "donGia": round(don_gia),
                "state_code": state_code,
                "state_label": state_label,
                "tinhTrangRaw": r.tinhTrang or "Trống",
                "ghiChu": clean_note,
                "floor": floor_num,
                "guest_name": guest_name,
                "guest_phone": guest_phone,
                "date_badge": date_badge,
                "ngay_den": ngay_den_str,
                "ngay_di": ngay_di_str,
                "ngay_den_iso": ngay_den_iso,
                "ngay_di_iso": ngay_di_iso,
                "tien_phong": tien_phong,
                "tien_dich_vu": tien_dich_vu,
                "dat_truoc": dat_truoc,
                "ma_phieu_thue": ma_phieu_thue,
                "ma_phieu_dat": ma_phieu_dat_active,
                "ma_ctpt": ma_ctpt,
                "so_khach": so_khach,
                "has_foreign_guest": has_foreign_guest,
                "is_group_member": is_group_member,
                "is_group_lead": is_group_lead,
                "has_keycard": "khóa từ" in clean_note.lower() or "the tu" in clean_note.lower(),
                "services": services_list,
                "assigned_booking": assigned_booking_info
            })

        # 4. Sự kiện Phòng đã trả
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
                timeline_events.append({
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

        unassigned_bookings = [
            {
                "maPhieuDat": b.maPhieuDat,
                "khachHang": b.khach_hang.hoTen if b.khach_hang else "Khách đặt trước",
                "soDienThoai": b.khach_hang.soDienThoai if b.khach_hang else "",
                "ngayNhan": b.ngayNhan.strftime("%d/%m/%Y") if b.ngayNhan else "",
                "ngayTra": b.ngayTra.strftime("%d/%m/%Y") if b.ngayTra else "",
                "ngayTraISO": b.ngayTra.isoformat() if b.ngayTra else "",
                "loaiPhongText": ", ".join(
                    f"{ct.loai_phong.tenLoai if ct.loai_phong else ct.maLoaiPhong} (x{ct.soLuong})"
                    for ct in b.ds_dat_phong_chi_tiet
                )
            }
            for b in pending_bookings if b.maPhieuDat not in assigned_booking_ids
        ]

        all_bookings_raw = PhieuDatPhong.query.order_by(
            PhieuDatPhong.ngayDat.desc(), PhieuDatPhong.maPhieuDat.desc()
        ).all()
        filtered_floors = []
        all_floor_nums = sorted(floors_dict.keys())
        kw = keyword.strip().lower()

        for f_num in all_floor_nums:
            if floor_filter and str(f_num) != str(floor_filter):
                continue
            f_rooms = floors_dict[f_num]
            visible_rooms = [
                x for x in f_rooms
                if (not status_filter or x["state_code"] == status_filter)
                and (not kw or kw in f"{x['tenPhong']} {x['maPhong']} {x['tenLoaiPhong']} {x['guest_name']} {x['guest_phone']}".lower())
            ]
            if visible_rooms or (not status_filter and not keyword):
                filtered_floors.append({
                    "floor": f_num,
                    "empty_count": sum(1 for x in f_rooms if x["state_code"] == "TRONG"),
                    "total_count": len(f_rooms),
                    "rooms": visible_rooms
                })

        all_rooms_flat = [rm for f_list in floors_dict.values() for rm in f_list]

        return {
            "hotel_rules": hotel_rules,
            "floors": filtered_floors,
            "all_rooms_json": all_rooms_flat,
            "all_floor_nums": all_floor_nums,
            "counts": counts,
            "loai_phongs": loai_phongs,
            "loai_phongs_json": [{
                "maLoaiPhong": lp.maLoaiPhong,
                "tenLoai": lp.tenLoai,
                "donGia": round(float(lp.donGia or 0)),
                "soNguoiToiDa": int(getattr(lp, "sucChuaToiDa", None) or hotel_rules["soKhachToiDa"] or 4)
            } for lp in loai_phongs],
            "dich_vus": dich_vus,
            "customers_json": [{
                "maKhachHang": c.maKhachHang,
                "hoTen": c.hoTen or "",
                "soDienThoai": c.soDienThoai or "",
                "email": c.email or "",
                "diaChi": c.diaChi or "",
                "cmnd": c.cmnd or "",
                "maLoaiKhach": c.maLoaiKhach or ""
            } for c in customers],
            "bookings": all_bookings_raw,
            "bookings_json": cls._serialize_bookings(all_bookings_raw, meta_all, rooms_by_booking, today),
            "invoices_json": cls._serialize_invoices(meta_all, hotel_rules),
            "unassigned_bookings": unassigned_bookings,
            "active_rentals": PhieuThuePhong.query.filter(
                PhieuThuePhong.trangThai.in_(["Đang thuê", "DANG_THUE", "1"])
            ).all(),
            "timeline_events": timeline_events,
            "today_iso": today.isoformat(),
            "tomorrow_iso": (today + timedelta(days=1)).isoformat(),
            "week_later_iso": (today + timedelta(days=7)).isoformat()
        }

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