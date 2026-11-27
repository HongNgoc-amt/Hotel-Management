const ALL_INVOICES = JSON.parse(document.body.dataset.invoices || '[]');
const invRowMenu = $('invoiceRowMenu');

// Đảm bảo ROOMS_MAP luôn chứa đầy đủ tất cả phòng (kể cả khi Sơ đồ phòng đang bật bộ lọc)
(function ensureFullRoomsMap() {
    if (typeof ROOMS_MAP === 'undefined') return;
    const allRooms = JSON.parse(document.body.dataset.allRooms || '[]');
    allRooms.forEach(rm => {
        if (rm && rm.maPhong && !ROOMS_MAP[rm.maPhong]) {
            ROOMS_MAP[rm.maPhong] = rm;
        }
    });

    ALL_INVOICES.forEach(inv => {
        if (inv.trangThai === 'DANG_O' && inv.firstMaPhong && !ROOMS_MAP[inv.firstMaPhong]) {
            ROOMS_MAP[inv.firstMaPhong] = {
                maPhong: inv.firstMaPhong,
                tenPhong: (inv.phongText || inv.firstMaPhong).split(',')[0].trim(),
                tenLoaiPhong: '',
                donGia: inv.soDem ? Math.round((inv.tienPhong || 0) / inv.soDem) : 0,
                state_code: 'CO_KHACH',
                state_label: 'Có khách',
                guest_name: inv.khachHang,
                guest_phone: inv.soDienThoai || '',
                ngay_den: inv.ngayDen,
                ngay_di: inv.ngayDi,
                ngay_den_iso: inv.ngayDenISO,
                ngay_di_iso: inv.ngayDiISO,
                tien_phong: inv.tienPhong || 0,
                tien_dich_vu: inv.tienDichVu || 0,
                dat_truoc: 0,
                ma_phieu_thue: inv.maPhieuThue,
                ma_phieu_dat: inv.maPhieuDat || '',
                so_khach: inv.nguoiLon || 1,
                has_foreign_guest: Boolean(inv.hasForeign),
                services: inv.services || []
            };
        }
    });
})();

function escInvHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

function printFormArea(areaId, titleText) {
    if (typeof printHtmlSheet === 'function') {
        return printHtmlSheet(areaId, titleText);
    }
    window.print();
}

document.addEventListener('click', () => {
    if (invRowMenu) invRowMenu.style.display = 'none';
});

function applyInvoiceQuickRange(mode) {
    if (mode === 'ALL') {
        setVal('fltInvFrom', '');
        setVal('fltInvTo', '');
    } else if (mode === 'TODAY') {
        setVal('fltInvFrom', TODAY_ISO);
        setVal('fltInvTo', TODAY_ISO);
    } else if (mode === 'MONTH') {
        setVal('fltInvFrom', TODAY_ISO.slice(0, 8) + '01');
        setVal('fltInvTo', TODAY_ISO);
    } else {
        setVal('fltInvFrom', addDaysISO(TODAY_ISO, -7));
        setVal('fltInvTo', TODAY_ISO);
    }
    filterInvoicesTable();
}

function filterInvoicesTable() {
    const tbody = $('invListBody');
    if (!tbody) return;

    const dateField = val('fltInvDateField', 'ngayLapISO');
    let fromVal = val('fltInvFrom');
    let toVal = val('fltInvTo');
    if (fromVal && toVal && fromVal > toVal) {
        [fromVal, toVal] = [toVal, fromVal];
    }

    const stFilter = val('fltInvStatus');
    const kw = val('fltInvKeyword').trim().toLowerCase();

    const filtered = ALL_INVOICES.filter(inv => {
        if (fromVal || toVal) {
            const dVal = inv[dateField] || '';
            if (!dVal) return false;
            if (fromVal && dVal < fromVal) return false;
            if (toVal && dVal > toVal) return false;
        }
        if (stFilter && inv.trangThai !== stFilter) return false;
        if (kw && !`${inv.soPhieu} ${inv.maPhieuThue} ${inv.khachHang} ${inv.phongText} ${inv.soDienThoai}`.toLowerCase().includes(kw)) {
            return false;
        }
        return true;
    });

    let sumAdults = 0, sumChildren = 0, sumTotal = 0;

    tbody.innerHTML = filtered.length
        ? filtered.map(inv => {
            sumAdults += inv.nguoiLon || 0;
            sumChildren += inv.treEm || 0;
            sumTotal += inv.tongTien || 0;

            const isPaid = inv.trangThai === 'DA_TRA';
            const badgeStyle = isPaid
                ? 'background:#22c55e; color:#fff; padding:3px 10px; border-radius:5px; font-weight:600; font-size:12px;'
                : 'background:#ef4444; color:#fff; padding:3px 10px; border-radius:5px; font-weight:600; font-size:12px;';

            const chkHtml = isPaid
                ? `<input type="checkbox" class="inv-row-chk" value="${escInvHtml(inv.maHoaDon)}" onchange="updateBulkDeleteInvoiceState()">`
                : '<input type="checkbox" disabled title="Chỉ hóa đơn đã trả mới tích chọn xóa được" style="opacity:0.35; cursor:not-allowed;">';

            const soPhieuCellHtml = isPaid
                ? `<div><a class="dp-link" onclick="viewPaidInvoiceDetail('${escInvHtml(inv.maHoaDon)}')">${escInvHtml(inv.maHoaDon)}</a></div>
                   <div style="font-size:11.5px; color:#64748b; margin-top:2px;">
                       PT: <a class="dp-link" style="font-size:11.5px;" onclick="viewActiveRentalDetail('${escInvHtml(inv.maPhieuThue)}', true)">${escInvHtml(inv.maPhieuThue)}</a>
                   </div>`
                : `<a class="dp-link" onclick="viewActiveRentalDetail('${escInvHtml(inv.maPhieuThue)}', false)">${escInvHtml(inv.maPhieuThue)}</a>`;

            return `
                <tr>
                    <td style="text-align:center;">${chkHtml}</td>
                    <td>${soPhieuCellHtml}</td>
                    <td>${escInvHtml(inv.ngayLap)}</td>
                    <td><strong>${escInvHtml(inv.khachHang)}</strong></td>
                    <td>${escInvHtml(inv.phongText)}</td>
                    <td style="text-align:center;">${escInvHtml(inv.nguoiText)}</td>
                    <td>${escInvHtml(inv.ngayDen)}</td>
                    <td>${escInvHtml(inv.ngayDi)}</td>
                    <td style="text-align:right; font-weight:600;">${(inv.tongTien || 0).toLocaleString()}</td>
                    <td style="text-align:center;"><span style="${badgeStyle}">${escInvHtml(inv.trangThaiLabel)}</span></td>
                    <td style="text-align:center;">
                        <button type="button" class="row-dots-btn" onclick="openInvoiceRowMenu(event, '${escInvHtml(inv.soPhieu)}')" title="Thao tác">
                            <i class="fa-solid fa-ellipsis-vertical"></i>
                        </button>
                    </td>
                </tr>`;
        }).join('')
        : '<tr><td colspan="11" style="text-align:center; color:#64748b; padding:20px;">Không có hóa đơn / phiếu thuê phù hợp điều kiện lọc.</td></tr>';

    if ($('sumInvGuests')) $('sumInvGuests').innerText = `${sumAdults}/${sumChildren}`;
    if ($('sumInvTotal')) $('sumInvTotal').innerText = sumTotal.toLocaleString();
    if ($('invRecordFooter')) {
        $('invRecordFooter').innerText = filtered.length
            ? `Bản ghi 1-${filtered.length} của ${filtered.length}`
            : 'Bản ghi 0-0 của 0';
    }
    updateBulkDeleteInvoiceState();
}

function toggleAllInvoiceCheckboxes(master) {
    document.querySelectorAll('.inv-row-chk').forEach(chk => { chk.checked = master.checked; });
    updateBulkDeleteInvoiceState();
}

function updateBulkDeleteInvoiceState() {
    const btn = $('btnBulkDeleteInv');
    if (!btn) return;
    const checkedCount = document.querySelectorAll('.inv-row-chk:checked').length;
    btn.className = checkedCount > 0 ? 'btn btn-danger' : 'btn btn-light';
}

async function bulkDeleteInvoices() {
    const ids = Array.from(document.querySelectorAll('.inv-row-chk:checked')).map(c => c.value);
    if (!ids.length) return alert('Vui lòng tích chọn ít nhất một hóa đơn đã trả để xóa!');
    if (!confirm(`Xác nhận xóa ${ids.length} hóa đơn đã chọn?`)) return;

    const res = await fetch('/staff/invoices/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids })
    });
    const data = await res.json();
    if (!data.ok) return alert(data.message);
    localStorage.setItem('staffActiveTab', 'tab-rentals');
    window.location.reload();
}

function openInvoiceRowMenu(e, soPhieu) {
    e.preventDefault();
    e.stopPropagation();
    const inv = ALL_INVOICES.find(x => x.soPhieu === soPhieu);
    if (!inv || !invRowMenu) return;

    const items = inv.trangThai === 'DANG_O'
        ? [
            `<div class="ctx-item" onclick="invActionRoom('actCheckout', '${escInvHtml(inv.firstMaPhong)}')"><i class="fa-solid fa-right-from-bracket"></i><span>Trả phòng</span></div>`,
            `<div class="ctx-item" onclick="openEditActiveRentalModal('${escInvHtml(inv.maPhieuThue)}', 'info')"><i class="fa-solid fa-pen-to-square"></i><span>Sửa phiếu thuê (${escInvHtml(inv.maPhieuThue)})</span></div>`,
            `<div class="ctx-item" onclick="invActionRoom('actService', '${escInvHtml(inv.firstMaPhong)}')"><i class="fa-solid fa-concierge-bell"></i><span>Dịch vụ</span></div>`,
            `<div class="ctx-item" onclick="viewActiveRentalDetail('${escInvHtml(inv.maPhieuThue)}', false)"><i class="fa-solid fa-file-lines"></i><span>Xem &amp; In phiếu thuê</span></div>`
        ]
        : [
            `<div class="ctx-item" onclick="viewPaidInvoiceDetail('${escInvHtml(inv.maHoaDon)}')"><i class="fa-solid fa-receipt"></i><span>Xem &amp; In hóa đơn (${escInvHtml(inv.maHoaDon)})</span></div>`,
            `<div class="ctx-item" onclick="viewActiveRentalDetail('${escInvHtml(inv.maPhieuThue)}', false)"><i class="fa-solid fa-file-lines"></i><span>Xem &amp; In phiếu thuê (${escInvHtml(inv.maPhieuThue)})</span></div>`,
            `<div class="ctx-item" onclick="openEditActiveRentalModal('${escInvHtml(inv.maPhieuThue)}', 'info')"><i class="fa-solid fa-pen-to-square"></i><span>Sửa phiếu thuê (${escInvHtml(inv.maPhieuThue)})</span></div>`,
            `<div class="ctx-item" onclick="openEditPaidInvoiceModal('${escInvHtml(inv.maHoaDon)}')"><i class="fa-solid fa-file-pen"></i><span>Sửa hóa đơn (${escInvHtml(inv.maHoaDon)})</span></div>`
        ];

    invRowMenu.innerHTML = items.join('');
    invRowMenu.style.display = 'block';
    const rect = e.currentTarget.getBoundingClientRect();
    positionMenu(invRowMenu, Math.max(10, rect.left - 185), rect.bottom + 4, 240);
}

function invActionRoom(fnName, maPhong) {
    if (!maPhong || !ROOMS_MAP[maPhong]) {
        return alert('Không tìm thấy thông tin phòng đang lưu trú của phiếu này!');
    }
    runRoomAction(fnName, maPhong);
}

// =====================================================================
// MẪU 2: PHIẾU THUÊ PHÒNG (HIỂN THỊ TẤT CẢ NGƯỜI Ở TRONG PHÒNG)
// =====================================================================
function viewActiveRentalDetail(maPhieuThue, isReadOnly = false) {
    const inv = ALL_INVOICES.find(x => x.maPhieuThue === maPhieuThue);
    if (!inv) return;

    const guestList = (inv.guests && inv.guests.length)
        ? inv.guests
        : [{
            hoTen: inv.khachHang || '',
            loaiKhach: inv.hasForeign ? 'Khách nước ngoài' : 'Khách nội địa',
            cmnd: inv.cmnd || '',
            diaChi: inv.diaChi || '',
            tenPhong: inv.phongText || ''
        }];

    openRentalPrintPreview({ ...inv, guests: guestList }, false, Boolean(isReadOnly || inv.trangThai === 'DA_TRA'));
}

// =====================================================================
// MẪU 1: HOÁ ĐƠN THANH TOÁN
// =====================================================================
function viewPaidInvoiceDetail(maHoaDon) {
    const inv = ALL_INVOICES.find(x => x.maHoaDon === maHoaDon);
    if (!inv) return;

    if (typeof RELOAD_ON_VIEW_CLOSE !== 'undefined') RELOAD_ON_VIEW_CLOSE = false;
    const tongThanhToan = (inv.tongTien || 0).toLocaleString('vi-VN') + ' VNĐ';

    $('vwTitle').innerText = `HOÁ ĐƠN THANH TOÁN — ${inv.maHoaDon}`;
    $('vwBody').innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; padding-bottom:10px; border-bottom:1px solid #e2e8f0; flex-wrap:wrap;">
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                <button type="button" class="btn btn-primary" style="background:#0284c7;" onclick="printFormArea('printableInvoiceForm', 'Hóa đơn thanh toán ${escInvHtml(inv.maHoaDon)}')">
                    <i class="fa-solid fa-print"></i> Xuất / In hóa đơn
                </button>
                <button type="button" class="btn btn-light" onclick="viewActiveRentalDetail('${escInvHtml(inv.maPhieuThue)}', true)">
                    <i class="fa-solid fa-file-lines"></i> Xem phiếu thuê (${escInvHtml(inv.maPhieuThue)})
                </button>
            </div>
            <div style="display:flex; gap:8px; align-items:center;">
                <button type="button" class="btn btn-success" onclick="reopenPaidInvoice('${escInvHtml(inv.maHoaDon)}')" title="Mở lại hóa đơn khi khách trả nhầm hoặc muốn ở tiếp">
                    <i class="fa-solid fa-rotate-left"></i> Ở lại
                </button>
            </div>
        </div>

        <div id="printableInvoiceForm" style="background:#fff; padding:12px; color:#000; font-family:'Times New Roman', Times, serif;">
            <table style="width:100%; border-collapse:collapse; font-size:15px; color:#000;">
                <tr>
                    <td colspan="2" style="border:1px solid #000; padding:9px; text-align:center; font-size:17px; font-weight:bold; letter-spacing:0.3px;">
                        HOÁ ĐƠN THANH TOÁN
                    </td>
                </tr>
                <tr>
                    <td style="border:1px solid #000; padding:8px 10px; width:50%;">
                        Họ tên: <strong>${escInvHtml(inv.khachHang || '')}</strong>
                    </td>
                    <td style="border:1px solid #000; padding:8px 10px; width:50%;">
                        Phòng thuê: <strong>${escInvHtml(inv.phongText || '')}</strong>
                    </td>
                </tr>
                <tr>
                    <td style="border:1px solid #000; padding:8px 10px;">
                        Ngày nhận phòng: <strong>${escInvHtml(inv.ngayDen || '')}</strong>
                    </td>
                    <td style="border:1px solid #000; padding:8px 10px;">
                        Ngày trả phòng: <strong>${escInvHtml(inv.ngayDi || '')}</strong>
                    </td>
                </tr>
                <tr>
                    <td colspan="2" style="border:1px solid #000; padding:8px 10px;">
                        Tổng tiền: <strong>${tongThanhToan}</strong>
                    </td>
                </tr>
            </table>
        </div>
    `;
    $('modalView').style.display = 'flex';
}

function openEditPaidInvoiceModal(maHoaDon) {
    const inv = ALL_INVOICES.find(x => x.maHoaDon === maHoaDon);
    if (!inv) return;

    if (typeof RELOAD_ON_VIEW_CLOSE !== 'undefined') RELOAD_ON_VIEW_CLOSE = false;
    $('vwTitle').innerText = `SỬA HÓA ĐƠN — ${inv.maHoaDon}`;
    $('vwBody').innerHTML = `
        <div style="display:flex; flex-direction:column; gap:10px; font-size:13.5px;">
            <div style="background:#f8fafc; padding:10px; border-radius:6px; border:1px solid #e2e8f0;">
                <div><strong>Khách hàng:</strong> ${escInvHtml(inv.khachHang)} — <strong>Phòng:</strong> ${escInvHtml(inv.phongText)}</div>
                <div style="margin-top:4px;"><strong>Tiền phòng:</strong> ${(inv.tienPhong || 0).toLocaleString()}đ | <strong>Tiền dịch vụ:</strong> ${(inv.tienDichVu || 0).toLocaleString()}đ</div>
            </div>
            <div>
                <label style="font-weight:600; display:block; margin-bottom:4px;">Phụ thu / Thu khác (VNĐ):</label>
                <input type="number" id="editInvPhuThu" value="${inv.tienPhuThu || 0}" min="0" style="width:100%; padding:7px 10px; border:1px solid #cbd5e1; border-radius:6px;">
            </div>
            <div>
                <label style="font-weight:600; display:block; margin-bottom:4px;">Ghi chú hóa đơn:</label>
                <input type="text" id="editInvGhiChu" value="${escInvHtml(inv.ghiChu || '')}" placeholder="Nhập ghi chú..." style="width:100%; padding:7px 10px; border:1px solid #cbd5e1; border-radius:6px;">
            </div>
            <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:8px;">
                <button type="button" class="btn btn-success" onclick="savePaidInvoiceEdit('${escInvHtml(inv.maHoaDon)}')"><i class="fa-regular fa-floppy-disk"></i> Lưu thay đổi</button>
                <button type="button" class="btn btn-light" onclick="closeModals()">Hủy</button>
            </div>
        </div>
    `;
    $('modalView').style.display = 'flex';
}

async function savePaidInvoiceEdit(maHoaDon) {
    const payload = {
        tienPhuThu: parseFloat(val('editInvPhuThu', '0') || 0),
        giamGia: 0,
        ghiChu: val('editInvGhiChu')
    };
    const res = await fetch(`/staff/invoices/${maHoaDon}/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.ok) return alert(data.message);
    localStorage.setItem('staffActiveTab', 'tab-rentals');
    window.location.reload();
}

async function reopenPaidInvoice(maHoaDon) {
    if (!confirm(`Xác nhận mở lại hóa đơn ${maHoaDon} để khách ở tiếp (trạng thái sẽ chuyển về Đang ở)?`)) return;
    const res = await fetch(`/staff/invoices/${maHoaDon}/reopen`, { method: 'POST' });
    const data = await res.json();
    if (!data.ok) return alert(data.message);
    localStorage.setItem('staffActiveTab', 'tab-rentals');
    window.location.reload();
}

applyInvoiceQuickRange('7D');
document.querySelector('[data-tab="tab-rentals"]')?.addEventListener('click', () => setTimeout(filterInvoicesTable, 0));