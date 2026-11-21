var $ = id => document.getElementById(id);

const listEl = $("roomListContainer");
const {
    roomTypes,
    roomsCriteria,
    checkin: CHECKIN = "",
    checkout: CHECKOUT = "",
    nights,
    preferredRoomId: PREFERRED_ROOM_ID = "",
    preferredRoomName: PREFERRED_ROOM_NAME = ""
} = listEl?.dataset || {};

const ROOM_TYPES = JSON.parse(roomTypes || "[]");
const ROOMS_CRITERIA = JSON.parse(roomsCriteria || "[]");
const NIGHTS = Math.max(1, Number(nights || 1));

/* ================= 1. BỘ CHỌN KHÁCH & LỊCH THANH TÌM KIẾM ================= */
createGuestManager({
    key: "search",
    dropdownId: "topGuestDropdown",
    countId: "totalRoomsCount",
    listId: "roomCriteriaList",
    summaryId: "topGuestSummary",
    adultsId: "adultsInput",
    childrenId: "childrenInput",
    jsonId: "roomsJsonInput",
    initialRooms: ROOMS_CRITERIA
});

let checkinDate = parseYMD(CHECKIN, 0);
let checkoutDate = parseYMD(CHECKOUT, 1);
if (checkoutDate <= checkinDate) checkoutDate = addDays(checkinDate, 1);

const searchCal = {
    step: 0,
    year: checkinDate.getFullYear(),
    month: checkinDate.getMonth(),
    sync() {
        $("checkinInput").value = toYMD(checkinDate);
        if (!checkoutDate) return;
        $("checkoutInput").value = toYMD(checkoutDate);
        const diffNights = Math.max(1, Math.round((checkoutDate - checkinDate) / 86400000));
        $("topDateRangeDisplay").innerText = `${toDMY(checkinDate)} - ${toDMY(checkoutDate)} (${diffNights} đêm)`;
    },
    render() {
        const next = new Date(this.year, this.month + 1, 1);
        const common = { checkin: checkinDate, checkout: checkoutDate, step: this.step, lang: "vi", onSelect: handleSearchDateSelect };
        renderMonthGrid({ ...common, year: this.year, month: this.month, titleId: "calTitleLeft", gridId: "calDaysLeft" });
        renderMonthGrid({ ...common, year: next.getFullYear(), month: next.getMonth(), titleId: "calTitleRight", gridId: "calDaysRight" });
    }
};
calendars.search = searchCal;

function handleSearchDateSelect(pickedDate) {
    if (searchCal.step === 0 || pickedDate <= checkinDate) {
        checkinDate = pickedDate;
        checkoutDate = null;
        searchCal.step = 1;
        $("calPromptText").innerText = "Chọn ngày trả phòng";
    } else {
        checkoutDate = pickedDate;
        searchCal.step = 0;
        setTimeout(() => $("datePickerOverlay").classList.remove("open"), 180);
    }
    searchCal.sync();
    searchCal.render();
}

function openDatePicker() {
    $("topGuestDropdown")?.classList.remove("active");
    searchCal.year = checkinDate.getFullYear();
    searchCal.month = checkinDate.getMonth();
    searchCal.step = 0;
    $("calPromptText").innerText = "Chọn ngày nhận phòng";
    searchCal.render();
    $("datePickerOverlay").classList.add("open");
}

function closeDatePicker() {
    if (!checkoutDate) {
        checkoutDate = addDays(checkinDate, 1);
        searchCal.sync();
    }
    $("datePickerOverlay").classList.remove("open");
}

/* ================= 2. TRÌNH XEM NHIỀU ẢNH PHÒNG (LIGHTBOX GALLERY) ================= */
let galleryState = { images: [], index: 0, title: "" };

function ensureGalleryModal() {
    if ($("roomGalleryLightbox")) return;
    const modal = document.createElement("div");
    modal.id = "roomGalleryLightbox";
    modal.style.cssText = "display:none;position:fixed;inset:0;background:rgba(15,23,42,0.88);z-index:9999;align-items:center;justify-content:center;padding:20px;";
    modal.innerHTML = `
        <div style="position:relative;max-width:900px;width:100%;text-align:center;color:#fff;" onclick="event.stopPropagation()">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                <strong id="lbRoomTitle" style="font-size:18px;"></strong>
                <div style="display:flex;align-items:center;gap:14px;">
                    <span id="lbCounter" style="font-size:13px;color:#CBD5E1;"></span>
                    <button type="button" onclick="closeRoomGallery()" style="background:none;border:none;color:#fff;font-size:26px;cursor:pointer;line-height:1;">&times;</button>
                </div>
            </div>
            <div style="position:relative;background:#0F172A;border-radius:10px;overflow:hidden;">
                <img id="lbMainImg" src="" alt="" style="width:100%;max-height:72vh;object-fit:contain;display:block;margin:0 auto;">
                <button type="button" id="lbPrevBtn" onclick="stepRoomGallery(-1)" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);background:rgba(0,0,0,0.55);color:#fff;border:none;width:40px;height:40px;border-radius:50%;cursor:pointer;font-size:18px;">&#10094;</button>
                <button type="button" id="lbNextBtn" onclick="stepRoomGallery(1)" style="position:absolute;right:12px;top:50%;transform:translateY(-50%);background:rgba(0,0,0,0.55);color:#fff;border:none;width:40px;height:40px;border-radius:50%;cursor:pointer;font-size:18px;">&#10095;</button>
            </div>
            <div id="lbThumbs" style="display:flex;gap:8px;justify-content:center;margin-top:12px;flex-wrap:wrap;"></div>
        </div>
    `;
    modal.addEventListener("click", closeRoomGallery);
    document.body.appendChild(modal);
}

function renderRoomGallery() {
    const { images, index, title } = galleryState;
    $("lbRoomTitle").innerText = title;
    $("lbMainImg").src = images[index];
    $("lbCounter").innerText = `${index + 1} / ${images.length}`;
    $("lbPrevBtn").style.display = $("lbNextBtn").style.display = images.length > 1 ? "block" : "none";

    $("lbThumbs").innerHTML = images.map((url, idx) => `
        <img src="${url}" onclick="setRoomGalleryIndex(${idx})"
             style="width:68px;height:48px;object-fit:cover;border-radius:6px;cursor:pointer;border:2px solid ${idx === index ? "#C5A059" : "transparent"};opacity:${idx === index ? "1" : "0.6"};">
    `).join("");
}

function openRoomGallery(maLoaiPhong, startIndex = 0) {
    const rt = ROOM_TYPES.find(r => r.maLoaiPhong === maLoaiPhong);
    if (!rt) return;
    const images = rt.danhSachAnh?.length ? rt.danhSachAnh : [rt.hinhAnh];

    ensureGalleryModal();
    galleryState = {
        images,
        index: ((startIndex % images.length) + images.length) % images.length,
        title: rt.tenLoai
    };
    renderRoomGallery();
    $("roomGalleryLightbox").style.display = "flex";
}

function closeRoomGallery() {
    const modal = $("roomGalleryLightbox");
    if (modal) modal.style.display = "none";
}

function stepRoomGallery(delta) {
    const len = galleryState.images.length;
    if (len <= 1) return;
    galleryState.index = (galleryState.index + delta + len) % len;
    renderRoomGallery();
}

function setRoomGalleryIndex(idx) {
    galleryState.index = idx;
    renderRoomGallery();
}

document.addEventListener("keydown", e => {
    if ($("roomGalleryLightbox")?.style.display !== "flex") return;
    if (e.key === "Escape") closeRoomGallery();
    if (e.key === "ArrowLeft") stepRoomGallery(-1);
    if (e.key === "ArrowRight") stepRoomGallery(1);
});

/* ================= 3. CHỌN PHÒNG TỪNG BƯỚC ================= */
let currentStep = 0;
const selections = new Array(ROOMS_CRITERIA.length).fill(null);
const formatMoney = amount => `${Math.round(amount).toLocaleString("vi-VN")} VNĐ`;

function getMaxAllowedStep() {
    const firstUnpicked = selections.findIndex(s => !s);
    return firstUnpicked === -1 ? selections.length - 1 : firstUnpicked;
}

function goToBookingPage() {
    const params = new URLSearchParams({
        checkin: CHECKIN,
        checkout: CHECKOUT,
        rooms_selection: JSON.stringify(selections)
    });

    if (selections.length === 1 && selections[0]) {
        const { maLoaiPhong, adults, children } = selections[0];
        params.set("ma_loai_phong", maLoaiPhong);
        params.set("adults", adults);
        params.set("children", children);
    }
    window.location.href = `/addons?${params}`;
}

function switchToStep(stepIndex) {
    if (stepIndex > getMaxAllowedStep()) return;
    currentStep = stepIndex;
    renderStep();
}

function selectRoomForCurrentStep(maLoaiPhong) {
    const roomType = ROOM_TYPES.find(r => r.maLoaiPhong === maLoaiPhong);
    const criterion = ROOMS_CRITERIA[currentStep];
    if (!roomType || !criterion) return;

    const isEditingCompleted = selections.every(Boolean);

    selections[currentStep] = {
        room_number: criterion.room_index,
        maLoaiPhong: roomType.maLoaiPhong,
        tenLoai: roomType.tenLoai,
        hinhAnh: roomType.hinhAnh,
        loaiGiuong: roomType.loaiGiuong,
        adults: criterion.adults,
        children: criterion.children,
        unit_price: roomType.unit_price,
        total_price: roomType.total_price
    };

    const countByType = {};
    selections.forEach((sel, i) => {
        if (!sel) return;
        const rt = ROOM_TYPES.find(r => r.maLoaiPhong === sel.maLoaiPhong);
        countByType[sel.maLoaiPhong] = (countByType[sel.maLoaiPhong] || 0) + 1;
        if (rt && countByType[sel.maLoaiPhong] > rt.available_count) {
            selections[i] = null;
        }
    });

    const nextUnpicked = selections.findIndex(s => !s);
    if (nextUnpicked === -1) {
        isEditingCompleted ? renderStep() : goToBookingPage();
    } else {
        currentStep = nextUnpicked;
        renderStep();
        window.scrollTo({ top: 120, behavior: "smooth" });
    }
}

function buildRoomCardHtml(rt, idx, { currentChosen, isFinalSelection, showPreferredDivider }) {
    const isAlreadySelected = currentChosen?.maLoaiPhong === rt.maLoaiPhong;
    const isPreferredMatch = Boolean(PREFERRED_ROOM_ID) && rt.maLoaiPhong === PREFERRED_ROOM_ID;
    const isHighlighted = isAlreadySelected || isPreferredMatch;

    const btnText = isAlreadySelected
        ? "ĐÃ CHỌN"
        : isFinalSelection
            ? "ĐẶT PHÒNG NGAY"
            : currentChosen
                ? "ĐỔI SANG PHÒNG NÀY"
                : "CHỌN PHÒNG NÀY";

    const photoCount = Array.isArray(rt.danhSachAnh) ? rt.danhSachAnh.length : 1;
    const attrs = rt.thuocTinh || {};
    const viewPerk = attrs.huongNhin ? `<span><i class="fa-regular fa-eye"></i> ${attrs.huongNhin}</span>` : "";
    const extraPerks = Array.isArray(attrs.tienIch)
        ? attrs.tienIch.slice(0, 2).map(item => `<span><i class="fa-solid fa-check"></i> ${item}</span>`).join("")
        : `<span><i class="fa-solid fa-mug-saucer"></i> Miễn phí ăn sáng</span>`;

    const sectionDividerHtml = showPreferredDivider
        ? idx === 0
            ? `<div class="search-section-label">Hạng phòng bạn đã chọn</div>`
            : idx === 1
                ? `<div class="search-section-label" style="margin-top: 10px;">Các hạng phòng phù hợp khác</div>`
                : ""
        : "";

    return `
        ${sectionDividerHtml}
        <div class="search-room-card ${isHighlighted ? "is-chosen-card" : ""}">
            <div class="search-room-img" style="cursor:pointer;" title="Bấm để xem bộ sưu tập ảnh" onclick="openRoomGallery('${rt.maLoaiPhong}', 0)">
                <img src="${rt.hinhAnh}" alt="${rt.tenLoai}">
                <span class="rooms-left-badge">Còn ${rt.remaining} phòng trống</span>
                ${photoCount > 1 ? `<span style="position:absolute;bottom:10px;right:10px;background:rgba(15,23,42,0.75);color:#fff;font-size:12px;padding:4px 8px;border-radius:4px;"><i class="fa-regular fa-images"></i> ${photoCount} ảnh</span>` : ""}
            </div>

            <div class="search-room-content">
                <div>
                    <div class="search-room-top">
                        <h3>${rt.tenLoai}</h3>
                        <div style="display:flex; align-items:center; gap:8px;">
                            ${isHighlighted ? '<span class="chosen-pill-badge">✓ Lựa chọn của bạn</span>' : ""}
                            <span class="room-area-tag"><i class="fa-solid fa-maximize"></i> ${rt.dienTich} m²</span>
                        </div>
                    </div>
                    <p class="search-room-desc">${rt.moTa}</p>
                    <div class="search-room-perks">
                        <span><i class="fa-solid fa-users"></i> Tối đa ${rt.max_capacity} khách</span>
                        <span><i class="fa-solid fa-bed"></i> ${rt.loaiGiuong}</span>
                        ${viewPerk}
                        ${extraPerks}
                    </div>
                </div>

                <div class="search-room-price-box">
                    <div class="price-details">
                        <span class="unit-price">${formatMoney(rt.unit_price)} / đêm</span>
                        <div class="total-price">Tổng ${NIGHTS} đêm: <strong>${formatMoney(rt.total_price)}</strong></div>
                    </div>
                    <button type="button"
                            class="btn-select-booking ${isAlreadySelected ? "btn-room-selected" : ""}"
                            ${isAlreadySelected ? "disabled" : ""}
                            onclick="selectRoomForCurrentStep('${rt.maLoaiPhong}')">
                        ${btnText}
                    </button>
                </div>
            </div>
        </div>
    `;
}

function renderStep() {
    if (!listEl || !ROOMS_CRITERIA.length) return;

    const criterion = ROOMS_CRITERIA[currentStep];
    const isMulti = ROOMS_CRITERIA.length > 1;
    const allSelected = selections.every(Boolean);
    const currentChosen = selections[currentStep];

    const proceedBtn = $("btnProceedAllBookings");
    if (proceedBtn) {
        proceedBtn.style.display = isMulti && allSelected ? "inline-block" : "none";
        proceedBtn.innerText = `ĐẶT PHÒNG NGAY (${selections.length} PHÒNG) →`;
    }

    if (isMulti) {
        const tabsEl = $("multiRoomTabs");
        const maxAllowedStep = getMaxAllowedStep();
        tabsEl.style.display = "flex";
        tabsEl.innerHTML = ROOMS_CRITERIA.map((r, idx) => {
            const isCurrent = idx === currentStep;
            const chosen = selections[idx];
            const statusClass = isCurrent ? "active" : chosen ? "completed" : idx <= maxAllowedStep ? "" : "disabled";
            const subLabel = chosen ? `✓ ${chosen.tenLoai}` : isCurrent ? "Đang chọn" : idx <= maxAllowedStep ? "Chọn phòng" : "Chờ chọn";

            return `
                <button type="button" class="room-step-tab ${statusClass}" onclick="switchToStep(${idx})">
                    <strong>Phòng ${r.room_index}</strong>
                    <span>${subLabel}</span>
                </button>
            `;
        }).join("");
    }

    const guestText = `${criterion.adults} người lớn, ${criterion.children} trẻ em`;
    $("activeRoomBanner").innerHTML = `
        <div class="banner-guest-badge">
            <i class="fa-solid fa-user"></i>
            <span>${isMulti ? `Bạn đặt phòng cho <strong>Phòng ${criterion.room_index}</strong>:` : "Tiêu chí tìm kiếm:"}
            <strong>${guestText}</strong></span>
        </div>
    `;

    const usedByOtherTabs = selections.reduce((acc, sel, idx) => {
        if (idx !== currentStep && sel) acc[sel.maLoaiPhong] = (acc[sel.maLoaiPhong] || 0) + 1;
        return acc;
    }, {});

    const totalGuestsNeeded = criterion.adults + criterion.children;
    const matchingRooms = ROOM_TYPES
        .map(rt => ({ ...rt, remaining: rt.available_count - (usedByOtherTabs[rt.maLoaiPhong] || 0) }))
        .filter(rt => rt.remaining > 0 && totalGuestsNeeded <= rt.max_capacity);

    if (!matchingRooms.length) {
        listEl.innerHTML = `
            <div class="empty-search-box">
                <i class="fa-regular fa-calendar-xmark"></i>
                <h3>Không còn hạng phòng phù hợp cho Phòng ${criterion.room_index} (${guestText})</h3>
                <p>Quý khách vui lòng đổi hạng phòng ở tab khác hoặc chọn lại ngày / số khách ở thanh phía trên rồi bấm <strong>TÌM KIẾM</strong>.</p>
            </div>
        `;
        return;
    }

    let topNoticeHtml = "";
    const orderedRooms = [...matchingRooms];

    if (PREFERRED_ROOM_ID) {
        const prefIndex = orderedRooms.findIndex(r => r.maLoaiPhong === PREFERRED_ROOM_ID);
        if (prefIndex !== -1) {
            const [prefRoom] = orderedRooms.splice(prefIndex, 1);
            orderedRooms.unshift(prefRoom);
        } else {
            topNoticeHtml = `
                <div class="preferred-soldout-notice">
                    <i class="fa-solid fa-circle-info"></i>
                    <span>
                        Hạng phòng <strong>${PREFERRED_ROOM_NAME || PREFERRED_ROOM_ID}</strong> hiện đã hết phòng trống (hoặc không phù hợp số khách) cho lựa chọn này.
                        Quý khách vui lòng tham khảo các hạng phòng phù hợp bên dưới.
                    </span>
                </div>
            `;
        }
    }

    const unpickedCount = selections.filter(s => !s).length;
    const cardCtx = {
        currentChosen,
        isFinalSelection: (unpickedCount === 1 && !currentChosen) || !isMulti,
        showPreferredDivider: Boolean(PREFERRED_ROOM_ID) && orderedRooms[0].maLoaiPhong === PREFERRED_ROOM_ID
    };

    listEl.innerHTML = topNoticeHtml + orderedRooms.map((rt, idx) => buildRoomCardHtml(rt, idx, cardCtx)).join("");
}

renderStep();