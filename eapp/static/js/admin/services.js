function openServiceModal(data = null) {
    document.getElementById('admSvcModalTitle').innerText = data
        ? `Cập nhật dịch vụ (${data.maDichVu})`
        : 'Thêm dịch vụ mới';
    document.getElementById('admSvcId').value = data ? data.maDichVu : '';
    document.getElementById('admSvcName').value = data ? data.tenDichVu : '';
    document.getElementById('admSvcCategory').value = data ? data.danhMuc : 'Đồ ăn và Thức uống';
    document.getElementById('admSvcPrice').value = data ? data.donGia : 100000;
    document.getElementById('admSvcUnit').value = data ? data.donViTinh : 'Lượt';
    document.getElementById('admSvcActive').value = data ? (data.trangThai ? '1' : '0') : '1';
    document.getElementById('admSvcDesc').value = data ? (data.moTa || '') : '';
    document.getElementById('admServiceModal').classList.add('open');
}

function openServiceModalFromBtn(btn) {
    openServiceModal({
        maDichVu: btn.dataset.id,
        tenDichVu: btn.dataset.name,
        danhMuc: btn.dataset.cat,
        donGia: Number(btn.dataset.price || 0),
        donViTinh: btn.dataset.unit || 'Lượt',
        moTa: btn.dataset.desc || '',
        trangThai: btn.dataset.active === '1'
    });
}

async function saveAdminService() {
    const payload = {
        maDichVu: document.getElementById('admSvcId').value,
        tenDichVu: document.getElementById('admSvcName').value,
        danhMuc: document.getElementById('admSvcCategory').value,
        donGia: document.getElementById('admSvcPrice').value,
        donViTinh: document.getElementById('admSvcUnit').value,
        trangThai: document.getElementById('admSvcActive').value === '1',
        moTa: document.getElementById('admSvcDesc').value
    };
    const res = await fetch('/admin/api/services/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const json = await res.json();
    alert(json.message);
    if (json.ok) location.reload();
}

async function deleteAdminService(maDichVu) {
    if (!confirm(`Bạn chắc chắn muốn xóa dịch vụ ${maDichVu}?`)) return;
    const res = await fetch('/admin/api/services/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maDichVu })
    });
    const json = await res.json();
    alert(json.message);
    if (json.ok) location.reload();
}