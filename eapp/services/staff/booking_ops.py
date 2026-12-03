from datetime import date, timedelta
from eapp import db
from eapp.models import Phong, LoaiPhong, PhieuDatPhong, DatPhongChiTiet, DatDichVu, DichVu
from eapp.services.staff.base import StaffBaseService


class BookingOpsMixin(StaffBaseService):
    @classmethod
    def _detach_booking_from_rooms(cls, dp_id):
        tagged_rooms = Phong.query.filter(Phong.ghiChu.ilike(f"%[DAT:{dp_id}%")).all()
        for r in tagged_rooms:
            assg, c_note = cls._parse_room_note(r.ghiChu)
            new_assg = [a for a in assg if a["maPhieuDat"] != dp_id]
            if len(new_assg) != len(assg):
                r.ghiChu = cls._build_room_note(c_note, new_assg)
                if not new_assg and (r.tinhTrang or "").strip().lower() in ("phòng đặt", "phong dat"):
                    r.tinhTrang = "Trống"

    @classmethod
    def create_or_update_booking(cls, payload):
        cust = payload.get("customer") or {}
        bk = payload.get("booking") or {}
        lines = payload.get("lines") or []
        services_payload = payload.get("services") or []
        edit_dp_id = (bk.get("maPhieuDat") or "").strip()

        ho_ten = (cust.get("hoTen") or "").strip()
        if not ho_ten:
            return False, "Vui lòng nhập Tên khách hàng!", None

        ok, msg, sdt, email_clean = cls._validate_contact(cust.get("soDienThoai"), cust.get("email"), True, True)
        if not ok:
            return False, msg, None
        if not lines:
            return False, "Vui lòng chọn ít nhất 1 phòng hoặc 1 loại phòng!", None

        by_room_type = bool(bk.get("byRoomType"))

        try:
            hotel_rules = cls._get_hotel_rules()
            max_advance_days = hotel_rules.get("soNgayDatTruoc")

            ngay_dat_str = (bk.get("ngayDat") or "")[:10]
            ngay_dat = date.fromisoformat(ngay_dat_str) if ngay_dat_str else date.today()
            if not edit_dp_id and ngay_dat < date.today():
                return False, "Ngày đặt phòng không được nhỏ hơn ngày hiện tại!", None

            khach_hang = cls._find_or_create_customer(
                ho_ten=ho_ten,
                sdt=sdt,
                email=email_clean or None,
                dia_chi=(cust.get("diaChi") or "").strip() or None,
                cmnd=(cust.get("cmnd") or "").strip() or None,
                loai_khach_code=cust.get("loaiKhach") or "NOI_DIA",
                ma_kh=(cust.get("maKhachHang") or "").strip() or None
            )

            all_starts, all_ends, detail_rows, room_assignments, seen_rooms = [], [], [], [], set()
            tong_tien_phong = 0.0
            total_adults = total_children = 0

            for idx, ln in enumerate(lines, start=1):
                lp = db.session.get(LoaiPhong, ln.get("maLoaiPhong")) if ln.get("maLoaiPhong") else None
                if not lp:
                    return False, f"Dòng {idx}: Chưa chọn loại phòng hợp lệ!", None

                d_start = date.fromisoformat(ln.get("ngayDen") or ngay_dat.isoformat())
                d_end = date.fromisoformat(ln.get("ngayDi") or (d_start + timedelta(days=1)).isoformat())

                if d_start < ngay_dat:
                    return (
                        False,
                        f"Dòng {idx}: Ngày nhận phòng ({d_start.strftime('%d/%m/%Y')}) "
                        f"không được nhỏ hơn ngày đặt phòng ({ngay_dat.strftime('%d/%m/%Y')})!",
                        None
                    )

                if max_advance_days is not None and (d_start - ngay_dat).days > max_advance_days:
                    max_allowed_date = ngay_dat + timedelta(days=max_advance_days)
                    return (
                        False,
                        f"Dòng {idx}: Theo quy định, chỉ được đặt phòng trước tối đa {max_advance_days} ngày "
                        f"(ngày nhận phòng muộn nhất là {max_allowed_date.strftime('%d/%m/%Y')})!",
                        None
                    )

                if d_end <= d_start:
                    return False, f"Dòng {idx}: Ngày trả phòng phải sau ngày nhận phòng ít nhất 1 đêm!", None

                all_starts.append(d_start)
                all_ends.append(d_end)
                don_gia = float(ln.get("donGia") if ln.get("donGia") not in (None, "") else (lp.donGia or 0))
                n_lon = max(1, int(ln.get("nguoiLon") or 1))
                tre_em = max(0, int(ln.get("treEm") or 0))
                total_adults += n_lon
                total_children += tre_em

                ten_khach_phong = (ln.get("tenKhachPhong") or "").strip()
                if not ten_khach_phong and khach_hang.hoTen and khach_hang.hoTen.strip().lower() != ho_ten.lower():
                    ten_khach_phong = ho_ten

                if by_room_type:
                    qty = max(1, int(ln.get("soLuong") or 1))
                    ma_phong_val = None
                else:
                    qty = 1
                    ma_phong_val = (ln.get("maPhong") or "").strip()
                    if not ma_phong_val:
                        return False, f"Dòng {idx}: Vui lòng chọn số phòng cụ thể (hoặc tích 'Đặt theo loại phòng')!", None
                    if ma_phong_val in seen_rooms:
                        return False, f"Phòng {ma_phong_val} bị chọn trùng nhiều dòng trong cùng phiếu!", None
                    seen_rooms.add(ma_phong_val)

                    phong = db.session.get(Phong, ma_phong_val)
                    if not phong:
                        return False, f"Không tìm thấy phòng {ma_phong_val}!", None
                    conflict_msg = cls._check_room_conflict(phong, d_start, d_end, ignore_pd_id=edit_dp_id or None)
                    if conflict_msg:
                        return False, conflict_msg, None
                    room_assignments.append((phong, d_start.isoformat(), d_end.isoformat()))

                tong_tien_phong += (d_end - d_start).days * don_gia * qty
                detail_rows.append({
                    "maLoaiPhong": lp.maLoaiPhong,
                    "maPhong": ma_phong_val,
                    "soLuong": qty,
                    "donGia": round(don_gia),
                    "nguoiLon": n_lon,
                    "treEm": tre_em,
                    "ngayDen": d_start,
                    "ngayDi": d_end,
                    "tenKhachPhong": ten_khach_phong or None
                })

            tong_tien_dv = 0.0
            service_rows = []
            for sv in services_payload:
                dv_obj = db.session.get(DichVu, sv.get("maDichVu"))
                if not dv_obj:
                    continue
                qty_sv = max(1, int(sv.get("soLuong") or 1))
                dg_sv = round(float(sv.get("donGia") if sv.get("donGia") not in (None, "") else (dv_obj.donGia or 0)))
                tt_sv = dg_sv * qty_sv
                tong_tien_dv += tt_sv
                service_rows.append({
                    "maDichVu": dv_obj.maDichVu,
                    "soLuong": qty_sv,
                    "donGia": dg_sv,
                    "thanhTien": tt_sv
                })

            ck_val = float(bk.get("chietKhau") or 0)
            ck_unit = bk.get("chietKhauLoai") or "VND"
            tong_tien_sau_ck = (
                max(0.0, tong_tien_phong * (1.0 - min(100.0, ck_val) / 100.0)) if ck_unit == "%"
                else max(0.0, tong_tien_phong - ck_val)
            ) if ck_val > 0 else tong_tien_phong

            min_start, max_end = min(all_starts), max(all_ends)
            tong_tien_round = round(tong_tien_sau_ck + tong_tien_dv)
            dat_truoc_round = round(float(bk.get("datTruoc") or 0))
            nguon = bk.get("nguon") or "Đặt trực tiếp"
            loai_hinh = bk.get("loaiHinh") or "Tự động"
            ghi_chu = bk.get("ghiChu") or ""

            if edit_dp_id:
                phieu_dat = db.session.get(PhieuDatPhong, edit_dp_id)
                if not phieu_dat:
                    return False, "Không tìm thấy phiếu đặt phòng cần sửa!", None
                dp_id = phieu_dat.maPhieuDat
                phieu_dat.maKhachHang = khach_hang.maKhachHang
                phieu_dat.ngayDat = ngay_dat
                phieu_dat.ngayNhan = min_start
                phieu_dat.ngayTra = max_end
                phieu_dat.nguon = nguon
                phieu_dat.loaiHinh = loai_hinh
                phieu_dat.datTruoc = dat_truoc_round
                phieu_dat.chietKhau = ck_val
                phieu_dat.chietKhauLoai = ck_unit
                phieu_dat.ghiChu = ghi_chu
                phieu_dat.tongTien = tong_tien_round

                for old_ct in list(phieu_dat.ds_dat_phong_chi_tiet):
                    db.session.delete(old_ct)
                db.session.flush()
                cls._detach_booking_from_rooms(dp_id)
            else:
                dp_id = cls._next_seq_id(PhieuDatPhong.maPhieuDat, "DP", width=6)
                phieu_dat = PhieuDatPhong(
                    maPhieuDat=dp_id,
                    maKhachHang=khach_hang.maKhachHang,
                    ngayDat=ngay_dat,
                    ngayNhan=min_start,
                    ngayTra=max_end,
                    nguon=nguon,
                    loaiHinh=loai_hinh,
                    datTruoc=dat_truoc_round,
                    chietKhau=ck_val,
                    chietKhauLoai=ck_unit,
                    ghiChu=ghi_chu,
                    tongTien=tong_tien_round,
                    trangThai=1
                )
                db.session.add(phieu_dat)
                db.session.flush()

            first_ctd = None
            for row in detail_rows:
                ctd_obj = DatPhongChiTiet(
                    maChiTietDat=cls._next_seq_id(DatPhongChiTiet.maChiTietDat, "CTD", width=2),
                    maPhieuDat=dp_id,
                    **row
                )
                db.session.add(ctd_obj)
                db.session.flush()
                if first_ctd is None:
                    first_ctd = ctd_obj

            if first_ctd and service_rows:
                for srow in service_rows:
                    db.session.add(DatDichVu(
                        maDatDichVu=cls._next_seq_id(DatDichVu.maDatDichVu, "DDV", width=2),
                        maChiTietDat=first_ctd.maChiTietDat,
                        **srow
                    ))
                    db.session.flush()

            today = date.today()
            for phong, s_iso, e_iso in room_assignments:
                assignments, clean_note = cls._parse_room_note(phong.ghiChu)
                assignments.append({"maPhieuDat": dp_id, "start": s_iso, "end": e_iso})
                phong.ghiChu = cls._build_room_note(clean_note, assignments)
                if date.fromisoformat(s_iso) <= today <= date.fromisoformat(e_iso):
                    if (phong.tinhTrang or "").strip().lower() in ("trống", "trong", "available", ""):
                        phong.tinhTrang = "Phòng đặt"

            db.session.commit()

            meta_all = cls._load_booking_meta()
            meta_all[dp_id] = {
                "datTruoc": dat_truoc_round,
                "phuongThucCoc": bk.get("phuongThucCoc") or "Tiền mặt",
                "nguon": nguon,
                "loaiHinh": loai_hinh,
                "chietKhau": ck_val,
                "chietKhauLoai": ck_unit,
                "byRoomType": by_room_type,
                "nguoiLon": total_adults or 1,
                "treEm": total_children,
                "ghiChu": ghi_chu,
                "lines": lines
            }
            cls._save_booking_meta(meta_all)

            return True, f"{'Cập nhật' if edit_dp_id else 'Lưu'} đặt phòng thành công! Số phiếu: {dp_id}.", {
                "maPhieuDat": dp_id,
                "khachHang": ho_ten,
                "soDienThoai": khach_hang.soDienThoai or "",
                "ngayNhan": min_start.strftime("%d/%m/%Y"),
                "ngayTra": max_end.strftime("%d/%m/%Y"),
                "tongTien": tong_tien_round,
                "datTruoc": dat_truoc_round,
                "nguon": nguon,
                "ghiChu": ghi_chu
            }
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi lưu đặt phòng: {str(e)}", None

    @classmethod
    def cancel_booking(cls, ma_phieu_dat):
        phieu = db.session.get(PhieuDatPhong, ma_phieu_dat)
        if not phieu:
            return False, "Không tìm thấy phiếu đặt phòng!"
        if phieu.trangThai == 2:
            return False, "Phiếu đặt đã nhận phòng, không thể hủy!"
        try:
            phieu.trangThai = 0
            cls._detach_booking_from_rooms(ma_phieu_dat)
            db.session.commit()
            return True, f"Đã hủy phiếu đặt phòng {ma_phieu_dat}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi hủy đặt phòng: {str(e)}"

    @classmethod
    def delete_bookings(cls, id_list):
        if not id_list:
            return False, "Vui lòng tích chọn ít nhất một phiếu đặt để xóa!"
        try:
            deleted = 0
            meta_all = cls._load_booking_meta()
            for dp_id in id_list:
                phieu = db.session.get(PhieuDatPhong, dp_id)
                if not phieu or phieu.trangThai == 2 or phieu.phieu_thue is not None:
                    continue
                cls._detach_booking_from_rooms(dp_id)
                db.session.delete(phieu)
                meta_all.pop(dp_id, None)
                deleted += 1

            db.session.commit()
            cls._save_booking_meta(meta_all)
            return True, f"Đã xóa {deleted} phiếu đặt phòng."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xóa phiếu đặt: {str(e)}"

    @classmethod
    def unassign_room_booking(cls, ma_phong):
        phong = db.session.get(Phong, ma_phong)
        if not phong:
            return False, "Không tìm thấy phòng!"
        try:
            _, clean_note = cls._parse_room_note(phong.ghiChu)
            phong.ghiChu = clean_note
            if (phong.tinhTrang or "").strip().lower() in ("phòng đặt", "phong dat"):
                phong.tinhTrang = "Trống"
            db.session.commit()
            return True, f"Đã gỡ phân phòng khỏi {phong.tenPhong or ma_phong}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi gỡ phân phòng: {str(e)}"