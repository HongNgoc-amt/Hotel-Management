const hoverCard = $('hoverCard');
const ctxMenu = $('roomContextMenu');

const RULES_CFG = Object.assign({
    tyLePhuThu: 25,
    heSoNuocNgoai: 1.5,
    soKhachToiDa: 4,
    soKhachChuan: 2
}, window.HOTEL_RULES || {});

let RELOAD_ON_VIEW_CLOSE = false;

function escHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

function closeViewModal() {
    if (RELOAD_ON_VIEW_CLOSE) {
        RELOAD_ON_VIEW_CLOSE = false;
        window.location.reload();
        return;
    }
    closeModals();
}

function printHtmlSheet(areaId, titleText) {
    const el = document.getElementById(areaId);
    if (!el) return window.print();
    const w = window.open('', '_blank', 'width=850,height=650');
    if (!w) return window.print();
    w.document.write(`
        <!DOCTYPE html>
        <html lang="vi">
        <head>
            <meta charset="UTF-8">
            <title>${escHtml(titleText)}</title>
            <style>
                body { font-family: "Times New Roman", Times, serif; padding: 24px; color: #000; }
                table { width: 100%; border-collapse: collapse; font-size: 15px; }
                th, td { border: 1px solid #000; padding: 8px 10px; }
                @media print { body { padding: 0; } }
            </style>
        </head>
        <body>${el.innerHTML}</body>
        </html>
    `);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); w.close(); }, 200);
}

// Dựng bảng mẫu PHIẾU THUÊ PHÒNG chuẩn (dùng chung cho Nhận phòng mới, Cập nhật phiếu & Tab Hóa đơn)
function buildRentalFormTableHtml(data) {
    const guests = (data.guests && data.guests.length) ? data.guests : [];
    const multiRoom = (data.rooms && data.rooms.length > 1);
    const minRows = Math.max(3, guests.length);
    let rowsHtml = '';

    for (let i = 0; i < minRows; i++) {
        const g = guests[i] || {};
        const loaiText = g.hoTen
            ? (g.loaiKhach || ((g.loaiKhachCode === 'NUOC_NGOAI' || g.loaiKhach === 'NUOC_NGOAI') ? 'Khách nước ngoài' : 'Khách nội địa'))
            : '';
        const nameText = g.hoTen
            ? `${escHtml(g.hoTen)}${multiRoom && g.tenPhong ? ` <span style="font-size:12px; color:#334155;">(${escHtml(g.tenPhong)})</span>` : ''}`
            : '';
        rowsHtml += `
            <tr>
                <td style="border:1px solid #000; padding:8px; text-align:center;">${i + 1}</td>
                <td style="border:1px solid #000; padding:8px;">${nameText}</td>
                <td style="border:1px solid #000; padding:8px; text-align:center;">${escHtml(loaiText)}</td>
                <td style="border:1px solid #000; padding:8px; text-align:center;">${escHtml(g.cmnd || '')}</td>
                <td style="border:1px solid #000; padding:8px;">${escHtml(g.diaChi || '')}</td>
            </tr>
        `;
    }

    return `
        <table style="width:100%; border-collapse:collapse; font-size:15px; color:#000; font-family:'Times New Roman', Times, serif;">
            <tr>
                <td colspan="5" style="border:1px solid #000; padding:10px; text-align:center; font-size:17px; font-weight:bold; letter-spacing:0.3px;">
                    PHIẾU THUÊ PHÒNG
                </td>
            </tr>
            <tr>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px; width:46%;">
                    Các phòng thuê: <strong>${escHtml(data.phongText || data.roomsText || '')}</strong>
                </td>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px; width:54%;">
                    Ngày nhận phòng: <strong>${escHtml(data.ngayDen || data.ngayNhan || '')}</strong>
                </td>
            </tr>
            <tr>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px;">
                    Ngày trả phòng: <strong>${escHtml(data.ngayDi || data.ngayTra || '')}</strong>
                </td>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px;"></td>
            </tr>
            <tr>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:55px; font-weight:normal;">STT</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:26%; font-weight:normal;">Khách hàng</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:19%; font-weight:normal;">Loại khách</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:21%; font-weight:normal;">CMND</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; font-weight:normal;">Địa chỉ</th>
            </tr>
            ${rowsHtml}
        </table>
    `;
}

// Dựng bảng mẫu PHIẾU ĐẶT PHÒNG chuẩn để xem & xuất in từ danh sách đặt phòng
function buildBookingFormTableHtml(b) {
    const lines = (b.lines && b.lines.length) ? b.lines : [];
    const minRows = Math.max(3, lines.length);
    let rowsHtml = '';

    for (let i = 0; i < minRows; i++) {
        const ln = lines[i];
        let phongDesc = '';
        let slText = '';
        let donGiaText = '';
        let thanhTienText = '';

        if (ln) {
            const lpObj = (typeof LOAI_PHONGS_MAP !== 'undefined' && LOAI_PHONGS_MAP[ln.maLoaiPhong]) || null;
            const rmObj = ln.maPhong ? ROOMS_MAP[ln.maPhong] : null;
            phongDesc = rmObj
                ? `${rmObj.tenPhong} (${rmObj.tenLoaiPhong})`
                : (lpObj ? lpObj.tenLoai : (ln.maLoaiPhong || b.phongText || ''));
            if (ln.services && ln.services.length) {
                phongDesc += ` — DV: ${ln.services.join(', ')}`;
            }
            const qty = Number(ln.soLuong || 1);
            const dg = Number(ln.donGia || 0);
            slText = String(qty);
            donGiaText = dg ? dg.toLocaleString('vi-VN') + 'đ' : '';
            thanhTienText = dg ? (dg * qty).toLocaleString('vi-VN') + 'đ' : '';
        }

        rowsHtml += `
            <tr>
                <td style="border:1px solid #000; padding:8px; text-align:center;">${i + 1}</td>
                <td style="border:1px solid #000; padding:8px;">${escHtml(phongDesc)}</td>
                <td style="border:1px solid #000; padding:8px; text-align:center;">${escHtml(slText)}</td>
                <td style="border:1px solid #000; padding:8px; text-align:right;">${escHtml(donGiaText)}</td>
                <td style="border:1px solid #000; padding:8px; text-align:right;">${escHtml(thanhTienText)}</td>
            </tr>
        `;
    }

    const tongTienStr = Number(b.tongTien || 0).toLocaleString('vi-VN') + ' VNĐ';
    const datTruocStr = Number(b.datTruoc || 0).toLocaleString('vi-VN') + ' VNĐ';

    return `
        <table style="width:100%; border-collapse:collapse; font-size:15px; color:#000; font-family:'Times New Roman', Times, serif;">
            <tr>
                <td colspan="5" style="border:1px solid #000; padding:10px; text-align:center; font-size:17px; font-weight:bold; letter-spacing:0.3px;">
                    PHIẾU ĐẶT PHÒNG (${escHtml(b.maPhieuDat || '')})
                </td>
            </tr>
            <tr>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px;">
                    Khách hàng: <strong>${escHtml(b.khachHang || '')}</strong>
                </td>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px;">
                    Điện thoại: <strong>${escHtml(b.soDienThoai || '')}</strong>
                </td>
            </tr>
            <tr>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px;">
                    Ngày nhận phòng: <strong>${escHtml(b.ngayDen || '')}</strong>
                </td>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px;">
                    Ngày trả phòng: <strong>${escHtml(b.ngayDi || '')}</strong>
                </td>
            </tr>
            <tr>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px;">
                    Số khách: <strong>${escHtml(b.nguoiText || '2/0')}</strong> (Người lớn/Trẻ em)
                </td>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px;">
                    Trạng thái: <strong>${escHtml(b.trangThaiLabel || '')}</strong>
                </td>
            </tr>
            <tr>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:55px; font-weight:normal;">STT</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; font-weight:normal;">Phòng / Loại phòng &amp; Dịch vụ</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:65px; font-weight:normal;">SL</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:130px; font-weight:normal;">Đơn giá</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:140px; font-weight:normal;">Thành tiền</th>
            </tr>
            ${rowsHtml}
            <tr>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px;">
                    Đặt trước (Cọc): <strong>${datTruocStr}</strong>
                </td>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px; text-align:right;">
                    Tổng tiền dự kiến: <strong>${tongTienStr}</strong>
                </td>
            </tr>
            ${b.ghiChu ? `
            <tr>
                <td colspan="5" style="border:1px solid #000; padding:8px 10px;">
                    Ghi chú: ${escHtml(b.ghiChu)}
                </td>
            </tr>` : ''}
        </table>
    `;
}

function openBookingPrintPreview(maPhieuDat) {
    const bookings = typeof ALL_BOOKINGS !== 'undefined'
        ? ALL_BOOKINGS
        : JSON.parse(document.body.dataset.bookings || '[]');
    const b = bookings.find(x => x.maPhieuDat === maPhieuDat);
    if (!b) return alert('Không tìm thấy thông tin phiếu đặt phòng!');

    RELOAD_ON_VIEW_CLOSE = false;
    $('vwTitle').innerText = `PHIẾU ĐẶT PHÒNG — ${b.maPhieuDat}`;
    $('vwBody').innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; padding-bottom:10px; border-bottom:1px solid #e2e8f0; flex-wrap:wrap;">
            <span style="font-size:13px; color:#475569;">
                Mã phiếu: <strong>${escHtml(b.maPhieuDat)}</strong> | Ngày lập: <strong>${escHtml(b.ngayLap || '-')}</strong>
            </span>
            <button type="button" class="btn btn-primary" style="background:#0284c7;" onclick="printHtmlSheet('printableBookingForm', 'Phiếu đặt phòng ${escHtml(b.maPhieuDat)}')">
                <i class="fa-solid fa-print"></i> Xuất / In phiếu đặt phòng
            </button>
        </div>
        <div id="printableBookingForm" style="background:#fff; padding:14px; border-radius:6px; border:1px solid #e2e8f0;">
            ${buildBookingFormTableHtml(b)}
        </div>
    `;
    $('modalView').style.display = 'flex';
}

document.addEventListener('click', () => {
    if (ctxMenu) ctxMenu.style.display = 'none';
    if (typeof bkRowMenu !== 'undefined' && bkRowMenu) bkRowMenu.style.display = 'none';
});

['bkSdt', 'ciSdt'].forEach(id => {
    const el = $(id);
    if (el) {
        el.maxLength = 12;
        el.placeholder = 'VD: 0912345678';
        el.addEventListener('input', () => { el.value = el.value.replace(/[^0-9+]/g, ''); });
    }
});

function showHoverCard(e, el) {
    const r = JSON.parse(el.dataset.room);
    hoverCard.innerHTML = `
        <h4>Thông tin ${escHtml(r.tenPhong)}</h4>
        <div class="hover-row"><span>Loại phòng :</span><span>${escHtml(r.tenLoaiPhong)}</span></div>
        <div class="hover-row"><span>Đơn giá :</span><span>${Number(r.donGia || 0).toLocaleString()}</span></div>
        <div class="hover-row"><span>Trạng thái :</span><span>${escHtml(r.state_label)}</span></div>
        <div class="hover-row"><span>Khách :</span><span>${escHtml(r.guest_name || '-')}</span></div>
        <div class="hover-row"><span>Ngày đến :</span><span>${escHtml(r.ngay_den)}</span></div>
        <div class="hover-row"><span>Ngày đi :</span><span>${escHtml(r.ngay_di)}</span></div>
        <div class="hover-row"><span>Tiền phòng :</span><span>${r.tien_phong ? r.tien_phong.toLocaleString() : '-'}</span></div>
        <div class="hover-row"><span>Tiền dịch vụ :</span><span>${r.tien_dich_vu ? r.tien_dich_vu.toLocaleString() : '-'}</span></div>
        <div class="hover-row"><span>Ghi chú :</span><span>${escHtml(r.ghiChu || '-')}</span></div>
    `;
    hoverCard.style.display = 'block';
    moveHoverCard(e);
}

function moveHoverCard(e) {
    hoverCard.style.left = `${(e.clientX + 296 > window.innerWidth) ? e.clientX - 285 : e.clientX + 16}px`;
    hoverCard.style.top = `${(e.clientY + 252 > window.innerHeight) ? window.innerHeight - 250 : e.clientY + 12}px`;
}

function hideHoverCard() {
    hoverCard.style.display = 'none';
}

function openRoomMenu(e, cardEl, fromDotsBtn) {
    e.preventDefault();
    e.stopPropagation();
    hideHoverCard();

    const r = JSON.parse(cardEl.dataset.room);
    const items = [`<div class="ctx-header">Phòng ${escHtml(r.tenPhong)} (${escHtml(r.state_label)})</div>`];
    const addItem = (icon, label, fn) => items.push(
        `<div class="ctx-item" onclick="runRoomAction('${fn}', '${escHtml(r.maPhong)}')"><i class="${icon}"></i><span>${label}</span></div>`
    );
    const addDivider = () => items.push('<div class="ctx-divider"></div>');

    if (r.state_code === 'TRONG' || r.state_code === 'DA_DAT') {
        addItem('fa-solid fa-right-to-bracket', 'Nhận phòng', 'actCheckin');
        addItem('fa-regular fa-calendar-plus', 'Đặt phòng', 'actBookRoom');
        if (r.state_code === 'DA_DAT') addItem('fa-solid fa-link-slash', 'Hủy gán đặt phòng', 'actUnbookRoom');
        addDivider();
        addItem('fa-solid fa-screwdriver-wrench', 'Phòng sửa', 'actMaintenance');
        addItem('fa-solid fa-pen-to-square', 'Sửa thông tin phòng', 'actEditRoomInfo');
        if (IS_ADMIN) addItem('fa-solid fa-tags', 'Cấu hình giá phòng', 'actConfigPrice');
        addItem('fa-solid fa-broom', 'Phòng bẩn', 'actMarkDirty');
    } else if (r.state_code === 'CO_KHACH') {
        addItem('fa-solid fa-right-from-bracket', 'Trả phòng', 'actCheckout');
        addItem('fa-solid fa-user-plus', 'Sửa phiếu thuê / Thêm khách', 'actUpdateRentalGuests');
        addItem('fa-regular fa-calendar-plus', 'Đặt phòng', 'actBookRoom');
        addItem('fa-solid fa-arrows-left-right', 'Chuyển phòng & Đổi ngày ở', 'actEditStay');
        addDivider();
        addItem('fa-solid fa-concierge-bell', 'Dịch vụ', 'actService');
        addItem('fa-solid fa-bolt', 'Thêm nhanh dịch vụ', 'actService');
        addDivider();
        addItem('fa-solid fa-people-group', 'Gộp đoàn', 'actMergeGroup');
        if (r.is_group_member) addItem('fa-solid fa-user-minus', 'Tách đoàn', 'actSplitGroup');
        if (r.has_keycard) addItem('fa-solid fa-id-card', 'Tạo thẻ từ', 'actKeycard');
        addItem('fa-solid fa-file-lines', 'Xem & In phiếu thuê', 'actViewCheckin');
        addItem('fa-solid fa-broom', 'Phòng bẩn', 'actMarkDirty');
    } else if (r.state_code === 'PHONG_BAN') {
        addItem('fa-regular fa-calendar-plus', 'Đặt phòng', 'actBookRoom');
        addItem('fa-solid fa-sparkles', 'Phòng sạch', 'actMarkClean');
    } else if (r.state_code === 'DANG_SUA') {
        addItem('fa-regular fa-calendar-plus', 'Đặt phòng', 'actBookRoom');
        addItem('fa-solid fa-screwdriver-wrench', 'Phòng sửa', 'actMaintenance');
        addItem('fa-solid fa-pen-to-square', 'Sửa thông tin phòng', 'actEditRoomInfo');
        addItem('fa-solid fa-check', 'Hoàn tất sửa (Về trống)', 'actMarkClean');
    }

    ctxMenu.innerHTML = items.join('');
    ctxMenu.style.display = 'block';
    const rect = fromDotsBtn ? e.currentTarget.getBoundingClientRect() : null;
    positionMenu(ctxMenu, rect ? rect.left : e.clientX, rect ? rect.bottom + 4 : e.clientY, 235);
}

// =========================================================================
// LẬP PHIẾU THUÊ / NHẬN PHÒNG & SỬA PHIẾU THUÊ (DÙNG CHUNG MODAL 2 TAB)
// =========================================================================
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

// Mở chính modal 2 tab (modalCheckin) ở chế độ Sửa phiếu thuê / Thêm khách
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

function actCheckin(r) {
    initCheckinModalData([r.maPhong], r.assigned_booking || null);
}

function actUpdateRentalGuests(r) {
    if (!r.ma_phieu_thue) return alert('Phòng này chưa gắn mã phiếu thuê!');
    openEditActiveRentalModal(r.ma_phieu_thue, 'guests');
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

function openRentalPrintPreview(rental, reloadOnClose = false, readOnly = false) {
    if ($('modalNewBooking')) $('modalNewBooking').style.display = 'none';
    if ($('modalCheckin')) $('modalCheckin').style.display = 'none';
    RELOAD_ON_VIEW_CLOSE = Boolean(reloadOnClose);

    const maPt = rental.maPhieuThue || '';
    const guests = rental.guests || [];
    const isReadOnly = Boolean(readOnly || rental.trangThai === 'DA_TRA');
    const statusText = isReadOnly ? 'Đã trả phòng' : 'Đang ở';

    $('vwTitle').innerText = `PHIẾU THUÊ PHÒNG — ${maPt}`;

    $('vwBody').innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; padding-bottom:10px; border-bottom:1px solid #e2e8f0; flex-wrap:wrap;">
            <span style="font-size:13px; color:#475569;">
                Mã phiếu: <strong>${escHtml(maPt)}</strong> | Trạng thái: <strong>${statusText}</strong> | Tổng khách: <strong>${guests.length} người</strong>
            </span>
            <div style="display:flex; gap:8px; align-items:center;">
                ${!reloadOnClose ? `
                    <button type="button" class="btn btn-success" onclick="openEditActiveRentalModal('${escHtml(maPt)}', 'info')">
                        <i class="fa-solid fa-pen-to-square"></i> Sửa phiếu thuê
                    </button>
                ` : ''}
                <button type="button" class="btn btn-primary" style="background:#0284c7;" onclick="printHtmlSheet('printableRentalForm', 'Phiếu thuê phòng ${escHtml(maPt)}')">
                    <i class="fa-solid fa-print"></i> Xuất / In phiếu thuê
                </button>
            </div>
        </div>
        <div id="printableRentalForm" style="background:#fff; padding:14px; border-radius:6px; border:1px solid #e2e8f0;">
            ${buildRentalFormTableHtml(rental)}
        </div>
    `;
    $('modalView').style.display = 'flex';
}

function actBookRoom(r) { openBookingModal({ maLoaiPhong: r.maLoaiPhong, maPhong: r.maPhong, ngayDen: TODAY_ISO, ngayDi: TOMORROW_ISO }); }
function actUnbookRoom(r) { if (confirm(`Gỡ phiếu đặt phòng khỏi ${r.tenPhong}?`)) submitQuick(`/staff/room/${r.maPhong}/unbook`); }
function actConfigPrice() { window.location.href = '/admin/loaiphong/'; }
function actMarkDirty(r) { submitQuick(`/staff/room/${r.maPhong}/status`, { action: 'DIRTY' }); }
function actMarkClean(r) { submitQuick(`/staff/room/${r.maPhong}/status`, { action: 'CLEAN' }); }

function actMaintenance(r) {
    $('mtTitle').innerText = `Khai báo Phòng sửa — ${r.tenPhong}`;
    $('formMaint').action = `/staff/room/${r.maPhong}/status`;
    setVal('mtNote', r.ghiChu || '');
    $('modalMaint').style.display = 'flex';
}

function actEditRoomInfo(r) {
    $('riTitle').innerText = `Sửa thông tin phòng — ${r.tenPhong}`;
    $('formRoomInfo').action = `/staff/room/${r.maPhong}/info`;
    setVal('riTenPhong', r.tenPhong);
    setVal('riLoaiPhong', r.maLoaiPhong);
    setVal('riTinhTrang', r.tinhTrangRaw);
    setVal('riGhiChu', r.ghiChu);
    $('modalRoomInfo').style.display = 'flex';
}

function actCheckout(r) {
    $('coTitle').innerText = `Trả phòng ${r.tenPhong} — Phiếu ${r.ma_phieu_thue}`;
    $('formCheckout').action = `/staff/checkout/${r.ma_phieu_thue}`;

    const invoices = typeof ALL_INVOICES !== 'undefined'
        ? ALL_INVOICES
        : JSON.parse(document.body.dataset.invoices || '[]');
    const inv = invoices.find(x => x.maPhieuThue === r.ma_phieu_thue);

    const rentalRooms = (inv && inv.rooms && inv.rooms.length)
        ? inv.rooms.map(rm => ROOMS_MAP[rm.maPhong]).filter(Boolean)
        : [r];

    let soDem = Number(r.so_dem || (inv && inv.soDem) || 1);
    const startIso = r.ngay_den_iso || (inv && inv.ngayDenISO);
    if (startIso && typeof TODAY_ISO !== 'undefined') {
        const d1 = new Date(startIso + 'T00:00:00');
        const d2 = new Date(TODAY_ISO + 'T00:00:00');
        const diffDays = Math.round((d2 - d1) / 86400000);
        soDem = Math.max(1, diffDays);
    }

    const baseNightTotal = rentalRooms.reduce((sum, rm) => sum + Number(rm.donGia || 0), 0);
    const baseRoomTotal = baseNightTotal * soDem;
    const serviceTotal = inv ? Number(inv.tienDichVu || 0) : Number(r.tien_dich_vu || 0);
    const totalGuestsDefault = inv ? Number(inv.nguoiLon || r.so_khach || 1) : Number(r.so_khach || 1);
    const hasForeignDefault = inv ? Boolean(inv.hasForeign) : Boolean(r.has_foreign_guest);

    setVal('coSoKhach', totalGuestsDefault);
    if ($('coKhachNuocNgoai')) {
        $('coKhachNuocNgoai').checked = hasForeignDefault;
    }

    const renderCheckoutSummary = () => {
        const guestCnt = Math.max(1, parseInt(val('coSoKhach', '1'), 10) || 1);
        const hasForeign = Boolean($('coKhachNuocNgoai')?.checked);

        const stdGuests = Number(RULES_CFG.soKhachChuan || 2) * rentalRooms.length;
        const surchargePct = Number(RULES_CFG.tyLePhuThu || 25);
        const foreignCoeff = Number(RULES_CFG.heSoNuocNgoai || 1.5);

        let roomFee = baseRoomTotal;
        const appliedNotes = [];

        if (guestCnt > stdGuests) {
            roomFee *= (1 + surchargePct / 100);
            appliedNotes.push(`+${surchargePct}% phụ thu quá ${stdGuests} khách`);
        }
        if (hasForeign) {
            roomFee *= foreignCoeff;
            appliedNotes.push(`×${foreignCoeff} khách nước ngoài`);
        }

        roomFee = Math.round(roomFee);
        const grandTotal = roomFee + serviceTotal;

        const detailTag = appliedNotes.length
            ? `<span style="color:#dc2626; font-size:12px; font-weight:600; margin-left:6px;">(Gốc ${baseRoomTotal.toLocaleString()}đ | ${appliedNotes.join(', ')})</span>`
            : `<span style="color:#64748b; font-size:12px; margin-left:6px;">(${soDem} đêm × ${baseNightTotal.toLocaleString()}đ)</span>`;

        $('coSummary').innerHTML = `
            <div><strong>Khách hàng:</strong> ${escHtml(r.guest_name || 'Khách lẻ')}</div>
            <div><strong>Thời gian ở:</strong> ${escHtml(r.ngay_den)} &rarr; Hôm nay (${soDem} đêm)</div>
            <div><strong>Tiền phòng tạm tính:</strong> <strong style="color:#0d3b66;">${roomFee.toLocaleString()} VNĐ</strong> ${detailTag}</div>
            <div><strong>Tiền dịch vụ:</strong> ${serviceTotal.toLocaleString()} VNĐ</div>
            <div style="border-top:1px dashed #cbd5e1; margin-top:4px; padding-top:4px;">
                <strong>Tổng thanh toán dự kiến:</strong> <strong style="color:#dc2626; font-size:15px;">${grandTotal.toLocaleString()} VNĐ</strong>
            </div>
            <div style="font-size:12px; color:#0284c7; margin-top:2px;">
                <strong>Quy định áp dụng:</strong> Phụ thu +${surchargePct}% từ khách thứ ${Number(RULES_CFG.soKhachChuan || 2) + 1} | Hệ số khách nước ngoài x${foreignCoeff}
            </div>
        `;
    };

    if ($('coSoKhach')) $('coSoKhach').oninput = renderCheckoutSummary;
    if ($('coKhachNuocNgoai')) $('coKhachNuocNgoai').onchange = renderCheckoutSummary;

    renderCheckoutSummary();
    $('modalCheckout').style.display = 'flex';
}

let SERVICE_MODAL_CHANGED = false;

function renderServiceModalTable(r) {
    const services = r.services || [];
    const totalDv = services.reduce((sum, s) => sum + Number(s.thanhTien || 0), 0);

    const rows = services.map(s => `
        <tr>
            <td>${escHtml(s.tenDichVu)}</td>
            <td style="text-align:center;">${s.soLuong}</td>
            <td style="text-align:right;">${Number(s.thanhTien || 0).toLocaleString()}đ</td>
            <td style="text-align:center;">
                <button type="button" class="btn btn-danger" style="padding:3px 8px;"
                    onclick="deleteRoomServiceItem('${escHtml(r.maPhong)}', '${escHtml(s.maSuDungDV || '')}')">
                    Xóa
                </button>
            </td>
        </tr>`).join('') || '<tr><td colspan="4" style="text-align:center; color:#64748b;">Chưa phát sinh dịch vụ nào.</td></tr>';

    $('svList').innerHTML = `
        <table>
            <thead>
                <tr>
                    <th>Dịch vụ</th>
                    <th style="text-align:center; width:60px;">SL</th>
                    <th style="text-align:right; width:115px;">Thành tiền</th>
                    <th style="width:65px;"></th>
                </tr>
            </thead>
            <tbody>${rows}</tbody>
            <tfoot>
                <tr style="background:#f8fafc; font-weight:700;">
                    <td colspan="2" style="text-align:right;">Tổng tiền dịch vụ:</td>
                    <td style="text-align:right; color:#0d3b66;">${totalDv.toLocaleString()}đ</td>
                    <td></td>
                </tr>
            </tfoot>
        </table>
    `;
}

function actService(r) {
    SERVICE_MODAL_CHANGED = false;
    $('svTitle').innerText = `Dịch vụ phòng ${r.tenPhong}`;
    const form = $('formAddService');
    form.action = `/staff/room/${r.maPhong}/service/add`;

    form.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const sel = form.querySelector('select[name="maDichVu"]');
        const maDv = fd.get('maDichVu');
        const soLuong = Math.max(1, parseInt(fd.get('soLuong') || '1', 10));

        const res = await fetch(form.action, {
            method: 'POST',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
            body: fd
        });

        let data = null;
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
            data = await res.json();
            if (!data.ok) return alert(data.message || 'Không thể thêm dịch vụ!');
        } else if (!res.ok) {
            return alert('Lỗi khi thêm dịch vụ!');
        }

        if (data && Array.isArray(data.services)) {
            r.services = data.services;
        } else {
            const optText = sel?.options[sel.selectedIndex]?.text || maDv;
            const tenDv = optText.replace(/\s*\([\d,.\s]+đ\)\s*$/, '').trim();
            const priceMatch = optText.match(/\(([\d,.]+)đ\)/);
            const donGia = priceMatch ? Number(priceMatch[1].replace(/[,.]/g, '')) : 0;

            r.services = r.services || [];
            r.services.push({
                maSuDungDV: (data && data.maSuDungDV) || '',
                tenDichVu: tenDv,
                soLuong,
                donGia,
                thanhTien: donGia * soLuong
            });
        }

        r.tien_dich_vu = r.services.reduce((sum, s) => sum + Number(s.thanhTien || 0), 0);
        SERVICE_MODAL_CHANGED = true;
        form.querySelector('input[name="soLuong"]').value = 1;
        renderServiceModalTable(r);
    };

    const closeBtn = $('modalService')?.querySelector('.modal-actions button');
    if (closeBtn) {
        closeBtn.onclick = () => {
            if (SERVICE_MODAL_CHANGED) {
                const activeTab = document.querySelector('.tab-pane.active, .staff-tab-pane.active')?.id;
                if (activeTab) localStorage.setItem('staffActiveTab', activeTab);
                window.location.reload();
            } else {
                closeModals();
            }
        };
    }

    renderServiceModalTable(r);
    $('modalService').style.display = 'flex';
}

async function deleteRoomServiceItem(maPhong, maSuDungDV) {
    const r = ROOMS_MAP[maPhong];
    if (!r) return;
    if (!maSuDungDV) {
        const activeTab = document.querySelector('.tab-pane.active, .staff-tab-pane.active')?.id;
        if (activeTab) localStorage.setItem('staffActiveTab', activeTab);
        return window.location.reload();
    }

    const res = await fetch(`/staff/service/${maSuDungDV}/delete`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' }
    });
    if (!res.ok) return alert('Không thể xóa dịch vụ!');

    r.services = (r.services || []).filter(s => String(s.maSuDungDV) !== String(maSuDungDV));
    r.tien_dich_vu = r.services.reduce((sum, s) => sum + Number(s.thanhTien || 0), 0);
    SERVICE_MODAL_CHANGED = true;
    renderServiceModalTable(r);
}

function actEditStay(r) {
    $('stTitle').innerText = `Chuyển phòng & Đổi ngày ở — ${r.tenPhong}`;
    $('formStay').action = `/staff/room/${r.maPhong}/stay`;
    setVal('stHoTen', (r.guest_name || '').replace(/^Đoàn\s+/, ''));
    setVal('stNgayTra', r.ngay_di_iso);
    $('stTargetRoom').innerHTML =
        `<option value="${escHtml(r.maPhong)}">-- Giữ nguyên ${escHtml(r.tenPhong)} --</option>` +
        ALL_ROOMS.filter(x => x.state_code === 'TRONG')
            .map(x => `<option value="${escHtml(x.maPhong)}">${escHtml(x.tenPhong)} (${escHtml(x.tenLoaiPhong)} - ${Number(x.donGia || 0).toLocaleString()}đ)</option>`)
            .join('');
    $('modalStay').style.display = 'flex';
}

function actMergeGroup(r) {
    $('formMerge').action = `/staff/room/${r.maPhong}/group`;
    const sel = $('mgTargetRoom');
    sel.innerHTML = ALL_ROOMS.filter(x => x.state_code === 'CO_KHACH' && x.ma_phieu_thue !== r.ma_phieu_thue)
        .map(x => `<option value="${escHtml(x.maPhong)}">${escHtml(x.tenPhong)} — ${escHtml(x.guest_name || x.ma_phieu_thue)}</option>`)
        .join('');
    if (!sel.innerHTML) return alert('Không có phòng đang có khách khác để gộp đoàn!');
    $('modalMerge').style.display = 'flex';
}

function actSplitGroup(r) {
    if (confirm(`Tách phòng ${r.tenPhong} ra khỏi đoàn thành phiếu thuê độc lập?`)) {
        submitQuick(`/staff/room/${r.maPhong}/group`, { mode: 'SPLIT' });
    }
}

function actKeycard(r) {
    RELOAD_ON_VIEW_CLOSE = false;
    $('vwTitle').innerText = `Tạo thẻ từ — Phòng ${r.tenPhong}`;
    const code = 'KC-' + r.maPhong + '-' + Math.floor(100000 + Math.random() * 900000);
    $('vwBody').innerHTML = `
        <p><strong>Phòng:</strong> ${escHtml(r.tenPhong)} (${escHtml(r.tenLoaiPhong)})</p>
        <p><strong>Khách lưu trú:</strong> ${escHtml(r.guest_name)}</p>
        <p><strong>Hiệu lực đến:</strong> 12:00 ngày ${escHtml(r.ngay_di)}</p>
        <p style="background:#ecfdf5; padding:10px; border-radius:6px; color:#065f46; font-weight:700;">Mã thẻ từ đã cấp: ${escHtml(code)}</p>
    `;
    $('modalView').style.display = 'flex';
}

function actViewCheckin(r) {
    const invoices = typeof ALL_INVOICES !== 'undefined'
        ? ALL_INVOICES
        : JSON.parse(document.body.dataset.invoices || '[]');
    const inv = invoices.find(x => x.maPhieuThue === r.ma_phieu_thue);
    if (inv) {
        return openRentalPrintPreview(inv, false, false);
    }
    openRentalPrintPreview({
        maPhieuThue: r.ma_phieu_thue,
        phongText: r.tenPhong,
        ngayDen: r.ngay_den,
        ngayDi: r.ngay_di,
        guests: [{
            hoTen: (r.guest_name || '').replace(/^Đoàn\s+/, ''),
            loaiKhach: r.has_foreign_guest ? 'Khách nước ngoài' : 'Khách nội địa',
            cmnd: '',
            diaChi: ''
        }]
    }, false, false);
}

const ACTION_HANDLERS = {
    actCheckin, actUpdateRentalGuests, actBookRoom, actUnbookRoom, actMaintenance, actEditRoomInfo,
    actConfigPrice, actMarkDirty, actCheckout, actEditStay,
    actService, actMergeGroup, actSplitGroup, actKeycard,
    actViewCheckin, actMarkClean
};

function runRoomAction(fnName, maPhong) {
    const r = ROOMS_MAP[maPhong];
    if (r && ACTION_HANDLERS[fnName]) ACTION_HANDLERS[fnName](r);
}