var $ = id => document.getElementById(id);
const pageEl = $("addonsPage");

const { checkin: CHECKIN = "", checkout: CHECKOUT = "", nights, rooms, services } = pageEl?.dataset || {};
const NIGHTS = Math.max(1, Number(nights || 1));
const SELECTED_ROOMS = JSON.parse(rooms || "[]");
const SERVICES = JSON.parse(services || "[]");

let activeRoomIndex = 0;
let activeCategory = "Đồ ăn và Thức uống";
const roomAddons = SELECTED_ROOMS.map(() => []);

const formatMoney = v => `${Math.round(v).toLocaleString("vi-VN")} VNĐ`;
const getRoomLabel = (room, idx) => `Phòng ${room.room_number || idx + 1}`;
const isServiceAdded = (roomIdx, maDichVu) => roomAddons[roomIdx]?.some(item => item.maDichVu === maDichVu);

function toggleServiceForActiveRoom(maDichVu) {
    const service = SERVICES.find(s => s.maDichVu === maDichVu);
    if (!service) return;

    const list = roomAddons[activeRoomIndex];
    const existingIdx = list.findIndex(item => item.maDichVu === maDichVu);

    if (existingIdx > -1) {
        list.splice(existingIdx, 1);
    } else {
        const soLuong = service.donViTinh === "đêm" ? NIGHTS : 1;
        list.push({
            room_number: SELECTED_ROOMS[activeRoomIndex].room_number || activeRoomIndex + 1,
            maDichVu: service.maDichVu,
            tenDichVu: service.tenDichVu,
            donGia: service.donGia,
            donViTinh: service.donViTinh,
            soLuong,
            total_price: service.donGia * soLuong
        });
    }
    renderAll();
}

function removeAddonFromRoom(roomIdx, maDichVu) {
    roomAddons[roomIdx] = roomAddons[roomIdx].filter(item => item.maDichVu !== maDichVu);
    renderAll();
}

function selectAddonRoom(idx) {
    activeRoomIndex = idx;
    renderAll();
}

function switchAddonCategory(category) {
    activeCategory = category;
    document.querySelectorAll(".cat-tab").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.category === category);
    });
    $("activeCategoryTitle").innerText = category;
    renderServiceCards();
}

function renderRoomPills() {
    $("roomPillsWrap").innerHTML = SELECTED_ROOMS.map((room, idx) => `
        <button type="button" class="room-pill-btn ${idx === activeRoomIndex ? "active" : ""}" onclick="selectAddonRoom(${idx})">
            ${getRoomLabel(room, idx)}
        </button>
    `).join("");
}

function buildServiceCardHtml(sv, isFeatured = false) {
    const added = isServiceAdded(activeRoomIndex, sv.maDichVu);
    const cardClass = isFeatured ? "featured-addon-card" : "addon-grid-card";
    const bodyClass = isFeatured ? "featured-addon-body" : "addon-grid-body";
    const infoHtml = isFeatured
        ? `<h3>${sv.tenDichVu}</h3><p>${sv.moTa}</p>`
        : `<h4>${sv.tenDichVu}</h4>`;

    return `
        <div class="${cardClass}">
            <img src="${sv.hinhAnh}" alt="${sv.tenDichVu}">
            <div class="${bodyClass}">
                <div>
                    ${infoHtml}
                    <button type="button" class="addon-detail-link" onclick="openAddonDetail('${sv.maDichVu}')">
                        XEM CHI TIẾT &rarr;
                    </button>
                </div>
                <div class="addon-card-footer">
                    <span class="addon-price-tag"><strong>${formatMoney(sv.donGia)}</strong> /${sv.donViTinh}</span>
                    <button type="button" class="btn-addon-toggle ${added ? "added" : ""}" onclick="toggleServiceForActiveRoom('${sv.maDichVu}')">
                        ${added ? "✓ ĐÃ THÊM" : "THÊM"}
                    </button>
                </div>
            </div>
        </div>
    `;
}

function renderServiceCards() {
    const filtered = SERVICES.filter(s => s.danhMuc === activeCategory);
    if (!filtered.length) {
        $("featuredAddonWrap").innerHTML = "";
        $("addonsGridWrap").innerHTML = `<p style="color:#64748B;">Chưa có dịch vụ trong danh mục này.</p>`;
        return;
    }

    const [featured, ...rest] = filtered;
    $("featuredAddonWrap").innerHTML = buildServiceCardHtml(featured, true);
    $("addonsGridWrap").innerHTML = rest.map(sv => buildServiceCardHtml(sv, false)).join("");
}

function renderSummary() {
    let roomSubtotal = 0;
    let addonsSubtotal = 0;

    $("summaryRoomsList").innerHTML = SELECTED_ROOMS.map((room, idx) => {
        const roomPrice = Number(room.total_price || 0);
        roomSubtotal += roomPrice;

        const addonsHtml = roomAddons[idx].map(addon => {
            addonsSubtotal += Number(addon.total_price || 0);
            return `
                <div class="summary-addon-item">
                    <div>
                        <span>${addon.tenDichVu}</span>
                        <button type="button" class="btn-remove-addon" onclick="removeAddonFromRoom(${idx}, '${addon.maDichVu}')">XÓA</button>
                    </div>
                    <span>${formatMoney(addon.total_price)}</span>
                </div>
            `;
        }).join("");

        return `
            <div class="summary-room-block">
                <div class="summary-room-row">
                    <span>${getRoomLabel(room, idx)}</span>
                    <span>${formatMoney(roomPrice)}</span>
                </div>
                <div class="summary-room-sub">${room.tenLoai}</div>
                ${addonsHtml}
            </div>
        `;
    }).join("");

    const subtotal = roomSubtotal + addonsSubtotal;
    const tax = Math.round(subtotal * 0.08);

    $("summarySubtotal").innerText = formatMoney(subtotal);
    $("summaryTax").innerText = formatMoney(tax);
    $("summaryGrandTotal").innerText = formatMoney(subtotal + tax);
}

function openAddonDetail(maDichVu) {
    const sv = SERVICES.find(s => s.maDichVu === maDichVu);
    if (!sv) return;

    const added = isServiceAdded(activeRoomIndex, sv.maDichVu);
    $("adModalImg").src = sv.hinhAnh;
    $("adModalCat").innerText = sv.danhMuc;
    $("adModalTitle").innerText = sv.tenDichVu;
    $("adModalDesc").innerText = sv.moTa;
    $("adModalPrice").innerText = `${formatMoney(sv.donGia)} / ${sv.donViTinh}`;

    const btn = $("adModalActionBtn");
    btn.className = `btn-addon-toggle ${added ? "added" : ""}`;
    btn.innerText = added ? "✓ ĐÃ THÊM" : "THÊM VÀO PHÒNG";
    btn.onclick = () => {
        toggleServiceForActiveRoom(sv.maDichVu);
        closeAddonDetail();
    };

    $("addonDetailOverlay").classList.add("open");
}

const closeAddonDetail = () => $("addonDetailOverlay").classList.remove("open");

function proceedToCheckout() {
    const params = new URLSearchParams({
        checkin: CHECKIN,
        checkout: CHECKOUT,
        rooms_selection: JSON.stringify(SELECTED_ROOMS),
        addons_selection: JSON.stringify(roomAddons.flat())
    });
    window.location.href = `/booking?${params}`;
}

function renderAll() {
    renderRoomPills();
    renderServiceCards();
    renderSummary();
}

if (pageEl) renderAll();