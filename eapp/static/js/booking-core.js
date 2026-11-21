var $ = id => document.getElementById(id);

const MONTH_NAMES_EN = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
];

const today = new Date();
today.setHours(0, 0, 0, 0);

const pad = n => String(n).padStart(2, "0");
const toYMD = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDMY = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const addDays = (d, days) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

function parseYMD(str, fallbackOffset = 0) {
    if (str && /^\d{4}-\d{2}-\d{2}$/.test(str.trim())) {
        const [y, m, d] = str.trim().split("-").map(Number);
        const parsed = new Date(y, m - 1, d);
        if (!isNaN(parsed.getTime())) return parsed;
    }
    return addDays(today, fallbackOffset);
}

/* ================= BỘ CHỌN SỐ PHÒNG & KHÁCH ================= */
const guestManagers = {};
const createDefaultRoom = () => ({ adults: 2, children: 0 });

function createGuestManager({ key, dropdownId, countId, listId, summaryId, adultsId, childrenId, jsonId, initialRooms }) {
    if (!$(dropdownId)) return null;

    let rooms = initialRooms?.length
        ? initialRooms.map(r => ({ adults: r.adults || 2, children: r.children || 0 }))
        : [createDefaultRoom()];

    const renderGuestRow = (idx, field, label, min, val) => `
        <div class="guest-row">
            <span>${label}</span>
            <div class="guest-controls">
                <button type="button" onclick="guestManagers.${key}.updateGuest(${idx}, '${field}', -1)" ${val <= min ? "disabled" : ""}>-</button>
                <span>${val}</span>
                <button type="button" onclick="guestManagers.${key}.updateGuest(${idx}, '${field}', 1)">+</button>
            </div>
        </div>
    `;

    const manager = {
        toggle(e) {
            e?.stopPropagation();
            $("bookingUserDropdown")?.classList.remove("open");
            $("datePickerOverlay")?.classList.remove("open");
            $(dropdownId).classList.toggle("active");
        },
        close() {
            $(dropdownId).classList.remove("active");
            manager.sync();
        },
        addRoom() {
            if (rooms.length >= 6) return;
            rooms.push(createDefaultRoom());
            manager.render();
        },
        removeRoom(idx) {
            if (rooms.length <= 1) return;
            rooms.splice(idx, 1);
            manager.render();
        },
        changeCount(delta) {
            delta > 0 ? manager.addRoom() : manager.removeRoom(rooms.length - 1);
        },
        updateGuest(idx, field, delta) {
            const [min, max] = field === "adults" ? [1, 6] : [0, 4];
            rooms[idx][field] = Math.max(min, Math.min(max, rooms[idx][field] + delta));
            manager.render();
        },
        sync() {
            const totalAdults = rooms.reduce((sum, r) => sum + r.adults, 0);
            const totalChildren = rooms.reduce((sum, r) => sum + r.children, 0);

            $(summaryId).innerText = `${rooms.length} phòng, ${totalAdults} người lớn${totalChildren ? `, ${totalChildren} trẻ em` : ""}`;
            $(adultsId).value = totalAdults;
            $(childrenId).value = totalChildren;
            $(jsonId).value = JSON.stringify(rooms);
        },
        render() {
            $(countId).innerText = rooms.length;
            $(listId).innerHTML = rooms.map((room, idx) => `
                <div class="room-criterion-item">
                    <div class="room-criterion-title">
                        <span>Phòng ${idx + 1}</span>
                        ${rooms.length > 1 ? `<button type="button" class="btn-remove-room" onclick="guestManagers.${key}.removeRoom(${idx})">XÓA</button>` : ""}
                    </div>
                    ${renderGuestRow(idx, "adults", "Số người lớn", 1, room.adults)}
                    ${renderGuestRow(idx, "children", `Số trẻ em <small style="display:block;font-size:11px;color:#64748B;">(Tối đa 12 tuổi)</small>`, 0, room.children)}
                </div>
            `).join("");
            manager.sync();
        },
        reset() {
            rooms = [createDefaultRoom()];
            manager.render();
        }
    };

    manager.render();
    guestManagers[key] = manager;
    return manager;
}

/* ================= LỊCH 2 THÁNG ================= */
const calendars = {};

function renderMonthGrid({ year, month, titleId, gridId, checkin, checkout, step, lang = "en", onSelect }) {
    $(titleId).innerText = lang === "vi" ? `Tháng ${month + 1} ${year}` : `${MONTH_NAMES_EN[month]} ${year}`;
    const grid = $(gridId);

    const startOffset = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const tIn = checkin?.getTime();
    const tOut = checkout?.getTime();

    const cellsHtml = Array(startOffset).fill('<div class="day-cell empty"></div>');

    for (let d = 1; d <= daysInMonth; d++) {
        const cellDate = new Date(year, month, d);
        const tCell = cellDate.getTime();

        if (cellDate < today) {
            cellsHtml.push(`<div class="day-cell disabled"><span>${d}</span></div>`);
            continue;
        }

        const classes = ["day-cell", "available"];
        if (tCell === tIn) classes.push("selected-start");
        if (tCell === tOut) classes.push("selected-end");
        if (tIn && tOut && tCell > tIn && tCell < tOut) classes.push("in-range");

        cellsHtml.push(`<div class="${classes.join(" ")}" data-time="${tCell}"><span>${d}</span><small>&bull;</small></div>`);
    }

    grid.innerHTML = cellsHtml.join("");

    grid.onmouseover = e => {
        if (step !== 1 || !tIn) return;
        const cell = e.target.closest(".day-cell.available");
        if (!cell) return;
        const hoverTime = Number(cell.dataset.time);
        grid.closest(".calendar-months-grid")?.querySelectorAll(".day-cell.available").forEach(c => {
            const tc = Number(c.dataset.time);
            c.classList.toggle("in-range", tc > tIn && tc <= hoverTime);
        });
    };

    grid.onclick = e => {
        const cell = e.target.closest(".day-cell.available");
        if (!cell) return;
        e.stopPropagation();
        onSelect(new Date(Number(cell.dataset.time)));
    };
}

function changeCalMonth(target, delta) {
    const cal = calendars[target];
    if (!cal) return;
    const next = new Date(cal.year, cal.month + delta, 1);
    cal.year = next.getFullYear();
    cal.month = next.getMonth();
    cal.render();
}

/* ================= MENU TÀI KHOẢN & ĐÓNG POPUP KHI CLICK NGOÀI ================= */
function toggleBookingUserMenu(e) {
    e.stopPropagation();
    $("guestDropdown")?.classList.remove("active");
    $("bookingUserDropdown")?.classList.toggle("open");
}

function openAuthFromUserMenu(type) {
    $("bookingUserDropdown")?.classList.remove("open");
    if (typeof openAuthModal === "function") openAuthModal(type);
}

document.addEventListener("click", e => {
    const guestPairs = [
        ["#guestField", "guestDropdown"],
        ["#qmGuestCol", "qmGuestDropdown"],
        ["#topGuestField", "topGuestDropdown"]
    ];
    guestPairs.forEach(([fieldSel, dropId]) => {
        if (!e.target.closest(fieldSel)) $(dropId)?.classList.remove("active");
    });
    $("bookingUserDropdown")?.classList.remove("open");
});