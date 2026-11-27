let TIMELINE_EVENTS = JSON.parse(document.body.dataset.timelineEvents || '[]');

if (TIMELINE_EVENTS.length) {
    if (Array.isArray(ALL_BOOKINGS)) {
        const bkMap = Object.fromEntries(ALL_BOOKINGS.map(b => [b.maPhieuDat, b]));
        TIMELINE_EVENTS.forEach(ev => {
            if (ev.type === 'BOOKING' && bkMap[ev.maPhieuDat]) {
                const b = bkMap[ev.maPhieuDat];
                const ln = (b.lines || []).find(x => x.maPhong === ev.maPhong) || (b.lines || [])[0];
                const sIso = (ln && ln.ngayDen) || b.ngayNhanISO || ev.startISO;
                const eIso = (ln && ln.ngayDi) || b.ngayTraISO || ev.endISO;
                ev.startISO = sIso;
                ev.endISO = eIso > sIso ? eIso : addDaysISO(sIso, 1);
                ev.ngayDen = sIso.split('-').reverse().join('/');
                ev.ngayDi = ev.endISO.split('-').reverse().join('/');
                ev.guest = (ln && ln.tenKhachPhong) || b.khachHang || ev.guest;
                ev.tongTien = b.tongTien ?? ev.tongTien;
                ev.ghiChu = b.ghiChu ?? ev.ghiChu;
            }
        });
    }
} else {
    ALL_BOOKINGS.filter(b => b.trangThai === 1).forEach(b => {
        (b.lines || []).forEach(ln => {
            if (!ln.maPhong) return;
            const sIso = ln.ngayDen || b.ngayNhanISO || TODAY_ISO;
            const eIso = ln.ngayDi || b.ngayTraISO || TOMORROW_ISO;
            TIMELINE_EVENTS.push({
                id: `BK-${b.maPhieuDat}-${ln.maPhong}`, type: 'BOOKING', code: b.maPhieuDat,
                maPhieuDat: b.maPhieuDat, maPhong: ln.maPhong, maLoaiPhong: ln.maLoaiPhong,
                guest: ln.tenKhachPhong || b.khachHang || 'Khách đặt trước', ngayLap: b.ngayLap || '-',
                startISO: sIso, endISO: eIso > sIso ? eIso : addDaysISO(sIso, 1),
                ngayDen: b.ngayDen || sIso, ngayDi: b.ngayDi || eIso,
                tienPhong: b.tongTien || 0, tienDichVu: 0, tongTien: b.tongTien || 0,
                ghiChu: b.ghiChu || ''
            });
        });
    });

    ALL_ROOMS.forEach(r => {
        if (r.state_code === 'CO_KHACH') {
            const p = (r.ngay_den || '').split('/');
            const startIso = p.length === 3 ? `${p[2]}-${p[1]}-${p[0]}` : TODAY_ISO;
            const endIso = r.ngay_di_iso || TOMORROW_ISO;
            TIMELINE_EVENTS.push({
                id: `STAY-${r.ma_phieu_thue || r.maPhong}-${r.maPhong}`, type: 'STAY',
                code: r.ma_phieu_thue || r.maPhong, maPhieuThue: r.ma_phieu_thue,
                maPhong: r.maPhong, maLoaiPhong: r.maLoaiPhong,
                guest: r.guest_name || 'Khách đang ở', ngayLap: r.ngay_den || '-',
                startISO: startIso, endISO: endIso > startIso ? endIso : addDaysISO(startIso, 1),
                ngayDen: r.ngay_den || '-', ngayDi: r.ngay_di || '-',
                tienPhong: r.tien_phong || 0, tienDichVu: r.tien_dich_vu || 0,
                tongTien: (r.tien_phong || 0) + (r.tien_dich_vu || 0), ghiChu: r.ghiChu || ''
            });
        } else if (r.state_code === 'DANG_SUA') {
            TIMELINE_EVENTS.push({
                id: `MAINT-${r.maPhong}`, type: 'MAINTENANCE', code: r.maPhong,
                maPhong: r.maPhong, maLoaiPhong: r.maLoaiPhong,
                guest: r.ghiChu || 'Đang sửa chữa', ngayLap: TODAY_ISO,
                startISO: TODAY_ISO, endISO: addDaysISO(TODAY_ISO, 2),
                ngayDen: TODAY_ISO, ngayDi: addDaysISO(TODAY_ISO, 2),
                tienPhong: 0, tienDichVu: 0, tongTien: 0, ghiChu: r.ghiChu || 'Phòng sửa'
            });
        }
    });
}

const TL_EVENTS_MAP = Object.fromEntries(TIMELINE_EVENTS.map(ev => [ev.id, ev]));
const TL_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

let tlSpanDays = 21;
let tlCollapsedGroups = new Set();
let tlRenderedDays = [];
let tlCellDrag = null;
let tlBarAction = null;
let tlQuickRangePop = null;

function setTimelineDays(days, btn) {
    tlSpanDays = days;
    document.querySelectorAll('.tl-span-btn').forEach(b => b.classList.remove('active'));
    btn?.classList.add('active');
    renderTimeline();
}

function toggleTlAddMenu(e) {
    e.stopPropagation();
    const dd = $('tlAddDropdown');
    if (dd) dd.style.display = dd.style.display === 'block' ? 'none' : 'block';
}

function quickTimelineAdd(mode) {
    if ($('tlAddDropdown')) $('tlAddDropdown').style.display = 'none';
    const firstEmpty = ALL_ROOMS.find(r => r.state_code === 'TRONG') || ALL_ROOMS[0];
    if (!firstEmpty) return alert('Chưa có dữ liệu phòng!');
    if (mode === 'BOOKING') openBookingModal();
    else if (mode === 'CHECKIN') actCheckin(firstEmpty);
    else if (mode === 'MAINTENANCE') actMaintenance(firstEmpty);
}

function toggleArrivalsDrawer() {
    const drawer = $('tlArrivalsDrawer');
    if (drawer?.classList.toggle('open')) renderArrivalsDrawer();
}

function renderArrivalsDrawer() {
    const arrivals = ALL_BOOKINGS.filter(b => b.trangThai === 1 && b.ngayNhanISO === TODAY_ISO);
    const departures = ALL_ROOMS.filter(r => r.state_code === 'CO_KHACH' && r.ngay_di_iso === TODAY_ISO);

    const arrHtml = arrivals.length
        ? arrivals.map(b => `
            <div class="tl-drawer-item">
                <div>
                    <strong>${b.khachHang}</strong> <span style="color:#0284c7;">(${b.maPhieuDat})</span>
                    <div style="font-size:11.5px; color:#64748b;">Phòng: ${b.phongText} | SĐT: ${b.soDienThoai || '-'}</div>
                </div>
                <button type="button" class="btn btn-success" style="padding:4px 9px; font-size:11.5px;" onclick="checkinFromBooking('${b.maPhieuDat}')">Nhận phòng</button>
            </div>`).join('')
        : '<div style="color:#64748b; font-size:12px;">Không có khách đặt đến trong hôm nay.</div>';

    const depHtml = departures.length
        ? departures.map(r => `
            <div class="tl-drawer-item">
                <div>
                    <strong>${r.tenPhong}</strong> — ${r.guest_name || 'Khách lẻ'}
                    <div style="font-size:11.5px; color:#64748b;">Phiếu: ${r.ma_phieu_thue} | Tạm tính: ${(r.tien_phong + r.tien_dich_vu).toLocaleString()}đ</div>
                </div>
                <button type="button" class="btn btn-primary" style="padding:4px 9px; font-size:11.5px;" onclick="actCheckout(ROOMS_MAP['${r.maPhong}'])">Trả phòng</button>
            </div>`).join('')
        : '<div style="color:#64748b; font-size:12px;">Không có phòng dự kiến trả hôm nay.</div>';

    $('tlDrawerContent').innerHTML = `
        <h4 style="margin:0 0 8px; color:#16a34a;"><i class="fa-solid fa-plane-arrival"></i> Khách đến trong ngày (${arrivals.length})</h4>
        <div style="margin-bottom:16px;">${arrHtml}</div>
        <h4 style="margin:0 0 8px; color:#dc2626;"><i class="fa-solid fa-plane-departure"></i> Khách đi trong ngày (${departures.length})</h4>
        <div>${depHtml}</div>
    `;
}

function toggleTlGroup(groupKey) {
    tlCollapsedGroups.has(groupKey) ? tlCollapsedGroups.delete(groupKey) : tlCollapsedGroups.add(groupKey);
    renderTimeline();
}

function isRoomBusyOnDate(maPhong, isoDate) {
    return TIMELINE_EVENTS.some(ev =>
        ev.maPhong === maPhong && ['BOOKING', 'STAY', 'MAINTENANCE'].includes(ev.type) &&
        ev.startISO <= isoDate && isoDate < ev.endISO
    );
}

function renderTimeline() {
    closeQuickRangePopover();
    const headEl = $('timelineHead'), tbody = $('timelineBody');
    if (!headEl || !tbody) return;

    const startIso = val('tlStartDate') || TODAY_ISO;
    const groupBy = val('tlGroupBy', 'ROOM_TYPE');
    const kw = val('tlSearchGuest').trim().toLowerCase();

    tlRenderedDays = Array.from({ length: tlSpanDays }, (_, i) => {
        const iso = addDaysISO(startIso, i);
        const [y, m, d] = iso.split('-').map(Number);
        const dowIdx = new Date(y, m - 1, d).getDay();
        return {
            iso, dayNum: String(d).padStart(2, '0'), dow: TL_WEEKDAYS[dowIdx],
            isToday: iso === TODAY_ISO, isWeekend: dowIdx === 0 || dowIdx === 6
        };
    });
    const endWindowIso = addDaysISO(startIso, tlSpanDays);

    const groupsMap = new Map();
    ALL_ROOMS.forEach(r => {
        const key = groupBy === 'FLOOR' ? `FLOOR_${r.floor}` : `TYPE_${r.maLoaiPhong}`;
        const label = groupBy === 'FLOOR' ? `Tầng ${r.floor}` : `${r.maLoaiPhong} - ${r.tenLoaiPhong}`;
        if (!groupsMap.has(key)) groupsMap.set(key, { key, label, rooms: [] });
        groupsMap.get(key).rooms.push(r);
    });

    const totalEmptyPerDay = new Array(tlSpanDays).fill(0);
    groupsMap.forEach(grp => {
        grp.emptyPerDay = tlRenderedDays.map((dayObj, colIdx) => {
            const emptyCnt = grp.rooms.filter(r => !isRoomBusyOnDate(r.maPhong, dayObj.iso)).length;
            totalEmptyPerDay[colIdx] += emptyCnt;
            return emptyCnt;
        });
    });

    headEl.innerHTML = `
        <tr>
            <th rowspan="2" class="tl-sticky-col tl-corner-cell">
                <i class="fa-solid fa-house-chimney" style="color:#64748b; margin-right:6px;"></i> PHÒNG
            </th>
            ${tlRenderedDays.map(d => `
                <th class="tl-day-head ${d.isToday ? 'is-today' : (d.isWeekend ? 'is-weekend' : '')}">
                    <div style="font-weight:700; font-size:12px;">${d.dayNum}</div>
                    <div>${d.dow}</div>
                </th>`).join('')}
        </tr>
        <tr>
            ${tlRenderedDays.map((d, idx) => `
                <th class="tl-avail-head ${d.isToday ? 'is-today' : (d.isWeekend ? 'is-weekend' : '')}">
                    ${totalEmptyPerDay[idx]}
                </th>`).join('')}
        </tr>
    `;

    let bodyHtml = '';
    groupsMap.forEach(grp => {
        const isCollapsed = tlCollapsedGroups.has(grp.key);
        const visibleRooms = grp.rooms.filter(r =>
            !kw || (r.tenPhong || '').toLowerCase().includes(kw) ||
            TIMELINE_EVENTS.some(ev => ev.maPhong === r.maPhong && (ev.guest || '').toLowerCase().includes(kw))
        );
        if (kw && !visibleRooms.length) return;

        bodyHtml += `
            <tr class="tl-group-row" onclick="toggleTlGroup('${grp.key}')">
                <td class="tl-sticky-col tl-group-cell">
                    <i class="fa-solid ${isCollapsed ? 'fa-chevron-right' : 'fa-chevron-down'}" style="font-size:11px; margin-right:6px;"></i>
                    ${grp.label}
                </td>
                ${grp.emptyPerDay.map(cnt => `<td class="tl-group-cnt">${cnt}</td>`).join('')}
            </tr>
        `;

        if (!isCollapsed) {
            visibleRooms.forEach(r => {
                const cellsHtml = tlRenderedDays.map((d, colIdx) => `
                    <td class="tl-cell ${d.isToday ? 'is-today' : (d.isWeekend ? 'is-weekend' : '')}"
                        data-date="${d.iso}" data-col="${colIdx}"
                        onmousedown="tlCellMouseDown(event, this)" onmouseenter="tlCellMouseEnter(this)">
                    </td>`).join('');

                bodyHtml += `
                    <tr class="tl-room-row" data-ma-phong="${r.maPhong}" data-ma-loai="${r.maLoaiPhong}">
                        <td class="tl-sticky-col tl-room-info-cell">
                            <div style="display:flex; align-items:center; gap:7px; overflow:hidden;">
                                <i class="fa-solid fa-location-pin tl-pin ${r.state_code}"></i>
                                <span style="font-weight:600; color:#1e293b; white-space:nowrap;">${r.tenPhong}</span>
                            </div>
                            <span style="color:#64748b; font-size:11.5px;">${Number(r.donGia || 0).toLocaleString()}đ</span>
                        </td>
                        ${cellsHtml}
                    </tr>
                `;
            });
        }
    });

    tbody.innerHTML = bodyHtml || `<tr><td colspan="${tlSpanDays + 1}" style="padding:20px; text-align:center; color:#64748b;">Không có phòng phù hợp.</td></tr>`;

    tbody.querySelectorAll('tr.tl-room-row').forEach(tr => {
        const maPhong = tr.dataset.maPhong;
        const cells = tr.querySelectorAll('.tl-cell');
        TIMELINE_EVENTS.filter(ev =>
            ev.maPhong === maPhong && ev.startISO < endWindowIso && ev.endISO > startIso &&
            (!kw || (ev.guest || '').toLowerCase().includes(kw))
        ).forEach(ev => {
            const visStart = ev.startISO < startIso ? startIso : ev.startISO;
            const visEnd = ev.endISO > endWindowIso ? endWindowIso : ev.endISO;
            const targetCell = cells[Math.max(0, diffDaysISO(startIso, visStart))];
            if (!targetCell) return;

            const span = Math.max(1, diffDaysISO(visStart, visEnd));
            const iconCls = ev.type === 'MAINTENANCE' ? 'fa-solid fa-screwdriver-wrench'
                          : (ev.type === 'CHECKED_OUT' ? 'fa-solid fa-check' : 'fa-regular fa-user');
            const canDrag = ev.type === 'BOOKING' || ev.type === 'STAY';

            const bar = document.createElement('div');
            bar.className = `tl-bar ${ev.type}`;
            bar.dataset.evId = ev.id;
            bar.style.width = `calc(${span * 100}% - 4px)`;
            bar.innerHTML = `
                ${canDrag ? '<span class="tl-resize-l" data-edge="LEFT"></span>' : ''}
                <i class="${iconCls}" style="font-size:10px; margin-right:5px; flex-shrink:0;"></i>
                <span style="overflow:hidden; text-overflow:ellipsis;">${ev.guest}</span>
                ${canDrag ? '<span class="tl-resize-r" data-edge="RIGHT"></span>' : ''}
            `;

            bar.addEventListener('mouseenter', e => showTimelineBarTooltip(e, ev));
            bar.addEventListener('mousemove', e => typeof moveHoverCard === 'function' && moveHoverCard(e));
            bar.addEventListener('mouseleave', () => typeof hideHoverCard === 'function' && hideHoverCard());
            bar.addEventListener('contextmenu', e => openTimelineBarMenu(e, ev));
            if (canDrag) bar.addEventListener('mousedown', e => startBarDragOrResize(e, ev, bar));
            targetCell.appendChild(bar);
        });
    });
}

function renderTimelineBars() { renderTimeline(); }

function showTimelineBarTooltip(e, ev) {
    if (tlBarAction || !$('hoverCard')) return;
    $('hoverCard').innerHTML = `
        <h4>Phiếu ${ev.code}</h4>
        <div class="hover-row"><span>Số phiếu :</span><span>${ev.code}</span></div>
        <div class="hover-row"><span>Khách :</span><span>${ev.guest}</span></div>
        <div class="hover-row"><span>Ngày lập :</span><span>${ev.ngayLap || '-'}</span></div>
        <div class="hover-row"><span>Ngày đến :</span><span>${ev.ngayDen}</span></div>
        <div class="hover-row"><span>Ngày đi :</span><span>${ev.ngayDi}</span></div>
        <div class="hover-row"><span>Tiền phòng :</span><span>${(ev.tienPhong || 0).toLocaleString()}</span></div>
        <div class="hover-row"><span>Tiền dịch vụ :</span><span>${(ev.tienDichVu || 0).toLocaleString()}</span></div>
        <div class="hover-row"><span>Tổng tiền :</span><span>${(ev.tongTien || 0).toLocaleString()}</span></div>
        <div class="hover-row"><span>Ghi chú :</span><span>${ev.ghiChu || '-'}</span></div>
    `;
    $('hoverCard').style.display = 'block';
    if (typeof moveHoverCard === 'function') moveHoverCard(e);
}

const tlBarMenu = $('tlBarContextMenu');
document.addEventListener('click', () => {
    if (tlBarMenu) tlBarMenu.style.display = 'none';
    if ($('tlAddDropdown')) $('tlAddDropdown').style.display = 'none';
});

function openTimelineBarMenu(e, ev) {
    e.preventDefault();
    e.stopPropagation();
    if (typeof hideHoverCard === 'function') hideHoverCard();

    const r = ROOMS_MAP[ev.maPhong];
    let items = [];

    if (ev.type === 'BOOKING') {
        items = [
            `<div class="ctx-item" onclick="checkinFromBooking('${ev.maPhieuDat}')"><i class="fa-solid fa-right-to-bracket"></i><span>Nhận phòng</span></div>`,
            `<div class="ctx-item" onclick="editBooking('${ev.maPhieuDat}')"><i class="fa-solid fa-pen"></i><span>Sửa đặt phòng</span></div>`,
            `<div class="ctx-item" onclick="cancelBooking('${ev.maPhieuDat}')"><i class="fa-solid fa-xmark"></i><span>Hủy đặt phòng</span></div>`,
            `<div class="ctx-item" onclick="viewBookingDetail('${ev.maPhieuDat}')"><i class="fa-regular fa-eye"></i><span>Xem đặt phòng</span></div>`
        ];
    } else if (ev.type === 'STAY' && r) {
        items = [
            `<div class="ctx-item" onclick="actCheckout(ROOMS_MAP['${r.maPhong}'])"><i class="fa-solid fa-right-from-bracket"></i><span>Trả phòng</span></div>`,
            `<div class="ctx-item" onclick="actEditStay(ROOMS_MAP['${r.maPhong}'])"><i class="fa-solid fa-pen-to-square"></i><span>Sửa phòng nhận</span></div>`,
            `<div class="ctx-item" onclick="actEditStay(ROOMS_MAP['${r.maPhong}'])"><i class="fa-solid fa-arrows-left-right"></i><span>Chuyển phòng</span></div>`,
            `<div class="ctx-item" onclick="actEditStay(ROOMS_MAP['${r.maPhong}'])"><i class="fa-regular fa-clock"></i><span>Đổi ngày ở</span></div>`,
            `<div class="ctx-item" onclick="actService(ROOMS_MAP['${r.maPhong}'])"><i class="fa-solid fa-concierge-bell"></i><span>Dịch vụ</span></div>`,
            `<div class="ctx-item" onclick="actService(ROOMS_MAP['${r.maPhong}'])"><i class="fa-solid fa-bolt"></i><span>Thêm nhanh dịch vụ</span></div>`,
            `<div class="ctx-item" onclick="actViewCheckin(ROOMS_MAP['${r.maPhong}'])"><i class="fa-regular fa-eye"></i><span>Xem nhận phòng</span></div>`
        ];
    } else if (ev.type === 'MAINTENANCE' && r) {
        items = [`<div class="ctx-item" onclick="actMaintenance(ROOMS_MAP['${r.maPhong}'])"><i class="fa-solid fa-screwdriver-wrench"></i><span>Sửa phòng sửa</span></div>`];
    } else if (ev.type === 'CHECKED_OUT') {
        items = [`<div class="ctx-item" onclick="viewCheckedOutBar('${ev.id}')"><i class="fa-regular fa-eye"></i><span>Xem phòng trả</span></div>`];
    }

    if (!items.length || !tlBarMenu) return;
    tlBarMenu.innerHTML = items.join('');
    tlBarMenu.style.display = 'block';
    positionMenu(tlBarMenu, e.clientX, e.clientY, 220);
}

function viewCheckedOutBar(evId) {
    const ev = TL_EVENTS_MAP[evId];
    if (!ev) return;
    $('vwTitle').innerText = `Chi tiết hóa đơn trả phòng — ${ev.code}`;
    $('vwBody').innerHTML = `
        <div><strong>Mã hóa đơn / Phiếu thuê:</strong> ${ev.code} (${ev.maPhieuThue})</div>
        <div><strong>Khách hàng:</strong> ${ev.guest}</div>
        <div><strong>Thời gian lưu trú:</strong> ${ev.ngayDen} &rarr; ${ev.ngayDi}</div>
        <div><strong>Tiền phòng:</strong> ${(ev.tienPhong || 0).toLocaleString()} VNĐ</div>
        <div><strong>Tiền dịch vụ:</strong> ${(ev.tienDichVu || 0).toLocaleString()} VNĐ</div>
        <div><strong>Phụ thu:</strong> ${(ev.tienPhuThu || 0).toLocaleString()} VNĐ</div>
        <div style="font-size:15px; color:#0d3b66; margin-top:6px;"><strong>Tổng thanh toán: ${(ev.tongTien || 0).toLocaleString()} VNĐ</strong></div>
    `;
    $('modalView').style.display = 'flex';
}

function closeQuickRangePopover() {
    if (tlQuickRangePop) {
        tlQuickRangePop.remove();
        tlQuickRangePop = null;
    }
    document.querySelectorAll('.tl-cell.drag-selected').forEach(c => c.classList.remove('drag-selected'));
}

function highlightRoomDateRange(tr, fromIso, toIso) {
    document.querySelectorAll('.tl-cell.drag-selected').forEach(c => c.classList.remove('drag-selected'));
    if (!tr || !fromIso || !toIso) return;
    tr.querySelectorAll('.tl-cell').forEach(c => {
        const d = c.dataset.date;
        if (d >= fromIso && d < toIso) {
            c.classList.add('drag-selected');
        }
    });
}

function openQuickRangePopover(cell, maLoai, maPhong, startDateIso) {
    closeQuickRangePopover();
    const tr = cell.closest('tr.tl-room-row');
    const roomObj = ROOMS_MAP[maPhong];
    const roomLabel = roomObj ? roomObj.tenPhong : maPhong;
    const defaultEndIso = addDaysISO(startDateIso, 1);

    highlightRoomDateRange(tr, startDateIso, defaultEndIso);

    const pop = document.createElement('div');
    pop.style.cssText = `
        position:fixed; z-index:9999; background:#fff; border:1px solid #cbd5e1;
        border-radius:8px; padding:10px 12px; box-shadow:0 10px 25px rgba(15,23,42,0.18);
        font-size:12.5px; min-width:235px;
    `;
    pop.innerHTML = `
        <div style="font-weight:700; color:#0d3b66; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;">
            <span>Đặt nhanh — ${roomLabel}</span>
            <span style="cursor:pointer; font-size:16px; color:#64748b;" id="tlPopClose">&times;</span>
        </div>
        <div style="display:grid; gap:6px; margin-bottom:10px;">
            <label style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <span style="color:#475569;">Từ ngày:</span>
                <input type="date" id="tlPopFrom" value="${startDateIso}" style="padding:3px 6px; border:1px solid #cbd5e1; border-radius:5px;">
            </label>
            <label style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <span style="color:#475569;">Đến ngày:</span>
                <input type="date" id="tlPopTo" value="${defaultEndIso}" min="${defaultEndIso}" style="padding:3px 6px; border:1px solid #cbd5e1; border-radius:5px;">
            </label>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:6px;">
            <button type="button" class="btn btn-light" style="padding:4px 8px; font-size:12px;" id="tlPopCancel">Hủy</button>
            <button type="button" class="btn btn-primary" style="padding:4px 10px; font-size:12px; background:#0284c7;" id="tlPopConfirm">Tiếp tục</button>
        </div>
    `;

    document.body.appendChild(pop);
    tlQuickRangePop = pop;

    const rect = cell.getBoundingClientRect();
    positionMenu(pop, rect.left, rect.bottom + 6, 245);

    const fromInp = $('tlPopFrom');
    const toInp = $('tlPopTo');

    const syncHighlight = () => {
        const s = fromInp.value;
        if (!s) return;
        const minTo = addDaysISO(s, 1);
        toInp.min = minTo;
        if (!toInp.value || toInp.value < minTo) {
            toInp.value = minTo;
        }
        highlightRoomDateRange(tr, s, toInp.value);
    };

    fromInp.addEventListener('change', syncHighlight);
    toInp.addEventListener('change', syncHighlight);

    pop.addEventListener('mousedown', e => e.stopPropagation());
    $('tlPopClose').onclick = $('tlPopCancel').onclick = closeQuickRangePopover;
    $('tlPopConfirm').onclick = () => {
        const s = fromInp.value || startDateIso;
        let e = toInp.value || addDaysISO(s, 1);
        if (e <= s) e = addDaysISO(s, 1);
        closeQuickRangePopover();
        openBookingModal({ maLoaiPhong: maLoai, maPhong, ngayDen: s, ngayDi: e });
    };
}

document.addEventListener('mousedown', e => {
    if (tlQuickRangePop && !tlQuickRangePop.contains(e.target) && !e.target.closest('.tl-cell')) {
        closeQuickRangePopover();
    }
});

function tlCellMouseDown(e, cell) {
    if (e.button !== 0 || tlBarAction) return;
    closeQuickRangePopover();
    const tr = cell.closest('tr.tl-room-row');
    if (!tr) return;
    const col = parseInt(cell.dataset.col, 10);
    tlCellDrag = { tr, maPhong: tr.dataset.maPhong, maLoai: tr.dataset.maLoai, startCol: col, endCol: col };
    highlightCellDrag();
}

function tlCellMouseEnter(cell) {
    if (!tlCellDrag || cell.closest('tr.tl-room-row') !== tlCellDrag.tr) return;
    tlCellDrag.endCol = parseInt(cell.dataset.col, 10);
    highlightCellDrag();
}

function highlightCellDrag() {
    document.querySelectorAll('.tl-cell.drag-selected').forEach(c => c.classList.remove('drag-selected'));
    if (!tlCellDrag) return;
    const [minC, maxC] = [Math.min(tlCellDrag.startCol, tlCellDrag.endCol), Math.max(tlCellDrag.startCol, tlCellDrag.endCol)];
    const cells = tlCellDrag.tr.querySelectorAll('.tl-cell');
    for (let i = minC; i <= maxC; i++) cells[i]?.classList.add('drag-selected');
}

function startBarDragOrResize(e, ev, barEl) {
    if (e.button !== 0) return;
    e.stopPropagation();
    closeQuickRangePopover();
    const sampleCell = document.querySelector('#timelineBody .tl-cell');
    tlBarAction = {
        ev, barEl, mode: e.target.dataset?.edge || 'MOVE',
        startX: e.clientX, startY: e.clientY,
        colWidth: sampleCell ? sampleCell.getBoundingClientRect().width : 56,
        hasMoved: false, targetMaPhong: ev.maPhong, deltaDays: 0
    };
}

document.addEventListener('mousemove', e => {
    if (!tlBarAction) return;
    const dx = e.clientX - tlBarAction.startX, dy = e.clientY - tlBarAction.startY;
    if (!tlBarAction.hasMoved && Math.hypot(dx, dy) < 6) return;

    tlBarAction.hasMoved = true;
    if (typeof hideHoverCard === 'function') hideHoverCard();
    tlBarAction.barEl.classList.add('is-dragging');
    tlBarAction.deltaDays = Math.round(dx / tlBarAction.colWidth);

    if (tlBarAction.mode === 'MOVE') {
        tlBarAction.barEl.style.transform = `translate(${dx}px, ${dy}px)`;
        document.querySelectorAll('tr.tl-room-row.drop-target').forEach(r => r.classList.remove('drop-target'));
        const elBelow = document.elementsFromPoint(e.clientX, e.clientY).find(el => el.classList?.contains('tl-room-row'));
        if (elBelow) {
            elBelow.classList.add('drop-target');
            tlBarAction.targetMaPhong = elBelow.dataset.maPhong;
        }
    } else {
        const origSpan = Math.max(1, diffDaysISO(tlBarAction.ev.startISO, tlBarAction.ev.endISO));
        if (tlBarAction.mode === 'RIGHT') {
            tlBarAction.barEl.style.width = `calc(${Math.max(1, origSpan + tlBarAction.deltaDays) * 100}% - 4px)`;
        } else {
            const clampedDelta = Math.min(origSpan - 1, tlBarAction.deltaDays);
            tlBarAction.barEl.style.transform = `translateX(${clampedDelta * tlBarAction.colWidth}px)`;
            tlBarAction.barEl.style.width = `calc(${(origSpan - clampedDelta) * 100}% - 4px)`;
        }
    }
});

document.addEventListener('mouseup', async () => {
    if (tlCellDrag) {
        const [minC, maxC] = [Math.min(tlCellDrag.startCol, tlCellDrag.endCol), Math.max(tlCellDrag.startCol, tlCellDrag.endCol)];
        const cells = tlCellDrag.tr.querySelectorAll('.tl-cell');
        const { maLoai, maPhong } = tlCellDrag;
        tlCellDrag = null;

        if (minC === maxC) {
            openQuickRangePopover(cells[minC], maLoai, maPhong, cells[minC].dataset.date);
            return;
        }

        document.querySelectorAll('.tl-cell.drag-selected').forEach(c => c.classList.remove('drag-selected'));
        return openBookingModal({
            maLoaiPhong: maLoai,
            maPhong,
            ngayDen: cells[minC].dataset.date,
            ngayDi: addDaysISO(cells[maxC].dataset.date, 1)
        });
    }

    if (!tlBarAction) return;
    const act = tlBarAction;
    tlBarAction = null;
    act.barEl.classList.remove('is-dragging');
    act.barEl.style.transform = '';
    document.querySelectorAll('tr.tl-room-row.drop-target').forEach(r => r.classList.remove('drop-target'));
    if (!act.hasMoved) return;

    const ev = act.ev;
    let newStart = ev.startISO, newEnd = ev.endISO;

    if (act.mode === 'MOVE') {
        newStart = addDaysISO(ev.startISO, act.deltaDays);
        newEnd = addDaysISO(ev.endISO, act.deltaDays);
    } else if (act.mode === 'RIGHT') {
        const cand = addDaysISO(ev.endISO, act.deltaDays);
        newEnd = cand > ev.startISO ? cand : addDaysISO(ev.startISO, 1);
    } else if (act.mode === 'LEFT') {
        const cand = addDaysISO(ev.startISO, act.deltaDays);
        newStart = cand < ev.endISO ? cand : addDaysISO(ev.endISO, -1);
    }

    const roomChanged = act.targetMaPhong && act.targetMaPhong !== ev.maPhong;
    const dateChanged = newStart !== ev.startISO || newEnd !== ev.endISO;
    if (!roomChanged && !dateChanged) return renderTimeline();

    if (ev.type === 'BOOKING') return saveTimelineBookingDrag(ev, act.targetMaPhong, newStart, newEnd);

    if (ev.type === 'STAY') {
        renderTimeline();
        const r = ROOMS_MAP[ev.maPhong];
        if (!r) return;
        actEditStay(r);
        if (roomChanged) {
            const targetSel = $('stTargetRoom');
            if (Array.from(targetSel.options).some(o => o.value === act.targetMaPhong)) targetSel.value = act.targetMaPhong;
            else alert('Phòng đích hiện không trống để chuyển phòng!');
        }
        if (dateChanged) setVal('stNgayTra', newEnd);
    }
});

async function saveTimelineBookingDrag(ev, targetMaPhong, newStart, newEnd) {
    const b = ALL_BOOKINGS.find(x => x.maPhieuDat === ev.maPhieuDat);
    if (!b) return renderTimeline();

    const targetRoom = ROOMS_MAP[targetMaPhong] || ROOMS_MAP[ev.maPhong];
    const updatedLines = JSON.parse(JSON.stringify(b.lines || []));
    const lineIdx = Math.max(0, updatedLines.findIndex(ln => ln.maPhong === ev.maPhong));

    if (updatedLines[lineIdx] && targetRoom) {
        Object.assign(updatedLines[lineIdx], {
            maPhong: targetRoom.maPhong,
            maLoaiPhong: targetRoom.maLoaiPhong,
            ngayDen: newStart,
            ngayDi: newEnd
        });
    }

    const res = await fetch('/staff/bookings/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            customer: { maKhachHang: b.maKhachHang, hoTen: b.khachHang, soDienThoai: b.soDienThoai, email: b.email, diaChi: b.diaChi, cmnd: b.cmnd },
            booking: { maPhieuDat: b.maPhieuDat, byRoomType: false, ngayDat: b.ngayDatISO, nguon: 'Đặt trực tiếp', loaiHinh: b.loaiHinh, datTruoc: 0, chietKhau: b.chietKhau, chietKhauLoai: b.chietKhauLoai, ghiChu: b.ghiChu },
            lines: updatedLines
        })
    });
    const data = await res.json();
    if (!data.ok) {
        alert(data.message);
        return renderTimeline();
    }
    localStorage.setItem('staffActiveTab', 'tab-timeline');
    window.location.reload();
}

document.querySelector('[data-tab="tab-timeline"]')?.addEventListener('click', () => setTimeout(renderTimeline, 0));
renderTimeline();