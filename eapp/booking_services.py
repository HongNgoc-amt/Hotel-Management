from datetime import date, timedelta
import json
import re
from eapp import db, dao
from eapp.models import KhachHang, PhieuDatPhong, DatPhongChiTiet, DatDichVu, DichVu, LoaiPhong, QuyDinhKhachSan


class BookingService:
    @staticmethod
    def _next_id_number(col, prefix):
        rows = db.session.query(col).filter(col.like(f"{prefix}%")).all()
        nums = [
            int(val[len(prefix):])
            for (val,) in rows
            if val
            and val.startswith(prefix)
            and val[len(prefix):].isdigit()
        ]
        return max(nums, default=0) + 1

    @staticmethod
    def _format_id(prefix, num, width=2):
        return f"{prefix}{num:0{width}d}"

    @staticmethod
    def _normalize_vn_phone(raw_phone):
        phone = re.sub(r"[\s.\-]+", "", raw_phone or "")
        if phone.startswith("+84"):
            phone = "0" + phone[3:]
        elif phone.startswith("84") and len(phone) == 11:
            phone = "0" + phone[2:]
        return phone

    @staticmethod
    def resolve_selected_rooms(args_or_form, nights):
        try:
            selected_rooms = json.loads(args_or_form.get("rooms_selection", "[]"))
        except (ValueError, TypeError):
            selected_rooms = []

        if not selected_rooms and args_or_form.get("ma_loai_phong"):
            lp = dao.get_loai_phong_by_id(args_or_form.get("ma_loai_phong"))
            if lp:
                unit_price = float(lp.donGia or 0)
                selected_rooms = [{
                    "room_number": 1,
                    "maLoaiPhong": lp.maLoaiPhong,
                    "tenLoai": lp.tenLoai,
                    "hinhAnh": lp.hinhAnh or "",
                    "loaiGiuong": lp.loaiGiuong or "",
                    "adults": int(args_or_form.get("adults", 2)),
                    "children": int(args_or_form.get("children", 0)),
                    "unit_price": unit_price,
                    "total_price": unit_price * nights
                }]
        else:
            for idx, item in enumerate(selected_rooms):
                item.setdefault("room_number", idx + 1)
                if not item.get("hinhAnh") and item.get("maLoaiPhong"):
                    lp = dao.get_loai_phong_by_id(item["maLoaiPhong"])
                    if lp:
                        item["hinhAnh"] = lp.hinhAnh or ""
                        item.setdefault("loaiGiuong", lp.loaiGiuong or "")
        return selected_rooms

    @classmethod
    def build_booking_info(cls, values):
        checkin_str = values.get("checkin") or date.today().isoformat()
        checkout_str = values.get("checkout") or (date.today() + timedelta(days=1)).isoformat()

        d_in = date.fromisoformat(checkin_str)
        d_out = date.fromisoformat(checkout_str)
        nights = max(1, (d_out - d_in).days)

        if values.get("rooms_selection_json") and not values.get("rooms_selection"):
            room_source = dict(values)
            room_source["rooms_selection"] = values.get("rooms_selection_json")
            selected_rooms = cls.resolve_selected_rooms(room_source, nights)
        else:
            selected_rooms = cls.resolve_selected_rooms(values, nights)

        raw_addons = values.get("addons_selection") or values.get("selected_addons_json") or "[]"
        try:
            picked_addons = json.loads(raw_addons)
        except (ValueError, TypeError):
            picked_addons = []

        if selected_rooms:
            rooms_count = len(selected_rooms)
            adults = sum(int(r.get("adults", 2)) for r in selected_rooms)
            children = sum(int(r.get("children", 0)) for r in selected_rooms)
            room_price = sum(float(r.get("unit_price", 0)) for r in selected_rooms) / rooms_count
            room_id = selected_rooms[0].get("maLoaiPhong", "")
            room_name = (
                selected_rooms[0].get("tenLoai", "")
                if rooms_count == 1
                else f"{rooms_count} phòng ({', '.join(r.get('tenLoai', '') for r in selected_rooms)})"
            )
        else:
            rooms_count = int(values.get("rooms_count") or 1)
            adults = int(values.get("adults") or 2)
            children = int(values.get("children") or 0)
            room_price = float(values.get("room_price") or 2850000)
            room_id = values.get("room_id", "")
            room_name = values.get("room_name") or "Phòng Deluxe - Hướng Đồi Thông"

        picked_map = {}
        for a in picked_addons:
            dv_id = a.get("maDichVu") or a.get("id")
            if dv_id:
                picked_map[dv_id] = a

        addons_list = []
        for dv in dao.load_dich_vu():
            picked = picked_map.get(dv.maDichVu)
            if picked is not None:
                raw_price = picked.get("total_price") if picked.get("total_price") is not None else picked.get("price")
                price = float(raw_price) if raw_price is not None else float(dv.donGia or 0)
                qty = int(picked.get("soLuong") or picked.get("qty") or 1)
                room_num = int(picked.get("room_number") or 1)
                is_selected = True
            else:
                price = float(dv.donGia or 0)
                qty = 1
                room_num = 1
                is_selected = False

            addons_list.append({
                "id": dv.maDichVu,
                "name": dv.tenDichVu,
                "price": price,
                "unit": f"/{dv.donViTinh or 'lần'}",
                "image": dv.hinhAnh or "https://images.unsplash.com/photo-1594372365401-3b5ff14eaaed?auto=format&fit=crop&w=600&q=80",
                "selected": is_selected,
                "room_number": room_num,
                "qty": qty
            })

        weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
        info = {
            "checkin": checkin_str,
            "checkout": checkout_str,
            "checkin_label": f"{weekdays[d_in.weekday()]} {d_in.day}, Th{d_in.month}",
            "checkout_label": f"{weekdays[d_out.weekday()]} {d_out.day}, Th{d_out.month}",
            "nights": nights,
            "room_id": room_id,
            "room_name": room_name,
            "room_price": room_price,
            "adults": adults,
            "children": children,
            "rooms_count": rooms_count,
            "rooms_selection_json": json.dumps(selected_rooms, ensure_ascii=False),
        }
        if addons_list:
            info["addons"] = addons_list
        return info

    @classmethod
    def create_booking(cls, form, current_user):
        first_name = form.get("first_name", "").strip()
        last_name = form.get("last_name", "").strip()
        if not first_name or not last_name:
            return False, "Vui lòng nhập đầy đủ Họ và Tên của quý khách."

        guest_name = f"{last_name} {first_name}".strip()
        guest_email = form.get("email", "").strip().lower()
        if not re.match(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$", guest_email):
            return False, "Địa chỉ email không hợp lệ! Vui lòng nhập đúng định dạng (VD: ten@gmail.com)."

        kh_existing = getattr(current_user, "khach_hang", None) if current_user.is_authenticated else None
        raw_phone = form.get("phone", "").strip() or (getattr(kh_existing, "soDienThoai", "") or "")
        guest_phone = cls._normalize_vn_phone(raw_phone)
        if not re.match(r"^0[35789][0-9]{8}$", guest_phone):
            return False, "Số điện thoại không hợp lệ! Vui lòng nhập đúng 10 số (VD: 0901234567)."

        guest_cmnd = form.get("cmnd", "").strip() or None 
        country = form.get("country", "Việt Nam").strip()
        guest_address = (form.get("address") or country).strip() or None
        ma_loai_khach = "LK01" if country in ("Vietnam", "Việt Nam") else "LK02" 

        d_in = date.fromisoformat(form.get("checkin") or date.today().isoformat())
        d_out = date.fromisoformat(form.get("checkout") or (date.today() + timedelta(days=1)).isoformat())
        total_amount = float(form.get("total_amount", 0))

        today_date = date.today()
        if d_in < today_date:
            return False, "Ngày nhận phòng không được nhỏ hơn ngày hiện tại."

        rule = QuyDinhKhachSan.query.first()
        if rule and rule.soNgayDatTruocToiDa is not None:
            days_in_advance = (d_in - today_date).days
            if days_in_advance > rule.soNgayDatTruocToiDa:
                return False, f"Theo quy định khách sạn, chỉ được đặt phòng trước tối đa {rule.soNgayDatTruocToiDa} ngày."

        try:
            rooms_selection = json.loads(form.get("rooms_selection_json", "[]"))
        except (ValueError, TypeError):
            rooms_selection = []

        try:
            selected_addons = json.loads(form.get("selected_addons_json", "[]"))
        except (ValueError, TypeError):
            selected_addons = []

        try:
            is_customer_account = (
                current_user.is_authenticated
                and getattr(current_user, "vaiTro", "") == "KHACH_HANG"
            )

            if is_customer_account:
                if not kh_existing:
                    kh_num = cls._next_id_number(KhachHang.maKhachHang, "KH")
                    kh = KhachHang(
                        maKhachHang=cls._format_id("KH", kh_num),
                        maTaiKhoan=current_user.maTaiKhoan,
                        hoTen=guest_name,
                        cmnd=guest_cmnd,
                        soDienThoai=guest_phone,
                        email=guest_email or current_user.email,
                        diaChi=guest_address,
                        maLoaiKhach=ma_loai_khach
                    )
                    db.session.add(kh)
                else:
                    kh = kh_existing
                    if not kh.hoTen:
                        kh.hoTen = guest_name
                    if guest_phone and not kh.soDienThoai:
                        kh.soDienThoai = guest_phone
                    if guest_email and not kh.email:
                        kh.email = guest_email
                    if not kh.maLoaiKhach:
                        kh.maLoaiKhach = ma_loai_khach
            else:
                kh = KhachHang.query.filter(
                    KhachHang.maTaiKhoan.is_(None),
                    KhachHang.soDienThoai == guest_phone,
                    db.func.lower(KhachHang.hoTen) == guest_name.lower()
                ).first()

                if kh:
                    if guest_email:
                        kh.email = guest_email
                    if guest_address:
                        kh.diaChi = guest_address
                    if guest_cmnd: # Bỏ
                        kh.cmnd = guest_cmnd
                    kh.maLoaiKhach = ma_loai_khach
                else:
                    kh_num = cls._next_id_number(KhachHang.maKhachHang, "KH")
                    kh = KhachHang(
                        maKhachHang=cls._format_id("KH", kh_num),
                        maTaiKhoan=None,
                        hoTen=guest_name,
                        cmnd=guest_cmnd,
                        soDienThoai=guest_phone,
                        email=guest_email,
                        diaChi=guest_address,
                        maLoaiKhach=ma_loai_khach
                    )
                    db.session.add(kh)

            db.session.flush()

            pd_num = cls._next_id_number(PhieuDatPhong.maPhieuDat, "PD")
            phieu_dat = PhieuDatPhong(
                maPhieuDat=cls._format_id("PD", pd_num, width=6),
                maKhachHang=kh.maKhachHang,
                ngayDat=date.today(),
                ngayNhan=d_in,
                ngayTra=d_out,
                nguon="Đặt trực tuyến (Website)",
                loaiHinh="Tự động",
                tongTien=total_amount,
                trangThai=1
            )
            db.session.add(phieu_dat)
            db.session.flush()

            if not rooms_selection:
                fallback_id = form.get("room_id", "")
                lp = db.session.get(LoaiPhong, fallback_id) if fallback_id else LoaiPhong.query.first()
                if lp:
                    rooms_selection = [{
                        "room_number": 1,
                        "maLoaiPhong": lp.maLoaiPhong,
                        "adults": int(form.get("adults") or 2),
                        "children": int(form.get("children") or 0),
                        "unit_price": float(lp.donGia or 0)
                    }]

            ctd_num = cls._next_id_number(DatPhongChiTiet.maChiTietDat, "CTD")
            ctd_by_room, first_ctd = {}, None

            for idx, r in enumerate(rooms_selection, start=1):
                lp = db.session.get(LoaiPhong, r.get("maLoaiPhong"))
                if not lp:
                    continue
                ctd = DatPhongChiTiet(
                    maChiTietDat=cls._format_id("CTD", ctd_num),
                    maPhieuDat=phieu_dat.maPhieuDat,
                    maLoaiPhong=lp.maLoaiPhong,
                    soLuong=1,
                    donGia=float(r.get("unit_price") or lp.donGia or 0),
                    nguoiLon=int(r.get("adults") or 2),
                    treEm=int(r.get("children") or 0),
                    ngayDen=d_in,
                    ngayDi=d_out,
                    tenKhachPhong=guest_name
                )
                db.session.add(ctd)
                 
                first_ctd = first_ctd or ctd
                ctd_num += 1

            db.session.flush()

            ddv_num = cls._next_id_number(DatDichVu.maDatDichVu, "DDV")
            for ad in selected_addons:
                dv = db.session.get(DichVu, ad.get("id"))
                target_ctd = ctd_by_room.get(int(ad.get("room_number", 1)), first_ctd)
                if not dv or not target_ctd:
                    continue

                qty = max(1, int(ad.get("qty", 1)))
                thanh_tien = float(ad.get("price") or 0)
                don_gia = float(dv.donGia or (thanh_tien / qty))

                db.session.add(DatDichVu(
                    maDatDichVu=cls._format_id("DDV", ddv_num),
                    maChiTietDat=target_ctd.maChiTietDat,
                    maDichVu=dv.maDichVu,
                    soLuong=qty,
                    donGia=don_gia,
                    thanhTien=thanh_tien
                ))
                ddv_num += 1

            db.session.commit()
            return True, f"Đặt phòng thành công! Mã phiếu: {phieu_dat.maPhieuDat} — Tổng thanh toán: {total_amount:,.0f} VNĐ."

        except Exception as e:
            db.session.rollback()
            print("LỖI LƯU ĐẶT PHÒNG:", repr(e))
            return False, f"Có lỗi xảy ra khi lưu đơn đặt phòng: {str(e)}"