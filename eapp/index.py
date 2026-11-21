from datetime import date, timedelta
import json
import os
from flask import render_template, request, redirect, url_for, flash
from flask_login import login_user, logout_user, login_required, current_user
from eapp import app, login, dao
from eapp.room_services import RoomService
from eapp.booking_services import BookingService


@login.user_loader
def load_user(user_id):
    return dao.get_user_by_id(user_id)


@app.route("/login", methods=["POST"])
def login_process():
    identifier = request.form.get("identifier", "")
    password = request.form.get("password", "")
    next_url = request.form.get("next") or request.referrer or url_for("home")

    user = dao.auth_user(identifier, password)
    if user:
        login_user(user)
        flash("Đăng nhập thành công! Chào mừng quý khách quay trở lại.", "success")
    else:
        flash("Email/tên đăng nhập hoặc mật khẩu không chính xác!", "error")

    return redirect(next_url)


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
        flash("Đăng ký hội viên Ladalat Rewards thành công!", "success")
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

    loai_phongs = dao.load_loai_phong()
    home_data_path = os.path.join(app.root_path, "data", "home.json")
    with open(home_data_path, "r", encoding="utf-8") as f:
        home_data = json.load(f)

    return render_template(
        "index.html",
        loai_phongs=loai_phongs,
        checkin=checkin,
        checkout=checkout,
        home_data=home_data
    )


@app.route("/rooms")
def rooms():
    checkin = request.args.get("checkin", date.today().strftime("%Y-%m-%d"))
    checkout = request.args.get("checkout", (date.today() + timedelta(days=1)).strftime("%Y-%m-%d"))
    selected_id = request.args.get("id", default="", type=str)

    loai_phongs = dao.load_loai_phong()
    rooms_data_path = os.path.join(app.root_path, "data", "rooms.json")
    with open(rooms_data_path, "r", encoding="utf-8") as f:
        room_page_data = json.load(f)

    return render_template(
        "rooms.html",
        loai_phongs=loai_phongs,
        checkin=checkin,
        checkout=checkout,
        room_page_data=room_page_data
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
    today = date.today()
    tomorrow = today + timedelta(days=1)
    default_book_url = (
        f"/search?checkin={today.isoformat()}"
        f"&checkout={tomorrow.isoformat()}"
        f"&adults=2&children=0"
        f"&rooms_json=%5B%7B%22adults%22%3A2%2C%22children%22%3A0%7D%5D"
    )
    return {"default_book_url": default_book_url}

if __name__ == "__main__":
    app.run(debug=True)

