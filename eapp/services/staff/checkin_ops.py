from datetime import date, timedelta
from eapp import db
from eapp.models import (
    Phong, PhieuDatPhong, PhieuThuePhong, ChiTietPhieuThue,
    KhachThueChiTiet, SuDungDichVu, KhachHang, LoaiKhach
)
from eapp.services.staff.base import StaffBaseService


class CheckinOpsMixin(StaffBaseService):
    @classmethod
    def multi_room_checkin(cls, staff_user, data):
        rep = data.get("representative") or {}
        rooms = list(dict.fromkeys([r for r in (data.get("rooms") or []) if r]))
        guests = data.get("guests") or []
        ma_phieu_dat = (data.get("maPhieuDat") or "").strip() or None

        ngay_nhan_str = (data.get("ngayNhan") or "").strip()
        ngay_tra_str = (data.get("ngayTra") or "").strip()
        ngay_nhan = date.fromisoformat(ngay_nhan_str) if ngay_nhan_str else date.today()
        if not ngay_tra_str:
            ngay_tra = ngay_nhan + timedelta(days=1)
        else:
            ngay_tra = date.fromisoformat(ngay_tra_str)
            if ngay_tra <= ngay_nhan:
                return False, "Ngày trả phòng phải sau ngày nhận phòng ít nhất 1 ngày!", None

        ho_ten_rep = (rep.get("hoTen") or "").strip()
        cmnd_rep = (rep.get("cmnd") or "").strip()
        if not ho_ten_rep or not cmnd_rep or not rooms:
            return False, "Vui lòng nhập đầy đủ họ tên, CCCD người đại diện và chọn ít nhất 1 phòng!", None

        ok, msg, sdt_clean, _ = cls._validate_contact(rep.get("sdt"), "", True, False)
        if not ok:
            return False, msg, None

        rules = cls._get_hotel_rules()
        rule_max_cap = rules["soKhachToiDa"]

        guests_by_room = {mp: [] for mp in rooms}
        for idx, g in enumerate(guests):
            ho_ten_g = (g.get("hoTen") or "").strip()
            if not ho_ten_g:
                continue
            mp = g.get("maPhong") if g.get("maPhong") in guests_by_room else rooms[0]
            guests_by_room[mp].append((idx, g))

        room_objs = {}
        for mp in rooms:
            phong = db.session.get(Phong, mp)
            if not phong:
                return False, f"Không tìm thấy phòng {mp}!", None
            if cls._get_active_ctpt(mp):
                return False, f"Phòng {phong.tenPhong or mp} hiện đang có khách!", None
            max_cap = int(getattr(phong.loai_phong, "sucChuaToiDa", None) or rule_max_cap or 4)
            actual_cnt = max(1, len(guests_by_room.get(mp) or []))
            if actual_cnt > max_cap:
                return False, f"Phòng {phong.tenPhong or mp} tối đa {max_cap} người (hiện đang nhập {actual_cnt} người)!", None
            room_objs[mp] = phong

        ma_nv = staff_user.nhan_vien.maNV if getattr(staff_user, "nhan_vien", None) else None

        try:
            dia_chi_rep_init = (rep.get("diaChi") or (guests[0].get("diaChi") if guests else "") or "").strip() or None
            kh_rep = cls._find_or_create_customer(
                ho_ten=ho_ten_rep,
                sdt=sdt_clean,
                dia_chi=dia_chi_rep_init,
                cmnd=cmnd_rep,
                loai_khach_code=rep.get("loaiKhach") or "NOI_DIA",
                update_name=True
            )

            phieu_dat = db.session.get(PhieuDatPhong, ma_phieu_dat) if ma_phieu_dat else None
            pt_id = cls._next_seq_id(PhieuThuePhong.maPhieuThue, "PT")
            db.session.add(PhieuThuePhong(
                maPhieuThue=pt_id,
                maPhieuDat=phieu_dat.maPhieuDat if phieu_dat else None,
                maNV=ma_nv,
                ngayNhanPhong=ngay_nhan,
                ngayTraPhong=ngay_tra,
                trangThai="Đang thuê"
            ))
            db.session.flush()

            ctpt_by_room = {}
            room_names = []
            for mp in rooms:
                phong = room_objs[mp]
                assignments, clean_note = cls._parse_room_note(phong.ghiChu)
                if phieu_dat:
                    assignments = [a for a in assignments if a["maPhieuDat"] != phieu_dat.maPhieuDat]
                phong.ghiChu = cls._build_room_note(clean_note, assignments)
                phong.tinhTrang = "Có khách"
                room_names.append(phong.tenPhong or mp)

                ctpt_id = cls._next_seq_id(ChiTietPhieuThue.maChiTietPhieuThue, "CTPT")
                ctpt = ChiTietPhieuThue(maChiTietPhieuThue=ctpt_id, maPhieuThue=pt_id, maPhong=mp)
                db.session.add(ctpt)
                ctpt_by_room[mp] = ctpt
            db.session.flush()

            printed_guests = []
            linked_pairs = set()

            for idx, g in enumerate(guests):
                ho_ten_g = (g.get("hoTen") or "").strip()
                if not ho_ten_g:
                    continue
                mp = g.get("maPhong") if g.get("maPhong") in ctpt_by_room else rooms[0]
                ctpt = ctpt_by_room[mp]

                if idx == 0:
                    kh_obj = kh_rep
                    dia_chi_g = (g.get("diaChi") or rep.get("diaChi") or "").strip()
                    if dia_chi_g:
                        kh_obj.diaChi = dia_chi_g
                else:
                    cmnd_g = (g.get("cmnd") or "").strip() or None
                    sdt_g = (g.get("sdt") or "").strip() or None
                    dia_chi_g = (g.get("diaChi") or "").strip() or None
                    kh_obj = cls._find_or_create_customer(
                        ho_ten=ho_ten_g,
                        sdt=sdt_g,
                        dia_chi=dia_chi_g,
                        cmnd=cmnd_g,
                        loai_khach_code=g.get("loaiKhach") or "NOI_DIA",
                        update_name=False
                    )

                pair = (ctpt.maChiTietPhieuThue, kh_obj.maKhachHang)
                if pair not in linked_pairs:
                    linked_pairs.add(pair)
                    db.session.add(KhachThueChiTiet(
                        maChiTietPhieuThue=ctpt.maChiTietPhieuThue,
                        maKhachHang=kh_obj.maKhachHang
                    ))

                p_obj = room_objs.get(mp)
                max_cap = int(getattr(p_obj.loai_phong, "sucChuaToiDa", None) or rule_max_cap or 4) if p_obj else 4
                is_nn_g = bool(kh_obj.loai_khach and float(kh_obj.loai_khach.heSo or 1) > 1)
                printed_guests.append({
                    "tenPhong": p_obj.tenPhong if p_obj else mp,
                    "soNguoiToiDa": max_cap,
                    "hoTen": kh_obj.hoTen,
                    "loaiKhach": "Nước ngoài" if is_nn_g else "Nội địa",
                    "cmnd": kh_obj.cmnd or "",
                    "diaChi": kh_obj.diaChi or "",
                    "sdt": kh_obj.soDienThoai or ""
                })

            if phieu_dat:
                fallback_ctpt = next(iter(ctpt_by_room.values()), None)
                for ctd in phieu_dat.ds_dat_phong_chi_tiet:
                    target_ctpt = ctpt_by_room.get(ctd.maPhong) or fallback_ctpt
                    if not target_ctpt:
                        continue
                    for ddv in ctd.ds_dat_dich_vu:
                        db.session.add(SuDungDichVu(
                            maSuDungDV=cls._next_seq_id(SuDungDichVu.maSuDungDV, "SDDV"),
                            maChiTietPhieuThue=target_ctpt.maChiTietPhieuThue,
                            maDichVu=ddv.maDichVu,
                            soLuong=ddv.soLuong or 1,
                            donGia=ddv.donGia or 0,
                            thanhTien=ddv.thanhTien or 0
                        ))
                        db.session.flush()

                all_booked_rooms = [ct.maPhong for ct in phieu_dat.ds_dat_phong_chi_tiet if ct.maPhong]
                if not all_booked_rooms or all(cls._get_active_ctpt(rm) is not None for rm in all_booked_rooms):
                    phieu_dat.trangThai = 2

            db.session.commit()
            rental_info = {
                "maPhieuThue": pt_id,
                "repName": kh_rep.hoTen,
                "repPhone": kh_rep.soDienThoai or "",
                "repCmnd": kh_rep.cmnd or "",
                "roomsText": ", ".join(room_names),
                "ngayNhan": ngay_nhan.strftime("%d/%m/%Y"),
                "ngayTra": ngay_tra.strftime("%d/%m/%Y"),
                "totalGuests": len(printed_guests),
                "guests": printed_guests
            }
            return True, f"Lập phiếu thuê {pt_id} thành công ({len(printed_guests)} khách)!", rental_info
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi lập phiếu thuê: {str(e)}", None

    @classmethod
    def update_rental_checkin(cls, ma_phieu_thue, payload):
        pt = db.session.get(PhieuThuePhong, ma_phieu_thue)
        if not pt:
            return False, "Không tìm thấy phiếu thuê!"

        try:
            ngay_tra_raw = (payload.get("ngayTra") or "").strip()
            if ngay_tra_raw:
                try:
                    new_ngay_tra = date.fromisoformat(ngay_tra_raw)
                    if pt.ngayNhanPhong and new_ngay_tra <= pt.ngayNhanPhong:
                        return False, "Ngày trả phòng phải sau ngày nhận phòng ít nhất 1 ngày!"
                    pt.ngayTraPhong = new_ngay_tra
                except ValueError:
                    pass

            ghi_chu = (payload.get("ghiChu") or "").strip()
            if pt.phieu_dat and ghi_chu:
                pt.phieu_dat.ghiChu = ghi_chu

            guests_in = payload.get("guests") or []
            hotel_rules = cls._get_hotel_rules()
            loai_nd = LoaiKhach.query.filter(LoaiKhach.heSo <= 1).first()
            loai_nn = LoaiKhach.query.filter(LoaiKhach.heSo > 1).first()

            guests_by_room = {}
            for g in guests_in:
                ho_ten = (g.get("hoTen") or "").strip()
                if not ho_ten:
                    continue
                mp = (g.get("maPhong") or "").strip()
                guests_by_room.setdefault(mp, []).append(g)

            for ct in pt.ds_chi_tiet_phieu_thue:
                room_guests = guests_by_room.get(ct.maPhong, [])
                if not room_guests and len(pt.ds_chi_tiet_phieu_thue) == 1:
                    room_guests = [g for g in guests_in if (g.get("hoTen") or "").strip()]

                KhachThueChiTiet.query.filter_by(maChiTietPhieuThue=ct.maChiTietPhieuThue).delete()
                linked_khs = set()

                for g in room_guests:
                    ma_kh = (g.get("maKhachHang") or "").strip()
                    kh = db.session.get(KhachHang, ma_kh) if ma_kh else None
                    is_nn = (g.get("loaiKhach") == "NUOC_NGOAI")
                    lk_obj = loai_nn if (is_nn and loai_nn) else loai_nd

                    if not kh:
                        kh = KhachHang(
                            maKhachHang=cls._next_seq_id(KhachHang.maKhachHang, "KH"),
                            hoTen=(g.get("hoTen") or "").strip(),
                            cmnd=(g.get("cmnd") or "").strip() or None,
                            soDienThoai=(g.get("sdt") or "").strip() or None,
                            diaChi=(g.get("diaChi") or "").strip() or None,
                            maLoaiKhach=lk_obj.maLoaiKhach if lk_obj else None
                        )
                        db.session.add(kh)
                        db.session.flush()
                    else:
                        kh.hoTen = (g.get("hoTen") or kh.hoTen or "").strip()
                        if g.get("cmnd") is not None:
                            kh.cmnd = (g.get("cmnd") or "").strip() or None
                        if g.get("sdt") is not None:
                            kh.soDienThoai = (g.get("sdt") or "").strip() or None
                        if g.get("diaChi") is not None:
                            kh.diaChi = (g.get("diaChi") or "").strip() or None
                        if lk_obj:
                            kh.maLoaiKhach = lk_obj.maLoaiKhach

                    if kh.maKhachHang not in linked_khs:
                        linked_khs.add(kh.maKhachHang)
                        db.session.add(KhachThueChiTiet(
                            maChiTietPhieuThue=ct.maChiTietPhieuThue,
                            maKhachHang=kh.maKhachHang
                        ))

            hd = pt.hoa_don
            if hd:
                n_den = pt.ngayNhanPhong or date.today()
                pay_d = hd.ngayThanhToan.date() if hasattr(hd.ngayThanhToan, "date") else hd.ngayThanhToan
                n_di = pt.ngayTraPhong or pay_d or (n_den + timedelta(days=1))
                so_dem = max(1, (n_di - n_den).days)

                tien_phong_goc = 0.0
                tong_phu_thu = 0.0
                for ct in pt.ds_chi_tiet_phieu_thue:
                    p_obj = ct.phong
                    dg = float(p_obj.loai_phong.donGia or 0) if (p_obj and p_obj.loai_phong) else 0.0
                    base_ct = so_dem * dg
                    tien_phong_goc += base_ct

                    r_guests = guests_by_room.get(ct.maPhong, [])
                    if not r_guests and len(pt.ds_chi_tiet_phieu_thue) == 1:
                        r_guests = [g for g in guests_in if (g.get("hoTen") or "").strip()]
                    cnt_g = max(1, len(r_guests))
                    has_nn = any(x.get("loaiKhach") == "NUOC_NGOAI" for x in r_guests)

                    pt_khach = base_ct * hotel_rules["tyLePhuThuRatio"] if cnt_g > hotel_rules["soKhachChuan"] else 0.0
                    pt_nn = (base_ct + pt_khach) * (hotel_rules["heSoNuocNgoai"] - 1.0) if has_nn else 0.0
                    tong_phu_thu += (pt_khach + pt_nn)

                hd.tienPhong = round(tien_phong_goc)
                hd.tienPhuThu = round(tong_phu_thu)
                hd.tongTien = round(float(hd.tienPhong or 0) + float(hd.tienDichVu or 0) + float(hd.tienPhuThu or 0))

            db.session.commit()
            return True, f"Đã cập nhật phiếu thuê {ma_phieu_thue} thành công!"
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi cập nhật phiếu thuê: {str(e)}"

    @classmethod
    def room_checkin(cls, ma_phong, staff_user, data):
        phong = db.session.get(Phong, ma_phong)
        if not phong:
            return False, "Không tìm thấy phòng!"
        if cls._get_active_ctpt(ma_phong):
            return False, f"Phòng {phong.tenPhong or ma_phong} đang có khách!"

        ma_nv = staff_user.nhan_vien.maNV if getattr(staff_user, "nhan_vien", None) else None
        ma_phieu_dat = (data.get("maPhieuDat") or "").strip()
        ngay_nhan = date.today()
        ngay_tra_str = (data.get("ngayTra") or "").strip()
        ngay_tra = date.fromisoformat(ngay_tra_str) if ngay_tra_str else (ngay_nhan + timedelta(days=1))
        if ngay_tra <= ngay_nhan:
            return False, "Ngày trả phòng phải sau ngày nhận phòng ít nhất 1 ngày!"

        so_khach = max(1, int(data.get("soKhach") or 1))

        ok, msg, sdt_clean, _ = cls._validate_contact(data.get("soDienThoai"), "", not ma_phieu_dat, False)
        if not ok:
            return False, msg

        try:
            phieu_dat = db.session.get(PhieuDatPhong, ma_phieu_dat) if ma_phieu_dat else None
            if phieu_dat:
                khach_hang = phieu_dat.khach_hang
                if khach_hang and sdt_clean:
                    khach_hang.soDienThoai = sdt_clean
                if not ngay_tra_str and phieu_dat.ngayTra:
                    ngay_tra = phieu_dat.ngayTra
                if ngay_tra <= ngay_nhan:
                    ngay_tra = ngay_nhan + timedelta(days=1)
                phieu_dat.trangThai = 2
            else:
                ho_ten = (data.get("hoTen") or "").strip()
                if not ho_ten:
                    return False, "Vui lòng nhập họ tên khách hàng!"
                khach_hang = cls._find_or_create_customer(
                    ho_ten=ho_ten,
                    sdt=sdt_clean,
                    dia_chi=(data.get("diaChi") or "").strip() or None,
                    cmnd=(data.get("cmnd") or "").strip() or None,
                    loai_khach_code=data.get("loaiKhach") or "NOI_DIA",
                    update_name=False
                )

            pt_id = cls._next_seq_id(PhieuThuePhong.maPhieuThue, "PT")
            db.session.add(PhieuThuePhong(
                maPhieuThue=pt_id,
                maPhieuDat=phieu_dat.maPhieuDat if phieu_dat else None,
                maNV=ma_nv,
                ngayNhanPhong=ngay_nhan,
                ngayTraPhong=ngay_tra,
                trangThai="Đang thuê"
            ))
            db.session.flush()

            ctpt_id = cls._next_seq_id(ChiTietPhieuThue.maChiTietPhieuThue, "CTPT")
            db.session.add(ChiTietPhieuThue(maChiTietPhieuThue=ctpt_id, maPhieuThue=pt_id, maPhong=phong.maPhong))
            db.session.flush()

            if khach_hang:
                db.session.add(KhachThueChiTiet(maChiTietPhieuThue=ctpt_id, maKhachHang=khach_hang.maKhachHang))
                for idx in range(1, so_khach):
                    sub_kh_id = cls._next_seq_id(KhachHang.maKhachHang, "KH")
                    db.session.add(KhachHang(
                        maKhachHang=sub_kh_id,
                        hoTen=f"Khách đi cùng {idx} ({khach_hang.hoTen})",
                        maLoaiKhach=khach_hang.maLoaiKhach
                    ))
                    db.session.flush()
                    db.session.add(KhachThueChiTiet(maChiTietPhieuThue=ctpt_id, maKhachHang=sub_kh_id))

            if phieu_dat:
                for ctd in phieu_dat.ds_dat_phong_chi_tiet:
                    if not ctd.maPhong or ctd.maPhong == phong.maPhong:
                        for ddv in ctd.ds_dat_dich_vu:
                            db.session.add(SuDungDichVu(
                                maSuDungDV=cls._next_seq_id(SuDungDichVu.maSuDungDV, "SDDV"),
                                maChiTietPhieuThue=ctpt_id,
                                maDichVu=ddv.maDichVu,
                                soLuong=ddv.soLuong or 1,
                                donGia=ddv.donGia or 0,
                                thanhTien=ddv.thanhTien or 0
                            ))
                            db.session.flush()

            assignments, clean_note = cls._parse_room_note(phong.ghiChu)
            if ma_phieu_dat:
                assignments = [a for a in assignments if a["maPhieuDat"] != ma_phieu_dat]
            phong.ghiChu = cls._build_room_note(clean_note, assignments)
            phong.tinhTrang = "Có khách"
            db.session.commit()
            return True, f"Nhận phòng {phong.tenPhong or ma_phong} thành công (Phiếu {pt_id})!"
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi nhận phòng: {str(e)}"