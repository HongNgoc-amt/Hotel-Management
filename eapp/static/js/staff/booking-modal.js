let bkLines = [];
let bkServices = [];

function escModHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

function setCustomerBadge(text, bg) {
    const badge = $('bkCustBadge');
    if (!badge) return;
    badge.innerText = text;
    badge.style.background = bg;
}

function isRoomAvailableForBooking(maPhong, startIso, endIso, ignorePdId = '') {
    if (!maPhong) return true;
    const room = ROOMS_MAP[maPhong];
    if (!room) return false;

    const s = startIso || TODAY_ISO;
    const e = (endIso && endIso > s) ? endIso : addDaysISO(s, 1);

    if (typeof TIMELINE_EVENTS !== 'undefined' && Array.isArray(TIMELINE_EVENTS)) {
        const conflictEv = TIMELINE_EVENTS.some(ev => {
            if (ev.maPhong !== maPhong) return false;
            if (!['BOOKING', 'STAY', 'MAINTENANCE'].includes(ev.type)) return false;
            if (ignorePdId && ev.type === 'BOOKING' && ev.maPhieuDat === ignorePdId) return false;
            return s < ev.endISO && e > ev.startISO;
        });
        if (conflictEv) return false;
    }

    if (Array.isArray(ALL_BOOKINGS)) {
        const conflictBk = ALL_BOOKINGS.some(b => {
            if (b.trangThai !== 1) return false;
            if (ignorePdId && b.maPhieuDat === ignorePdId) return false;
            return (b.lines || []).some(ln => {
                if (ln.maPhong !== maPhong) return false;
                const bs = ln.ngayDen || b.ngayNhanISO;
                const be = ln.ngayDi || b.ngayTraISO;
                return bs && be && s < be && e > bs;
            });
        });
        if (conflictBk) return false;
    }

    if (room.state_code === 'DANG_SUA' && s <= addDaysISO(TODAY_ISO, 2) && e > TODAY_ISO) {
        return false;
    }

    return true;
}

function getAvailableRoomsForSelect(maLoaiPhong, startIso, endIso, currentSelectedRoom = '') {
    const editId = val('bkEditMaPhieuDat').trim();
    return ALL_ROOMS.filter(r => {
        if (maLoaiPhong && r.maLoaiPhong !== maLoaiPhong) return false;
        if (currentSelectedRoom && r.maPhong === currentSelectedRoom) return true;
        return isRoomAvailableForBooking(r.maPhong, startIso, endIso, editId);
    });
}

function renderBookingServices() {
    const box = $('bkServicesList');
    if (!box) return;
    if (!bkServices.length) {
        box.innerHTML = '<span style="color:#64748b; font-size:12px;">Chưa có dịch vụ nào đi kèm.</span>';
        recalcBookingEstimate();
        return;
    }
    box.innerHTML = bkServices.map((sv, idx) => `
        <span style="display:inline-flex; align-items:center; gap:6px; background:#e0f2fe; border:1px solid #bae6fd; color:#0369a1; padding:4px 10px; border-radius:999px; font-size:12.5px; font-weight:600;">
            <span>${escModHtml(sv.tenDichVu)}</span>
            <input type="number" min="1" max="50" value="${sv.soLuong}"
                onchange="updateBookingServiceQty(${idx}, this.value)"
                style="width:44px; padding:1px 4px; border:1px solid #7dd3fc; border-radius:4px; text-align:center; font-weight:700; background:#fff; color:#0d3b66;">
            <span style="font-weight:500; color:#0f172a;">(${(sv.donGia * sv.soLuong).toLocaleString()}đ)</span>
            <button type="button" onclick="removeBookingServiceItem(${idx})" title="Xóa dịch vụ"
                style="border:none; background:none; color:#dc2626; cursor:pointer; font-weight:700; padding:0 2px;">&times;</button>
        </span>
    `).join('');
    recalcBookingEstimate();
}

function addBookingServiceItem() {
    const sel = $('bkServiceSelect');
    if (!sel || !sel.value) return alert('Vui lòng chọn một dịch vụ!');
    const opt = sel.options[sel.selectedIndex];
    const maDv = sel.value;
    const tenDv = opt.dataset.name || opt.text;
    const donGia = parseFloat(opt.dataset.price || '0');
    const qty = Math.max(1, parseInt(val('bkServiceQty', '1'), 10));

    const existing = bkServices.find(x => x.maDichVu === maDv);
    if (existing) {
        existing.soLuong += qty;
    } else {
        bkServices.push({ maDichVu: maDv, tenDichVu: tenDv, donGia, soLuong: qty });
    }
    sel.value = '';
    setVal('bkServiceQty', '1');
    renderBookingServices();
}

function updateBookingServiceQty(idx, rawQty) {
    if (!bkServices[idx]) return;
    bkServices[idx].soLuong = Math.max(1, parseInt(rawQty || '1', 10));
    renderBookingServices();
}

function removeBookingServiceItem(idx) {
    bkServices.splice(idx, 1);
    renderBookingServices();
}

function openBookingModal(preset = null) {
    $('bkModalHeaderTitle').innerText = 'Thêm mới đặt phòng';
    setVal('bkEditMaPhieuDat', '');
    setVal('bkMaKhachHang', '');
    setCustomerBadge('Khách mới', '#16a34a');
    ['bkHoTen', 'bkSdt', 'bkEmail', 'bkDiaChi', 'bkCmnd', 'bkGhiChu'].forEach(id => setVal(id, ''));
    $('bkByRoomType').checked = false;

    bkServices = [];
    renderBookingServices();
    toggleBookingMode();

    const defaultLp = preset?.maLoaiPhong || (LOAI_PHONGS[0]?.maLoaiPhong || '');
    const defaultStart = preset?.ngayDen || TODAY_ISO;
    const defaultEnd = preset?.ngayDi || TOMORROW_ISO;

    const lpObj = LOAI_PHONGS.find(x => x.maLoaiPhong === defaultLp);
    bkLines = [{
        maLoaiPhong: defaultLp, maPhong: preset?.maPhong || '', soLuong: 1,
        donGia: lpObj ? lpObj.donGia : 0, nguoiLon: 1, treEm: 0,
        ngayDen: defaultStart, ngayDi: defaultEnd, tenKhachPhong: ''
    }];

    setVal('topLoaiPhong', defaultLp);
    setVal('topNgayDen', defaultStart);
    setVal('topNgayDi', defaultEnd);
    onTopRoomTypeChange(preset?.maPhong || '');
    setVal('topDem', Math.max(1, diffDaysISO(defaultStart, defaultEnd)));

    renderBookingLines();
    $('modalNewBooking').style.display = 'flex';
}

function editBooking(maPhieuDat) {
    const b = ALL_BOOKINGS.find(x => x.maPhieuDat === maPhieuDat);
    if (!b) return;

    $('bkModalHeaderTitle').innerText = `Sửa đặt phòng — ${b.maPhieuDat}`;
    setVal('bkEditMaPhieuDat', b.maPhieuDat);
    setVal('bkMaKhachHang', b.maKhachHang || '');
    setCustomerBadge(b.maKhachHang ? `Khách cũ (${b.maKhachHang})` : 'Khách hàng', '#0284c7');
    setVal('bkHoTen', b.khachHang);
    setVal('bkSdt', b.soDienThoai || '');
    setVal('bkEmail', b.email || '');
    setVal('bkDiaChi', b.diaChi || '');
    setVal('bkCmnd', b.cmnd || '');
    setVal('bkGhiChu', b.ghiChu || '');
    $('bkByRoomType').checked = Boolean(b.byRoomType);

    bkServices = JSON.parse(JSON.stringify(b.services_raw || []));
    renderBookingServices();

    bkLines = JSON.parse(JSON.stringify(b.lines || []));
    if (bkLines.length) {
        const s0 = bkLines[0].ngayDen || b.ngayNhanISO || TODAY_ISO;
        const e0 = bkLines[0].ngayDi || b.ngayTraISO || TOMORROW_ISO;
        bkLines.forEach(ln => {
            if (!ln.ngayDen) ln.ngayDen = s0;
            if (!ln.ngayDi) ln.ngayDi = e0;
        });
        setVal('topLoaiPhong', bkLines[0].maLoaiPhong);
        setVal('topNgayDen', s0);
        setVal('topNgayDi', e0);
        onTopRoomTypeChange(bkLines[0].maPhong || '');
        setVal('topDem', Math.max(1, diffDaysISO(s0, e0)));
    }
    toggleBookingMode();
    $('modalNewBooking').style.display = 'flex';
}

function toggleCustSearchPopup() {
    const pop = $('custSearchDropdown');
    pop.style.display = pop.style.display === 'block' ? 'none' : 'block';
    if (pop.style.display === 'block') {
        setVal('custSearchInput', '');
        filterCustomerPopup('');
        $('custSearchInput').focus();
    }
}

function filterCustomerPopup(q) {
    const kw = (q || '').trim().toLowerCase();
    const list = CUSTOMERS.filter(c => !kw || `${c.maKhachHang} ${c.hoTen} ${c.soDienThoai}`.toLowerCase().includes(kw)).slice(0, 20);
    $('custSearchList').innerHTML = list.length
        ? list.map(c => `
            <div class="cust-item" onclick="selectExistingCustomer('${escModHtml(c.maKhachHang)}')">
                <div><strong>${escModHtml(c.hoTen)}</strong> <span style="color:#64748b;">(${escModHtml(c.maKhachHang)})</span></div>
                <div style="font-size:11px; color:#475569;">SĐT: ${escModHtml(c.soDienThoai || '-')} | Email: ${escModHtml(c.email || '-')}</div>
            </div>`).join('')
        : '<div style="color:#64748b; padding:6px;">Không tìm thấy khách hàng.</div>';
}

function selectExistingCustomer(maKh) {
    const c = CUSTOMERS.find(x => x.maKhachHang === maKh);
    if (!c) return;
    setVal('bkMaKhachHang', c.maKhachHang);
    setVal('bkHoTen', c.hoTen);
    setVal('bkSdt', c.soDienThoai);
    setVal('bkEmail', c.email);
    setVal('bkDiaChi', c.diaChi);
    setVal('bkCmnd', c.cmnd);
    setCustomerBadge(`Khách cũ (${c.maKhachHang})`, '#0284c7');
    $('custSearchDropdown').style.display = 'none';
}

function clearSelectedCustomerId() {
    setVal('bkMaKhachHang', '');
    setCustomerBadge('Khách mới', '#16a34a');
}

function toggleExtraCustomerFields() {
    const el = $('bkExtraCustFields');
    el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

function toggleBookingMode() {
    const byType = $('bkByRoomType').checked;
    $('topPhongSelect').style.display = byType ? 'none' : 'block';
    $('topSoPhongInput').style.display = byType ? 'block' : 'none';
    $('thRoomOrQty').innerText = byType ? 'Số phòng' : 'Phòng';
    renderBookingLines();
}

function onTopRoomTypeChange(preselectRoom = '') {
    const maLp = val('topLoaiPhong');
    const lpObj = LOAI_PHONGS.find(x => x.maLoaiPhong === maLp);
    setVal('topDonGia', lpObj ? lpObj.donGia : 0);

    const s = val('topNgayDen', TODAY_ISO);
    const e = val('topNgayDi', TOMORROW_ISO);
    const availRooms = getAvailableRoomsForSelect(maLp, s, e, preselectRoom);

    const sel = $('topPhongSelect');
    sel.innerHTML = `<option value="">-- Chọn phòng (${availRooms.length} trống) --</option>` +
        availRooms.map(r => `<option value="${escModHtml(r.maPhong)}">${escModHtml(r.tenPhong)}</option>`).join('');
    if (preselectRoom && availRooms.some(r => r.maPhong === preselectRoom)) {
        sel.value = preselectRoom;
    }
}

function syncTopDatesToLines() {
    const s = val('topNgayDen');
    let e = val('topNgayDi');
    if (!s) return;
    if (!e || e <= s) {
        e = addDaysISO(s, 1);
        setVal('topNgayDi', e);
    }
    setVal('topDem', Math.max(1, diffDaysISO(s, e)));

    const currentTopRoom = val('topPhongSelect');
    onTopRoomTypeChange(currentTopRoom);

    if (Array.isArray(bkLines) && bkLines.length) {
        const editId = val('bkEditMaPhieuDat').trim();
        bkLines.forEach(ln => {
            ln.ngayDen = s;
            ln.ngayDi = e;
            if (ln.maPhong && !isRoomAvailableForBooking(ln.maPhong, s, e, editId)) {
                ln.maPhong = '';
            }
        });
        renderBookingLines();
    }
}

function onTopNightsChange() {
    const startStr = val('topNgayDen');
    if (!startStr) return;
    const nights = Math.max(1, parseInt(val('topDem', '1'), 10));
    setVal('topNgayDi', addDaysISO(startStr, nights));
    syncTopDatesToLines();
}

function onTopDatesChange() {
    syncTopDatesToLines();
}

function pushTopStayToTable() {
    const maLp = val('topLoaiPhong');
    const lpObj = LOAI_PHONGS.find(x => x.maLoaiPhong === maLp);
    const s = val('topNgayDen', TODAY_ISO);
    let e = val('topNgayDi', TOMORROW_ISO);
    if (e <= s) e = addDaysISO(s, 1);

    bkLines.push({
        maLoaiPhong: maLp,
        maPhong: val('topPhongSelect'),
        soLuong: Math.max(1, parseInt(val('topSoPhongInput', '1'), 10)),
        donGia: parseFloat(val('topDonGia') || (lpObj ? lpObj.donGia : 0)),
        nguoiLon: parseInt(val('topNguoiLon', '1'), 10),
        treEm: parseInt(val('topTreEm', '0'), 10),
        ngayDen: s,
        ngayDi: e,
        tenKhachPhong: ''
    });
    renderBookingLines();
}

function addBookingLineRow() {
    const defaultLp = LOAI_PHONGS[0]?.maLoaiPhong || '';
    const lpObj = LOAI_PHONGS.find(x => x.maLoaiPhong === defaultLp);
    bkLines.push({
        maLoaiPhong: defaultLp, maPhong: '', soLuong: 1, donGia: lpObj ? lpObj.donGia : 0,
        nguoiLon: 1, treEm: 0,
        ngayDen: val('topNgayDen', TODAY_ISO), ngayDi: val('topNgayDi', TOMORROW_ISO),
        tenKhachPhong: ''
    });
    renderBookingLines();
}

function removeBookingLineRow(idx) {
    if (bkLines.length <= 1) return alert('Phiếu đặt phòng cần có ít nhất 1 dòng!');
    bkLines.splice(idx, 1);
    renderBookingLines();
}

function updateLineField(idx, field, valInput) {
    bkLines[idx][field] = valInput;
    const editId = val('bkEditMaPhieuDat').trim();

    if (field === 'ngayDen' || field === 'ngayDi') {
        const ln = bkLines[idx];
        if (ln.ngayDen && ln.ngayDi && ln.ngayDi <= ln.ngayDen) {
            ln.ngayDi = addDaysISO(ln.ngayDen, 1);
        }
        if (ln.maPhong && !isRoomAvailableForBooking(ln.maPhong, ln.ngayDen, ln.ngayDi, editId)) {
            ln.maPhong = '';
        }
        if (idx === 0) {
            setVal('topNgayDen', ln.ngayDen);
            setVal('topNgayDi', ln.ngayDi);
            setVal('topDem', Math.max(1, diffDaysISO(ln.ngayDen, ln.ngayDi)));
            onTopRoomTypeChange(ln.maPhong || '');
        }
        return renderBookingLines();
    }

    if (field === 'maLoaiPhong') {
        const lpObj = LOAI_PHONGS.find(x => x.maLoaiPhong === valInput);
        bkLines[idx].donGia = lpObj ? lpObj.donGia : 0;
        bkLines[idx].maPhong = '';
        return renderBookingLines();
    }

    if (field === 'maPhong') {
        return renderBookingLines();
    }

    recalcBookingEstimate();
}

function renderBookingLines() {
    const byType = $('bkByRoomType').checked;
    const chosenRoomsInForm = new Set(bkLines.map(x => x.maPhong).filter(Boolean));

    $('bkLinesBody').innerHTML = bkLines.map((ln, idx) => {
        const lpOptions = LOAI_PHONGS.map(lp =>
            `<option value="${escModHtml(lp.maLoaiPhong)}" ${lp.maLoaiPhong === ln.maLoaiPhong ? 'selected' : ''}>${escModHtml(lp.tenLoai)}</option>`
        ).join('');

        const availRooms = getAvailableRoomsForSelect(ln.maLoaiPhong, ln.ngayDen, ln.ngayDi, ln.maPhong)
            .filter(r => r.maPhong === ln.maPhong || !chosenRoomsInForm.has(r.maPhong));

        const roomOrQtyCell = byType
            ? `<input type="number" min="1" max="50" value="${ln.soLuong}" onchange="updateLineField(${idx}, 'soLuong', parseInt(this.value || 1, 10))">`
            : `<select onchange="updateLineField(${idx}, 'maPhong', this.value)"><option value="">Chọn phòng (${availRooms.length} trống)</option>${
                availRooms.map(r =>
                    `<option value="${escModHtml(r.maPhong)}" ${r.maPhong === ln.maPhong ? 'selected' : ''}>${escModHtml(r.tenPhong)}</option>`
                ).join('')
              }</select>`;

        const timeCell = `
            <div style="display:flex; gap:4px; align-items:center;">
                <input type="date" value="${escModHtml(ln.ngayDen)}" onchange="updateLineField(${idx}, 'ngayDen', this.value)">
                <span>&rarr;</span>
                <input type="date" value="${escModHtml(ln.ngayDi)}" onchange="updateLineField(${idx}, 'ngayDi', this.value)">
            </div>`;

        return `
            <tr>
                <td><select onchange="updateLineField(${idx}, 'maLoaiPhong', this.value)">${lpOptions}</select></td>
                <td>${roomOrQtyCell}</td>
                <td><input type="number" value="${ln.donGia}" onchange="updateLineField(${idx}, 'donGia', parseFloat(this.value || 0))"></td>
                <td><input type="number" min="1" value="${ln.nguoiLon}" onchange="updateLineField(${idx}, 'nguoiLon', parseInt(this.value || 1, 10))"></td>
                <td><input type="number" min="0" value="${ln.treEm}" onchange="updateLineField(${idx}, 'treEm', parseInt(this.value || 0, 10))"></td>
                <td>${timeCell}</td>
                <td style="text-align:center;">
                    <button type="button" class="btn btn-danger" style="padding:4px 8px;" onclick="removeBookingLineRow(${idx})"><i class="fa-solid fa-xmark"></i></button>
                </td>
            </tr>`;
    }).join('');

    recalcBookingEstimate();
}

function recalcBookingEstimate() {
    const byType = $('bkByRoomType').checked;
    const roomTotal = bkLines.reduce((acc, ln) => {
        const nights = Math.max(1, diffDaysISO(ln.ngayDen, ln.ngayDi) || 1);
        return acc + nights * (ln.donGia || 0) * (byType ? (ln.soLuong || 1) : 1);
    }, 0);

    const serviceTotal = bkServices.reduce((acc, sv) => acc + (sv.donGia || 0) * (sv.soLuong || 1), 0);
    const grandTotal = roomTotal + serviceTotal;

    const totalEl = $('bkEstimatedTotal');
    if (totalEl) totalEl.innerText = `Tổng tạm tính: ${Math.round(grandTotal).toLocaleString()} VNĐ`;
}

async function submitNewBooking(shouldPrint) {
    try {
        const hoTen = val('bkHoTen').trim();
        if (!hoTen) {
            alert('Vui lòng nhập họ tên khách hàng!');
            return $('bkHoTen')?.focus();
        }

        const check = validateGuestContact(val('bkSdt'), val('bkEmail'), true, true);
        if (!check.ok) {
            alert(check.message);
            return $(check.field === 'phone' ? 'bkSdt' : 'bkEmail')?.focus();
        }
        if (!Array.isArray(bkLines) || !bkLines.length) return alert('Vui lòng chọn ít nhất 1 phòng hoặc 1 loại phòng!');

        let currentMaKh = val('bkMaKhachHang').trim();
        const normPhone = check.phone.replace(/^\+84/, '0');
        const normEmail = check.email.trim().toLowerCase();

        const matchedCust = (CUSTOMERS || []).find(c =>
            c.maKhachHang !== currentMaKh && (
                (c.soDienThoai || '').replace(/^\+84/, '0') === normPhone ||
                (normEmail && (c.email || '').trim().toLowerCase() === normEmail)
            )
        );

        if (matchedCust) {
            currentMaKh = matchedCust.maKhachHang;
            setVal('bkMaKhachHang', currentMaKh);
            setCustomerBadge(`Khách cũ (${currentMaKh})`, '#0284c7');
        }

        const editMaPd = val('bkEditMaPhieuDat').trim();
        const oldBooking = editMaPd ? (ALL_BOOKINGS || []).find(x => x.maPhieuDat === editMaPd) : null;

        const payload = {
            customer: {
                maKhachHang: currentMaKh,
                danhXung: val('bkDanhXung', 'Mr'),
                hoTen,
                soDienThoai: check.phone,
                email: check.email,
                diaChi: val('bkDiaChi'),
                cmnd: val('bkCmnd'),
                loaiKhach: val('bkLoaiKhach', 'NOI_DIA')
            },
            booking: {
                maPhieuDat: editMaPd,
                byRoomType: Boolean($('bkByRoomType')?.checked),
                ngayDat: oldBooking?.ngayDatISO || TODAY_ISO,
                nguon: oldBooking?.nguon || 'Đặt trực tiếp',
                loaiHinh: oldBooking?.loaiHinh || 'Tự động',
                datTruoc: oldBooking?.datTruoc || 0,
                chietKhau: 0,
                chietKhauLoai: 'VND',
                ghiChu: val('bkGhiChu')
            },
            lines: bkLines,
            services: bkServices
        };

        const res = await fetch('/staff/bookings/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!data.ok) return alert(data.message);

        alert(data.message);
        const activeTabEl = document.querySelector('.subnav-tab.active') || document.querySelector('.tab-btn.active');
        localStorage.setItem('staffActiveTab', activeTabEl?.dataset.tab || 'tab-bookings');

        if (shouldPrint && data.receipt) {
            closeModals();
            const rc = data.receipt;
            const roomsJoined = bkLines.map(ln => {
                const rObj = ln.maPhong ? ROOMS_MAP[ln.maPhong] : null;
                const lpObj = LOAI_PHONGS.find(x => x.maLoaiPhong === ln.maLoaiPhong);
                return rObj ? rObj.tenPhong : `${lpObj ? lpObj.tenLoai : ''} (x${ln.soLuong || 1})`;
            }).join(', ');
            const lkLabel = val('bkLoaiKhach') === 'NUOC_NGOAI' ? 'Nước ngoài' : 'Nội địa';

            $('vwTitle').innerText = `PHIẾU ĐẶT PHÒNG — ${rc.maPhieuDat}`;
            $('vwBody').innerHTML = `
                <div style="background:#fff; padding:12px; color:#000; font-family:'Times New Roman', Times, serif; font-size:15px;">
                    <table style="width:100%; border-collapse:collapse; border:1px solid #000;">
                        <thead>
                            <tr>
                                <th colspan="5" style="border:1px solid #000; padding:10px; font-size:18px; font-weight:700; text-align:center;">
                                    PHIẾU ĐẶT PHÒNG
                                </th>
                            </tr>
                            <tr>
                                <td colspan="2" style="border:1px solid #000; padding:8px 10px; width:46%;">
                                    Họ tên người đặt: <strong>${escModHtml(rc.khachHang)}</strong>
                                </td>
                                <td colspan="3" style="border:1px solid #000; padding:8px 10px; width:54%;">
                                    Các phòng đặt: <strong>${escModHtml(roomsJoined)}</strong>
                                </td>
                            </tr>
                            <tr>
                                <td colspan="2" style="border:1px solid #000; padding:8px 10px;">
                                    Ngày nhận phòng: <strong>${escModHtml(rc.ngayNhan)}</strong>
                                </td>
                                <td colspan="3" style="border:1px solid #000; padding:8px 10px;">
                                    Ngày trả phòng: <strong>${escModHtml(rc.ngayTra)}</strong>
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
                            <tr style="height:34px;">
                                <td style="border:1px solid #000; text-align:center; padding:6px;">1</td>
                                <td style="border:1px solid #000; padding:6px 10px;">${escModHtml(rc.khachHang)}</td>
                                <td style="border:1px solid #000; text-align:center; padding:6px;">${escModHtml(lkLabel)}</td>
                                <td style="border:1px solid #000; text-align:center; padding:6px;">${escModHtml(val('bkCmnd'))}</td>
                                <td style="border:1px solid #000; padding:6px 10px;">${escModHtml(val('bkDiaChi'))}</td>
                            </tr>
                            <tr style="height:34px;">
                                <td style="border:1px solid #000; text-align:center; padding:6px;">2</td>
                                <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
                            </tr>
                            <tr style="height:34px;">
                                <td style="border:1px solid #000; text-align:center; padding:6px;">3</td>
                                <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            `;
            $('modalView').style.display = 'flex';
        } else {
            window.location.reload();
        }
    } catch (err) {
        console.error('Lỗi submitNewBooking:', err);
        alert('Lỗi xử lý khi lưu đặt phòng: ' + err.message);
    }
}