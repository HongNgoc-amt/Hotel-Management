const IS_ADMIN = document.body.dataset.isAdmin === 'true';
const FLOORS_DATA = JSON.parse(document.body.dataset.floors || '[]');
const UNASSIGNED_BOOKINGS = JSON.parse(document.body.dataset.unassignedBookings || '[]');
const ALL_BOOKINGS = JSON.parse(document.body.dataset.bookings || '[]');
const LOAI_PHONGS = JSON.parse(document.body.dataset.loaiPhongs || '[]');
const CUSTOMERS = JSON.parse(document.body.dataset.customers || '[]');
const TODAY_ISO = document.body.dataset.today;
const TOMORROW_ISO = document.body.dataset.tomorrow;

const ALL_ROOMS = FLOORS_DATA.flatMap(fl => fl.rooms || []);
const ROOMS_MAP = {};
ALL_ROOMS.forEach(r => { ROOMS_MAP[r.maPhong] = r; });

function switchTab(id, el) {
    ['tab-map', 'tab-timeline', 'tab-bookings', 'tab-rentals'].forEach(t => {
        const node = document.getElementById(t);
        if (node) node.style.display = (t === id ? 'block' : 'none');
    });
    document.querySelectorAll('.subnav-tab').forEach(x => x.classList.remove('active'));
    if (el) el.classList.add('active');
    localStorage.setItem('staffActiveTab', id);

    if (id === 'tab-timeline') renderTimelineBars();
    if (id === 'tab-bookings') filterBookingsTable();
}

// Khôi phục tab đang thao tác sau khi reload trang
document.addEventListener('DOMContentLoaded', () => {
    const savedTab = localStorage.getItem('staffActiveTab');
    if (savedTab && document.getElementById(savedTab)) {
        const tabBtn = document.querySelector(`.subnav-tab[data-tab="${savedTab}"]`);
        switchTab(savedTab, tabBtn);
    }
});

// =========================================================================
// TAB ĐẶT PHÒNG: BỘ LỌC, DÒNG TỔNG HỢP & MENU ⋮ TỪNG PHIẾU
// =========================================================================
function clearBookingDateFilter() {
    document.getElementById('fltBkFrom').value = '';
    document.getElementById('fltBkTo').value = '';
    filterBookingsTable();
}

function filterBookingsTable() {
    const dateField = document.getElementById('fltBkDateField').value;
    const fromVal = document.getElementById('fltBkFrom').value;
    const toVal = document.getElementById('fltBkTo').value;
    const statusVal = document.getElementById('fltBkStatus').value;
    const sourceVal = document.getElementById('fltBkSource').value;
    const kw = (document.getElementById('fltBkKeyword').value || '').trim().toLowerCase();

    const filtered = ALL_BOOKINGS.filter(b => {
        const dVal = b[dateField] || '';
        if (fromVal && dVal && dVal < fromVal) return false;
        if (toVal && dVal && dVal > toVal) return false;
        if (statusVal !== '' && String(b.trangThai) !== statusVal) return false;
        if (sourceVal && b.nguon !== sourceVal) return false;
        if (kw) {
            const hay = `${b.maPhieuDat} ${b.khachHang} ${b.soDienThoai} ${b.email} ${b.phongText}`.toLowerCase();
            if (!hay.includes(kw)) return false;
        }
        return true;
    });

    let sumAdults = 0, sumChildren = 0, sumTotal = 0, sumDeposit = 0;
    const tbody = document.getElementById('bkListBody');

    if (!filtered.length) {
        tbody.innerHTML = '<tr><td colspan="14" style="text-align:center; color:#64748b; padding:18px;">Không có phiếu đặt phòng phù hợp.</td></tr>';
    } else {
        tbody.innerHTML = filtered.map(b => {
            sumAdults += (b.nguoiLon || 0);
            sumChildren += (b.treEm || 0);
            sumTotal += (b.tongTien || 0);
            sumDeposit += (b.datTruoc || 0);

            const badgeClass = b.trangThai === 1 ? 'pending' : (b.trangThai === 2 ? 'checkedin' : 'cancelled');
            return `
                <tr>
                    <td style="text-align:center;">
                        <input type="checkbox" class="bk-row-chk" value="${b.maPhieuDat}" onchange="updateBulkDeleteState()">
                    </td>
                    <td><a class="dp-link" onclick="viewBookingDetail('${b.maPhieuDat}')">${b.maPhieuDat}</a></td>
                    <td>${b.ngayLap}</td>
                    <td><strong>${b.khachHang}</strong></td>
                    <td>${b.soDienThoai || ''}</td>
                    <td>${b.email || ''}</td>
                    <td>${b.phongText}</td>
                    <td style="text-align:center;">${b.nguoiText}</td>
                    <td>${b.ngayDen}</td>
                    <td>${b.ngayDi}</td>
                    <td style="text-align:right; font-weight:600;">${b.tongTien.toLocaleString()}</td>
                    <td style="text-align:right;">${b.datTruoc.toLocaleString()}</td>
                    <td style="text-align:center;"><span class="st-badge ${badgeClass}">${b.trangThaiLabel}</span></td>
                    <td style="text-align:center;">
                        <button type="button" class="row-dots-btn" onclick="openBookingRowMenu(event, '${b.maPhieuDat}')" title="Thao tác">
                            <i class="fa-solid fa-ellipsis-vertical"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    document.getElementById('sumBkPeople').innerText = `${sumAdults}/${sumChildren}`;
    document.getElementById('sumBkTotal').innerText = sumTotal.toLocaleString();
    document.getElementById('sumBkDeposit').innerText = sumDeposit.toLocaleString();
    document.getElementById('bkRecordFooter').innerText = filtered.length
        ? `Bản ghi 1-${filtered.length} của ${filtered.length}`
        : 'Bản ghi 0-0 của 0';
    updateBulkDeleteState();
}

function toggleAllBookingCheckboxes(master) {
    document.querySelectorAll('.bk-row-chk').forEach(chk => { chk.checked = master.checked; });
    updateBulkDeleteState();
}

function updateBulkDeleteState() {
    const checkedCount = document.querySelectorAll('.bk-row-chk:checked').length;
    const btn = document.getElementById('btnBulkDeleteBk');
    if (btn) {
        btn.className = checkedCount > 0 ? 'btn btn-danger' : 'btn btn-light';
    }
}

async function bulkDeleteBookings() {
    const ids = Array.from(document.querySelectorAll('.bk-row-chk:checked')).map(c => c.value);
    if (!ids.length) {
        alert('Vui lòng tích chọn ít nhất một phiếu đặt phòng để xóa!');
        return;
    }
    if (!confirm(`Bạn có chắc muốn xóa ${ids.length} phiếu đặt phòng đã chọn?`)) return;

    const res = await fetch('/staff/bookings/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids })
    });
    const data = await res.json();
    if (!data.ok) {
        alert(data.message);
        return;
    }
    window.location.reload();
}

// Menu ⋮ của từng dòng đặt phòng (Nhận phòng, Sửa đặt phòng, Hủy đặt phòng, Xem chi tiết)
const bkRowMenu = document.getElementById('bookingRowMenu');
document.addEventListener('click', () => {
    ctxMenu.style.display = 'none';
    if (bkRowMenu) bkRowMenu.style.display = 'none';
});

function openBookingRowMenu(e, maPhieuDat) {
    e.preventDefault();
    e.stopPropagation();
    const b = ALL_BOOKINGS.find(x => x.maPhieuDat === maPhieuDat);
    if (!b) return;

    let html = '';
    if (b.trangThai === 1) {
        html += `<div class="ctx-item" onclick="checkinFromBooking('${b.maPhieuDat}')"><i class="fa-solid fa-right-to-bracket"></i><span>Nhận phòng</span></div>`;
        html += `<div class="ctx-item" onclick="editBooking('${b.maPhieuDat}')"><i class="fa-solid fa-pen"></i><span>Sửa đặt phòng</span></div>`;
        html += `<div class="ctx-item" onclick="cancelBooking('${b.maPhieuDat}')"><i class="fa-solid fa-xmark"></i><span>Hủy đặt phòng</span></div>`;
    }
    html += `<div class="ctx-item" onclick="viewBookingDetail('${b.maPhieuDat}')"><i class="fa-regular fa-eye"></i><span>Xem chi tiết</span></div>`;

    bkRowMenu.innerHTML = html;
    bkRowMenu.style.display = 'block';

    const rect = e.currentTarget.getBoundingClientRect();
    let posX = rect.left - 140;
    let posY = rect.bottom + 4;
    if (posX < 10) posX = 10;
    if (posY + bkRowMenu.offsetHeight > window.innerHeight) posY = rect.top - bkRowMenu.offsetHeight - 4;
    bkRowMenu.style.left = posX + 'px';
    bkRowMenu.style.top = posY + 'px';
}

function checkinFromBooking(maPhieuDat) {
    const b = ALL_BOOKINGS.find(x => x.maPhieuDat === maPhieuDat);
    if (!b) return;

    const roomSel = document.getElementById('ciRoomSelect');
    if (b.firstMaPhong && Array.from(roomSel.options).some(o => o.value === b.firstMaPhong)) {
        roomSel.value = b.firstMaPhong;
    }
    const chosenRoomId = roomSel.value;
    if (!chosenRoomId) {
        alert('Hiện không còn phòng trống để nhận phòng!');
        return;
    }

    document.getElementById('ciTitle').innerText = `Nhận phòng theo phiếu ${b.maPhieuDat}`;
    document.getElementById('formCheckin').action = `/staff/room/${chosenRoomId}/checkin`;
    document.getElementById('ciMaPhieuDat').value = b.maPhieuDat;
    document.getElementById('ciHoTen').value = b.khachHang;
    document.getElementById('ciSdt').value = b.soDienThoai;
    if (b.ngayTraISO) document.getElementById('ciNgayTra').value = b.ngayTraISO;

    const bkSel = document.getElementById('ciBookingSelect');
    bkSel.innerHTML = `<option value="${b.maPhieuDat}">${b.maPhieuDat} — ${b.khachHang}</option>`;
    const banner = document.getElementById('ciBookingBanner');
    banner.innerText = `Phiếu đặt ${b.maPhieuDat} | Phòng: ${b.phongText} | ${b.ngayDen} → ${b.ngayDi}`;
    banner.style.display = 'block';

    document.getElementById('modalCheckin').style.display = 'flex';
}

function cancelBooking(maPhieuDat) {
    if (confirm(`Xác nhận hủy phiếu đặt phòng ${maPhieuDat}?`)) {
        submitQuick(`/staff/bookings/${maPhieuDat}/cancel`);
    }
}

function viewBookingDetail(maPhieuDat) {
    const b = ALL_BOOKINGS.find(x => x.maPhieuDat === maPhieuDat);
    if (!b) return;
    document.getElementById('vwTitle').innerText = `Chi tiết phiếu đặt phòng — ${b.maPhieuDat}`;
    document.getElementById('vwBody').innerHTML = `
        <div><strong>Số phiếu:</strong> ${b.maPhieuDat} (${b.trangThaiLabel})</div>
        <div><strong>Ngày lập:</strong> ${b.ngayLap}</div>
        <div><strong>Khách hàng:</strong> ${b.khachHang} — SĐT: ${b.soDienThoai || 'N/A'}</div>
        <div><strong>Email / Địa chỉ:</strong> ${b.email || '-'} | ${b.diaChi || '-'}</div>
        <div><strong>Phòng đặt:</strong> ${b.phongText} (${b.nguoiText} người)</div>
        <div><strong>Thời gian:</strong> ${b.ngayDen} &rarr; ${b.ngayDi}</div>
        <div><strong>Nguồn khách:</strong> ${b.nguon}</div>
        <div><strong>Tổng tiền:</strong> ${b.tongTien.toLocaleString()} VNĐ</div>
        <div><strong>Đặt trước:</strong> ${b.datTruoc.toLocaleString()} VNĐ</div>
        <div><strong>Còn lại phải thu:</strong> ${Math.max(0, b.tongTien - b.datTruoc).toLocaleString()} VNĐ</div>
        <div><strong>Ghi chú:</strong> ${b.ghiChu || '-'}</div>
    `;
    document.getElementById('modalView').style.display = 'flex';
}

// --- HOVER TOOLTIP SƠ ĐỒ PHÒNG ---
const hoverCard = document.getElementById('hoverCard');

function showHoverCard(e, el) {
    const r = JSON.parse(el.dataset.room);
    hoverCard.innerHTML = `
        <h4>Thông tin ${r.tenPhong}</h4>
        <div class="hover-row"><span>Loại phòng :</span><span>${r.tenLoaiPhong}</span></div>
        <div class="hover-row"><span>Đơn giá :</span><span>${r.donGia.toLocaleString()}</span></div>
        <div class="hover-row"><span>Trạng thái :</span><span>${r.state_label}</span></div>
        <div class="hover-row"><span>Khách :</span><span>${r.guest_name || '-'}</span></div>
        <div class="hover-row"><span>Ngày đến :</span><span>${r.ngay_den}</span></div>
        <div class="hover-row"><span>Ngày đi :</span><span>${r.ngay_di}</span></div>
        <div class="hover-row"><span>Đặt trước :</span><span>${r.dat_truoc ? r.dat_truoc.toLocaleString() : '-'}</span></div>
        <div class="hover-row"><span>Tiền phòng :</span><span>${r.tien_phong ? r.tien_phong.toLocaleString() : '-'}</span></div>
        <div class="hover-row"><span>Tiền dịch vụ :</span><span>${r.tien_dich_vu ? r.tien_dich_vu.toLocaleString() : '-'}</span></div>
        <div class="hover-row"><span>Ghi chú :</span><span>${r.ghiChu || '-'}</span></div>
    `;
    hoverCard.style.display = 'block';
    moveHoverCard(e);
}

function moveHoverCard(e) {
    let x = e.clientX + 16, y = e.clientY + 12;
    if (x + 280 > window.innerWidth) x = e.clientX - 285;
    if (y + 240 > window.innerHeight) y = window.innerHeight - 250;
    hoverCard.style.left = x + 'px';
    hoverCard.style.top = y + 'px';
}

function hideHoverCard() { hoverCard.style.display = 'none'; }

// --- CONTEXT MENU SƠ ĐỒ PHÒNG ---
const ctxMenu = document.getElementById('roomContextMenu');

function openRoomMenu(e, cardEl, fromDotsBtn) {
    e.preventDefault();
    e.stopPropagation();
    hideHoverCard();

    const r = JSON.parse(cardEl.dataset.room);
    const items = [`<div class="ctx-header">Phòng ${r.tenPhong} (${r.state_label})</div>`];

    const addItem = (icon, label, fnName) => {
        items.push(`<div class="ctx-item" onclick="runRoomAction('${fnName}', '${r.maPhong}')"><i class="${icon}"></i><span>${label}</span></div>`);
    };
    const addDivider = () => items.push(`<div class="ctx-divider"></div>`);

    if (r.state_code === 'TRONG' || r.state_code === 'DA_DAT') {
        addItem('fa-solid fa-right-to-bracket', 'Nhận phòng', 'actCheckin');
        addItem('fa-regular fa-calendar-plus', 'Đặt phòng', 'actBookRoom');
        if (r.state_code === 'DA_DAT') {
            addItem('fa-solid fa-link-slash', 'Hủy gán đặt phòng', 'actUnbookRoom');
        }
        addDivider();
        addItem('fa-solid fa-screwdriver-wrench', 'Phòng sửa', 'actMaintenance');
        addItem('fa-solid fa-pen-to-square', 'Sửa thông tin phòng', 'actEditRoomInfo');
        if (IS_ADMIN) {
            addItem('fa-solid fa-tags', 'Cấu hình giá phòng', 'actConfigPrice');
        }
        addItem('fa-solid fa-broom', 'Phòng bẩn', 'actMarkDirty');
    } else if (r.state_code === 'CO_KHACH') {
        addItem('fa-solid fa-right-from-bracket', 'Trả phòng', 'actCheckout');
        addItem('fa-solid fa-user-pen', 'Sửa phòng nhận', 'actEditStay');
        addItem('fa-regular fa-calendar-plus', 'Đặt phòng', 'actBookRoom');
        addItem('fa-solid fa-arrows-left-right', 'Chuyển phòng & Đổi ngày ở', 'actEditStay');
        addDivider();
        addItem('fa-solid fa-concierge-bell', 'Dịch vụ', 'actService');
        addItem('fa-solid fa-bolt', 'Thêm nhanh dịch vụ', 'actService');
        addDivider();
        addItem('fa-solid fa-people-group', 'Gộp đoàn', 'actMergeGroup');
        if (r.is_group_member) addItem('fa-solid fa-user-minus', 'Tách đoàn', 'actSplitGroup');
        if (r.has_keycard) addItem('fa-solid fa-id-card', 'Tạo thẻ từ', 'actKeycard');
        addItem('fa-solid fa-file-lines', 'Xem nhận phòng', 'actViewCheckin');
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

    let posX = e.clientX, posY = e.clientY;
    if (fromDotsBtn) {
        const rect = e.currentTarget.getBoundingClientRect();
        posX = rect.left;
        posY = rect.bottom + 4;
    }
    if (posX + 230 > window.innerWidth) posX = window.innerWidth - 235;
    if (posY + ctxMenu.offsetHeight > window.innerHeight) posY = Math.max(10, window.innerHeight - ctxMenu.offsetHeight - 10);
    ctxMenu.style.left = posX + 'px';
    ctxMenu.style.top = posY + 'px';
}

function closeModals() {
    document.querySelectorAll('.modal-backdrop').forEach(m => m.style.display = 'none');
}

function submitQuick(url, fields = {}) {
    const f = document.getElementById('quickActionForm');
    f.action = url;
    f.innerHTML = '';
    for (const [k, v] of Object.entries(fields)) {
        const inp = document.createElement('input');
        inp.type = 'hidden'; inp.name = k; inp.value = v;
        f.appendChild(inp);
    }
    f.submit();
}

// =========================================================================
// TIMELINE RENDER & KÉO CHUỘT CHỌN NGÀY
// =========================================================================
function renderTimelineBars() {
    const rawEl = document.getElementById('timelineRowsData');
    if (!rawEl) return;
    const rowsData = JSON.parse(rawEl.textContent || '[]');
    const tableRows = document.querySelectorAll('#timelineTable tbody tr');

    tableRows.forEach((tr, idx) => {
        tr.querySelectorAll('.tl-bar').forEach(b => b.remove());
        const rowObj = rowsData[idx];
        if (!rowObj) return;
        const cells = tr.querySelectorAll('.tl-cell');

        (rowObj.bars || []).forEach(bar => {
            const targetCell = cells[bar.start_idx];
            if (!targetCell) return;
            const div = document.createElement('div');
            div.className = `tl-bar ${bar.type}`;
            div.style.width = `calc(${bar.span * 100}% - 4px)`;
            div.innerText = `${bar.guest} (${bar.date_range})`;
            targetCell.appendChild(div);
        });
    });
}

let tlDragState = null;

function tlStartDrag(e, cell) {
    if (e.button !== 0) return;
    const tr = cell.closest('tr');
    tlDragState = {
        tr,
        maPhong: tr.dataset.maPhong,
        maLoai: tr.dataset.maLoai,
        startCol: parseInt(cell.dataset.col, 10),
        endCol: parseInt(cell.dataset.col, 10)
    };
    highlightTimelineDrag();
}

function tlHoverDrag(cell) {
    if (!tlDragState || cell.closest('tr') !== tlDragState.tr) return;
    tlDragState.endCol = parseInt(cell.dataset.col, 10);
    highlightTimelineDrag();
}

function highlightTimelineDrag() {
    document.querySelectorAll('.tl-cell.drag-selected').forEach(c => c.classList.remove('drag-selected'));
    if (!tlDragState) return;
    const minC = Math.min(tlDragState.startCol, tlDragState.endCol);
    const maxC = Math.max(tlDragState.startCol, tlDragState.endCol);
    const cells = tlDragState.tr.querySelectorAll('.tl-cell');
    for (let i = minC; i <= maxC; i++) {
        if (cells[i]) cells[i].classList.add('drag-selected');
    }
}

document.addEventListener('mouseup', () => {
    if (!tlDragState) return;
    const minC = Math.min(tlDragState.startCol, tlDragState.endCol);
    const maxC = Math.max(tlDragState.startCol, tlDragState.endCol);
    const cells = tlDragState.tr.querySelectorAll('.tl-cell');
    const startDate = cells[minC].dataset.date;
    const lastDateObj = new Date(cells[maxC].dataset.date);
    lastDateObj.setDate(lastDateObj.getDate() + 1);
    const endDate = lastDateObj.toISOString().slice(0, 10);

    const preset = {
        maLoaiPhong: tlDragState.maLoai,
        maPhong: tlDragState.maPhong,
        ngayDen: startDate,
        ngayDi: endDate
    };
    tlDragState = null;
    document.querySelectorAll('.tl-cell.drag-selected').forEach(c => c.classList.remove('drag-selected'));
    openBookingModal(preset);
});

// =========================================================================
// MODAL THÊM MỚI & SỬA ĐẶT PHÒNG
// =========================================================================
let bkLines = [];
let showLineGuestCol = false;
let discountUnit = 'VND';
const DEPOSIT_METHODS = ['Tiền mặt', 'Chuyển khoản', 'Thẻ'];
let depositMethodIdx = 0;
const DISCOUNT_TARGETS = ['Tiền phòng', 'Sản phẩm', 'Tổng tiền'];
let discountTargetIdx = 0;

function openBookingModal(preset = null) {
    document.getElementById('bkModalHeaderTitle').innerText = 'Thêm mới đặt phòng';
    document.getElementById('bkEditMaPhieuDat').value = '';
    document.getElementById('bkSoPhieuDisplay').value = 'Tự động sinh';
    document.getElementById('bkMaKhachHang').value = '';
    document.getElementById('bkCustBadge').innerText = 'Khách mới';
    document.getElementById('bkCustBadge').style.background = '#16a34a';
    document.getElementById('bkHoTen').value = '';
    document.getElementById('bkSdt').value = '';
    document.getElementById('bkEmail').value = '';
    document.getElementById('bkDiaChi').value = '';
    document.getElementById('bkCmnd').value = '';
    document.getElementById('bkNgayDat').value = TODAY_ISO;
    document.getElementById('bkDatTruoc').value = '0';
    document.getElementById('bkChietKhau').value = '0';
    document.getElementById('bkGhiChu').value = '';
    document.getElementById('bkByRoomType').checked = false;
    setDiscountUnit('VND');
    toggleBookingMode();

    const defaultLp = preset?.maLoaiPhong || (LOAI_PHONGS[0]?.maLoaiPhong || '');
    const defaultStart = preset?.ngayDen || TODAY_ISO;
    const defaultEnd = preset?.ngayDi || TOMORROW_ISO;

    document.getElementById('topLoaiPhong').value = defaultLp;
    document.getElementById('topNgayDen').value = defaultStart;
    document.getElementById('topNgayDi').value = defaultEnd;
    onTopRoomTypeChange(preset?.maPhong || '');
    onTopDatesChange();

    const lpObj = LOAI_PHONGS.find(x => x.maLoaiPhong === defaultLp);
    bkLines = [{
        maLoaiPhong: defaultLp,
        maPhong: preset?.maPhong || '',
        soLuong: 1,
        donGia: lpObj ? lpObj.donGia : 0,
        nguoiLon: 1,
        treEm: 0,
        ngayDen: defaultStart,
        ngayDi: defaultEnd,
        tenKhachPhong: ''
    }];

    renderBookingLines();
    document.getElementById('modalNewBooking').style.display = 'flex';
}

function editBooking(maPhieuDat) {
    const b = ALL_BOOKINGS.find(x => x.maPhieuDat === maPhieuDat);
    if (!b) return;

    document.getElementById('bkModalHeaderTitle').innerText = `Sửa đặt phòng — ${b.maPhieuDat}`;
    document.getElementById('bkEditMaPhieuDat').value = b.maPhieuDat;
    document.getElementById('bkSoPhieuDisplay').value = b.maPhieuDat;
    document.getElementById('bkMaKhachHang').value = b.maKhachHang || '';
    document.getElementById('bkCustBadge').innerText = b.maKhachHang ? `Khách cũ (${b.maKhachHang})` : 'Khách hàng';
    document.getElementById('bkCustBadge').style.background = '#0284c7';
    document.getElementById('bkHoTen').value = b.khachHang;
    document.getElementById('bkSdt').value = b.soDienThoai || '';
    document.getElementById('bkEmail').value = b.email || '';
    document.getElementById('bkDiaChi').value = b.diaChi || '';
    document.getElementById('bkCmnd').value = b.cmnd || '';
    document.getElementById('bkNgayDat').value = b.ngayDatISO || TODAY_ISO;
    document.getElementById('bkNguon').value = b.nguon || 'Đặt trực tiếp';
    document.getElementById('bkLoaiHinh').value = b.loaiHinh || 'Tự động';
    document.getElementById('bkDatTruoc').value = b.datTruoc || 0;
    document.getElementById('bkChietKhau').value = b.chietKhau || 0;
    document.getElementById('bkGhiChu').value = b.ghiChu || '';
    document.getElementById('bkByRoomType').checked = Boolean(b.byRoomType);
    setDiscountUnit(b.chietKhauLoai || 'VND');

    bkLines = JSON.parse(JSON.stringify(b.lines || []));
    if (bkLines.length) {
        document.getElementById('topLoaiPhong').value = bkLines[0].maLoaiPhong;
        document.getElementById('topNgayDen').value = bkLines[0].ngayDen;
        document.getElementById('topNgayDi').value = bkLines[0].ngayDi;
        onTopRoomTypeChange(bkLines[0].maPhong || '');
        onTopDatesChange();
    }
    toggleBookingMode();
    document.getElementById('modalNewBooking').style.display = 'flex';
}

function toggleCustSearchPopup() {
    const pop = document.getElementById('custSearchDropdown');
    pop.style.display = (pop.style.display === 'block') ? 'none' : 'block';
    if (pop.style.display === 'block') {
        document.getElementById('custSearchInput').value = '';
        filterCustomerPopup('');
        document.getElementById('custSearchInput').focus();
    }
}

function filterCustomerPopup(q) {
    const kw = (q || '').trim().toLowerCase();
    const list = CUSTOMERS.filter(c =>
        !kw ||
        c.maKhachHang.toLowerCase().includes(kw) ||
        c.hoTen.toLowerCase().includes(kw) ||
        c.soDienThoai.toLowerCase().includes(kw)
    ).slice(0, 20);

    const container = document.getElementById('custSearchList');
    if (!list.length) {
        container.innerHTML = '<div style="color:#64748b; padding:6px;">Không tìm thấy khách hàng.</div>';
        return;
    }
    container.innerHTML = list.map(c => `
        <div class="cust-item" onclick="selectExistingCustomer('${c.maKhachHang}')">
            <div><strong>${c.hoTen}</strong> <span style="color:#64748b;">(${c.maKhachHang})</span></div>
            <div style="font-size:11px; color:#475569;">SĐT: ${c.soDienThoai || '-'} | Email: ${c.email || '-'}</div>
        </div>
    `).join('');
}

function selectExistingCustomer(maKh) {
    const c = CUSTOMERS.find(x => x.maKhachHang === maKh);
    if (!c) return;
    document.getElementById('bkMaKhachHang').value = c.maKhachHang;
    document.getElementById('bkHoTen').value = c.hoTen;
    document.getElementById('bkSdt').value = c.soDienThoai;
    document.getElementById('bkEmail').value = c.email;
    document.getElementById('bkDiaChi').value = c.diaChi;
    document.getElementById('bkCmnd').value = c.cmnd;
    document.getElementById('bkCustBadge').innerText = `Khách cũ (${c.maKhachHang})`;
    document.getElementById('bkCustBadge').style.background = '#0284c7';
    document.getElementById('custSearchDropdown').style.display = 'none';
}

function clearSelectedCustomerId() {
    document.getElementById('bkMaKhachHang').value = '';
    document.getElementById('bkCustBadge').innerText = 'Khách mới';
    document.getElementById('bkCustBadge').style.background = '#16a34a';
}

function toggleExtraCustomerFields() {
    const el = document.getElementById('bkExtraCustFields');
    el.style.display = (el.style.display === 'none') ? 'block' : 'none';
}

function toggleBookingMode() {
    const byType = document.getElementById('bkByRoomType').checked;
    document.getElementById('topPhongSelect').style.display = byType ? 'none' : 'block';
    document.getElementById('topSoPhongInput').style.display = byType ? 'block' : 'none';
    document.getElementById('thRoomOrQty').innerText = byType ? 'Số phòng' : 'Phòng';
    renderBookingLines();
}

function onTopRoomTypeChange(preselectRoom = '') {
    const maLp = document.getElementById('topLoaiPhong').value;
    const lpObj = LOAI_PHONGS.find(x => x.maLoaiPhong === maLp);
    document.getElementById('topDonGia').value = lpObj ? lpObj.donGia : 0;

    const sel = document.getElementById('topPhongSelect');
    const roomsOfType = ALL_ROOMS.filter(r => r.maLoaiPhong === maLp);
    sel.innerHTML = `<option value="">-- Chọn phòng --</option>` +
        roomsOfType.map(r => `<option value="${r.maPhong}">${r.tenPhong}</option>`).join('');
    if (preselectRoom) sel.value = preselectRoom;
}

function onTopNightsChange() {
    const startStr = document.getElementById('topNgayDen').value;
    const nights = Math.max(1, parseInt(document.getElementById('topDem').value || '1', 10));
    if (!startStr) return;
    const d = new Date(startStr);
    d.setDate(d.getDate() + nights);
    document.getElementById('topNgayDi').value = d.toISOString().slice(0, 10);
}

function onTopDatesChange() {
    const s = document.getElementById('topNgayDen').value;
    const e = document.getElementById('topNgayDi').value;
    if (!s || !e) return;
    const diff = Math.round((new Date(e) - new Date(s)) / (1000 * 60 * 60 * 24));
    document.getElementById('topDem').value = Math.max(1, diff);
}

function pushTopStayToTable() {
    const maLp = document.getElementById('topLoaiPhong').value;
    const lpObj = LOAI_PHONGS.find(x => x.maLoaiPhong === maLp);
    const maPhong = document.getElementById('topPhongSelect').value;
    const soLuong = Math.max(1, parseInt(document.getElementById('topSoPhongInput').value || '1', 10));
    const donGia = parseFloat(document.getElementById('topDonGia').value || (lpObj ? lpObj.donGia : 0));

    bkLines.push({
        maLoaiPhong: maLp,
        maPhong,
        soLuong,
        donGia,
        nguoiLon: parseInt(document.getElementById('topNguoiLon').value || '1', 10),
        treEm: parseInt(document.getElementById('topTreEm').value || '0', 10),
        ngayDen: document.getElementById('topNgayDen').value,
        ngayDi: document.getElementById('topNgayDi').value,
        tenKhachPhong: ''
    });
    renderBookingLines();
}

function addBookingLineRow() {
    const defaultLp = LOAI_PHONGS[0]?.maLoaiPhong || '';
    const lpObj = LOAI_PHONGS.find(x => x.maLoaiPhong === defaultLp);
    bkLines.push({
        maLoaiPhong: defaultLp,
        maPhong: '',
        soLuong: 1,
        donGia: lpObj ? lpObj.donGia : 0,
        nguoiLon: 1,
        treEm: 0,
        ngayDen: document.getElementById('topNgayDen').value || TODAY_ISO,
        ngayDi: document.getElementById('topNgayDi').value || TOMORROW_ISO,
        tenKhachPhong: ''
    });
    renderBookingLines();
}

function removeBookingLineRow(idx) {
    if (bkLines.length <= 1) {
        alert('Phiếu đặt phòng cần có ít nhất 1 dòng!');
        return;
    }
    bkLines.splice(idx, 1);
    renderBookingLines();
}

function toggleLineGuestColumn() {
    showLineGuestCol = !showLineGuestCol;
    document.getElementById('lblTimeOrGuest').innerText = showLineGuestCol ? 'Khách hàng từng phòng' : 'Thời gian';
    renderBookingLines();
}

function addBookingSource() {
    const name = prompt('Nhập tên nguồn khách mới (VD: Agoda, Traveloka, Giới thiệu...):');
    if (name && name.trim()) {
        const sel = document.getElementById('bkNguon');
        const opt = document.createElement('option');
        opt.value = name.trim();
        opt.text = name.trim();
        sel.add(opt);
        sel.value = name.trim();
    }
}

function cycleDepositMethod() {
    depositMethodIdx = (depositMethodIdx + 1) % DEPOSIT_METHODS.length;
    document.getElementById('bkDepositMethodLink').innerText = `(${DEPOSIT_METHODS[depositMethodIdx]})`;
}

function cycleDiscountTarget() {
    discountTargetIdx = (discountTargetIdx + 1) % DISCOUNT_TARGETS.length;
    document.getElementById('bkDiscountTargetLink').innerText = `(${DISCOUNT_TARGETS[discountTargetIdx]})`;
}

function setDiscountUnit(unit) {
    discountUnit = unit;
    document.getElementById('btnCkVnd').classList.toggle('active', unit === 'VND');
    document.getElementById('btnCkPct').classList.toggle('active', unit === '%');
    recalcBookingEstimate();
}

function updateLineField(idx, field, val) {
    bkLines[idx][field] = val;
    if (field === 'maLoaiPhong') {
        const lpObj = LOAI_PHONGS.find(x => x.maLoaiPhong === val);
        bkLines[idx].donGia = lpObj ? lpObj.donGia : 0;
        bkLines[idx].maPhong = '';
        renderBookingLines();
        return;
    }
    recalcBookingEstimate();
}

function renderBookingLines() {
    const byType = document.getElementById('bkByRoomType').checked;
    const tbody = document.getElementById('bkLinesBody');

    tbody.innerHTML = bkLines.map((ln, idx) => {
        const lpOptions = LOAI_PHONGS.map(lp =>
            `<option value="${lp.maLoaiPhong}" ${lp.maLoaiPhong === ln.maLoaiPhong ? 'selected' : ''}>${lp.tenLoai}</option>`
        ).join('');

        let roomOrQtyCell = '';
        if (byType) {
            roomOrQtyCell = `<input type="number" min="1" max="50" value="${ln.soLuong}" onchange="updateLineField(${idx}, 'soLuong', parseInt(this.value || 1, 10))">`;
        } else {
            const roomsOfType = ALL_ROOMS.filter(r => r.maLoaiPhong === ln.maLoaiPhong);
            const rOpts = `<option value="">Chọn phòng</option>` + roomsOfType.map(r =>
                `<option value="${r.maPhong}" ${r.maPhong === ln.maPhong ? 'selected' : ''}>${r.tenPhong}</option>`
            ).join('');
            roomOrQtyCell = `<select onchange="updateLineField(${idx}, 'maPhong', this.value)">${rOpts}</select>`;
        }

        const timeOrGuestCell = showLineGuestCol
            ? `<input type="text" placeholder="Nhập tên khách ở phòng này..." value="${ln.tenKhachPhong || ''}" oninput="updateLineField(${idx}, 'tenKhachPhong', this.value)">`
            : `<div style="display:flex; gap:4px; align-items:center;">
                 <input type="date" value="${ln.ngayDen}" onchange="updateLineField(${idx}, 'ngayDen', this.value)">
                 <span>&rarr;</span>
                 <input type="date" value="${ln.ngayDi}" onchange="updateLineField(${idx}, 'ngayDi', this.value)">
               </div>`;

        return `
            <tr>
                <td><select onchange="updateLineField(${idx}, 'maLoaiPhong', this.value)">${lpOptions}</select></td>
                <td>${roomOrQtyCell}</td>
                <td><input type="number" value="${ln.donGia}" onchange="updateLineField(${idx}, 'donGia', parseFloat(this.value || 0))"></td>
                <td><input type="number" min="1" value="${ln.nguoiLon}" onchange="updateLineField(${idx}, 'nguoiLon', parseInt(this.value || 1, 10))"></td>
                <td><input type="number" min="0" value="${ln.treEm}" onchange="updateLineField(${idx}, 'treEm', parseInt(this.value || 0, 10))"></td>
                <td>${timeOrGuestCell}</td>
                <td style="text-align:center;">
                    <button type="button" class="btn btn-danger" style="padding:4px 8px;" onclick="removeBookingLineRow(${idx})"><i class="fa-solid fa-xmark"></i></button>
                </td>
            </tr>
        `;
    }).join('');

    recalcBookingEstimate();
}

function recalcBookingEstimate() {
    const byType = document.getElementById('bkByRoomType').checked;
    let total = 0;
    bkLines.forEach(ln => {
        const s = new Date(ln.ngayDen);
        const e = new Date(ln.ngayDi);
        const nights = Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) || 1);
        const qty = byType ? (ln.soLuong || 1) : 1;
        total += nights * (ln.donGia || 0) * qty;
    });

    const ck = parseFloat(document.getElementById('bkChietKhau').value || '0');
    if (ck > 0) {
        total = (discountUnit === '%') ? total * (1 - Math.min(100, ck) / 100) : Math.max(0, total - ck);
    }
    document.getElementById('bkEstimatedTotal').innerText = `Tổng tạm tính: ${Math.round(total).toLocaleString()} VNĐ`;
}

document.getElementById('bkChietKhau')?.addEventListener('input', recalcBookingEstimate);

async function submitNewBooking(shouldPrint) {
    const payload = {
        customer: {
            maKhachHang: document.getElementById('bkMaKhachHang').value,
            danhXung: document.getElementById('bkDanhXung').value,
            hoTen: document.getElementById('bkHoTen').value,
            soDienThoai: document.getElementById('bkSdt').value,
            email: document.getElementById('bkEmail').value,
            diaChi: document.getElementById('bkDiaChi').value,
            cmnd: document.getElementById('bkCmnd').value,
            loaiKhach: document.getElementById('bkLoaiKhach').value
        },
        booking: {
            maPhieuDat: document.getElementById('bkEditMaPhieuDat').value,
            byRoomType: document.getElementById('bkByRoomType').checked,
            ngayDat: document.getElementById('bkNgayDat').value,
            nguon: document.getElementById('bkNguon').value,
            loaiHinh: document.getElementById('bkLoaiHinh').value,
            datTruoc: document.getElementById('bkDatTruoc').value,
            phuongThucCoc: DEPOSIT_METHODS[depositMethodIdx],
            chietKhau: document.getElementById('bkChietKhau').value,
            chietKhauLoai: discountUnit,
            chietKhauApDung: DISCOUNT_TARGETS[discountTargetIdx],
            ghiChu: document.getElementById('bkGhiChu').value
        },
        lines: bkLines
    };

    const res = await fetch('/staff/bookings/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (!data.ok) {
        alert(data.message);
        return;
    }

    localStorage.setItem('staffActiveTab', 'tab-bookings');
    if (shouldPrint && data.receipt) {
        closeModals();
        const rc = data.receipt;
        document.getElementById('vwTitle').innerText = `Phiếu Xác Nhận Đặt Phòng — ${rc.maPhieuDat}`;
        document.getElementById('vwBody').innerHTML = `
            <div><strong>Mã phiếu đặt:</strong> ${rc.maPhieuDat}</div>
            <div><strong>Khách hàng:</strong> ${rc.khachHang} (${rc.soDienThoai || 'N/A'})</div>
            <div><strong>Thời gian lưu trú:</strong> ${rc.ngayNhan} &rarr; ${rc.ngayTra}</div>
            <div><strong>Nguồn đặt:</strong> ${rc.nguon}</div>
            <div><strong>Tiền đặt trước:</strong> ${rc.datTruoc.toLocaleString()} VNĐ</div>
            <div><strong>Tổng tiền phòng:</strong> ${rc.tongTien.toLocaleString()} VNĐ</div>
            <div><strong>Ghi chú:</strong> ${rc.ghiChu || '-'}</div>
        `;
        document.getElementById('modalView').style.display = 'flex';
    } else {
        window.location.reload();
    }
}

// =========================================================================
// CÁC HÀNH ĐỘNG MENU SƠ ĐỒ PHÒNG
// =========================================================================
function onSelectCheckinBooking(pdId) {
    const b = UNASSIGNED_BOOKINGS.find(x => x.maPhieuDat === pdId);
    const banner = document.getElementById('ciBookingBanner');
    if (b) {
        document.getElementById('ciMaPhieuDat').value = b.maPhieuDat;
        document.getElementById('ciHoTen').value = b.khachHang;
        document.getElementById('ciSdt').value = b.soDienThoai;
        if (b.ngayTraISO) document.getElementById('ciNgayTra').value = b.ngayTraISO;
        banner.innerText = `Nhận phòng theo phiếu ${b.maPhieuDat} (${b.ngayNhan} → ${b.ngayTra})`;
        banner.style.display = 'block';
    } else {
        document.getElementById('ciMaPhieuDat').value = '';
        document.getElementById('ciHoTen').value = '';
        document.getElementById('ciSdt').value = '';
        banner.style.display = 'none';
    }
}

function actCheckin(r) {
    document.getElementById('ciTitle').innerText = `Nhận phòng ${r.tenPhong} (${r.tenLoaiPhong})`;
    document.getElementById('ciRoomSelect').value = r.maPhong;
    document.getElementById('formCheckin').action = `/staff/room/${r.maPhong}/checkin`;
    document.getElementById('ciMaPhieuDat').value = '';
    document.getElementById('ciHoTen').value = '';
    document.getElementById('ciSdt').value = '';
    document.getElementById('ciBookingBanner').style.display = 'none';

    const sel = document.getElementById('ciBookingSelect');
    sel.innerHTML = `<option value="">-- Khách vãng lai (Nhận phòng trực tiếp) --</option>`;
    UNASSIGNED_BOOKINGS.forEach(b => {
        sel.innerHTML += `<option value="${b.maPhieuDat}">${b.maPhieuDat} — ${b.khachHang} (${b.loaiPhongText} | ${b.ngayNhan}→${b.ngayTra})</option>`;
    });

    if (r.assigned_booking) {
        const b = r.assigned_booking;
        if (confirm(`Phòng ${r.tenPhong} đã đặt cho khách ${b.khachHang} (${b.maPhieuDat}).\nBạn có muốn nhận phòng theo đặt phòng này không?`)) {
            document.getElementById('ciMaPhieuDat').value = b.maPhieuDat;
            document.getElementById('ciHoTen').value = b.khachHang;
            document.getElementById('ciSdt').value = b.soDienThoai;
            if (b.ngayTraISO) document.getElementById('ciNgayTra').value = b.ngayTraISO;
            const banner = document.getElementById('ciBookingBanner');
            banner.innerText = `Đang nhận phòng theo phiếu đặt ${b.maPhieuDat} (${b.ngayNhan} → ${b.ngayTra})`;
            banner.style.display = 'block';
        }
    }
    document.getElementById('modalCheckin').style.display = 'flex';
}

function actBookRoom(r) {
    openBookingModal({
        maLoaiPhong: r.maLoaiPhong,
        maPhong: r.maPhong,
        ngayDen: TODAY_ISO,
        ngayDi: TOMORROW_ISO
    });
}

function actUnbookRoom(r) {
    if (confirm(`Gỡ phiếu đặt phòng khỏi ${r.tenPhong}?`)) {
        submitQuick(`/staff/room/${r.maPhong}/unbook`);
    }
}

function actConfigPrice() { window.location.href = '/admin/loaiphong/'; }
function actMarkDirty(r) { submitQuick(`/staff/room/${r.maPhong}/status`, { action: 'DIRTY' }); }
function actMarkClean(r) { submitQuick(`/staff/room/${r.maPhong}/status`, { action: 'CLEAN' }); }

function actMaintenance(r) {
    document.getElementById('mtTitle').innerText = `Khai báo Phòng sửa — ${r.tenPhong}`;
    document.getElementById('formMaint').action = `/staff/room/${r.maPhong}/status`;
    document.getElementById('mtNote').value = r.ghiChu || '';
    document.getElementById('modalMaint').style.display = 'flex';
}

function actEditRoomInfo(r) {
    document.getElementById('riTitle').innerText = `Sửa thông tin phòng — ${r.tenPhong}`;
    document.getElementById('formRoomInfo').action = `/staff/room/${r.maPhong}/info`;
    document.getElementById('riTenPhong').value = r.tenPhong;
    document.getElementById('riLoaiPhong').value = r.maLoaiPhong;
    document.getElementById('riTinhTrang').value = r.tinhTrangRaw;
    document.getElementById('riGhiChu').value = r.ghiChu;
    document.getElementById('modalRoomInfo').style.display = 'flex';
}

function actCheckout(r) {
    document.getElementById('coTitle').innerText = `Trả phòng ${r.tenPhong} — Phiếu ${r.ma_phieu_thue}`;
    document.getElementById('formCheckout').action = `/staff/checkout/${r.ma_phieu_thue}`;
    document.getElementById('coSoKhach').value = r.so_khach || 2;
    document.getElementById('coSummary').innerHTML = `
        <div><strong>Khách hàng:</strong> ${r.guest_name || 'Khách lẻ'}</div>
        <div><strong>Thời gian ở:</strong> ${r.ngay_den} &rarr; Hôm nay</div>
        <div><strong>Tiền phòng tạm tính:</strong> ${r.tien_phong.toLocaleString()} VNĐ</div>
        <div><strong>Tiền dịch vụ:</strong> ${r.tien_dich_vu.toLocaleString()} VNĐ</div>
    `;
    document.getElementById('modalCheckout').style.display = 'flex';
}

function actService(r) {
    document.getElementById('svTitle').innerText = `Dịch vụ phòng ${r.tenPhong}`;
    document.getElementById('formAddService').action = `/staff/room/${r.maPhong}/service/add`;
    let html = '<table><thead><tr><th>Dịch vụ</th><th>SL</th><th>Thành tiền</th><th></th></tr></thead><tbody>';
    (r.services || []).forEach(s => {
        html += `<tr>
            <td>${s.tenDichVu}</td><td>${s.soLuong}</td><td>${s.thanhTien.toLocaleString()}đ</td>
            <td><button type="button" class="btn btn-danger" style="padding:3px 8px;" onclick="submitQuick('/staff/service/${s.maSuDungDV}/delete')">Xóa</button></td>
        </tr>`;
    });
    if (!r.services || !r.services.length) html += '<tr><td colspan="4">Chưa phát sinh dịch vụ nào.</td></tr>';
    html += '</tbody></table>';
    document.getElementById('svList').innerHTML = html;
    document.getElementById('modalService').style.display = 'flex';
}

function actEditStay(r) {
    document.getElementById('stTitle').innerText = `Chuyển phòng & Đổi ngày ở — ${r.tenPhong}`;
    document.getElementById('formStay').action = `/staff/room/${r.maPhong}/stay`;
    document.getElementById('stHoTen').value = r.guest_name.replace(/^Đoàn\s+/, '');
    document.getElementById('stNgayTra').value = r.ngay_di_iso;

    const sel = document.getElementById('stTargetRoom');
    sel.innerHTML = `<option value="${r.maPhong}">-- Giữ nguyên ${r.tenPhong} --</option>`;
    ALL_ROOMS.filter(x => x.state_code === 'TRONG').forEach(x => {
        sel.innerHTML += `<option value="${x.maPhong}">${x.tenPhong} (${x.tenLoaiPhong} - ${x.donGia.toLocaleString()}đ)</option>`;
    });
    document.getElementById('modalStay').style.display = 'flex';
}

function actMergeGroup(r) {
    document.getElementById('formMerge').action = `/staff/room/${r.maPhong}/group`;
    const sel = document.getElementById('mgTargetRoom');
    sel.innerHTML = '';
    ALL_ROOMS.filter(x => x.state_code === 'CO_KHACH' && x.ma_phieu_thue !== r.ma_phieu_thue).forEach(x => {
        sel.innerHTML += `<option value="${x.maPhong}">${x.tenPhong} — ${x.guest_name || x.ma_phieu_thue}</option>`;
    });
    if (!sel.innerHTML) { alert('Không có phòng đang có khách khác để gộp đoàn!'); return; }
    document.getElementById('modalMerge').style.display = 'flex';
}

function actSplitGroup(r) {
    if (confirm(`Tách phòng ${r.tenPhong} ra khỏi đoàn thành phiếu thuê độc lập?`)) {
        submitQuick(`/staff/room/${r.maPhong}/group`, { mode: 'SPLIT' });
    }
}

function actKeycard(r) {
    document.getElementById('vwTitle').innerText = `Tạo thẻ từ — Phòng ${r.tenPhong}`;
    const code = 'KC-' + r.maPhong + '-' + Math.floor(100000 + Math.random() * 900000);
    document.getElementById('vwBody').innerHTML = `
        <p><strong>Phòng:</strong> ${r.tenPhong} (${r.tenLoaiPhong})</p>
        <p><strong>Khách lưu trú:</strong> ${r.guest_name}</p>
        <p><strong>Hiệu lực đến:</strong> 12:00 ngày ${r.ngay_di}</p>
        <p style="background:#ecfdf5; padding:10px; border-radius:6px; color:#065f46; font-weight:700;">Mã thẻ từ đã cấp: ${code}</p>
    `;
    document.getElementById('modalView').style.display = 'flex';
}

function actViewCheckin(r) {
    document.getElementById('vwTitle').innerText = `Phiếu Nhận Phòng — ${r.ma_phieu_thue}`;
    const tong = r.tien_phong + r.tien_dich_vu - r.dat_truoc;
    document.getElementById('vwBody').innerHTML = `
        <div><strong>Phòng:</strong> ${r.tenPhong} (${r.tenLoaiPhong})</div>
        <div><strong>Khách hàng:</strong> ${r.guest_name} (${r.guest_phone || 'N/A'})</div>
        <div><strong>Thời gian:</strong> ${r.ngay_den} &rarr; ${r.ngay_di}</div>
        <div><strong>Số khách:</strong> ${r.so_khach} người</div>
        <div><strong>Tiền phòng:</strong> ${r.tien_phong.toLocaleString()} VNĐ</div>
        <div><strong>Tiền dịch vụ:</strong> ${r.tien_dich_vu.toLocaleString()} VNĐ</div>
        <div><strong>Đặt trước:</strong> ${r.dat_truoc.toLocaleString()} VNĐ</div>
        <div style="font-size:15px; margin-top:8px; color:#0d3b66;"><strong>Khách cần trả tạm tính: ${tong.toLocaleString()} VNĐ</strong></div>
    `;
    document.getElementById('modalView').style.display = 'flex';
}

const ACTION_HANDLERS = {
    actCheckin, actBookRoom, actUnbookRoom, actMaintenance, actEditRoomInfo,
    actConfigPrice, actMarkDirty, actCheckout, actEditStay,
    actService, actMergeGroup, actSplitGroup, actKeycard,
    actViewCheckin, actMarkClean
};

function runRoomAction(fnName, maPhong) {
    const r = ROOMS_MAP[maPhong];
    if (r && ACTION_HANDLERS[fnName]) {
        ACTION_HANDLERS[fnName](r);
    }
}