var $ = id => document.getElementById(id);
const GALLERY_IMAGES = JSON.parse($("diningPage")?.dataset.gallery || "[]");
let galleryIndex = 0;

/* ================= 1. LỌC NHÀ HÀNG & QUÁN BAR ================= */
function filterVenues(filterKey) {
    document.querySelectorAll(".dining-pill").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.filter === filterKey);
    });
    document.querySelectorAll(".venue-card").forEach(card => {
        card.classList.toggle("hidden", filterKey !== "ALL" && card.dataset.filterKey !== filterKey);
    });
}

/* ================= 2. POPUP XEM NHANH / XEM THÊM NHÀ HÀNG ================= */
function openVenueModal(cardEl) {
    if (!cardEl) return;
    const { image = "", tags = "", name = "", desc = "", schedules = [], highlights = [] } = JSON.parse(cardEl.dataset.venue || "{}");

    $("vmImg").src = image;
    $("vmTags").innerText = tags;
    $("vmTitle").innerText = name;
    $("vmDesc").innerText = desc;
    $("vmSchedules").innerHTML = schedules
        .map(sc => `<div class="venue-schedule-item"><strong>${sc.label}</strong><span>${sc.time}</span></div>`)
        .join("");
    $("vmHighlights").innerHTML = highlights.map(item => `<li>${item}</li>`).join("");

    $("venueModalOverlay").classList.add("open");
}

const closeVenueModal = () => $("venueModalOverlay")?.classList.remove("open");

/* ================= 3. THƯ VIỆN HÌNH ẢNH LIGHTBOX ================= */
function updateGalleryView() {
    $("glMainImg").src = GALLERY_IMAGES[galleryIndex];
    $("glCounter").innerText = `${galleryIndex + 1} / ${GALLERY_IMAGES.length}`;
}

function openDiningGallery(startIndex = 0) {
    if (!GALLERY_IMAGES.length) return;
    galleryIndex = (startIndex + GALLERY_IMAGES.length) % GALLERY_IMAGES.length;
    updateGalleryView();
    $("galleryModalOverlay").classList.add("open");
}

const stepDiningGallery = delta => openDiningGallery(galleryIndex + delta);
const closeDiningGallery = () => $("galleryModalOverlay")?.classList.remove("open");

document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
        closeVenueModal();
        closeDiningGallery();
    } else if ($("galleryModalOverlay")?.classList.contains("open")) {
        if (e.key === "ArrowLeft") stepDiningGallery(-1);
        if (e.key === "ArrowRight") stepDiningGallery(1);
    }
});