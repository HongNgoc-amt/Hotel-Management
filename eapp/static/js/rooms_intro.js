var $ = id => document.getElementById(id);
const rawMaxDays = $("roomShowcasePage")?.dataset.maxAdvanceDays || "";
const MAX_CHECKIN_DATE = rawMaxDays !== "" ? addDays(today, Number(rawMaxDays)) : null;

const RM_GALLERY = JSON.parse($("rmIntroPage")?.dataset.gallery || "[]");
let rmGalleryIndex = 0;

function openRmGallery(startIndex = 0) {
    if (!RM_GALLERY.length) return;
    rmGalleryIndex = (startIndex + RM_GALLERY.length) % RM_GALLERY.length;
    $("rmGlMainImg").src = RM_GALLERY[rmGalleryIndex];
    $("rmGlCounter").innerText = `${rmGalleryIndex + 1} / ${RM_GALLERY.length}`;
    $("rmGalleryOverlay").classList.add("open");
}

const stepRmGallery = delta => openRmGallery(rmGalleryIndex + delta);
const closeRmGallery = () => $("rmGalleryOverlay")?.classList.remove("open");

const roomsData = JSON.parse($("roomsDataJson")?.textContent || "[]");
const pageEl = $("roomShowcasePage");
const defaultCheckin = parseYMD(pageEl?.dataset.checkin, 0);
let defaultCheckout = parseYMD(pageEl?.dataset.checkout, 1);
if (defaultCheckout <= defaultCheckin) defaultCheckout = addDays(defaultCheckin, 1);

const DEFAULT_AMENITIES = [
    { icon: "fa-building", label: "Ban công hướng đồi thông" },
    { icon: "fa-bath", label: "Bồn tắm độc lập" },
    { icon: "fa-mug-hot", label: "Tiện nghi trà và cà phê" },
    { icon: "fa-tv", label: "Tivi màn hình phẳng" },
    { icon: "fa-wifi", label: "Wi-Fi miễn phí tốc độ cao" },
    { icon: "fa-vault", label: "Két sắt trong phòng" },
    { icon: "fa-snowflake", label: "Điều hòa hai chiều" },
    { icon: "fa-wheelchair", label: "Hỗ trợ lối đi thuận tiện" }
];

const idParam = new URLSearchParams(window.location.search).get("id");
const foundIdx = idParam ? roomsData.findIndex(r => String(r.id) === idParam) : -1;
let activeRoomIndex = foundIdx > -1 ? foundIdx : 0;
let activeImgIndex = 0;

function selectRoomTab(index, autoScroll = true) {
    if (!roomsData.length) return;
    activeRoomIndex = (index + roomsData.length) % roomsData.length;
    activeImgIndex = 0;

    const track = $("roomTabsTrack");
    document.querySelectorAll(".room-tab-card").forEach((card, i) => {
        const isActive = i === activeRoomIndex;
        card.classList.toggle("active", isActive);
        if (isActive && autoScroll && track) {
            const targetLeft = card.offsetLeft - track.offsetLeft - (track.clientWidth - card.clientWidth) / 2;
            track.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
        }
    });

    const room = roomsData[activeRoomIndex];
    $("detailTitle").innerText = room.name;
    $("detailPrice").innerText = room.price;
    $("badgeArea").innerText = room.area;
    $("badgeGuests").innerText = room.guests;
    $("badgeBed").innerText = room.bed;
    $("detailDesc").innerText = room.desc;

    const amenityItems = [
        ...(room.view ? [{ icon: "fa-mountain-sun", label: room.view }] : []),
        ...(Array.isArray(room.amenities) ? room.amenities.map(label => ({ icon: "fa-check", label })) : [])
    ];
    if (!amenityItems.length) amenityItems.push(...DEFAULT_AMENITIES);

    $("detailAmenitiesGrid").innerHTML = amenityItems
        .map(item => `<div class="amenity-item"><i class="fa-solid ${item.icon}"></i> ${item.label}</div>`)
        .join("");

    const bookBtn = $("btnBookRoomDetail");
    bookBtn.dataset.roomId = room.id;
    bookBtn.dataset.roomName = room.name;

    renderGallery();
}

function renderGallery() {
    if (!roomsData.length) return;
    const images = roomsData[activeRoomIndex].images?.length ? roomsData[activeRoomIndex].images : [""];
    $("detailMainImg").src = images[activeImgIndex];

    const dotsWrap = $("galleryDots");
    dotsWrap.innerHTML = images.length > 1
        ? images.map((_, i) => `<span class="gallery-dot ${i === activeImgIndex ? "active" : ""}" data-idx="${i}"></span>`).join("")
        : "";

    dotsWrap.onclick = e => {
        const dot = e.target.closest(".gallery-dot");
        if (!dot) return;
        activeImgIndex = Number(dot.dataset.idx);
        renderGallery();
    };
}

const stepRoom = delta => selectRoomTab(activeRoomIndex + delta);

selectRoomTab(activeRoomIndex, Boolean(idParam));

createGuestManager({
    key: "qm",
    dropdownId: "qmGuestDropdown",
    countId: "qmTotalRoomsCount",
    listId: "qmRoomCriteriaList",
    summaryId: "qmGuestSummary",
    adultsId: "qmAdultsInput",
    childrenId: "qmChildrenInput",
    jsonId: "qmRoomsJsonInput"
});

const qmCal = {
    checkin: new Date(defaultCheckin.getTime()),
    checkout: new Date(defaultCheckout.getTime()),
    step: 0,
    year: defaultCheckin.getFullYear(),
    month: defaultCheckin.getMonth(),
    sync() {
        $("qmCheckinInput").value = toYMD(this.checkin);
        if (this.checkout) {
            $("qmCheckoutInput").value = toYMD(this.checkout);
            const nights = Math.max(1, Math.round((this.checkout - this.checkin) / 86400000));
            $("qmDateDisplay").innerText = `${toDMY(this.checkin)} - ${toDMY(this.checkout)} (${nights} đêm)`;
        } else {
            $("qmDateDisplay").innerText = `${toDMY(this.checkin)} - Chọn ngày trả`;
        }
    },
    render() {
        const next = new Date(this.year, this.month + 1, 1);
        const common = {
            checkin: this.checkin,
            checkout: this.checkout,
            step: this.step,
            maxCheckinDate: MAX_CHECKIN_DATE,
            onSelect: handleQmDateSelect
        };
        renderMonthGrid({ ...common, year: this.year, month: this.month, titleId: "qmCalTitleLeft", gridId: "qmCalDaysLeft" });
        renderMonthGrid({ ...common, year: next.getFullYear(), month: next.getMonth(), titleId: "qmCalTitleRight", gridId: "qmCalDaysRight" });
    }
};
calendars.qm = qmCal;

function handleQmDateSelect(pickedDate) {
    if (qmCal.step === 0 || pickedDate <= qmCal.checkin) {
        if (MAX_CHECKIN_DATE && pickedDate > MAX_CHECKIN_DATE) return;
        qmCal.checkin = pickedDate;
        qmCal.checkout = null;
        qmCal.step = 1;
        $("qmPromptText").innerText = "Chọn ngày trả phòng";
    } else {
        qmCal.checkout = pickedDate;
        qmCal.step = 0;
        $("qmPromptText").innerText = "Đã chọn ngày. Bấm ĐẶT PHÒNG để tiếp tục";
    }
    qmCal.sync();
    qmCal.render();
}

function openQuickRoomModal(btn) {
    $("qmPreferredRoomInput").value = btn.dataset.roomId || "";
    $("qmRoomTitle").innerText = btn.dataset.roomName || "";

    qmCal.checkin = new Date(defaultCheckin.getTime());
    qmCal.checkout = new Date(defaultCheckout.getTime());
    qmCal.step = 0;
    qmCal.year = qmCal.checkin.getFullYear();
    qmCal.month = qmCal.checkin.getMonth();

    guestManagers.qm.reset();
    qmCal.sync();
    qmCal.render();

    $("qmPromptText").innerText = "Chọn ngày nhận phòng và ngày trả phòng";
    $("quickRoomModalOverlay").classList.add("open");
}

function closeQuickRoomModal() {
    $("quickRoomModalOverlay")?.classList.remove("open");
    $("qmGuestDropdown")?.classList.remove("active");
}

function prepareQuickModalSubmit() {
    if (!qmCal.checkout) {
        qmCal.checkout = addDays(qmCal.checkin, 1);
        qmCal.sync();
    }
    guestManagers.qm.sync();
}

document.addEventListener("keydown", e => {
    if ($("rmGalleryOverlay")?.classList.contains("open")) {
        if (e.key === "Escape") closeRmGallery();
        if (e.key === "ArrowLeft") stepRmGallery(-1);
        if (e.key === "ArrowRight") stepRmGallery(1);
    } else if (e.key === "Escape") {
        closeQuickRoomModal();
    }
});