from sqlalchemy import func
from eapp import db
from eapp.models import Phong, LoaiPhong


class AdminBaseService:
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