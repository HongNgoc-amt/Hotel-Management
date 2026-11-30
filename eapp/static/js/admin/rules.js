async function saveGeneralRules() {
    const payload = {
        soKhachToiDa: document.getElementById('ruleMaxGuests').value,
        tyLePhuThu: document.getElementById('ruleSurchargePct').value,
        soNgayDatTruocToiDa: document.getElementById('ruleMaxAdvanceDays').value
    };
    const res = await fetch('/admin/api/rules/general', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const json = await res.json();
    alert(json.message);
    if (json.ok) window.location.reload();
}

// --- LOẠI PHÒNG ---
function openRoomTypeModal(lp = null) {
    document.getElementById('modalAdmRtTitle').innerText = lp
        ? `Sửa loại phòng — ${lp.tenLoai}`
        : 'Thêm loại phòng mới';
    const idInp = document.getElementById('admRtId');
    idInp.value = lp ? lp.maLoaiPhong : '';
    idInp.disabled = Boolean(lp);
    document.getElementById('admRtName').value = lp ? lp.tenLoai : '';
    document.getElementById('admRtPrice').value = lp ? lp.donGia : 500000;
    document.getElementById('admRtCap').value = lp ? lp.sucChuaToiDa : document.getElementById('ruleMaxGuests').value;
    document.getElementById('admRtArea').value = lp ? lp.dienTich : 28;
    document.getElementById('admRtBed').value = lp ? lp.loaiGiuong : '1 giường đôi';
    document.getElementById('modalAdmRoomType').style.display = 'flex';
}

function openRoomTypeModalFromBtn(btn) {
    openRoomTypeModal({
        maLoaiPhong: btn.dataset.id,
        tenLoai: btn.dataset.name,
        donGia: Number(btn.dataset.price || 0),
        sucChuaToiDa: Number(btn.dataset.cap || 4),
        dienTich: Number(btn.dataset.area || 25),
        loaiGiuong: btn.dataset.bed || ''
    });
}

async function saveAdmRoomType() {
    const payload = {
        maLoaiPhong: document.getElementById('admRtId').value,
        tenLoai: document.getElementById('admRtName').value,
        donGia: document.getElementById('admRtPrice').value,
        sucChuaToiDa: document.getElementById('admRtCap').value,
        dienTich: document.getElementById('admRtArea').value,
        loaiGiuong: document.getElementById('admRtBed').value
    };
    const res = await fetch('/admin/api/room-types/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const json = await res.json();
    alert(json.message);
    if (json.ok) window.location.reload();
}

async function deleteRoomType(maLp) {
    if (!confirm(`Xác nhận xóa loại phòng ${maLp}?`)) return;
    const res = await fetch(`/admin/api/room-types/${maLp}/delete`, { method: 'POST' });
    const json = await res.json();
    alert(json.message);
    if (json.ok) window.location.reload();
}

// --- LOẠI KHÁCH ---
function openCustomerTypeModal(lk = null) {
    document.getElementById('modalAdmCtTitle').innerText = lk
        ? `Sửa loại khách — ${lk.tenLoaiKhach}`
        : 'Thêm loại khách mới';
    const idInp = document.getElementById('admCtId');
    idInp.value = lk ? lk.maLoaiKhach : '';
    idInp.disabled = Boolean(lk);
    document.getElementById('admCtName').value = lk ? lk.tenLoaiKhach : '';
    document.getElementById('admCtCoeff').value = lk ? lk.heSo : 1.0;
    document.getElementById('admCtSurcharge').value = lk ? lk.tyLePhuThu : 0;
    document.getElementById('modalAdmCustType').style.display = 'flex';
}

function openCustomerTypeModalFromBtn(btn) {
    openCustomerTypeModal({
        maLoaiKhach: btn.dataset.id,
        tenLoaiKhach: btn.dataset.name,
        heSo: Number(btn.dataset.coeff || 1.0),
        tyLePhuThu: Number(btn.dataset.surcharge || 0)
    });
}

async function saveAdmCustomerType() {
    const payload = {
        maLoaiKhach: document.getElementById('admCtId').value,
        tenLoaiKhach: document.getElementById('admCtName').value,
        heSo: document.getElementById('admCtCoeff').value,
        tyLePhuThu: document.getElementById('admCtSurcharge').value
    };
    const res = await fetch('/admin/api/customer-types/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const json = await res.json();
    alert(json.message);
    if (json.ok) window.location.reload();
}

async function deleteCustomerType(maLk) {
    if (!confirm(`Xác nhận xóa loại khách ${maLk}?`)) return;
    const res = await fetch(`/admin/api/customer-types/${maLk}/delete`, { method: 'POST' });
    const json = await res.json();
    alert(json.message);
    if (json.ok) window.location.reload();
}