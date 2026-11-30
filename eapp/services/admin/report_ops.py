import calendar
import json
from datetime import date, timedelta
from eapp import db
from eapp.models import (
    DichVu, Phong, LoaiPhong, PhieuThuePhong, HoaDon, BaoCao, NguoiQuanTri
)
from eapp.services.admin.base import AdminBaseService


class AdminReportMixin(AdminBaseService):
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

        invoices = HoaDon.query.filter(
            HoaDon.ngayThanhToan >= period_start,
            HoaDon.ngayThanhToan < period_end_excl
        ).all()

        rev_by_type = {
            lp.maLoaiPhong: {
                "maLoaiPhong": lp.maLoaiPhong,
                "tenLoai": lp.tenLoai,
                "doanhThu": 0.0,
                "soLuotThue": 0
            }
            for lp in loai_phongs
        }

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