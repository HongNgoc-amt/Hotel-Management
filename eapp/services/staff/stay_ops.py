from datetime import date, timedelta
from eapp import db
from eapp.models import (
    Phong, PhieuDatPhong, PhieuThuePhong, ChiTietPhieuThue,
    KhachThueChiTiet, SuDungDichVu, DichVu, HoaDon, KhachHang, LoaiKhach
)
from eapp.services.staff.base import StaffBaseService


class StayOpsMixin(StaffBaseService):
    @classmethod
    def multi_room_checkin(cls, staff_user, data):
        rep = data.get("representative") or {}
        rooms = list(dict.fromkeys([r for r in (data.get("rooms") or []) if r]))
        guests = data.get("guests") or []
        ma_phieu_dat = (data.get("maPhieuDat") or "").strip() or None

        ngay_nhan_str = (data.get("ngayNhan") or "").strip()
        ngay_tra_str = (data.get("ngayTra") or "").strip()
        ngay_nhan = date.fromisoformat(ngay_nhan_str) if ngay_nhan_str else date.today()
        ngay_tra = date.fromisoformat(ngay_tra_str) if ngay_tra_str else (ngay_nhan + timedelta(days=1))
        if ngay_tra <= ngay_nhan:
            ngay_tra = ngay_nhan + timedelta(days=1)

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
                    if pt.ngayNhanPhong and new_ngay_tra < pt.ngayNhanPhong:
                        return False, "Ngày trả phòng không được nhỏ hơn ngày nhận phòng!"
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

            # Nếu phiếu thuê đã xuất hóa đơn (Đã trả) -> cập nhật lại tiền phòng, phụ thu & tổng tiền hóa đơn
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
        ngay_tra_str = (data.get("ngayTra") or "").strip()
        ngay_tra = date.fromisoformat(ngay_tra_str) if ngay_tra_str else (date.today() + timedelta(days=1))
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
                ngayNhanPhong=date.today(),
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