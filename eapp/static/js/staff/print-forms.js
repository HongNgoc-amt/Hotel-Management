const RULES_CFG = Object.assign({
    tyLePhuThu: 25,
    heSoNuocNgoai: 1.5,
    soKhachToiDa: 4,
    soKhachChuan: 2
}, window.HOTEL_RULES || {});

let RELOAD_ON_VIEW_CLOSE = false;

function escHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

function closeViewModal() {
    if (RELOAD_ON_VIEW_CLOSE) {
        RELOAD_ON_VIEW_CLOSE = false;
        window.location.reload();
        return;
    }
    closeModals();
}

function printHtmlSheet(areaId, titleText) {
    const el = document.getElementById(areaId);
    if (!el) return window.print();
    const w = window.open('', '_blank', 'width=850,height=650');
    if (!w) return window.print();
    w.document.write(`
        <!DOCTYPE html>
        <html lang="vi">
        <head>
            <meta charset="UTF-8">
            <title>${escHtml(titleText)}</title>
            <style>
                body { font-family: "Times New Roman", Times, serif; padding: 24px; color: #000; }
                table { width: 100%; border-collapse: collapse; font-size: 15px; }
                th, td { border: 1px solid #000; padding: 8px 10px; }
                @media print { body { padding: 0; } }
            </style>
        </head>
        <body>${el.innerHTML}</body>
        </html>
    `);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); w.close(); }, 200);
}

// Dựng bảng mẫu PHIẾU THUÊ PHÒNG chuẩn (dùng chung cho Nhận phòng mới, Cập nhật phiếu & Tab Hóa đơn)
function buildRentalFormTableHtml(data) {
    const guests = (data.guests && data.guests.length) ? data.guests : [];
    const multiRoom = (data.rooms && data.rooms.length > 1);
    const minRows = Math.max(3, guests.length);
    let rowsHtml = '';

    for (let i = 0; i < minRows; i++) {
        const g = guests[i] || {};
        const loaiText = g.hoTen
            ? (g.loaiKhach || ((g.loaiKhachCode === 'NUOC_NGOAI' || g.loaiKhach === 'NUOC_NGOAI') ? 'Khách nước ngoài' : 'Khách nội địa'))
            : '';
        const nameText = g.hoTen
            ? `${escHtml(g.hoTen)}${multiRoom && g.tenPhong ? ` <span style="font-size:12px; color:#334155;">(${escHtml(g.tenPhong)})</span>` : ''}`
            : '';
        rowsHtml += `
            <tr>
                <td style="border:1px solid #000; padding:8px; text-align:center;">${i + 1}</td>
                <td style="border:1px solid #000; padding:8px;">${nameText}</td>
                <td style="border:1px solid #000; padding:8px; text-align:center;">${escHtml(loaiText)}</td>
                <td style="border:1px solid #000; padding:8px; text-align:center;">${escHtml(g.cmnd || '')}</td>
                <td style="border:1px solid #000; padding:8px;">${escHtml(g.diaChi || '')}</td>
            </tr>
        `;
    }

    return `
        <table style="width:100%; border-collapse:collapse; font-size:15px; color:#000; font-family:'Times New Roman', Times, serif;">
            <tr>
                <td colspan="5" style="border:1px solid #000; padding:10px; text-align:center; font-size:17px; font-weight:bold; letter-spacing:0.3px;">
                    PHIẾU THUÊ PHÒNG
                </td>
            </tr>
            <tr>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px; width:46%;">
                    Các phòng thuê: <strong>${escHtml(data.phongText || data.roomsText || '')}</strong>
                </td>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px; width:54%;">
                    Ngày nhận phòng: <strong>${escHtml(data.ngayDen || data.ngayNhan || '')}</strong>
                </td>
            </tr>
            <tr>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px;">
                    Ngày trả phòng: <strong>${escHtml(data.ngayDi || data.ngayTra || '')}</strong>
                </td>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px;"></td>
            </tr>
            <tr>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:55px; font-weight:normal;">STT</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:26%; font-weight:normal;">Khách hàng</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:19%; font-weight:normal;">Loại khách</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:21%; font-weight:normal;">CMND</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; font-weight:normal;">Địa chỉ</th>
            </tr>
            ${rowsHtml}
        </table>
    `;
}

// Dựng bảng mẫu PHIẾU ĐẶT PHÒNG chuẩn để xem & xuất in từ danh sách đặt phòng
function buildBookingFormTableHtml(b) {
    const lines = (b.lines && b.lines.length) ? b.lines : [];
    const minRows = Math.max(3, lines.length);
    let rowsHtml = '';

    for (let i = 0; i < minRows; i++) {
        const ln = lines[i];
        let phongDesc = '';
        let slText = '';
        let donGiaText = '';
        let thanhTienText = '';

        if (ln) {
            const lpObj = (typeof LOAI_PHONGS_MAP !== 'undefined' && LOAI_PHONGS_MAP[ln.maLoaiPhong]) || null;
            const rmObj = ln.maPhong ? ROOMS_MAP[ln.maPhong] : null;
            phongDesc = rmObj
                ? `${rmObj.tenPhong} (${rmObj.tenLoaiPhong})`
                : (lpObj ? lpObj.tenLoai : (ln.maLoaiPhong || b.phongText || ''));
            if (ln.services && ln.services.length) {
                phongDesc += ` — DV: ${ln.services.join(', ')}`;
            }
            const qty = Number(ln.soLuong || 1);
            const dg = Number(ln.donGia || 0);
            slText = String(qty);
            donGiaText = dg ? dg.toLocaleString('vi-VN') + 'đ' : '';
            thanhTienText = dg ? (dg * qty).toLocaleString('vi-VN') + 'đ' : '';
        }

        rowsHtml += `
            <tr>
                <td style="border:1px solid #000; padding:8px; text-align:center;">${i + 1}</td>
                <td style="border:1px solid #000; padding:8px;">${escHtml(phongDesc)}</td>
                <td style="border:1px solid #000; padding:8px; text-align:center;">${escHtml(slText)}</td>
                <td style="border:1px solid #000; padding:8px; text-align:right;">${escHtml(donGiaText)}</td>
                <td style="border:1px solid #000; padding:8px; text-align:right;">${escHtml(thanhTienText)}</td>
            </tr>
        `;
    }

    const tongTienStr = Number(b.tongTien || 0).toLocaleString('vi-VN') + ' VNĐ';
    const datTruocStr = Number(b.datTruoc || 0).toLocaleString('vi-VN') + ' VNĐ';

    return `
        <table style="width:100%; border-collapse:collapse; font-size:15px; color:#000; font-family:'Times New Roman', Times, serif;">
            <tr>
                <td colspan="5" style="border:1px solid #000; padding:10px; text-align:center; font-size:17px; font-weight:bold; letter-spacing:0.3px;">
                    PHIẾU ĐẶT PHÒNG (${escHtml(b.maPhieuDat || '')})
                </td>
            </tr>
            <tr>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px;">
                    Khách hàng: <strong>${escHtml(b.khachHang || '')}</strong>
                </td>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px;">
                    Điện thoại: <strong>${escHtml(b.soDienThoai || '')}</strong>
                </td>
            </tr>
            <tr>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px;">
                    Ngày nhận phòng: <strong>${escHtml(b.ngayDen || '')}</strong>
                </td>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px;">
                    Ngày trả phòng: <strong>${escHtml(b.ngayDi || '')}</strong>
                </td>
            </tr>
            <tr>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px;">
                    Số khách: <strong>${escHtml(b.nguoiText || '2/0')}</strong> (Người lớn/Trẻ em)
                </td>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px;">
                    Trạng thái: <strong>${escHtml(b.trangThaiLabel || '')}</strong>
                </td>
            </tr>
            <tr>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:55px; font-weight:normal;">STT</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; font-weight:normal;">Phòng / Loại phòng &amp; Dịch vụ</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:65px; font-weight:normal;">SL</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:130px; font-weight:normal;">Đơn giá</th>
                <th style="border:1px solid #000; padding:8px; text-align:center; width:140px; font-weight:normal;">Thành tiền</th>
            </tr>
            ${rowsHtml}
            <tr>
                <td colspan="3" style="border:1px solid #000; padding:8px 10px;">
                    Đặt trước (Cọc): <strong>${datTruocStr}</strong>
                </td>
                <td colspan="2" style="border:1px solid #000; padding:8px 10px; text-align:right;">
                    Tổng tiền dự kiến: <strong>${tongTienStr}</strong>
                </td>
            </tr>
            ${b.ghiChu ? `
            <tr>
                <td colspan="5" style="border:1px solid #000; padding:8px 10px;">
                    Ghi chú: ${escHtml(b.ghiChu)}
                </td>
            </tr>` : ''}
        </table>
    `;
}

function openBookingPrintPreview(maPhieuDat) {
    const bookings = typeof ALL_BOOKINGS !== 'undefined'
        ? ALL_BOOKINGS
        : JSON.parse(document.body.dataset.bookings || '[]');
    const b = bookings.find(x => x.maPhieuDat === maPhieuDat);
    if (!b) return alert('Không tìm thấy thông tin phiếu đặt phòng!');

    RELOAD_ON_VIEW_CLOSE = false;
    $('vwTitle').innerText = `PHIẾU ĐẶT PHÒNG — ${b.maPhieuDat}`;
    $('vwBody').innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; padding-bottom:10px; border-bottom:1px solid #e2e8f0; flex-wrap:wrap;">
            <span style="font-size:13px; color:#475569;">
                Mã phiếu: <strong>${escHtml(b.maPhieuDat)}</strong> | Ngày lập: <strong>${escHtml(b.ngayLap || '-')}</strong>
            </span>
            <button type="button" class="btn btn-primary" style="background:#0284c7;" onclick="printHtmlSheet('printableBookingForm', 'Phiếu đặt phòng ${escHtml(b.maPhieuDat)}')">
                <i class="fa-solid fa-print"></i> Xuất / In phiếu đặt phòng
            </button>
        </div>
        <div id="printableBookingForm" style="background:#fff; padding:14px; border-radius:6px; border:1px solid #e2e8f0;">
            ${buildBookingFormTableHtml(b)}
        </div>
    `;
    $('modalView').style.display = 'flex';
}

function openRentalPrintPreview(rental, reloadOnClose = false, readOnly = false) {
    if ($('modalNewBooking')) $('modalNewBooking').style.display = 'none';
    if ($('modalCheckin')) $('modalCheckin').style.display = 'none';
    RELOAD_ON_VIEW_CLOSE = Boolean(reloadOnClose);

    const maPt = rental.maPhieuThue || '';
    const guests = rental.guests || [];
    const isReadOnly = Boolean(readOnly || rental.trangThai === 'DA_TRA');
    const statusText = isReadOnly ? 'Đã trả phòng' : 'Đang ở';

    $('vwTitle').innerText = `PHIẾU THUÊ PHÒNG — ${maPt}`;

    $('vwBody').innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; padding-bottom:10px; border-bottom:1px solid #e2e8f0; flex-wrap:wrap;">
            <span style="font-size:13px; color:#475569;">
                Mã phiếu: <strong>${escHtml(maPt)}</strong> | Trạng thái: <strong>${statusText}</strong> | Tổng khách: <strong>${guests.length} người</strong>
            </span>
            <div style="display:flex; gap:8px; align-items:center;">
                ${!reloadOnClose ? `
                    <button type="button" class="btn btn-success" onclick="openEditActiveRentalModal('${escHtml(maPt)}', 'info')">
                        <i class="fa-solid fa-pen-to-square"></i> Sửa phiếu thuê
                    </button>
                ` : ''}
                <button type="button" class="btn btn-primary" style="background:#0284c7;" onclick="printHtmlSheet('printableRentalForm', 'Phiếu thuê phòng ${escHtml(maPt)}')">
                    <i class="fa-solid fa-print"></i> Xuất / In phiếu thuê
                </button>
            </div>
        </div>
        <div id="printableRentalForm" style="background:#fff; padding:14px; border-radius:6px; border:1px solid #e2e8f0;">
            ${buildRentalFormTableHtml(rental)}
        </div>
    `;
    $('modalView').style.display = 'flex';
}