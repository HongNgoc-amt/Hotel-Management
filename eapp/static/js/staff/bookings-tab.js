const bkRowMenu = $('bookingRowMenu');

function escBkHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

function clearBookingDateFilter() {
    setVal('fltBkFrom', '');
    setVal('fltBkTo', '');
    filterBookingsTable();
}

function getFlattenedBookingDetails() {
    const rows = [];
    (ALL_BOOKINGS || []).forEach(b => {
        const lines = Array.isArray(b.lines) && b.lines.length ? b.lines : [{}];
        lines.forEach((ln, idx) => {
            const ngayDenISO = ln.ngayDen || b.ngayNhanISO || '';
            const ngayDiISO = ln.ngayDi || b.ngayTraISO || '';
            const donGia = Number(ln.donGia || 0);
            const soPhong = Number(ln.soPhong || ln.soLuong || 1);
            const nights = (ngayDenISO && ngayDiISO)
                ? Math.max(1, Math.round((new Date(ngayDiISO) - new Date(ngayDenISO)) / 86400000))
                : 1;
            const lineTotal = ln.thanhTien != null
                ? Number(ln.thanhTien)
                : (lines.length === 1 ? Number(b.tongTien || 0) : donGia * soPhong * nights);

            const roomObj = ln.maPhong ? ROOMS_MAP[ln.maPhong] : null;
            let stCode = b.trangThai;
            let stLabel = b.trangThaiLabel;
            if (b.trangThai === 1 && roomObj && roomObj.state_code === 'CO_KHACH' && roomObj.ma_phieu_dat === b.maPhieuDat) {
                stCode = 2;
                stLabel = 'Đã nhận';
            }

            const maxGuests = roomObj?.soNguoiToiDa || ln.soNguoiToiDa || 4;
            const roomName = roomObj
                ? `${roomObj.tenPhong} (${ln.tenLoaiPhong || roomObj.tenLoaiPhong} - Tối đa ${maxGuests} khách)`
                : `${ln.tenLoaiPhong || b.phongText || 'Chưa gán phòng'}${soPhong > 1 ? ` (x${soPhong})` : ''}`;

            const lineServices = Array.isArray(ln.services) && ln.services.length
                ? ln.services
                : (lines.length === 1 && Array.isArray(b.services) ? b.services : []);

            rows.push({
                maPhieuDat: b.maPhieuDat,
                maChiTiet: ln.maChiTietDat || ln.maChiTietDatPhong || `CTD${String(idx + 1).padStart(2, '0')}`,
                ngayLap: b.ngayLap,
                ngayDatISO: b.ngayDatISO,
                khachHang: b.khachHang,
                soDienThoai: b.soDienThoai || '',
                email: b.email || '',
                diaChi: b.diaChi || '',
                ghiChu: b.ghiChu || '',
                maPhong: ln.maPhong || '',
                maLoaiPhong: ln.maLoaiPhong || '',
                phongText: roomName,
                servicesText: lineServices.join(', '),
                ngayDen: ngayDenISO ? ngayDenISO.split('-').reverse().join('/') : b.ngayDen,
                ngayDi: ngayDiISO ? ngayDiISO.split('-').reverse().join('/') : b.ngayDi,
                ngayNhanISO: ngayDenISO,
                ngayTraISO: ngayDiISO,
                tongTien: lineTotal,
                trangThai: stCode,
                trangThaiLabel: stLabel,
                rawBooking: b,
                rawLine: ln
            });
        });
    });
    return rows;
}

function filterBookingsTable() {
    const tbody = $('bkListBody');
    if (!tbody) return;

    const dateField = val('fltBkDateField', 'ngayNhanISO');
    let fromVal = val('fltBkFrom');
    let toVal = val('fltBkTo');
    if (fromVal && toVal && fromVal > toVal) {
        [fromVal, toVal] = [toVal, fromVal];
    }

    const statusVal = val('fltBkStatus');
    const nameKw = (val('fltBkName') || val('fltBkKeyword')).trim().toLowerCase();

    const filtered = getFlattenedBookingDetails().filter(row => {
        if (fromVal || toVal) {
            const fieldMap = { ngayDen: 'ngayNhanISO', ngayDi: 'ngayTraISO', ngayLap: 'ngayDatISO' };
            const actualKey = fieldMap[dateField] || dateField;
            const dVal = row[actualKey] || '';
            if (!dVal) return false;
            if (fromVal && dVal < fromVal) return false;
            if (toVal && dVal > toVal) return false;
        }
        if (statusVal !== '' && String(row.trangThai) !== statusVal) return false;
        if (nameKw && !(
            (row.khachHang || '').toLowerCase().includes(nameKw) ||
            (row.maPhieuDat || '').toLowerCase().includes(nameKw) ||
            (row.maChiTiet || '').toLowerCase().includes(nameKw)
        )) return false;
        return true;
    });

    let sumTotal = 0;

    tbody.innerHTML = filtered.length
        ? filtered.map(row => {
            sumTotal += row.tongTien || 0;
            const badgeClass = { 1: 'pending', 2: 'checkedin' }[row.trangThai] || 'cancelled';

            return `
                <tr>
                    <td style="text-align:center;"><input type="checkbox" class="bk-row-chk" value="${escBkHtml(row.maPhieuDat)}" onchange="updateBulkDeleteState()"></td>
                    <td><a class="dp-link" onclick="viewBookingDetail('${escBkHtml(row.maPhieuDat)}')" title="Gom chi tiết & xuất phiếu đặt phòng">${escBkHtml(row.maPhieuDat)}</a></td>
                    <td style="color:#475569; font-weight:600;">${escBkHtml(row.maChiTiet)}</td>
                    <td>${escBkHtml(row.ngayLap)}</td>
                    <td><strong>${escBkHtml(row.khachHang)}</strong></td>
                    <td>${escBkHtml(row.soDienThoai)}</td>
                    <td>
                        <div>${escBkHtml(row.phongText)}</div>
                        ${row.servicesText ? `<div style="font-size:12px; color:#0369a1; margin-top:3px;"><i class="fa-solid fa-bell-concierge" style="margin-right:4px;"></i>${escBkHtml(row.servicesText)}</div>` : ''}
                    </td>
                    <td>${escBkHtml(row.ngayDen)}</td>
                    <td>${escBkHtml(row.ngayDi)}</td>
                    <td style="text-align:right; font-weight:600;">${row.tongTien.toLocaleString()}</td>
                    <td style="text-align:center;"><span class="st-badge ${badgeClass}">${escBkHtml(row.trangThaiLabel)}</span></td>
                    <td style="text-align:center;">
                        <button type="button" class="row-dots-btn" onclick="openBookingRowMenu(event, '${escBkHtml(row.maPhieuDat)}', '${escBkHtml(row.maChiTiet)}')" title="Thao tác">
                            <i class="fa-solid fa-ellipsis-vertical"></i>
                        </button>
                    </td>
                </tr>`;
        }).join('')
        : '<tr><td colspan="12" style="text-align:center; color:#64748b; padding:18px;">Không tìm thấy chi tiết đặt phòng phù hợp.</td></tr>';

    if ($('sumBkTotal')) $('sumBkTotal').innerText = sumTotal.toLocaleString();
    if ($('bkRecordFooter')) $('bkRecordFooter').innerText = filtered.length ? `Bản ghi 1-${filtered.length} của ${filtered.length}` : 'Bản ghi 0-0 của 0';
    updateBulkDeleteState();
}

function toggleAllBookingCheckboxes(master) {
    document.querySelectorAll('.bk-row-chk').forEach(chk => { chk.checked = master.checked; });
    updateBulkDeleteState();
}

function updateBulkDeleteState() {
    const btn = $('btnBulkDeleteBk');
    if (btn) btn.className = document.querySelectorAll('.bk-row-chk:checked').length > 0 ? 'btn btn-danger' : 'btn btn-light';
}

async function bulkDeleteBookings() {
    const ids = Array.from(new Set(Array.from(document.querySelectorAll('.bk-row-chk:checked')).map(c => c.value)));
    if (!ids.length) return alert('Vui lòng tích chọn ít nhất một phiếu đặt phòng để xóa!');
    if (!confirm(`Bạn có chắc muốn xóa ${ids.length} phiếu đặt phòng đã chọn?`)) return;

    const res = await fetch('/staff/bookings/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids })
    });
    const data = await res.json();
    if (!data.ok) return alert(data.message);
    window.location.reload();
}

function openBookingRowMenu(e, maPhieuDat, maChiTiet = '') {
    e.preventDefault();
    e.stopPropagation();
    const row = getFlattenedBookingDetails().find(x => x.maPhieuDat === maPhieuDat && (!maChiTiet || x.maChiTiet === maChiTiet));
    if (!row || !bkRowMenu) return;

    const items = row.trangThai === 1
        ? [
            `<div class="ctx-item" onclick="checkinFromBookingDetail('${escBkHtml(row.maPhieuDat)}', '${escBkHtml(row.maChiTiet)}')"><i class="fa-solid fa-right-to-bracket"></i><span>Nhận phòng này</span></div>`,
            `<div class="ctx-item" onclick="editBooking('${escBkHtml(row.maPhieuDat)}')"><i class="fa-solid fa-pen"></i><span>Sửa phiếu đặt</span></div>`,
            `<div class="ctx-item" onclick="cancelBooking('${escBkHtml(row.maPhieuDat)}')"><i class="fa-solid fa-xmark"></i><span>Hủy phiếu đặt</span></div>`
        ]
        : [];
    items.push(`<div class="ctx-item" onclick="viewBookingDetail('${escBkHtml(row.maPhieuDat)}')"><i class="fa-solid fa-print"></i><span>Xuất phiếu đặt phòng</span></div>`);

    bkRowMenu.innerHTML = items.join('');
    bkRowMenu.style.display = 'block';
    const rect = e.currentTarget.getBoundingClientRect();
    positionMenu(bkRowMenu, Math.max(10, rect.left - 155), rect.bottom + 4, 200);
}

function checkinFromBookingDetail(maPhieuDat, maChiTiet) {
    const row = getFlattenedBookingDetails().find(x => x.maPhieuDat === maPhieuDat && x.maChiTiet === maChiTiet);
    if (!row) return;

    let targetRoomId = row.maPhong;
    if (!targetRoomId && row.maLoaiPhong) {
        const matchedRoom = ALL_ROOMS.find(r => r.state_code === 'TRONG' && r.maLoaiPhong === row.maLoaiPhong);
        if (matchedRoom) targetRoomId = matchedRoom.maPhong;
    }

    initCheckinModalData(targetRoomId ? [targetRoomId] : [], row.rawBooking);
}

function cancelBooking(maPhieuDat) {
    if (confirm(`Xác nhận hủy phiếu đặt phòng ${maPhieuDat}?`)) submitQuick(`/staff/bookings/${maPhieuDat}/cancel`);
}

function viewBookingDetail(maPhieuDat) {
    const b = ALL_BOOKINGS.find(x => x.maPhieuDat === maPhieuDat);
    if (!b) return;
    const details = getFlattenedBookingDetails().filter(x => x.maPhieuDat === maPhieuDat);

    const roomsListText = details.map(d => {
        const roomObj = d.maPhong ? ROOMS_MAP[d.maPhong] : null;
        return roomObj ? roomObj.tenPhong : (d.rawLine?.tenLoaiPhong || d.phongText);
    }).join(', ') || b.phongText || '';

    const loaiKhachText = (b.loaiKhach === 'NUOC_NGOAI' || b.maLoaiKhach === 'LK02')
        ? 'Nước ngoài'
        : 'Nội địa';

    const guestList = [
        {
            hoTen: b.khachHang || '',
            loaiKhach: loaiKhachText,
            cmnd: b.cmnd || '',
            diaChi: b.diaChi || ''
        }
    ];
    while (guestList.length < 3) {
        guestList.push({ hoTen: '', loaiKhach: '', cmnd: '', diaChi: '' });
    }

    const guestRowsHtml = guestList.map((g, idx) => `
        <tr style="height:34px;">
            <td style="border:1px solid #000; text-align:center; padding:6px;">${idx + 1}</td>
            <td style="border:1px solid #000; padding:6px 10px;">${escBkHtml(g.hoTen)}</td>
            <td style="border:1px solid #000; text-align:center; padding:6px;">${escBkHtml(g.loaiKhach)}</td>
            <td style="border:1px solid #000; text-align:center; padding:6px;">${escBkHtml(g.cmnd)}</td>
            <td style="border:1px solid #000; padding:6px 10px;">${escBkHtml(g.diaChi)}</td>
        </tr>
    `).join('');

    $('vwTitle').innerText = `PHIẾU ĐẶT PHÒNG — ${b.maPhieuDat}`;
    $('vwBody').innerHTML = `
        <div id="printableBookingForm" style="background:#fff; padding:12px; color:#000; font-family:'Times New Roman', Times, serif; font-size:15px;">
            <table style="width:100%; border-collapse:collapse; border:1px solid #000;">
                <thead>
                    <tr>
                        <th colspan="5" style="border:1px solid #000; padding:10px; font-size:18px; font-weight:700; text-align:center; letter-spacing:0.5px;">
                            PHIẾU ĐẶT PHÒNG
                        </th>
                    </tr>
                    <tr>
                        <td colspan="2" style="border:1px solid #000; padding:8px 10px; width:46%;">
                            Họ tên người đặt: <strong>${escBkHtml(b.khachHang) || '........................................'}</strong>
                        </td>
                        <td colspan="3" style="border:1px solid #000; padding:8px 10px; width:54%;">
                            Các phòng đặt: <strong>${escBkHtml(roomsListText) || '........................................'}</strong>
                        </td>
                    </tr>
                    <tr>
                        <td colspan="2" style="border:1px solid #000; padding:8px 10px;">
                            Ngày nhận phòng: <strong>${escBkHtml(b.ngayDen) || '........................................'}</strong>
                        </td>
                        <td colspan="3" style="border:1px solid #000; padding:8px 10px;">
                            Ngày trả phòng: <strong>${escBkHtml(b.ngayDi) || '........................................'}</strong>
                        </td>
                    </tr>
                    <tr style="font-weight:700; text-align:center;">
                        <th style="border:1px solid #000; padding:7px; width:55px;">STT</th>
                        <th style="border:1px solid #000; padding:7px; width:28%;">Khách hàng</th>
                        <th style="border:1px solid #000; padding:7px; width:17%;">Loại khách</th>
                        <th style="border:1px solid #000; padding:7px; width:18%;">CMND</th>
                        <th style="border:1px solid #000; padding:7px;">Địa chỉ</th>
                    </tr>
                </thead>
                <tbody>
                    ${guestRowsHtml}
                </tbody>
            </table>
        </div>
    `;
    $('modalView').style.display = 'flex';
}

document.querySelector('[data-tab="tab-bookings"]')?.addEventListener('click', () => setTimeout(filterBookingsTable, 0));
filterBookingsTable();