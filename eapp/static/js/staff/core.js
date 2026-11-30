const $ = id => document.getElementById(id);
const val = (id, fb = '') => $(id)?.value ?? fb;
const setVal = (id, v) => { if ($(id)) $(id).value = v; };

const IS_ADMIN = document.body.dataset.isAdmin === 'true';
const FLOORS_DATA = JSON.parse(document.body.dataset.floors || '[]');
const UNASSIGNED_BOOKINGS = JSON.parse(document.body.dataset.unassignedBookings || '[]');
const ALL_BOOKINGS = JSON.parse(document.body.dataset.bookings || '[]');
const LOAI_PHONGS = JSON.parse(document.body.dataset.loaiPhongs || '[]');
const CUSTOMERS = JSON.parse(document.body.dataset.customers || '[]');
const TODAY_ISO = document.body.dataset.today || new Date().toISOString().slice(0, 10);
const TOMORROW_ISO = document.body.dataset.tomorrow || addDaysISO(TODAY_ISO, 1);

const ALL_ROOMS_RAW = JSON.parse(document.body.dataset.allRooms || '[]');
const ALL_ROOMS = ALL_ROOMS_RAW.length ? ALL_ROOMS_RAW : FLOORS_DATA.flatMap(fl => fl.rooms || []);
const ROOMS_MAP = Object.fromEntries(ALL_ROOMS.map(r => [r.maPhong, r]));

function addDaysISO(isoStr, days) {
    const [y, m, d] = isoStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function diffDaysISO(startIso, endIso) {
    const [y1, m1, d1] = startIso.split('-').map(Number);
    const [y2, m2, d2] = endIso.split('-').map(Number);
    return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
}

function validateGuestContact(phoneRaw, emailRaw, requirePhone = true, requireEmail = false) {
    const phone = (phoneRaw || '').replace(/[\s.-]/g, '').trim();
    const email = (emailRaw || '').trim();
    if (requirePhone && !phone) return { ok: false, field: 'phone', message: 'Vui lòng nhập số điện thoại khách hàng!' };
    if (phone && !/^(0|\+84)(3|5|7|8|9)\d{8}$/.test(phone)) {
        return { ok: false, field: 'phone', message: 'Số điện thoại không hợp lệ (cần đúng 10 số đầu 03, 05, 07, 08, 09 hoặc +84)!' };
    }
    if (requireEmail && !email) return { ok: false, field: 'email', message: 'Vui lòng nhập địa chỉ email!' };
    if (email && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
        return { ok: false, field: 'email', message: 'Địa chỉ email không đúng định dạng (VD: khachhang@gmail.com)!' };
    }
    return { ok: true, phone, email };
}

function positionMenu(menu, x, y, w = 230) {
    if (x + w > window.innerWidth) x = Math.max(10, window.innerWidth - w - 5);
    if (y + menu.offsetHeight > window.innerHeight) y = Math.max(10, window.innerHeight - menu.offsetHeight - 10);
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
}

function switchTab(id, el) {
    ['tab-map', 'tab-timeline', 'tab-bookings', 'tab-rentals'].forEach(t => {
        if ($(t)) $(t).style.display = (t === id ? 'block' : 'none');
    });
    document.querySelectorAll('.subnav-tab').forEach(x => x.classList.remove('active'));
    el?.classList.add('active');
    localStorage.setItem('staffActiveTab', id);

    if (id === 'tab-timeline') renderTimelineBars();
    if (id === 'tab-bookings') filterBookingsTable();
}

function closeModals() {
    document.querySelectorAll('.modal-backdrop').forEach(m => m.style.display = 'none');
}

function submitQuick(url, fields = {}) {
    const f = $('quickActionForm');
    f.action = url;
    f.innerHTML = Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${v}">`).join('');
    f.submit();
}

document.addEventListener('DOMContentLoaded', () => {
    const savedTab = localStorage.getItem('staffActiveTab');
    if (savedTab && $(savedTab)) switchTab(savedTab, document.querySelector(`.subnav-tab[data-tab="${savedTab}"]`));
});