var $ = id => document.getElementById(id);

const bkRoot = $("bkCheckoutPage");
const BASE_ROOM_PRICE = Number(bkRoot?.dataset.roomPrice || 2850000);
const NIGHTS_COUNT = Math.max(1, Number(bkRoot?.dataset.nights || 1));
const ROOMS_COUNT = Math.max(1, Number(bkRoot?.dataset.rooms || 1));

let promoDiscountRate = 0;
let addonPage = 0;
let showAllAddons = false;
const ADDONS_PER_PAGE = 3;

const formatVND = amount => `${Math.round(amount).toLocaleString("vi-VN")} VNĐ`;
const setText = (id, text) => { if ($(id)) $(id).innerText = text; };

function toggleEl(id, displayType = "block") {
    const el = $(id);
    if (!el) return false;
    const isHidden = el.style.display === "none";
    el.style.display = isHidden ? displayType : "none";
    return isHidden;
}

/* ================= 1. ĐỒNG HỒ ĐẾM NGƯỢC GIỮ PHÒNG 15 PHÚT ================= */
let holdSeconds = 14 * 60 + 59;
const countdownEl = $("bkCountdownText");

if (countdownEl) {
    const timer = setInterval(() => {
        if (holdSeconds <= 0) return clearInterval(timer);
        holdSeconds--;
        countdownEl.innerText = `${Math.floor(holdSeconds / 60)} phút ${String(holdSeconds % 60).padStart(2, "0")} giây`;
    }, 1000);
}

/* ================= 2. TÍNH GIÁ PHÒNG, TIỆN ÍCH & THUẾ REAL-TIME ================= */
function recalculateBookingTotal() {
    const baseTotal = BASE_ROOM_PRICE * NIGHTS_COUNT * ROOMS_COUNT;
    const selectedAddons = Array.from(document.querySelectorAll(".bk-addon-card.selected")).map(card => ({
        id: card.dataset.id,
        name: card.dataset.name,
        price: Number(card.dataset.price || 0),
        room_number: Number(card.dataset.roomNumber || 1),
        qty: Number(card.dataset.qty || 1)
    }));

    const addonsTotal = selectedAddons.reduce((sum, item) => sum + item.price, 0);
    const linesContainer = $("bkDynamicAddonLines");
    if (linesContainer) {
        linesContainer.innerHTML = selectedAddons
            .map(item => `<div class="bk-line-item"><span>${item.name}</span><span>${formatVND(item.price)}</span></div>`)
            .join("");
    }

    const discountAmount = Math.round((baseTotal + addonsTotal) * promoDiscountRate);
    const promoLine = $("bkPromoLine");
    if (promoLine) {
        promoLine.style.display = discountAmount > 0 ? "flex" : "none";
        setText("bkPromoDiscountText", `-${formatVND(discountAmount)}`);
    }

    const roomSubtotal = Math.max(0, baseTotal + addonsTotal - discountAmount);
    const taxAmount = Math.round(roomSubtotal * 0.1);
    const grandTotal = roomSubtotal + taxAmount;

    setText("bkRoomSubtotalText", formatVND(roomSubtotal));
    setText("bkTaxAmountText", formatVND(taxAmount));
    setText("bkGrandTotalText", formatVND(grandTotal));

    if ($("bkSelectedAddonsInput")) $("bkSelectedAddonsInput").value = JSON.stringify(selectedAddons);
    if ($("bkTotalAmountInput")) $("bkTotalAmountInput").value = grandTotal;
}

/* ================= 3. TIỆN ÍCH BỔ SUNG & PHÂN TRANG < 1/2 > ================= */
function setAddonState(card, selected) {
    if (!card) return;
    card.classList.toggle("selected", selected);
    const cb = card.querySelector(".bk-addon-checkbox");
    if (cb) cb.checked = selected;
    recalculateBookingTotal();
}

const addAddonFromBtn = btn => setAddonState(btn.closest(".bk-addon-card"), true);
const toggleAddonCard = checkbox => setAddonState(checkbox.closest(".bk-addon-card"), checkbox.checked);

function renderAddonCarousel() {
    const cards = Array.from(document.querySelectorAll(".bk-addon-card"));
    if (!cards.length) return;

    const totalPages = Math.ceil(cards.length / ADDONS_PER_PAGE);
    addonPage = (addonPage + totalPages) % totalPages;
    const start = addonPage * ADDONS_PER_PAGE;

    cards.forEach((card, idx) => {
        const visible = showAllAddons || (idx >= start && idx < start + ADDONS_PER_PAGE);
        card.style.display = visible ? "flex" : "none";
    });

    setText("bkAddonPageIndicator", `${addonPage + 1}/${totalPages}`);
}

function changeAddonPage(delta) {
    addonPage += delta;
    renderAddonCarousel();
}

function toggleShowAllAddons() {
    showAllAddons = !showAllAddons;
    setText("btnToggleAllAddons", showAllAddons ? "THU GỌN TIỆN ÍCH" : "CHỈNH SỬA TIỆN ÍCH BỔ SUNG");
    const nav = $("bkAddonPagination");
    if (nav) nav.style.display = showAllAddons ? "none" : "inline-flex";
    renderAddonCarousel();
}

/* ================= 4. CÁC TƯƠNG TÁC MỞ RỘNG TRÊN FORM ================= */
const toggleMoreGuestFields = () => toggleEl("bkExtraGuestFields", "grid");
const togglePromoBox = () => toggleEl("bkPromoBox", "flex");
const toggleBedSelect = () => toggleEl("bkBedDrawer");
const toggleNoteDrawer = () => toggleEl("bkNoteDrawer");

function toggleCardBox() {
    const method = document.querySelector('input[name="payment_method"]:checked')?.value;
    const cardInputs = $("bkCardInputs");
    if (cardInputs) cardInputs.style.display = method === "guarantee" ? "grid" : "none";
}

function applyPromoCode() {
    const code = ($("bkPromoCodeInput")?.value || "").trim().toUpperCase();
    if (!code) return;
    promoDiscountRate = 0.10;
    setText("bkPromoMsg", `Đã áp dụng mã ưu đãi "${code}" (-10%).`);
    recalculateBookingTotal();
}

function updateBedPreference(val) {
    setText("bkBedLabel", val);
    setText("bkBedText", val);
}

function togglePriceDetail() {
    const isOpen = toggleEl("bkPriceDetailBody");
    const arrow = $("bkPriceArrow");
    if (arrow) arrow.className = `fa-solid fa-chevron-${isOpen ? "up" : "down"}`;
}

/* ================= 5. KIỂM TRA HỢP LỆ EMAIL & SĐT TRƯỚC KHI GỬI ================= */
function initBookingFormValidation() {
    const bookingForm = bkRoot?.querySelector('form[action="/booking/confirm"]');
    if (!bookingForm) return;

    const emailInput = $("bkEmail");
    const phoneInput = $("bkPhone");
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    const phoneRegex = /^(0|\+84)[35789][0-9]{8}$/;

    // Xóa thông báo lỗi ngay khi người dùng bắt đầu sửa lại
    emailInput?.addEventListener("input", () => emailInput.setCustomValidity(""));
    phoneInput?.addEventListener("input", () => phoneInput.setCustomValidity(""));

    bookingForm.addEventListener("submit", function (e) {
        recalculateBookingTotal();

        if (emailInput) {
            const emailVal = emailInput.value.trim();
            if (!emailRegex.test(emailVal)) {
                e.preventDefault();
                emailInput.setCustomValidity("Vui lòng nhập email đúng định dạng (VD: ten@gmail.com).");
                emailInput.reportValidity();
                return;
            }
            emailInput.setCustomValidity("");
        }

        if (phoneInput) {
            const phoneVal = phoneInput.value.replace(/\s+/g, "");
            if (!phoneRegex.test(phoneVal)) {
                e.preventDefault();
                // Nếu ô SĐT đang nằm trong khối ẩn thì tự mở ra trước khi báo lỗi
                const extraBox = $("bkExtraGuestFields");
                if (extraBox && extraBox.style.display === "none") {
                    extraBox.style.display = "grid";
                }
                phoneInput.setCustomValidity("Số điện thoại không hợp lệ! Vui lòng nhập đúng 10 số (VD: 0901234567).");
                phoneInput.reportValidity();
                return;
            }
            phoneInput.setCustomValidity("");
        }
    });
}

if (bkRoot) {
    renderAddonCarousel();
    recalculateBookingTotal();
    initBookingFormValidation();
}