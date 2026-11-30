from eapp.services.staff.checkin_ops import CheckinOpsMixin
from eapp.services.staff.room_ops import RoomOpsMixin
from eapp.services.staff.invoice_ops import InvoiceOpsMixin


class StayOpsMixin(CheckinOpsMixin, RoomOpsMixin, InvoiceOpsMixin):
    pass