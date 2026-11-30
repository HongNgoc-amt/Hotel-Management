let CI_ROOM_ROWS = [];
let CI_GUEST_ROWS = [];
let EDITING_RENTAL_ID = null;

function switchCheckinTab(tabName) {
    const isInfo = tabName === 'info';
    $('ciPaneInfo').style.display = isInfo ? 'block' : 'none';
    $('ciPaneGuests').style.display = isInfo ? 'none' : 'block';

    $('ciTabBtnInfo').style.color = isInfo ? '#0284c7' : '#64748b';
    $('ciTabBtnInfo').style.borderBottomColor = isInfo ? '#0284c7' : 'transparent';
    $('ciTabBtnGuests').style.color = !isInfo ? '#0284c7' : '#64748b';
    $('ciTabBtnGuests').style.borderBottomColor = !isInfo ? '#0284c7' : 'transparent';

    if (!isInfo) renderCheckinGuestsTable();
}

function getAvailableCheckinRooms() {
    if (EDITING_RENTAL_ID) {
        return CI_ROOM_ROWS.map(mp => ROOMS_MAP[mp]).filter(Boolean);
    }
    return ALL_ROOMS.filter(r => ['TRONG', 'DA_DAT'].includes(r.state_code));
}

function getRoomMaxCapacity(maPhong) {
    const r = ROOMS_MAP[maPhong];
    return Number(r?.soNguoiToiDa || RULES_CFG.soKhachToiDa || 4);
}

function updateCheckinModalTitle() {
    if (!$('ciTitle')) return;
    const names = CI_ROOM_ROWS.map(mp => {
        const r = ROOMS_MAP[mp];
        return r ? `${r.tenPhong} (${r.tenLoaiPhong} - Tối đa ${getRoomMaxCapacity(mp)} khách)` : mp;
    }).filter(Boolean).join(', ');

    if (EDITING_RENTAL_ID) {
        $('ciTitle').innerText = `Sửa phiếu thuê ${EDITING_RENTAL_ID} — ${names}`;
    } else {
        $('ciTitle').innerText = names ? `Lập phiếu thuê — ${names}` : 'Lập phiếu thuê / Nhận phòng';
    }
}

function onChangeCheckinRoom(idx, newMaPhong) {
    const oldMaPhong = CI_ROOM_ROWS[idx];
    CI_ROOM_ROWS[idx] = newMaPhong;
    CI_GUEST_ROWS.forEach(g => {
        if (g.maPhong === oldMaPhong) g.maPhong = newMaPhong;
    });
    renderCheckinRoomsTable();
    if ($('ciPaneGuests').style.display === 'block') renderCheckinGuestsTable();
}

function calcRoomNightPriceWithRules(basePrice, guestCount, hasForeign) {
    let price = Number(basePrice || 0);
    const stdGuests = Number(RULES_CFG.soKhachChuan || 2);
    const surchargePct = Number(RULES_CFG.tyLePhuThu || 25);
    const foreignCoeff = Number(RULES_CFG.heSoNuocNgoai || 1.5);

    if (guestCount > stdGuests) {
        price *= (1 + surchargePct / 100);
    }
    if (hasForeign) {
        price *= foreignCoeff;
    }
    return Math.round(price);
}

function renderCheckinRoomsTable() {
    const availRooms = getAvailableCheckinRooms();
    $('ciRoomsBody').innerHTML = CI_ROOM_ROWS.map((maPhong, idx) => {
        const rObj = ROOMS_MAP[maPhong] || availRooms[0];
        const activeMaPhong = rObj?.maPhong || maPhong;
        const maxCap = getRoomMaxCapacity(activeMaPhong);
        const roomGuests = CI_GUEST_ROWS.filter(g => g.maPhong === activeMaPhong);
        const curCnt = roomGuests.length || 1;
        const hasForeign = roomGuests.some(g => g.loaiKhach === 'NUOC_NGOAI');

        const basePrice = rObj ? Number(rObj.donGia || 0) : 0;
        const effectivePrice = calcRoomNightPriceWithRules(basePrice, curCnt, hasForeign);

        const optionsHtml = availRooms.map(r =>
            `<option value="${escHtml(r.maPhong)}" ${r.maPhong === activeMaPhong ? 'selected' : ''}>${escHtml(r.tenPhong)} (${escHtml(r.state_label)})</option>`
        ).join('');

        const badges = [];
        if (curCnt > Number(RULES_CFG.soKhachChuan || 2)) {
            badges.push(`<span style="background:#fee2e2; color:#b91c1c; padding:1px 6px; border-radius:4px; font-size:11px; font-weight:700; margin-left:4px;">+${RULES_CFG.tyLePhuThu}% phụ thu khách 3</span>`);
        }
        if (hasForeign) {
            badges.push(`<span style="background:#fef3c7; color:#b45309; padding:1px 6px; border-radius:4px; font-size:11px; font-weight:700; margin-left:4px;">x${RULES_CFG.heSoNuocNgoai} khách NN</span>`);
        }

        const priceHtml = effectivePrice !== basePrice
            ? `<div style="text-decoration:line-through; color:#94a3b8; font-size:11.5px;">${basePrice.toLocaleString()}đ</div>
               <div style="color:#dc2626; font-weight:700;">${effectivePrice.toLocaleString()}đ</div>`
            : `${basePrice.toLocaleString()}đ`;

        return `
            <tr>
                <td>
                    <select onchange="onChangeCheckinRoom(${idx}, this.value)" style="width:100%;" ${EDITING_RENTAL_ID ? 'disabled' : ''}>
                        ${optionsHtml}
                    </select>
                </td>
                <td>
                    ${escHtml(rObj ? rObj.tenLoaiPhong : '-')}
                    <span style="color:#0284c7; font-size:12px; font-weight:600;">(Khách: ${curCnt}/${maxCap} tối đa)</span>
                    ${badges.join('')}
                </td>
                <td style="text-align:right; font-weight:600;">${priceHtml}</td>
            </tr>`;
    }).join('');

    updateCheckinModalTitle();
}

function syncRepToGuestList() {
    if (!CI_GUEST_ROWS.length) {
        CI_GUEST_ROWS.push({ isRep: true, maKhachHang: '', maPhong: CI_ROOM_ROWS[0] || '', hoTen: '', cmnd: '', sdt: '', diaChi: '', loaiKhach: 'NOI_DIA' });
    }
    const rep = CI_GUEST_ROWS[0];
    rep.maPhong = rep.maPhong || CI_ROOM_ROWS[0] || '';
    rep.hoTen = val('ciHoTen');
    rep.cmnd = val('ciCmnd');
    rep.sdt = val('ciSdt');
    rep.diaChi = val('ciDiaChi');
    rep.loaiKhach = val('ciLoaiKhach', 'NOI_DIA');
    $('ciGuestCountBadge').innerText = CI_GUEST_ROWS.length;
    renderCheckinRoomsTable();
}

function renderCheckinGuestsTable() {
    syncRepToGuestList();
    const roomOpts = (selectedMaPhong) => CI_ROOM_ROWS.map(mp => {
        const r = ROOMS_MAP[mp];
        const maxCap = getRoomMaxCapacity(mp);
        const curCnt = CI_GUEST_ROWS.filter(g => g.maPhong === mp).length;
        return `<option value="${escHtml(mp)}" ${mp === selectedMaPhong ? 'selected' : ''}>${escHtml(r ? r.tenPhong : mp)} (${curCnt}/${maxCap} người)</option>`;
    }).join('');

    $('ciGuestsBody').innerHTML = CI_GUEST_ROWS.map((g, idx) => `
        <tr>
            <td>
                <select onchange="onChangeGuestRoom(${idx}, this.value)" style="width:100%;">
                    ${roomOpts(g.maPhong)}
                </select>
            </td>
            <td>
                <input type="text" value="${escHtml(g.hoTen)}" placeholder="Họ tên khách"
                    ${g.isRep ? 'readonly style="background:#f1f5f9; width:100%;"' : `style="width:100%;" oninput="CI_GUEST_ROWS[${idx}].hoTen = this.value"`}>
            </td>
            <td>
                <input type="text" value="${escHtml(g.cmnd)}" placeholder="Số CCCD/HC"
                    ${g.isRep ? 'readonly style="background:#f1f5f9; width:100%;"' : `style="width:100%;" oninput="CI_GUEST_ROWS[${idx}].cmnd = this.value"`}>
            </td>
            <td>
                <input type="text" value="${escHtml(g.sdt)}" placeholder="SĐT (nếu có)"
                    ${g.isRep ? 'readonly style="background:#f1f5f9; width:100%;"' : `style="width:100%;" oninput="CI_GUEST_ROWS[${idx}].sdt = this.value.replace(/[^0-9+]/g, '')"`}>
            </td>
            <td>
                <input type="text" value="${escHtml(g.diaChi || '')}" placeholder="Địa chỉ / Tỉnh thành"
                    ${g.isRep ? 'readonly style="background:#f1f5f9; width:100%;"' : `style="width:100%;" oninput="CI_GUEST_ROWS[${idx}].diaChi = this.value"`}>
            </td>
            <td>
                <select style="width:100%;" ${g.isRep ? 'disabled' : `onchange="CI_GUEST_ROWS[${idx}].loaiKhach = this.value; renderCheckinRoomsTable();"`}>
                    <option value="NOI_DIA" ${g.loaiKhach === 'NOI_DIA' ? 'selected' : ''}>Việt Nam</option>
                    <option value="NUOC_NGOAI" ${g.loaiKhach === 'NUOC_NGOAI' ? 'selected' : ''}>Nước ngoài (x${RULES_CFG.heSoNuocNgoai})</option>
                </select>
            </td>
            <td style="text-align:center;">
                ${g.isRep
                    ? '<span title="Người đại diện" style="color:#0284c7; font-size:11px; font-weight:700;">ĐD</span>'
                    : `<button type="button" class="btn-del-red" onclick="removeCheckinGuestRow(${idx})"><i class="fa-solid fa-xmark"></i></button>`}
            </td>
        </tr>
    `).join('');
}

function onChangeGuestRoom(idx, targetMaPhong) {
    const maxCap = getRoomMaxCapacity(targetMaPhong);
    const curCnt = CI_GUEST_ROWS.filter((g, i) => i !== idx && g.maPhong === targetMaPhong).length;
    if (curCnt + 1 > maxCap) {
        alert(`Phòng này chỉ cho phép tối đa ${maxCap} người!`);
        return renderCheckinGuestsTable();
    }
    CI_GUEST_ROWS[idx].maPhong = targetMaPhong;
    renderCheckinGuestsTable();
}

function addCheckinGuestRow() {
    const targetRoom = CI_ROOM_ROWS.find(mp => {
        const curCnt = CI_GUEST_ROWS.filter(g => g.maPhong === mp).length;
        return curCnt < getRoomMaxCapacity(mp);
    });
    if (!targetRoom) {
        return alert('Phòng đã chọn đạt số người tối đa!');
    }
    CI_GUEST_ROWS.push({
        isRep: false,
        maKhachHang: '',
        maPhong: targetRoom,
        hoTen: '',
        cmnd: '',
        sdt: '',
        diaChi: '',
        loaiKhach: 'NOI_DIA'
    });
    renderCheckinGuestsTable();
}

function removeCheckinGuestRow(idx) {
    CI_GUEST_ROWS.splice(idx, 1);
    renderCheckinGuestsTable();
}

function initCheckinModalData(roomList, bookingObj = null) {
    EDITING_RENTAL_ID = null;
    if ($('ciBookingSelect')) $('ciBookingSelect').disabled = false;
    if ($('ciNgayNhan')) $('ciNgayNhan').disabled = false;

    switchCheckinTab('info');
    CI_ROOM_ROWS = roomList.length ? [...roomList] : [getAvailableCheckinRooms()[0]?.maPhong].filter(Boolean);
    CI_GUEST_ROWS = [];

    $('ciBookingSelect').innerHTML =
        '<option value="">-- Khách vãng lai (Nhận phòng trực tiếp) --</option>' +
        ALL_BOOKINGS.filter(b => b.trangThai === 1).map(b =>
            `<option value="${escHtml(b.maPhieuDat)}">${escHtml(b.maPhieuDat)} — ${escHtml(b.khachHang)} (${escHtml(b.phongText)})</option>`
        ).join('');

    setVal('ciMaPhieuDat', bookingObj ? bookingObj.maPhieuDat : '');
    setVal('ciBookingSelect', bookingObj ? bookingObj.maPhieuDat : '');
    setVal('ciHoTen', bookingObj ? bookingObj.khachHang : '');
    setVal('ciSdt', bookingObj ? (bookingObj.soDienThoai || '') : '');
    setVal('ciCmnd', bookingObj ? (bookingObj.cmnd || '') : '');
    setVal('ciDiaChi', bookingObj ? (bookingObj.diaChi || '') : '');
    setVal('ciLoaiKhach', (bookingObj?.loaiKhach === 'NUOC_NGOAI' || bookingObj?.maLoaiKhach === 'LK02') ? 'NUOC_NGOAI' : 'NOI_DIA');
    setVal('ciNgayNhan', TODAY_ISO);
    setVal('ciNgayTra', bookingObj?.ngayTraISO || TOMORROW_ISO);
    setVal('ciGhiChu', bookingObj ? (bookingObj.ghiChu || '') : '');

    const banner = $('ciBookingBanner');
    banner.innerText = bookingObj ? `Nhận phòng theo phiếu đặt ${bookingObj.maPhieuDat} (${bookingObj.ngayDen} → ${bookingObj.ngayDi})` : '';
    banner.style.display = bookingObj ? 'block' : 'none';

    renderCheckinRoomsTable();
    syncRepToGuestList();
    $('modalCheckin').style.display = 'flex';
}

function openEditActiveRentalModal(maPhieuThue, defaultTab = 'info') {
    const invoices = typeof ALL_INVOICES !== 'undefined'
        ? ALL_INVOICES
        : JSON.parse(document.body.dataset.invoices || '[]');
    const inv = invoices.find(x => x.maPhieuThue === maPhieuThue);
    if (!inv) return alert('Không tìm thấy dữ liệu phiếu thuê để sửa!');

    closeModals();
    EDITING_RENTAL_ID = inv.maPhieuThue;

    const rooms = (inv.rooms && inv.rooms.length)
        ? inv.rooms
        : [{ maPhong: inv.firstMaPhong, tenPhong: inv.phongText }];
    CI_ROOM_ROWS = rooms.map(r => r.maPhong).filter(Boolean);

    const existingGuests = (inv.guests && inv.guests.length)
        ? inv.guests
        : [{
            maKhachHang: '',
            maPhong: CI_ROOM_ROWS[0] || '',
            hoTen: inv.khachHang || '',
            loaiKhachCode: inv.hasForeign ? 'NUOC_NGOAI' : 'NOI_DIA',
            cmnd: inv.cmnd || '',
            diaChi: inv.diaChi || '',
            sdt: inv.soDienThoai || ''
        }];

    CI_GUEST_ROWS = existingGuests.map((g, idx) => ({
        isRep: idx === 0,
        maKhachHang: g.maKhachHang || '',
        maPhong: CI_ROOM_ROWS.includes(g.maPhong) ? g.maPhong : (CI_ROOM_ROWS[0] || ''),
        hoTen: g.hoTen || '',
        cmnd: g.cmnd || '',
        sdt: g.sdt || '',
        diaChi: g.diaChi || '',
        loaiKhach: g.loaiKhachCode || (g.loaiKhach === 'Nước ngoài' ? 'NUOC_NGOAI' : 'NOI_DIA')
    }));

    const rep = CI_GUEST_ROWS[0];
    if ($('ciBookingSelect')) {
        $('ciBookingSelect').innerHTML = `<option value="">-- Phiếu thuê ${escHtml(inv.maPhieuThue)} (${escHtml(inv.trangThaiLabel)}) --</option>`;
        $('ciBookingSelect').disabled = true;
    }

    setVal('ciMaPhieuDat', inv.maPhieuDat || '');
    setVal('ciHoTen', rep.hoTen);
    setVal('ciSdt', rep.sdt);
    setVal('ciCmnd', rep.cmnd);
    setVal('ciDiaChi', rep.diaChi);
    setVal('ciLoaiKhach', rep.loaiKhach);

    if ($('ciNgayNhan')) {
        $('ciNgayNhan').value = inv.ngayDenISO || TODAY_ISO;
        $('ciNgayNhan').disabled = true;
    }
    if ($('ciNgayTra')) {
        $('ciNgayTra').value = inv.ngayDiISO || '';
    }
    setVal('ciGhiChu', inv.ghiChu || '');

    const banner = $('ciBookingBanner');
    if (banner) {
        banner.style.display = 'block';
        banner.innerHTML = `Sửa phiếu thuê <strong>${escHtml(inv.maPhieuThue)}</strong> (${escHtml(inv.ngayDen)} &rarr; ${escHtml(inv.ngayDi)}) — Chỉnh sửa thông tin lưu trú hoặc danh sách khách trong phòng.`;
    }

    renderCheckinRoomsTable();
    syncRepToGuestList();
    switchCheckinTab(defaultTab);
    $('modalCheckin').style.display = 'flex';
}

function onSelectCheckinBooking(pdId) {
    if (EDITING_RENTAL_ID) return;
    const b = ALL_BOOKINGS.find(x => x.maPhieuDat === pdId);
    if (!b) return initCheckinModalData(CI_ROOM_ROWS, null);
    const bookedRooms = (b.lines || []).map(ln => ln.maPhong).filter(Boolean);
    initCheckinModalData(bookedRooms.length ? bookedRooms : CI_ROOM_ROWS, b);
}

async function submitCheckinForm(shouldPrint) {
    const hoTen = val('ciHoTen').trim();
    const sdt = val('ciSdt').trim();
    const cmnd = val('ciCmnd').trim();

    if (!hoTen) { switchCheckinTab('info'); alert('Vui lòng nhập họ tên người đại diện!'); return $('ciHoTen').focus(); }
    const check = validateGuestContact(sdt, '', true, false);
    if (!check.ok) { switchCheckinTab('info'); alert(check.message); return $('ciSdt').focus(); }
    if (!cmnd) { switchCheckinTab('info'); alert('Vui lòng nhập CCCD/Hộ chiếu người đại diện!'); return $('ciCmnd').focus(); }
    if (!CI_ROOM_ROWS.length) return alert('Vui lòng chọn ít nhất 1 phòng!');

    syncRepToGuestList();
    const validGuests = CI_GUEST_ROWS.filter(g => (g.hoTen || '').trim());

    if (EDITING_RENTAL_ID) {
        const rentalId = EDITING_RENTAL_ID;
        try {
            const res = await fetch(`/staff/rentals/${rentalId}/update`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ngayTra: val('ciNgayTra'),
                    ghiChu: val('ciGhiChu'),
                    guests: validGuests
                })
            });
            if (!res.ok) {
                const errText = await res.text();
                return alert(`Lỗi server (${res.status}):\n${errText.slice(0, 250)}`);
            }
            const data = await res.json();
            if (!data.ok) return alert(data.message);

            EDITING_RENTAL_ID = null;
            if ($('ciBookingSelect')) $('ciBookingSelect').disabled = false;
            if ($('ciNgayNhan')) $('ciNgayNhan').disabled = false;
            localStorage.setItem('staffActiveTab', 'tab-rentals');

            if (shouldPrint) {
                const invoices = typeof ALL_INVOICES !== 'undefined'
                    ? ALL_INVOICES
                    : JSON.parse(document.body.dataset.invoices || '[]');
                const inv = invoices.find(x => x.maPhieuThue === rentalId) || {};
                const ngayDiStr = val('ciNgayTra')
                    ? val('ciNgayTra').split('-').reverse().join('/')
                    : (inv.ngayDi || '');
                openRentalPrintPreview({
                    maPhieuThue: rentalId,
                    roomsText: inv.phongText || CI_ROOM_ROWS.map(mp => ROOMS_MAP[mp]?.tenPhong || mp).join(', '),
                    ngayNhan: inv.ngayDen || val('ciNgayNhan').split('-').reverse().join('/'),
                    ngayTra: ngayDiStr,
                    guests: validGuests.map(g => ({
                        tenPhong: ROOMS_MAP[g.maPhong]?.tenPhong || g.maPhong,
                        hoTen: g.hoTen,
                        loaiKhach: g.loaiKhach === 'NUOC_NGOAI' ? 'Khách nước ngoài' : 'Khách nội địa',
                        cmnd: g.cmnd || '',
                        diaChi: g.diaChi || ''
                    }))
                }, true);
            } else {
                window.location.reload();
            }
        } catch (err) {
            alert('Lỗi khi lưu phiếu thuê: ' + err.message);
        }
        return;
    }

    const payload = {
        maPhieuDat: val('ciMaPhieuDat'),
        ngayNhan: val('ciNgayNhan'),
        ngayTra: val('ciNgayTra'),
        ghiChu: val('ciGhiChu'),
        representative: {
            hoTen,
            sdt: check.phone,
            cmnd,
            diaChi: val('ciDiaChi').trim(),
            loaiKhach: val('ciLoaiKhach', 'NOI_DIA')
        },
        rooms: CI_ROOM_ROWS,
        guests: validGuests
    };

    try {
        const res = await fetch('/staff/rentals/checkin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!data.ok) return alert(data.message);

        if (shouldPrint) {
            openRentalPrintPreview(data.rental, true);
        } else {
            window.location.reload();
        }
    } catch (err) {
        alert('Lỗi lập phiếu thuê: ' + err.message);
    }
}