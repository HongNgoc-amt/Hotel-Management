var $ = id => document.getElementById(id);
const rawMaxDays = $("booking-bar")?.dataset.maxAdvanceDays || "";
const MAX_CHECKIN_DATE = rawMaxDays !== "" ? addDays(today, Number(rawMaxDays)) : null;

const slides = [
    {
        img: "https://res.cloudinary.com/vlksypff/image/upload/v1795235858/16256-124035-f84181029_4K.webp",
        title: "Trải nghiệm nghỉ dưỡng bán cổ điển giữa lòng Đà Lạt",
        desc: "Nằm giữa không gian thông reo yên bình của phố núi, The Majestic Hotel kết hợp tinh tế nét kiến trúc bán cổ điển Pháp cùng sự hiếu khách ấm áp, mang đến kỳ nghỉ trọn vẹn cho bạn và gia đình."
    },
    {
        img: "https://res.cloudinary.com/vlksypff/image/upload/v1795235858/16256-124035-f80246455_4K.avif",
        title: "Kiến trúc sang trọng & tầm nhìn thung lũng",
        desc: "Chiêm ngưỡng toàn cảnh đồi thông xanh mát và làn sương sớm thơ mộng của Đà Lạt ngay từ ban công riêng tư tại mỗi gian phòng."
    },
    {
        img: "https://res.cloudinary.com/vlksypff/image/upload/v1795239788/tc3.webp",
        title: "Ẩm thực tinh hoa cao nguyên & quốc tế",
        desc: "Thưởng thức thực đơn đặc sản Đà Lạt tươi ngon cùng tinh hoa ẩm thực Á – Âu được chế biến tỉ mỉ bởi đội ngũ đầu bếp giàu kinh nghiệm."
    },
    {
        img: "https://res.cloudinary.com/vlksypff/image/upload/v1795239787/tc6.avif",
        title: "Hệ thống phòng nghỉ & Suite đẳng cấp",
        desc: "Không gian lưu trú được thiết kế tinh tế, hài hòa giữa nét cổ điển trang nhã và tiện nghi nghỉ dưỡng chuẩn 5 sao hiện đại."
    },
    {
        img: "https://res.cloudinary.com/vlksypff/image/upload/v1795239786/tc4.avif",
        title: "Không gian hội nghị & tiệc cưới ấn tượng",
        desc: "Sảnh tiệc rộng rãi cùng dịch vụ tổ chức chuyên nghiệp, đồng hành tạo nên những sự kiện, hội thảo và kỷ niệm đáng nhớ."
    },
    {
        img: "https://res.cloudinary.com/vlksypff/image/upload/v1795239876/tc7.avif",
        title: "Chốn dừng chân bình yên giữa cao nguyên",
        desc: "Thư giãn trong bầu không khí se lạnh đặc trưng và tận hưởng vẻ đẹp lãng mạn vượt thời gian của thành phố ngàn hoa."
    }
];

slides.forEach(s => { new Image().src = s.img; });

let currentSlide = 0;
let slideInterval;

function changeSlide(index) {
    currentSlide = (index + slides.length) % slides.length;
    const { img, title, desc } = slides[currentSlide];

    const slideImg = $("heroSlideImg");
    if (slideImg && slideImg.getAttribute("src") !== img) {
        slideImg.style.opacity = "0.7";
        slideImg.src = img;
        slideImg.onload = () => { slideImg.style.opacity = "1"; };
        if (slideImg.complete) slideImg.style.opacity = "1";
    }

    if ($("heroTitle")) $("heroTitle").innerText = title;
    if ($("heroDesc")) $("heroDesc").innerText = desc;
    document.querySelectorAll(".indicator-bar").forEach((bar, i) => bar.classList.toggle("active", i === currentSlide));

    clearInterval(slideInterval);
    slideInterval = setInterval(() => changeSlide(currentSlide + 1), 4500);
}

const stepHeroSlide = delta => changeSlide(currentSlide + delta);
if ($("heroSlideImg")) changeSlide(0);

const initGuestPicker = (key, prefix = "") => {
    const id = name => prefix ? `${prefix}${name[0].toUpperCase()}${name.slice(1)}` : name;
    return createGuestManager({
        key,
        dropdownId: id("guestDropdown"),
        countId: id("totalRoomsCount"),
        listId: id("roomCriteriaList"),
        summaryId: id("guestSummary"),
        adultsId: id("adultsInput"),
        childrenId: id("childrenInput"),
        jsonId: id("roomsJsonInput")
    });
};

initGuestPicker("main");
initGuestPicker("qm", "qm");

let checkinDate = parseYMD($("checkinInput")?.value, 0);
let checkoutDate = parseYMD($("checkoutInput")?.value, 1);
if (checkoutDate <= checkinDate) checkoutDate = addDays(checkinDate, 1);

const mainCal = {
    step: 0,
    year: checkinDate.getFullYear(),
    month: checkinDate.getMonth(),
    sync() {
        $("checkinDisplay").innerText = toDMY(checkinDate);
        $("checkinInput").value = toYMD(checkinDate);
        if (checkoutDate) {
            $("checkoutDisplay").innerText = toDMY(checkoutDate);
            $("checkoutInput").value = toYMD(checkoutDate);
        }
    },
    render() {
        const next = new Date(this.year, this.month + 1, 1);
        const common = {
            checkin: checkinDate,
            checkout: checkoutDate,
            step: this.step,
            maxCheckinDate: MAX_CHECKIN_DATE,
            onSelect: handleMainDateSelect
        };
        renderMonthGrid({ ...common, year: this.year, month: this.month, titleId: "calTitleLeft", gridId: "calDaysLeft" });
        renderMonthGrid({ ...common, year: next.getFullYear(), month: next.getMonth(), titleId: "calTitleRight", gridId: "calDaysRight" });
    }
};
calendars.main = mainCal;
mainCal.sync();

function handleMainDateSelect(pickedDate) {
    if (mainCal.step === 0 || pickedDate <= checkinDate) {
        if (MAX_CHECKIN_DATE && pickedDate > MAX_CHECKIN_DATE) return;
        checkinDate = pickedDate;
        checkoutDate = null;
        mainCal.step = 1;
        $("calPromptText").innerText = "Select the check-out date";
    } else {
        checkoutDate = pickedDate;
        mainCal.step = 0;
        setTimeout(() => $("datePickerOverlay").classList.remove("open"), 180);
    }
    mainCal.sync();
    mainCal.render();
}

function openDatePicker(mode) {
    $("guestDropdown")?.classList.remove("active");
    $("bookingUserDropdown")?.classList.remove("open");

    mainCal.year = checkinDate.getFullYear();
    mainCal.month = checkinDate.getMonth();
    mainCal.step = mode === "checkout" && checkinDate ? 1 : 0;
    $("calPromptText").innerText = mainCal.step ? "Select the check-out date" : "Select the check-in date";

    mainCal.render();
    $("datePickerOverlay").classList.add("open");
}

function closeDatePicker() {
    if (!checkoutDate) {
        checkoutDate = addDays(checkinDate, 1);
        mainCal.sync();
    }
    $("datePickerOverlay").classList.remove("open");
}

const qmCal = {
    checkin: addDays(today, 0),
    checkout: addDays(today, 1),
    step: 0,
    year: today.getFullYear(),
    month: today.getMonth(),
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

    qmCal.checkin = new Date(checkinDate.getTime());
    qmCal.checkout = checkoutDate ? new Date(checkoutDate.getTime()) : addDays(qmCal.checkin, 1);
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

function scrollRoomShowcase(direction) {
    const track = $("roomShowcaseTrack");
    if (!track) return;
    const card = track.querySelector(".rt-overlay-card");
    track.scrollBy({ left: direction * (card ? card.offsetWidth + 20 : 320), behavior: "smooth" });
}

function setCardPhoto(e, card, index) {
    e?.stopPropagation();
    const images = JSON.parse(card?.dataset.images || "[]");
    if (!images.length) return;

    const safeIdx = ((index % images.length) + images.length) % images.length;
    card.dataset.imgIndex = safeIdx;

    const imgEl = card.querySelector(".rt-overlay-card-img");
    if (imgEl) imgEl.src = images[safeIdx];
    card.querySelectorAll(".rt-card-dot").forEach((dot, i) => dot.classList.toggle("active", i === safeIdx));
}

const cycleCardPhoto = card => card && setCardPhoto(null, card, Number(card.dataset.imgIndex || 0) + 1);

let detailModalState = { images: [], index: 0 };

function renderDetailModalPhoto() {
    const { images, index } = detailModalState;
    if (!images.length) return;

    $("rdMainImg").src = images[index];
    $("rdPhotoCounter").innerText = `${index + 1}/${images.length}`;
    $("rdPrevBtn").disabled = $("rdNextBtn").disabled = images.length <= 1;
}

function openRoomDetailModal(e, card) {
    e?.stopPropagation();
    if (!card) return;

    const { roomId = "", roomName = "", area, guests, bed, desc = "" } = card.dataset;
    const images = JSON.parse(card.dataset.images || "[]");
    const attrs = JSON.parse(card.dataset.attrs || "{}");

    detailModalState = {
        images: images.length ? images : [card.querySelector("img")?.src || ""],
        index: Number(card.dataset.imgIndex || 0)
    };

    $("rdTitle").innerText = roomName;
    $("rdDesc").innerText = desc;
    $("rdBadges").innerHTML = [area, guests, bed, attrs.huongNhin]
        .filter(Boolean)
        .map(text => `<span class="rd-spec-pill">${text}</span>`)
        .join("");
    $("rdAmenities").innerHTML = (Array.isArray(attrs.tienIch) ? attrs.tienIch : [])
        .map(item => `<li>${item}</li>`)
        .join("");

    const bookBtn = $("rdBookBtn");
    bookBtn.dataset.roomId = roomId;
    bookBtn.dataset.roomName = roomName;

    renderDetailModalPhoto();
    $("roomDetailModalOverlay").classList.add("open");
}

const closeRoomDetailModal = () => $("roomDetailModalOverlay")?.classList.remove("open");

function stepDetailPhoto(delta) {
    const len = detailModalState.images.length;
    if (len <= 1) return;
    detailModalState.index = (detailModalState.index + delta + len) % len;
    renderDetailModalPhoto();
}

function bookFromDetailModal(btn) {
    closeRoomDetailModal();
    openQuickRoomModal(btn);
}

document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
        closeRoomDetailModal();
        closeQuickRoomModal();
    }
});