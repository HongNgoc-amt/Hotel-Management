from datetime import date, datetime, timedelta
import json
from eapp import dao
from eapp.models import QuyDinhKhachSan


class RoomService:
    @staticmethod
    def parse_stay_dates(checkin, checkout):
        today = date.today()
        tomorrow = today + timedelta(days=1)

        try:
            checkin_date = datetime.strptime(checkin, "%Y-%m-%d").date() if isinstance(checkin, str) and checkin else (checkin or today)
            checkout_date = datetime.strptime(checkout, "%Y-%m-%d").date() if isinstance(checkout, str) and checkout else (checkout or tomorrow)
            if checkout_date <= checkin_date:
                checkout_date = checkin_date + timedelta(days=1)
        except ValueError:
            checkin_date, checkout_date = today, tomorrow

        nights = (checkout_date - checkin_date).days
        return checkin_date, checkout_date, nights

    @staticmethod
    def parse_rooms_criteria(rooms_json, fallback_adults=2, fallback_children=0):
        try:
            if rooms_json:
                parsed = json.loads(rooms_json)
                if isinstance(parsed, list) and len(parsed) > 0:
                    return [
                        {
                            "room_index": idx + 1,
                            "adults": max(1, int(item.get("adults", 2))),
                            "children": max(0, int(item.get("children", 0)))
                        }
                        for idx, item in enumerate(parsed)
                    ]
        except (ValueError, TypeError):
            pass

        return [{"room_index": 1, "adults": fallback_adults, "children": fallback_children}]

    @classmethod
    def search_available_rooms(cls, checkin, checkout, rooms_json="", adults=2, children=0, preferred_room=""):
        checkin_date, checkout_date, nights = cls.parse_stay_dates(checkin, checkout)
        rooms_criteria = cls.parse_rooms_criteria(rooms_json, adults, children)

        rule = QuyDinhKhachSan.query.first()
        default_max_capacity = rule.soKhachToiDa if (rule and rule.soKhachToiDa) else 3
        max_advance_days = rule.soNgayDatTruocToiDa if (rule and rule.soNgayDatTruocToiDa is not None) else None
        preferred_room_id = (preferred_room or "").strip()
        preferred_room_name = ""
        if preferred_room_id:
            pref_obj = dao.get_loai_phong_by_id(preferred_room_id)
            if pref_obj:
                preferred_room_name = pref_obj.tenLoai

        room_types = dao.load_loai_phong()
        room_types_data = []

        for rt in room_types:
            total_rooms = dao.dem_tong_phong_kha_dung(rt.maLoaiPhong)
            booked_rooms = dao.dem_so_phong_da_dat(rt.maLoaiPhong, checkin_date, checkout_date)
            available_count = max(0, total_rooms - booked_rooms)

            if available_count > 0:
                unit_price = float(rt.donGia or 0)
                total_price = unit_price * nights
                max_capacity = getattr(rt, "sucChuaToiDa", None) or default_max_capacity

                main_img = getattr(rt, "hinhAnh", None) or "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=800&q=80"
                raw_gallery = getattr(rt, "danhSachAnh", None) or []
                gallery = raw_gallery if (isinstance(raw_gallery, list) and len(raw_gallery) > 0) else [main_img]
                attrs = getattr(rt, "thuocTinh", None) or {}

                room_types_data.append({
                    "maLoaiPhong": rt.maLoaiPhong,
                    "tenLoai": rt.tenLoai,
                    "moTa": rt.moTa or "Không gian nghỉ dưỡng sang trọng mang phong cách kiến trúc bán cổ điển Pháp với tầm nhìn hướng thung lũng Đà Lạt.",
                    "hinhAnh": main_img,
                    "danhSachAnh": gallery,
                    "dienTich": getattr(rt, "dienTich", None) or 25,
                    "loaiGiuong": getattr(rt, "loaiGiuong", None) or "1 Giường King / 2 Giường đơn",
                    "thuocTinh": attrs if isinstance(attrs, dict) else {},
                    "max_capacity": max_capacity,
                    "available_count": available_count,
                    "unit_price": unit_price,
                    "total_price": total_price
                })

        return {
            "room_types_data": room_types_data,
            "rooms_criteria": rooms_criteria,
            "checkin": checkin_date.strftime("%Y-%m-%d"),
            "checkout": checkout_date.strftime("%Y-%m-%d"),
            "nights": nights,
            "preferred_room_id": preferred_room_id,
            "preferred_room_name": preferred_room_name,
            "max_advance_days": max_advance_days
        }