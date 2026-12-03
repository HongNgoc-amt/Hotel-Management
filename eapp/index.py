from datetime import date, timedelta
import json
import os
from flask import jsonify, render_template, request, redirect, url_for, flash, abort
from flask_login import login_user, logout_user, login_required, current_user
from eapp import app, login, dao
from eapp.models import QuyDinhKhachSan
from eapp.room_services import RoomService
from eapp.booking_services import BookingService
from functools import wraps

from eapp.services.admin_service import AdminService
from eapp.services.staff_services import StaffService


@login.user_loader
def load_user(user_id):
    return dao.get_user_by_id(user_id)


@app.route("/login", methods=["POST"])
def login_process():
    identifier = request.form.get("identifier", "")
    password = request.form.get("password", "")
    raw_next = (request.form.get("next") or "").strip()
    fallback_url = request.referrer or url_for("home")

    explicit_next = (
        raw_next
        if (raw_next.startswith("/") and not raw_next.startswith("//") and raw_next != "/login")
        else ""
    )

    user = dao.auth_user(identifier, password)
    if not user:
        flash("Email/tên đăng nhập hoặc mật khẩu không chính xác!", "error")
        return redirect(fallback_url)

    login_user(user)
    role = (getattr(user, "vaiTro", "") or "").strip().upper()

    if role == "ADMIN":
        flash("Đăng nhập thành công! Chào mừng Quản lý quay trở lại.", "success")
        return redirect(explicit_next or "/admin")

    if role in ("NHAN_VIEN", "NHANVIEN", "STAFF"):
        flash("Đăng nhập thành công! Chào mừng Nhân viên quay trở lại.", "success")
        return redirect(explicit_next or url_for("staff_dashboard"))

    flash("Đăng nhập thành công! Chào mừng quý khách quay trở lại.", "success")
    return redirect(explicit_next or fallback_url)


@app.route("/profile")
@login_required
def user_profile():
    kh = getattr(current_user, "khach_hang", None)
    full_name = (
        getattr(kh, "hoTen", None)
        or getattr(current_user, "hoTen", None)
        or current_user.tenDangNhap
        or ""
    ).strip()

    parts = full_name.split()
    if len(parts) == 1:
        last_name, middle_name, first_name = "", "", parts[0]
    elif len(parts) == 2:
        last_name, middle_name, first_name = parts[0], "", parts[1]
    elif len(parts) >= 3:
        last_name, middle_name, first_name = parts[0], " ".join(parts[1:-1]), parts[-1]
    else:
        last_name, middle_name, first_name = "", "", ""

    raw_phone = (
        getattr(kh, "soDienThoai", None)
        or getattr(current_user, "soDienThoai", None)
        or ""
    )
    phone = raw_phone.replace("+84", "").lstrip("0").strip()

    return render_template(
        "profile.html",
        first_name=first_name,
        middle_name=middle_name,
        last_name=last_name,
        email=getattr(current_user, "email", "") or getattr(kh, "email", "") or "",
        phone=phone,
        country=getattr(kh, "quocTich", None) or getattr(kh, "diaChi", None) or "Vietnam"
    )


@app.route("/profile/update", methods=["POST"])
@login_required
def profile_update():
    ok, msg = dao.update_user_profile(current_user, request.form)
    flash(msg, "success" if ok else "error")
    return redirect(url_for("user_profile"))


@app.route("/profile/notifications", methods=["POST"])
@login_required
def profile_notifications():
    flash("Đã lưu cài đặt nhận thông báo ưu đãi!", "success")
    return redirect(url_for("user_profile"))


@app.route("/profile/password", methods=["POST"])
@login_required
def profile_password():
    ok, msg = dao.update_user_password(
        current_user,
        request.form.get("new_password", ""),
        request.form.get("confirm_password", "")
    )
    flash(msg, "success" if ok else "error")
    return redirect(url_for("user_profile"))


@app.route("/register", methods=["POST"])
def register_process():
    first_name = request.form.get("first_name", "")
    last_name = request.form.get("last_name", "")
    phone = request.form.get("phone", "")
    email = request.form.get("email", "")
    password = request.form.get("password", "")
    next_url = request.form.get("next") or request.referrer or url_for("home")

    user, err_msg = dao.register_user(first_name, last_name, phone, email, password)
    if user:
        login_user(user)
        flash("Đăng ký hội viên The Majestic thành công!", "success")
    else:
        flash(err_msg, "error")

    return redirect(next_url)


@app.route("/logout")
def logout_process():
    logout_user()
    flash("Quý khách đã đăng xuất khỏi hệ thống.", "success")
    return redirect(url_for("home"))


@app.route("/")
def home():
    today = date.today()
    tomorrow = today + timedelta(days=1)

    checkin = request.args.get("checkin") or today.strftime("%Y-%m-%d")
    checkout = request.args.get("checkout") or tomorrow.strftime("%Y-%m-%d")

    rule = QuyDinhKhachSan.query.first()
    max_advance_days = rule.soNgayDatTruocToiDa if (rule and rule.soNgayDatTruocToiDa is not None) else None

    loai_phongs = dao.load_loai_phong()
    home_data_path = os.path.join(app.root_path, "data", "home.json")
    with open(home_data_path, "r", encoding="utf-8") as f:
        home_data = json.load(f)

    return render_template(
        "index.html",
        loai_phongs=loai_phongs,
        checkin=checkin,
        checkout=checkout,
        home_data=home_data,
        max_advance_days=max_advance_days
    )


@app.route("/rooms")
def rooms():
    checkin = request.args.get("checkin", date.today().strftime("%Y-%m-%d"))
    checkout = request.args.get("checkout", (date.today() + timedelta(days=1)).strftime("%Y-%m-%d"))
    selected_id = request.args.get("id", default="", type=str)

    rule = QuyDinhKhachSan.query.first()
    max_advance_days = rule.soNgayDatTruocToiDa if (rule and rule.soNgayDatTruocToiDa is not None) else None

    loai_phongs = dao.load_loai_phong()
    rooms_data_path = os.path.join(app.root_path, "data", "rooms.json")
    with open(rooms_data_path, "r", encoding="utf-8") as f:
        room_page_data = json.load(f)

    return render_template(
        "rooms.html",
        loai_phongs=loai_phongs,
        checkin=checkin,
        checkout=checkout,
        room_page_data=room_page_data,
        max_advance_days=max_advance_days
    )


@app.route("/search")
def search_rooms():
    search_data = RoomService.search_available_rooms(
        checkin=request.args.get("checkin"),
        checkout=request.args.get("checkout"),
        rooms_json=request.args.get("rooms_json", default=""),
        adults=request.args.get("adults", default=2, type=int),
        children=request.args.get("children", default=0, type=int),
        preferred_room=request.args.get("preferred_room", default="")
    )
    return render_template("search_results.html", **search_data)


def _resolve_selected_rooms(args_or_form, nights):
    rooms_selection_raw = args_or_form.get("rooms_selection", "[]")
    try:
        selected_rooms = json.loads(rooms_selection_raw)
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


@app.route("/addons")
def addons_page():
    checkin = request.args.get("checkin", "")
    checkout = request.args.get("checkout", "")
    checkin_date, checkout_date, nights = RoomService.parse_stay_dates(checkin, checkout)
    selected_rooms = _resolve_selected_rooms(request.args, nights)

    if not selected_rooms:
        return redirect(url_for("search_rooms", checkin=checkin_date.strftime("%Y-%m-%d"), checkout=checkout_date.strftime("%Y-%m-%d")))

    dich_vus = [
        {
            "maDichVu": dv.maDichVu,
            "tenDichVu": dv.tenDichVu,
            "danhMuc": dv.danhMuc or "Đồ ăn và Thức uống",
            "donGia": float(dv.donGia or 0),
            "donViTinh": dv.donViTinh or "lần",
            "moTa": dv.moTa or "",
            "hinhAnh": dv.hinhAnh or ""
        }
        for dv in dao.load_dich_vu()
    ]

    return render_template(
        "addons.html",
        checkin=checkin_date.strftime("%Y-%m-%d"),
        checkout=checkout_date.strftime("%Y-%m-%d"),
        nights=nights,
        selected_rooms=selected_rooms,
        rooms_selection_json=json.dumps(selected_rooms, ensure_ascii=False),
        dich_vus_json=json.dumps(dich_vus, ensure_ascii=False)
    )


@app.route("/booking", methods=["GET", "POST"])
def booking_page():
    booking_info = BookingService.build_booking_info(request.values)
    return render_template("booking.html", booking_info=booking_info)


@app.route("/booking/confirm", methods=["POST"])
def booking_confirm():
    ok, msg = BookingService.create_booking(request.form, current_user)
    if ok:
        flash(msg, "success")
        return redirect(url_for("home"))

    flash(msg, "error")
    booking_info = BookingService.build_booking_info(request.form)
    return render_template("booking.html", booking_info=booking_info, form_data=request.form)


@app.route("/dining")
def dining_page():
    data_path = os.path.join(app.root_path, "data", "dining.json")
    with open(data_path, "r", encoding="utf-8") as f:
        dining_data = json.load(f)

    return render_template(
        "dining.html",
        venues=dining_data.get("venues", []),
        gallery_images=dining_data.get("gallery_images", [])
    )


@app.route("/experience")
def experience_page():
    data_path = os.path.join(app.root_path, "data", "experience.json")
    with open(data_path, "r", encoding="utf-8") as f:
        exp_data = json.load(f)

    return render_template(
        "experience.html",
        gallery_images=exp_data.get("gallery_images", []),
        hero=exp_data.get("hero", {}),
        overview=exp_data.get("overview", {}),
        contact=exp_data.get("contact", {}),
        activities=exp_data.get("activities", [])
    )


@app.route("/services")
def services_page():
    data_path = os.path.join(app.root_path, "data", "services.json")
    with open(data_path, "r", encoding="utf-8") as f:
        sv_data = json.load(f)

    return render_template(
        "services.html",
        gallery_images=sv_data.get("gallery_images", []),
        hero=sv_data.get("hero", {}),
        overview=sv_data.get("overview", {}),
        featured_services=sv_data.get("featured_services", []),
        categories=sv_data.get("categories", []),
        contact=sv_data.get("contact", {})
    )


@app.route("/events")
def events_redirect():
    return redirect(url_for("services_page"))


@app.context_processor
def inject_default_booking_url():
    if request.path.startswith(("/staff", "/admin")):
        return {}
    today = date.today()
    tomorrow = today + timedelta(days=1)
    default_book_url = (
        f"/search?checkin={today.isoformat()}"
        f"&checkout={tomorrow.isoformat()}"
        f"&adults=2&children=0"
        f"&rooms_json=%5B%7B%22adults%22%3A2%2C%22children%22%3A0%7D%5D"
    )
    return {"default_book_url": default_book_url}


def staff_required(f):
    @wraps(f)
    @login_required
    def decorated_function(*args, **kwargs):
        if getattr(current_user, "vaiTro", "") not in ("NHAN_VIEN", "ADMIN"):
            abort(403)
        return f(*args, **kwargs)
    return decorated_function


@app.route("/staff")
@staff_required
def staff_dashboard():
    keyword = request.args.get("q", "")
    status = request.args.get("status", "")
    floor = request.args.get("floor", "")
    data = StaffService.get_room_map_data(keyword=keyword, status_filter=status, floor_filter=floor)
    return render_template("staff/dashboard.html", **data, keyword=keyword, status=status, floor=floor)


@app.route("/staff/room/<ma_phong>/checkin", methods=["POST"])
@staff_required
def staff_room_checkin(ma_phong):
    ok, msg = StaffService.room_checkin(ma_phong, current_user, request.form)
    flash(msg, "success" if ok else "error")
    return redirect(url_for("staff_dashboard"))


@app.route("/staff/room/<ma_phong>/status", methods=["POST"])
@staff_required
def staff_room_status(ma_phong):
    ok, msg = StaffService.update_room_status(
        ma_phong,
        request.form.get("action", ""),
        request.form.get("note", "")
    )
    flash(msg, "success" if ok else "error")
    return redirect(url_for("staff_dashboard"))


@app.route("/staff/room/<ma_phong>/info", methods=["POST"])
@staff_required
def staff_room_info(ma_phong):
    ok, msg = StaffService.update_room_info(
        ma_phong,
        request.form.get("tenPhong"),
        request.form.get("maLoaiPhong"),
        request.form.get("ghiChu"),
        request.form.get("tinhTrang")
    )
    flash(msg, "success" if ok else "error")
    return redirect(url_for("staff_dashboard"))


@app.route("/staff/room/<ma_phong>/service/add", methods=["POST"])
@staff_required
def staff_room_add_service(ma_phong):
    ok, msg = StaffService.add_room_service(
        ma_phong,
        request.form.get("maDichVu"),
        request.form.get("soLuong", 1)
    )
    if request.headers.get("X-Requested-With") == "XMLHttpRequest":
        data = StaffService.get_room_map_data()
        room = next((r for r in data["all_rooms_json"] if r["maPhong"] == ma_phong), None)
        return jsonify({
            "ok": ok,
            "message": msg,
            "services": room["services"] if room else []
        })

    flash(msg, "success" if ok else "error")
    return redirect(url_for("staff_dashboard"))


@app.route("/staff/service/<ma_sd_dv>/delete", methods=["POST"])
@staff_required
def staff_room_delete_service(ma_sd_dv):
    ok, msg = StaffService.delete_room_service(ma_sd_dv)
    if request.headers.get("X-Requested-With") == "XMLHttpRequest":
        return jsonify({"ok": ok, "message": msg})

    flash(msg, "success" if ok else "error")
    return redirect(url_for("staff_dashboard"))


@app.route("/staff/room/<ma_phong>/stay", methods=["POST"])
@staff_required
def staff_room_stay(ma_phong):
    ok, msg = StaffService.transfer_or_update_stay(
        ma_phong,
        request.form.get("targetMaPhong"),
        request.form.get("ngayTraPhong"),
        request.form.get("hoTen", "")
    )
    flash(msg, "success" if ok else "error")
    return redirect(url_for("staff_dashboard"))


@app.route("/staff/room/<ma_phong>/group", methods=["POST"])
@staff_required
def staff_room_group(ma_phong):
    ok, msg = StaffService.group_action(
        ma_phong,
        request.form.get("mode"),
        request.form.get("targetMaPhong", "")
    )
    flash(msg, "success" if ok else "error")
    return redirect(url_for("staff_dashboard"))


@app.route("/staff/checkout/<ma_phieu_thue>", methods=["POST"])
@staff_required
def staff_checkout(ma_phieu_thue):
    raw_so_khach = (request.form.get("so_khach") or "").strip()
    so_khach = max(1, int(raw_so_khach)) if raw_so_khach.isdigit() else 1
    co_khach_nn = request.form.get("co_khach_nuoc_ngoai") == "1"
    ok, msg = StaffService.checkout_rental(ma_phieu_thue, current_user, so_khach, co_khach_nn)
    flash(msg, "success" if ok else "error")
    return redirect(url_for("staff_dashboard"))


@app.route("/staff/checkin/<ma_phieu>", methods=["GET", "POST"])
@staff_required
def staff_checkin(ma_phieu):
    if request.method == "POST":
        room_ids = request.form.getlist("room_ids")
        ok, msg = StaffService.checkin_booking(ma_phieu, room_ids, current_user)
        flash(msg, "success" if ok else "error")
        if not ok:
            return redirect(url_for("staff_checkin", ma_phieu=ma_phieu))
        return redirect(url_for("staff_dashboard"))

    phieu, empty_rooms = StaffService.get_checkin_info(ma_phieu)
    if not phieu:
        flash("Không tìm thấy phiếu đặt phòng!", "error")
        return redirect(url_for("staff_dashboard"))

    return render_template("staff/checkin.html", phieu=phieu, empty_rooms=empty_rooms)


@app.route("/staff/bookings/create", methods=["POST"])
@staff_required
def staff_bookings_create():
    payload = request.get_json(silent=True) or {}
    ok, msg, receipt = StaffService.create_or_update_booking(payload)
    if ok:
        flash(msg, "success")
    return jsonify({"ok": ok, "message": msg, "receipt": receipt})


@app.route("/staff/bookings/<ma_phieu_dat>/cancel", methods=["POST"])
@staff_required
def staff_bookings_cancel(ma_phieu_dat):
    ok, msg = StaffService.cancel_booking(ma_phieu_dat)
    flash(msg, "success" if ok else "error")
    return redirect(url_for("staff_dashboard"))


@app.route("/staff/bookings/delete", methods=["POST"])
@staff_required
def staff_bookings_delete():
    payload = request.get_json(silent=True) or {}
    ok, msg = StaffService.delete_bookings(payload.get("ids") or [])
    if ok:
        flash(msg, "success")
    return jsonify({"ok": ok, "message": msg})


@app.route("/staff/rentals/checkin", methods=["POST"])
@staff_required
def staff_rentals_checkin():
    payload = request.get_json(silent=True) or {}
    ok, msg, rental = StaffService.multi_room_checkin(current_user, payload)
    if ok:
        flash(msg, "success")
    return jsonify({"ok": ok, "message": msg, "rental": rental})


@app.route("/staff/rentals/<ma_phieu_thue>/update", methods=["POST"])
@staff_required
def staff_rentals_update(ma_phieu_thue):
    payload = request.get_json(silent=True) or {}
    ok, msg = StaffService.update_rental_checkin(ma_phieu_thue, payload)
    if ok:
        flash(msg, "success")
    return jsonify({"ok": ok, "message": msg})


@app.route("/staff/invoices/<ma_hoa_don>/update", methods=["POST"])
@staff_required
def staff_invoice_update(ma_hoa_don):
    payload = request.get_json(silent=True) or {}
    ok, msg = StaffService.update_invoice(ma_hoa_don, payload)
    if ok:
        flash(msg, "success")
    return jsonify({"ok": ok, "message": msg})


@app.route("/staff/invoices/<ma_hoa_don>/reopen", methods=["POST"])
@staff_required
def staff_invoice_reopen(ma_hoa_don):
    ok, msg = StaffService.reopen_invoice_stay(ma_hoa_don)
    if ok:
        flash(msg, "success")
    return jsonify({"ok": ok, "message": msg})


@app.route("/staff/invoices/delete", methods=["POST"])
@staff_required
def staff_invoices_delete():
    payload = request.get_json(silent=True) or {}
    ok, msg = StaffService.delete_invoices(payload.get("ids") or [])
    if ok:
        flash(msg, "success")
    return jsonify({"ok": ok, "message": msg})

def admin_required(f):
    @wraps(f)
    @login_required
    def decorated(*args, **kwargs):
        if getattr(current_user, "vaiTro", None) != "ADMIN":
            if request.is_json or request.headers.get("X-Requested-With") == "XMLHttpRequest":
                return jsonify({"ok": False, "message": "Bạn không có quyền Quản trị viên!"}), 403
            flash("Chức năng này chỉ dành cho Quản trị viên (ADMIN)!", "danger")
            return redirect(url_for("staff_dashboard"))
        return f(*args, **kwargs)
    return decorated


@app.route("/admin")
@app.route("/admin/")
@app.route("/admin/loaiphong/")
@admin_required
def admin_dashboard():
    today = date.today()
    period_type = request.args.get("period_type", "month")
    month = request.args.get("month", today.month, type=int)
    quarter = request.args.get("quarter", (today.month - 1) // 3 + 1, type=int)
    year = request.args.get("year", today.year, type=int)

    report_data = AdminService.get_reports(
        period_type=period_type, month=month, quarter=quarter, year=year
    )
    rules_data = AdminService.get_rules_and_categories()
    rooms_list = AdminService.get_rooms_list()

    return render_template(
        "admin/dashboard.html",
        report_data=report_data,
        quy_dinh=rules_data["quy_dinh"],
        loai_phongs=rules_data["loai_phongs"],
        loai_khachs=rules_data["loai_khachs"],
        dich_vus=rules_data["dich_vus"],
        rooms_list=rooms_list,
        selected_period_type=period_type,
        selected_month=month,
        selected_quarter=quarter,
        selected_year=year,
        today_iso=today.isoformat()
    )


@app.route("/admin/api/reports")
@admin_required
def admin_api_reports():
    today = date.today()
    period_type = request.args.get("period_type", "month")
    month = request.args.get("month", today.month, type=int)
    quarter = request.args.get("quarter", (today.month - 1) // 3 + 1, type=int)
    year = request.args.get("year", today.year, type=int)

    data = AdminService.get_reports(
        period_type=period_type, month=month, quarter=quarter, year=year
    )
    return jsonify({"ok": True, "data": data})


@app.route("/admin/api/reports/save", methods=["POST"])
@admin_required
def admin_save_report():
    payload = request.get_json(silent=True) or {}
    today = date.today()
    ok, msg = AdminService.save_report_snapshot(
        current_user,
        payload.get("loaiBaoCao", "Báo cáo thống kê"),
        payload.get("periodType", "month"),
        payload.get("month", today.month),
        payload.get("quarter", (today.month - 1) // 3 + 1),
        payload.get("year", today.year)
    )
    return jsonify({"ok": ok, "message": msg})


@app.route("/admin/api/rules/general", methods=["POST"])
@admin_required
def admin_update_general_rules():
    payload = request.get_json(silent=True) or {}
    ok, msg = AdminService.update_general_rules(
        current_user,
        payload.get("soKhachToiDa"),
        payload.get("tyLePhuThu"),
        payload.get("soNgayDatTruocToiDa", 30)
    )
    return jsonify({"ok": ok, "message": msg})


@app.route("/admin/api/room-types/save", methods=["POST"])
@admin_required
def admin_save_room_type():
    ok, msg = AdminService.save_room_type(request.get_json(silent=True) or {})
    return jsonify({"ok": ok, "message": msg})


@app.route("/admin/api/room-types/<ma_lp>/delete", methods=["POST"])
@admin_required
def admin_delete_room_type(ma_lp):
    ok, msg = AdminService.delete_room_type(ma_lp)
    return jsonify({"ok": ok, "message": msg})


@app.route("/admin/api/customer-types/save", methods=["POST"])
@admin_required
def admin_save_customer_type():
    ok, msg = AdminService.save_customer_type(request.get_json(silent=True) or {})
    return jsonify({"ok": ok, "message": msg})


@app.route("/admin/api/customer-types/<ma_lk>/delete", methods=["POST"])
@admin_required
def admin_delete_customer_type(ma_lk):
    ok, msg = AdminService.delete_customer_type(ma_lk)
    return jsonify({"ok": ok, "message": msg})


@app.route("/admin/api/rooms/save", methods=["POST"])
@admin_required
def admin_save_room():
    payload = request.get_json(silent=True) or {}
    ok, msg = AdminService.save_room(payload, is_edit=bool(payload.get("isEdit")))
    return jsonify({"ok": ok, "message": msg})


@app.route("/admin/api/rooms/<ma_phong>/delete", methods=["POST"])
@admin_required
def admin_delete_room(ma_phong):
    ok, msg = AdminService.delete_room(ma_phong)
    return jsonify({"ok": ok, "message": msg})

@app.route("/admin/api/services/save", methods=["POST"])
@admin_required
def admin_save_service():
    payload = request.get_json(silent=True) or {}
    ok, msg = AdminService.save_service(payload)
    return jsonify({"ok": ok, "message": msg})


@app.route("/admin/api/services/delete", methods=["POST"])
@admin_required
def admin_delete_service():
    payload = request.get_json(silent=True) or {}
    ok, msg = AdminService.delete_service(payload.get("maDichVu", ""))
    return jsonify({"ok": ok, "message": msg})


if __name__ == "__main__":
    app.run(debug=True)