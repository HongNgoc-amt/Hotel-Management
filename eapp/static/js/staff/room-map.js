const hoverCard = $('hoverCard');
const ctxMenu = $('roomContextMenu');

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
// CÁC THAO TÁC NGHIỆP VỤ TRÊN PHÒNG
// =========================================================================
function actCheckin(r) {
    initCheckinModalData([r.maPhong], r.assigned_booking || null);
}

function actUpdateRentalGuests(r) {
    if (!r.ma_phieu_thue) return alert('Phòng này chưa gắn mã phiếu thuê!');
    openEditActiveRentalModal(r.ma_phieu_thue, 'guests');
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