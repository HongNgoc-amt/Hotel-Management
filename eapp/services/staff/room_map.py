from datetime import date, timedelta
from eapp import db
from eapp.models import (
    Phong, LoaiPhong, PhieuDatPhong, PhieuThuePhong,
    DichVu, KhachHang
)
from eapp.services.staff.base import StaffBaseService
from eapp.services.staff.serializers import StaffSerializerMixin
from eapp.services.staff.timeline import TimelineMixin


class RoomMapMixin(StaffBaseService, StaffSerializerMixin, TimelineMixin):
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
                    timeline_events.append(
                        cls._build_booking_timeline_event(b, r, b_start, b_end, don_gia, meta_all)
                    )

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
                timeline_events.append(cls._build_maint_timeline_event(r, today, clean_note))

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
                timeline_events.append(
                    cls._build_stay_timeline_event(
                        pt, r, guest_name, n_den, n_di,
                        ngay_den_str, ngay_di_str, dat_truoc,
                        tien_phong, tien_dich_vu, clean_note
                    )
                )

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
        timeline_events.extend(cls._get_checked_out_timeline_events(today))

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