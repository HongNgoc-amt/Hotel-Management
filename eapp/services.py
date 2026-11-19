from eapp import dao

class PhongService:
    @staticmethod
    def tim_loai_phong_trong(checkin, checkout):
        ds_loai_phong = dao.load_loai_phong()
        ket_qua = []

        for lp in ds_loai_phong:
            tong_phong = dao.dem_tong_phong_kha_dung(lp.maLoaiPhong)
            da_dat = dao.dem_so_phong_da_dat(lp.maLoaiPhong, checkin, checkout)
            ket_qua.append({
                "loai_phong": lp,
                "so_phong_trong": max(0, tong_phong - da_dat)
            })
        return ket_qua