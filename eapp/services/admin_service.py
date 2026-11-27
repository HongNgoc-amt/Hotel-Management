import calendar
import json
import re
from datetime import date, timedelta
from sqlalchemy import func
from eapp import db
from eapp.models import (
    DichVu, SuDungDichVu, Phong, LoaiPhong, LoaiKhach, QuyDinhKhachSan,
    PhieuThuePhong, ChiTietPhieuThue, HoaDon, BaoCao, NguoiQuanTri
)


class AdminService:
    @staticmethod
    def _next_seq_id(column, prefix, width=2):
        max_num = db.session.query(
            func.max(func.cast(func.substr(column, len(prefix) + 1), db.Integer))
        ).filter(column.like(f"{prefix}%")).scalar()
        return f"{prefix}{(max_num or 0) + 1:0{width}d}"

    @staticmethod
    def _sync_room_type_counts():
        counts = dict(
            db.session.query(Phong.maLoaiPhong, func.count(Phong.maPhong))
            .group_by(Phong.maLoaiPhong)
            .all()
        )
        for lp in LoaiPhong.query.all():
            lp.soLuong = int(counts.get(lp.maLoaiPhong, 0))

    # =========================================================================
    # YÊU CẦU 4: THỐNG KÊ, BÁO CÁO (THEO THÁNG / QUÝ: DOANH THU, MẬT ĐỘ, DỊCH VỤ)
    # =========================================================================
    @classmethod
    def get_reports(cls, period_type="month", month=None, quarter=None, year=None):
        today = date.today()
        year = max(2000, min(2100, int(year or today.year)))
        period_type = (period_type or "month").strip().lower()

        if period_type == "quarter":
            q = max(1, min(4, int(quarter or ((today.month - 1) // 3 + 1))))
            start_month = (q - 1) * 3 + 1
            end_month = start_month + 2
            period_start = date(year, start_month, 1)
            end_month_days = calendar.monthrange(year, end_month)[1]
            period_end_excl = date(year, end_month, end_month_days) + timedelta(days=1)
            total_days = (period_end_excl - period_start).days
            period_label = f"Quý {q}/{year} (T{start_month:02d} - T{end_month:02d}/{year})"
            short_period_label = f"Quý {q}/{year}"
            period_title_upper = "THEO QUÝ"
            period_prefix_text = "Quý:"
        else:
            period_type = "month"
            m = max(1, min(12, int(month or today.month)))
            total_days = calendar.monthrange(year, m)[1]
            period_start = date(year, m, 1)
            period_end_excl = period_start + timedelta(days=total_days)
            period_label = f"{m:02d}/{year}"
            short_period_label = f"{m:02d}/{year}"
            period_title_upper = "THEO THÁNG"
            period_prefix_text = "Tháng:"

        loai_phongs = LoaiPhong.query.order_by(LoaiPhong.maLoaiPhong.asc()).all()
        all_rooms = Phong.query.order_by(Phong.maPhong.asc()).all()
        all_services = DichVu.query.order_by(DichVu.maDichVu.asc()).all()

        # Lấy toàn bộ hóa đơn thanh toán trong kỳ [period_start, period_end_excl)
        invoices = HoaDon.query.filter(
            HoaDon.ngayThanhToan >= period_start,
            HoaDon.ngayThanhToan < period_end_excl
        ).all()

        # ---------------------------------------------------------------------
        # 1. THỐNG KÊ DOANH THU THEO LOẠI PHÒNG
        # ---------------------------------------------------------------------
        rev_by_type = {
            lp.maLoaiPhong: {
                "maLoaiPhong": lp.maLoaiPhong,
                "tenLoai": lp.tenLoai,
                "doanhThu": 0.0,
                "soLuotThue": 0
            }
            for lp in loai_phongs
        }

        # ---------------------------------------------------------------------
        # 3. THỐNG KÊ DOANH THU & TẦN SUẤT DỊCH VỤ (TỪ SuDungDichVu)
        # ---------------------------------------------------------------------
        svc_stats = {
            dv.maDichVu: {
                "maDV": dv.maDichVu,
                "tenDV": dv.tenDichVu,
                "donViTinh": dv.donViTinh or "Lượt",
                "donGia": round(float(dv.donGia or 0)),
                "soLuotSuDung": 0,
                "doanhThu": 0.0
            }
            for dv in all_services
        }

        for hd in invoices:
            pt = hd.phieu_thue
            if not pt:
                continue

            ds_ct = list(pt.ds_chi_tiet_phieu_thue)
            if not ds_ct:
                continue

            # Thống kê dịch vụ đã sử dụng trong từng ChiTietPhieuThue
            tong_tien_dv_thuc_te = 0.0
            for ct in ds_ct:
                for sddv in ct.ds_su_dung_dich_vu:
                    sl = int(sddv.soLuong or 0)
                    dg_dv = float(sddv.donGia or (sddv.dich_vu.donGia if sddv.dich_vu else 0) or 0)
                    tt_dv = float(sddv.thanhTien) if sddv.thanhTien is not None else (sl * dg_dv)
                    tong_tien_dv_thuc_te += tt_dv

                    dv_id = sddv.maDichVu
                    if dv_id in svc_stats:
                        svc_stats[dv_id]["soLuotSuDung"] += sl
                        svc_stats[dv_id]["doanhThu"] += tt_dv
                    else:
                        svc_stats[dv_id] = {
                            "maDV": dv_id,
                            "tenDV": sddv.dich_vu.tenDichVu if sddv.dich_vu else dv_id,
                            "donViTinh": (sddv.dich_vu.donViTinh if sddv.dich_vu else None) or "Lượt",
                            "donGia": round(dg_dv),
                            "soLuotSuDung": sl,
                            "doanhThu": tt_dv
                        }

            # Doanh thu tiền phòng (ưu tiên lấy cột tienPhong + tienPhuThu trên HoaDon)
            if hd.tienPhong is not None:
                room_rev_of_hd = float(hd.tienPhong or 0) + float(hd.tienPhuThu or 0)
            else:
                tien_dv_hd = float(hd.tienDichVu) if hd.tienDichVu is not None else tong_tien_dv_thuc_te
                room_rev_of_hd = max(0.0, float(hd.tongTien or 0) - tien_dv_hd)

            weights = []
            for ct in ds_ct:
                lp = ct.phong.loai_phong if ct.phong else None
                dg = float(lp.donGia or 0) if lp else 0.0
                weights.append((lp, max(dg, 1.0)))

            total_w = sum(w[1] for w in weights) or 1.0
            for lp, w in weights:
                if not lp or lp.maLoaiPhong not in rev_by_type:
                    continue
                rev_by_type[lp.maLoaiPhong]["doanhThu"] += room_rev_of_hd * (w / total_w)
                rev_by_type[lp.maLoaiPhong]["soLuotThue"] += 1

        tong_doanh_thu_phong = round(sum(x["doanhThu"] for x in rev_by_type.values()))
        revenue_rows = []
        for idx, lp in enumerate(loai_phongs, start=1):
            item = rev_by_type[lp.maLoaiPhong]
            dt_round = round(item["doanhThu"])
            ty_le = round((dt_round / tong_doanh_thu_phong * 100.0), 2) if tong_doanh_thu_phong > 0 else 0.0
            revenue_rows.append({
                "stt": idx,
                "maLoaiPhong": lp.maLoaiPhong,
                "tenLoai": lp.tenLoai,
                "doanhThu": dt_round,
                "soLuotThue": item["soLuotThue"],
                "tyLe": ty_le
            })

        tong_doanh_thu_dv = round(sum(x["doanhThu"] for x in svc_stats.values()))
        tong_luot_dv = sum(x["soLuotSuDung"] for x in svc_stats.values())
        service_rows = []
        for idx, item in enumerate(svc_stats.values(), start=1):
            dt_round = round(item["doanhThu"])
            ty_le = round((dt_round / tong_doanh_thu_dv * 100.0), 2) if tong_doanh_thu_dv > 0 else 0.0
            service_rows.append({
                "stt": idx,
                "maDV": item["maDV"],
                "tenDV": item["tenDV"],
                "donViTinh": item["donViTinh"],
                "donGia": item["donGia"],
                "soLuotSuDung": item["soLuotSuDung"],
                "doanhThu": dt_round,
                "tyLe": ty_le
            })

        # ---------------------------------------------------------------------
        # 2. THỐNG KÊ MẬT ĐỘ SỬ DỤNG PHÒNG
        # ---------------------------------------------------------------------
        rentals = PhieuThuePhong.query.filter(
            PhieuThuePhong.ngayNhanPhong < period_end_excl
        ).all()

        rented_days_by_room = {r.maPhong: 0 for r in all_rooms}
        for pt in rentals:
            r_start = pt.ngayNhanPhong or period_start
            if pt.hoa_don and pt.hoa_don.ngayThanhToan:
                r_end = pt.hoa_don.ngayThanhToan
            elif pt.ngayTraPhong:
                r_end = pt.ngayTraPhong
            else:
                r_end = today + timedelta(days=1)

            if r_end <= r_start:
                r_end = r_start + timedelta(days=1)

            overlap_start = max(r_start, period_start)
            overlap_end = min(r_end, period_end_excl)
            overlap_days = (overlap_end - overlap_start).days

            if overlap_days > 0:
                for ct in pt.ds_chi_tiet_phieu_thue:
                    if ct.maPhong in rented_days_by_room:
                        rented_days_by_room[ct.maPhong] += overlap_days

        occupancy_rows = []
        total_rented_days = 0
        for idx, r in enumerate(all_rooms, start=1):
            so_ngay = min(total_days, rented_days_by_room.get(r.maPhong, 0))
            total_rented_days += so_ngay
            ty_le = round((so_ngay / total_days) * 100.0, 2) if total_days > 0 else 0.0
            occupancy_rows.append({
                "stt": idx,
                "maPhong": r.maPhong,
                "tenPhong": r.tenPhong or r.maPhong,
                "tenLoai": r.loai_phong.tenLoai if r.loai_phong else r.maLoaiPhong,
                "soNgayThue": so_ngay,
                "tyLe": ty_le
            })

        type_usage_summary = []
        for lp in loai_phongs:
            rooms_of_type = [r for r in all_rooms if r.maLoaiPhong == lp.maLoaiPhong]
            capacity_days = len(rooms_of_type) * total_days
            used_days = sum(min(total_days, rented_days_by_room.get(r.maPhong, 0)) for r in rooms_of_type)
            rate = round((used_days / capacity_days) * 100.0, 2) if capacity_days > 0 else 0.0
            type_usage_summary.append({
                "maLoaiPhong": lp.maLoaiPhong,
                "tenLoai": lp.tenLoai,
                "soNgayThue": used_days,
                "tongNgayKhaDung": capacity_days,
                "tyLe": rate
            })

        total_capacity_all = len(all_rooms) * total_days
        avg_occupancy_pct = round((total_rented_days / total_capacity_all) * 100.0, 2) if total_capacity_all > 0 else 0.0

        return {
            "periodType": period_type,
            "month": int(month or today.month),
            "quarter": int(quarter or ((today.month - 1) // 3 + 1)),
            "year": year,
            "periodLabel": period_label,
            "shortPeriodLabel": short_period_label,
            "periodTitleUpper": period_title_upper,
            "periodPrefixText": period_prefix_text,
            "totalDays": total_days,
            "revenueRows": revenue_rows,
            "tongDoanhThu": tong_doanh_thu_phong,
            "tongLuotThuePhong": sum(x["soLuotThue"] for x in revenue_rows),
            "occupancyRows": occupancy_rows,
            "tongNgayThue": total_rented_days,
            "avgOccupancyPct": avg_occupancy_pct,
            "typeUsageSummary": type_usage_summary,
            "serviceRows": service_rows,
            "tongDoanhThuDichVu": tong_doanh_thu_dv,
            "tongLuotDichVu": tong_luot_dv
        }

    @classmethod
    def save_report_snapshot(cls, admin_user, report_type, period_type, month, quarter, year):
        ma_nv = admin_user.nhan_vien.maNV if getattr(admin_user, "nhan_vien", None) else None
        if ma_nv and not db.session.get(NguoiQuanTri, ma_nv):
            db.session.add(NguoiQuanTri(maNV=ma_nv))
            db.session.flush()

        data = cls.get_reports(period_type=period_type, month=month, quarter=quarter, year=year)
        bc_id = cls._next_seq_id(BaoCao.maBaoCao, "BC", width=3)
        thang_luu = int(month) if period_type == "month" else int(quarter) * 3

        db.session.add(BaoCao(
            maBaoCao=bc_id,
            maNV=ma_nv,
            loaiBaoCao=f"{report_type} ({data['shortPeriodLabel']})",
            thang=thang_luu,
            nam=int(year),
            ngayLap=date.today(),
            duLieuBaoCao=json.dumps(data, ensure_ascii=False)
        ))
        db.session.commit()
        return True, f"Đã lưu báo cáo {bc_id} ({data['shortPeriodLabel']}) vào CSDL."

    # =========================================================================
    # YÊU CẦU 5A: THAY ĐỔI QUY ĐỊNH (LOẠI PHÒNG, LOẠI KHÁCH, SỐ KHÁCH TỐI ĐA, PHỤ THU)
    # =========================================================================
    @classmethod
    def get_rules_and_categories(cls):
        cls._sync_room_type_counts()
        db.session.commit()

        qd = QuyDinhKhachSan.query.first()
        if not qd:
            qd = QuyDinhKhachSan(
                maQuyDinh="QD01",
                soNgayDatTruocToiDa=30,
                soKhachToiDa=4,
                tyLePhuThu=25
            )
            db.session.add(qd)
            db.session.commit()

        raw_pt = float(qd.tyLePhuThu or 25)
        ty_le_phu_thu_pct = raw_pt * 100.0 if 0 < raw_pt <= 1 else raw_pt

        return {
            "quy_dinh": {
                "maQuyDinh": qd.maQuyDinh,
                "soNgayDatTruocToiDa": int(qd.soNgayDatTruocToiDa or 30),
                "soKhachToiDa": int(qd.soKhachToiDa or 4),
                "tyLePhuThu": round(ty_le_phu_thu_pct, 2)
            },
            "loai_phongs": LoaiPhong.query.order_by(LoaiPhong.maLoaiPhong.asc()).all(),
            "loai_khachs": LoaiKhach.query.order_by(LoaiKhach.maLoaiKhach.asc()).all(),
            "dich_vus": DichVu.query.order_by(DichVu.maDichVu.asc()).all()
        }

    @classmethod
    def update_general_rules(cls, admin_user, so_khach_toi_da, ty_le_phu_thu, so_ngay_dat_truoc=30):
        try:
            max_guests = max(1, min(20, int(so_khach_toi_da)))
            surcharge_pct = max(0.0, min(500.0, float(ty_le_phu_thu)))
            max_days = max(1, min(365, int(so_ngay_dat_truoc or 30)))

            qd = QuyDinhKhachSan.query.first()
            ma_nv = admin_user.nhan_vien.maNV if getattr(admin_user, "nhan_vien", None) else None
            if ma_nv and not db.session.get(NguoiQuanTri, ma_nv):
                db.session.add(NguoiQuanTri(maNV=ma_nv))
                db.session.flush()

            if not qd:
                qd = QuyDinhKhachSan(maQuyDinh="QD01")
                db.session.add(qd)

            qd.maNV = ma_nv or qd.maNV
            qd.soKhachToiDa = max_guests
            qd.tyLePhuThu = surcharge_pct
            qd.soNgayDatTruocToiDa = max_days

            for lp in LoaiPhong.query.all():
                if not lp.sucChuaToiDa or lp.sucChuaToiDa > max_guests:
                    lp.sucChuaToiDa = max_guests

            db.session.commit()
            return True, f"Đã cập nhật quy định chung (Tối đa {max_guests} khách/phòng, Phụ thu {surcharge_pct:g}%)."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi cập nhật quy định: {str(e)}"

    @classmethod
    def save_room_type(cls, data):
        ma_lp = (data.get("maLoaiPhong") or "").strip().upper()
        ten_loai = (data.get("tenLoai") or "").strip()
        if not ten_loai:
            return False, "Vui lòng nhập tên loại phòng!"

        try:
            don_gia = max(0, round(float(data.get("donGia") or 0)))
            qd = QuyDinhKhachSan.query.first()
            max_rule = int(qd.soKhachToiDa) if (qd and qd.soKhachToiDa) else 4
            suc_chua = max(1, min(max_rule, int(data.get("sucChuaToiDa") or max_rule)))
            dien_tich = max(10, int(data.get("dienTich") or 25))
            loai_giuong = (data.get("loaiGiuong") or "1 giường đôi").strip()
            mo_ta = (data.get("moTa") or "").strip()

            lp = db.session.get(LoaiPhong, ma_lp) if ma_lp else None
            if lp:
                lp.tenLoai = ten_loai
                lp.donGia = don_gia
                lp.sucChuaToiDa = suc_chua
                lp.dienTich = dien_tich
                lp.loaiGiuong = loai_giuong
                lp.moTa = mo_ta
                msg = f"Đã cập nhật loại phòng {lp.maLoaiPhong} - {ten_loai}."
            else:
                new_id = ma_lp or cls._next_seq_id(LoaiPhong.maLoaiPhong, "LP", width=2)
                if db.session.get(LoaiPhong, new_id):
                    return False, f"Mã loại phòng {new_id} đã tồn tại!"
                lp = LoaiPhong(
                    maLoaiPhong=new_id,
                    tenLoai=ten_loai,
                    soLuong=0,
                    donGia=don_gia,
                    sucChuaToiDa=suc_chua,
                    dienTich=dien_tich,
                    loaiGiuong=loai_giuong,
                    moTa=mo_ta
                )
                db.session.add(lp)
                msg = f"Đã thêm loại phòng mới {new_id} - {ten_loai}."

            db.session.flush()
            cls._sync_room_type_counts()
            db.session.commit()
            return True, msg
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi lưu loại phòng: {str(e)}"

    @classmethod
    def delete_room_type(cls, ma_lp):
        lp = db.session.get(LoaiPhong, ma_lp)
        if not lp:
            return False, "Không tìm thấy loại phòng!"
        if lp.ds_phong:
            return False, f"Không thể xóa {lp.tenLoai} vì đang có {len(lp.ds_phong)} phòng thuộc loại này!"
        if lp.ds_dat_phong_chi_tiet:
            return False, f"Không thể xóa {lp.tenLoai} vì đã phát sinh lịch sử đặt phòng!"
        try:
            db.session.delete(lp)
            db.session.commit()
            return True, f"Đã xóa loại phòng {lp.tenLoai}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xóa loại phòng: {str(e)}"

    @classmethod
    def save_customer_type(cls, data):
        ma_lk = (data.get("maLoaiKhach") or "").strip().upper()
        ten_lk = (data.get("tenLoaiKhach") or "").strip()
        if not ten_lk:
            return False, "Vui lòng nhập tên loại khách!"

        try:
            he_so = max(0.1, round(float(data.get("heSo") or 1.0), 2))
            ty_le_pt = max(0.0, round(float(data.get("tyLePhuThu") or 0.0), 2))

            lk = db.session.get(LoaiKhach, ma_lk) if ma_lk else None
            if lk:
                lk.tenLoaiKhach = ten_lk
                lk.heSo = he_so
                lk.tyLePhuThu = ty_le_pt
                msg = f"Đã cập nhật loại khách {lk.maLoaiKhach} - {ten_lk} (Hệ số {he_so})."
            else:
                new_id = ma_lk or cls._next_seq_id(LoaiKhach.maLoaiKhach, "LK", width=2)
                if db.session.get(LoaiKhach, new_id):
                    return False, f"Mã loại khách {new_id} đã tồn tại!"
                db.session.add(LoaiKhach(
                    maLoaiKhach=new_id,
                    tenLoaiKhach=ten_lk,
                    heSo=he_so,
                    tyLePhuThu=ty_le_pt
                ))
                msg = f"Đã thêm loại khách {new_id} - {ten_lk}."

            db.session.commit()
            return True, msg
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi lưu loại khách: {str(e)}"

    @classmethod
    def delete_customer_type(cls, ma_lk):
        lk = db.session.get(LoaiKhach, ma_lk)
        if not lk:
            return False, "Không tìm thấy loại khách!"
        if lk.ds_khach_hang:
            return False, f"Không thể xóa '{lk.tenLoaiKhach}' vì đang có {len(lk.ds_khach_hang)} khách hàng thuộc nhóm này!"
        try:
            db.session.delete(lk)
            db.session.commit()
            return True, f"Đã xóa loại khách {lk.tenLoaiKhach}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xóa loại khách: {str(e)}"

    # =========================================================================
    # YÊU CẦU 5B: QUẢN LÝ DANH SÁCH PHÒNG (THÊM / XÓA / SỬA / TÌM KIẾM)
    # =========================================================================
    @classmethod
    def get_rooms_list(cls, keyword="", ma_loai_phong="", tinh_trang=""):
        query = Phong.query
        if ma_loai_phong:
            query = query.filter(Phong.maLoaiPhong == ma_loai_phong)
        if tinh_trang:
            query = query.filter(Phong.tinhTrang == tinh_trang)

        rooms = query.order_by(Phong.maPhong.asc()).all()
        kw = (keyword or "").strip().lower()
        result = []

        for r in rooms:
            clean_note = re.sub(r"\s*\[DAT:[^\]]+\]", "", r.ghiChu or "").strip()
            lp_name = r.loai_phong.tenLoai if r.loai_phong else (r.maLoaiPhong or "")
            don_gia = round(float(r.loai_phong.donGia or 0)) if r.loai_phong else 0

            if kw and kw not in f"{r.maPhong} {r.tenPhong} {lp_name} {r.tinhTrang} {clean_note}".lower():
                continue

            result.append({
                "maPhong": r.maPhong,
                "tenPhong": r.tenPhong or r.maPhong,
                "maLoaiPhong": r.maLoaiPhong or "",
                "tenLoaiPhong": lp_name,
                "donGia": don_gia,
                "tinhTrang": r.tinhTrang or "Trống",
                "ghiChu": clean_note
            })
        return result

    @classmethod
    def save_room(cls, data, is_edit=False):
        ma_phong = (data.get("maPhong") or "").strip().upper()
        ten_phong = (data.get("tenPhong") or "").strip()
        ma_lp = (data.get("maLoaiPhong") or "").strip()
        tinh_trang = (data.get("tinhTrang") or "Trống").strip()
        ghi_chu_moi = (data.get("ghiChu") or "").strip()

        if not ten_phong or not ma_lp:
            return False, "Vui lòng nhập đầy đủ Tên phòng và Loại phòng!"
        if not db.session.get(LoaiPhong, ma_lp):
            return False, "Loại phòng không tồn tại!"

        try:
            if is_edit:
                phong = db.session.get(Phong, ma_phong)
                if not phong:
                    return False, f"Không tìm thấy phòng {ma_phong}!"
                dat_tags = re.findall(r"\[DAT:[^\]]+\]", phong.ghiChu or "")
                phong.tenPhong = ten_phong
                phong.maLoaiPhong = ma_lp
                phong.tinhTrang = tinh_trang
                phong.ghiChu = f"{ghi_chu_moi} {' '.join(dat_tags)}".strip()
                msg = f"Đã cập nhật phòng {ten_phong} ({ma_phong})."
            else:
                new_id = ma_phong or cls._next_seq_id(Phong.maPhong, "P", width=3)
                if db.session.get(Phong, new_id):
                    return False, f"Mã phòng {new_id} đã tồn tại!"
                db.session.add(Phong(
                    maPhong=new_id,
                    tenPhong=ten_phong,
                    maLoaiPhong=ma_lp,
                    tinhTrang=tinh_trang,
                    ghiChu=ghi_chu_moi
                ))
                msg = f"Đã thêm phòng mới {ten_phong} ({new_id})."

            db.session.flush()
            cls._sync_room_type_counts()
            db.session.commit()
            return True, msg
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi lưu phòng: {str(e)}"

    @classmethod
    def delete_room(cls, ma_phong):
        phong = db.session.get(Phong, ma_phong)
        if not phong:
            return False, "Không tìm thấy phòng cần xóa!"
        if (phong.tinhTrang or "").strip().lower() in ("có khách", "đang thuê") or phong.ds_chi_tiet_phieu_thue:
            return False, f"Không thể xóa {phong.tenPhong or ma_phong} vì phòng đang có khách hoặc đã có lịch sử thuê phòng!"
        if "[DAT:" in (phong.ghiChu or ""):
            return False, f"Phòng {phong.tenPhong or ma_phong} đang có phiếu đặt trước, vui lòng hủy gán trước khi xóa!"

        try:
            ten = phong.tenPhong or ma_phong
            db.session.delete(phong)
            db.session.flush()
            cls._sync_room_type_counts()
            db.session.commit()
            return True, f"Đã xóa phòng {ten}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xóa phòng: {str(e)}"

    @classmethod
    def save_service(cls, data):
        ma_dv = (data.get("maDichVu") or "").strip().upper()
        ten_dv = (data.get("tenDichVu") or "").strip()
        if not ten_dv:
            return False, "Vui lòng nhập tên dịch vụ!"

        try:
            danh_muc = (data.get("danhMuc") or "Đồ ăn và Thức uống").strip()
            don_gia = max(0, round(float(data.get("donGia") or 0)))
            don_vi_tinh = (data.get("donViTinh") or "Lượt").strip()
            mo_ta = (data.get("moTa") or "").strip()
            trang_thai = bool(data.get("trangThai", True))

            dv = db.session.get(DichVu, ma_dv) if ma_dv else None
            if dv:
                dv.tenDichVu = ten_dv
                dv.danhMuc = danh_muc
                dv.donGia = don_gia
                dv.donViTinh = don_vi_tinh
                dv.moTa = mo_ta
                dv.trangThai = trang_thai
                msg = f"Đã cập nhật dịch vụ {dv.maDichVu} - {ten_dv}."
            else:
                new_id = ma_dv or cls._next_seq_id(DichVu.maDichVu, "DV", width=2)
                if db.session.get(DichVu, new_id):
                    return False, f"Mã dịch vụ {new_id} đã tồn tại!"
                db.session.add(DichVu(
                    maDichVu=new_id,
                    tenDichVu=ten_dv,
                    danhMuc=danh_muc,
                    donGia=don_gia,
                    donViTinh=don_vi_tinh,
                    moTa=mo_ta,
                    trangThai=trang_thai
                ))
                msg = f"Đã thêm dịch vụ mới {new_id} - {ten_dv}."

            db.session.commit()
            return True, msg
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi lưu dịch vụ: {str(e)}"

    @classmethod
    def delete_service(cls, ma_dv):
        dv = db.session.get(DichVu, ma_dv)
        if not dv:
            return False, "Không tìm thấy dịch vụ cần xóa!"
        if dv.ds_dat_dich_vu or dv.ds_su_dung_dich_vu:
            return False, f"Không thể xóa '{dv.tenDichVu}' vì đã phát sinh dữ liệu đặt/sử dụng (bạn có thể chuyển trạng thái sang Ngừng cung cấp)."

        try:
            ten = dv.tenDichVu
            db.session.delete(dv)
            db.session.commit()
            return True, f"Đã xóa dịch vụ {ten}."
        except Exception as e:
            db.session.rollback()
            return False, f"Lỗi xóa dịch vụ: {str(e)}"