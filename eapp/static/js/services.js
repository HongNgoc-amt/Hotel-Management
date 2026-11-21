var $ = id => document.getElementById(id);

const SV_GALLERY = JSON.parse($("svPage")?.dataset.gallery || "[]");
let svGalleryIndex = 0;

/* 1. TRƯỢT DỊCH VỤ NỔI BẬT (< >) */
function scrollFeaturedServices(direction) {
    const track = $("svFeaturedTrack");
    if (!track) return;
    const card = track.querySelector(".sv-featured-card");
    track.scrollBy({ left: direction * (card ? card.offsetWidth + 18 : 320), behavior: "smooth" });
}

/* 2. POPUP "ĐỌC THÊM ->" */
function openServiceDetailModal(btn) {
    if (!btn) return;
    $("svDetailTitle").innerText = btn.dataset.title || "";
    $("svDetailBody").innerText = btn.dataset.detail || "";
    $("svDetailOverlay").classList.add("open");
}

const closeServiceDetailModal = () => $("svDetailOverlay")?.classList.remove("open");

/* 3. LIGHTBOX THƯ VIỆN HÌNH ẢNH */
function openSvGallery(startIndex = 0) {
    if (!SV_GALLERY.length) return;
    svGalleryIndex = (startIndex + SV_GALLERY.length) % SV_GALLERY.length;
    $("svGlMainImg").src = SV_GALLERY[svGalleryIndex];
    $("svGlCounter").innerText = `${svGalleryIndex + 1} / ${SV_GALLERY.length}`;
    $("svGalleryOverlay").classList.add("open");
}

const stepSvGallery = delta => openSvGallery(svGalleryIndex + delta);
const closeSvGallery = () => $("svGalleryOverlay")?.classList.remove("open");

document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
        closeServiceDetailModal();
        closeSvGallery();
    } else if ($("svGalleryOverlay")?.classList.contains("open")) {
        if (e.key === "ArrowLeft") stepSvGallery(-1);
        if (e.key === "ArrowRight") stepSvGallery(1);
    }
});