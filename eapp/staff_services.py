from eapp.services.staff.room_map import RoomMapMixin
from eapp.services.staff.booking_ops import BookingOpsMixin
from eapp.services.staff.stay_ops import StayOpsMixin


class StaffService(RoomMapMixin, BookingOpsMixin, StayOpsMixin):
    pass