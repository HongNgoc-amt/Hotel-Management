function filterAdminRooms() {
    const kw = document.getElementById('fltAdmRoomKw').value.trim().toLowerCase();
    const lp = document.getElementById('fltAdmRoomType').value;
    const st = document.getElementById('fltAdmRoomStatus').value;

    const filtered = AdminState.admRoomsData.filter(r => {
        if (lp && r.maLoaiPhong !== lp) return false;
        if (st && r.tinhTrang !== st) return false;
        if (kw && !`${r.maPhong} ${r.tenPhong} ${r.tenLoaiPhong} ${r.ghiChu}`.toLowerCase().includes(kw)) return false;
        return true;
    });

    document.getElementById('tbodyAdminRooms').innerHTML = filtered.length
        ? filtered.map((r, idx) => {
            const stCls = r.tinhTrang === 'Trống' ? 'st-trong'
                : (r.tinhTrang === 'Có khách' ? 'st-cokhach'
                    : (r.tinhTrang === 'Phòng bẩn' ? 'st-ban' : 'st-sua'));
            return `
                <tr>
                    <td>${idx + 1}</td>
                    <td><strong>${escAdm(r.maPhong)}</strong></td>
                    <td>${escAdm(r.tenPhong)}</td>
                    <td>${escAdm(r.tenLoaiPhong)}</td>
                    <td style="text-align:right; font-weight:600;">${Number(r.donGia || 0).toLocaleString('vi-VN')}đ</td>
                    <td style="text-align:center;"><span class="st-pill ${stCls}">${escAdm(r.tinhTrang)}</span></td>
                    <td>${escAdm(r.ghiChu || '-')}</td>
                    <td style="text-align:center;">
                        <button type="button" class="btn-adm btn-adm-light btn-adm-sm" onclick='openRoomModal(${JSON.stringify(r)})' title="Sửa phòng">
                            <i class="fa-solid fa-pen"></i>
                        </button>
                        <button type="button" class="btn-adm btn-adm-danger btn-adm-sm" onclick="deleteAdmRoom('${escAdm(r.maPhong)}')" title="Xóa phòng">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </td>
                </tr>`;
        }).join('')
        : '<tr><td colspan="8" style="text-align:center; color:#64748b; padding:18px;">Không tìm thấy phòng phù hợp.</td></tr>';

    document.getElementById('tbodyPrintRooms').innerHTML = filtered.map((r, idx) => `
        <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td>${escAdm(r.tenPhong)}</td>
            <td>${escAdm(r.tenLoaiPhong)}</td>
            <td style="text-align:right;">${Number(r.donGia || 0).toLocaleString('vi-VN')} VNĐ</td>
            <td style="text-align:center;">${escAdm(r.tinhTrang)}</td>
        </tr>
    `).join('');
}

function openRoomModal(room = null) {
    document.getElementById('modalAdmRoomTitle').innerText = room
        ? `Sửa thông tin phòng — ${room.tenPhong}`
        : 'Thêm phòng mới';
    document.getElementById('admRoomIsEdit').value = room ? '1' : '0';
    const idInput = document.getElementById('admRoomId');
    idInput.value = room ? room.maPhong : '';
    idInput.disabled = Boolean(room);
    document.getElementById('admRoomName').value = room ? room.tenPhong : '';
    if (room?.maLoaiPhong) document.getElementById('admRoomType').value = room.maLoaiPhong;
    document.getElementById('admRoomStatus').value = room ? room.tinhTrang : 'Trống';
    document.getElementById('admRoomNote').value = room ? (room.ghiChu || '') : '';
    document.getElementById('modalAdmRoom').style.display = 'flex';
}

async function saveAdmRoom() {
    const payload = {
        isEdit: document.getElementById('admRoomIsEdit').value === '1',
        maPhong: document.getElementById('admRoomId').value,
        tenPhong: document.getElementById('admRoomName').value,
        maLoaiPhong: document.getElementById('admRoomType').value,
        tinhTrang: document.getElementById('admRoomStatus').value,
        ghiChu: document.getElementById('admRoomNote').value
    };
    const res = await fetch('/admin/api/rooms/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const json = await res.json();
    alert(json.message);
    if (json.ok) window.location.reload();
}

async function deleteAdmRoom(maPhong) {
    if (!confirm(`Xác nhận xóa phòng ${maPhong}?`)) return;
    const res = await fetch(`/admin/api/rooms/${maPhong}/delete`, { method: 'POST' });
    const json = await res.json();
    alert(json.message);
    if (json.ok) window.location.reload();
}