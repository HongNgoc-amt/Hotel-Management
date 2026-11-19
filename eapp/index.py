from datetime import date, timedelta
from flask import render_template, request, redirect, url_for, flash
from flask_login import login_user, logout_user, login_required, current_user
from eapp import app, login, dao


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
    return render_template(
        "index.html",
        loai_phongs=loai_phongs,
        checkin=checkin,
        checkout=checkout
    )


@app.route("/rooms")
def rooms():
    checkin = request.args.get("checkin", date.today().strftime("%Y-%m-%d"))
    checkout = request.args.get("checkout", (date.today() + timedelta(days=1)).strftime("%Y-%m-%d"))
    selected_id = request.args.get("id", type=int)

    loai_phongs = dao.load_loai_phong()
    return render_template(
        "rooms.html",
        loai_phongs=loai_phongs,
        selected_id=selected_id,
        checkin=checkin,
        checkout=checkout
    )
if __name__ == "__main__":
    app.run(debug=True)