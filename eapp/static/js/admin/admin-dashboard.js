let revenueChartInstance = null;
let frequencyChartInstance = null;
let admRoomsData = [];

function escAdm(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[m]));
}

function switchAdminTab(tabId, btnEl) {
    ['adm-tab-reports', 'adm-tab-rooms', 'adm-tab-rules'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = (id === tabId) ? 'block' : 'none';
    });
    document.querySelectorAll('.adm-tab-btn').forEach(b => b.classList.remove('active'));
    btnEl?.classList.add('active');
    localStorage.setItem('adminActiveTab', tabId);
}

function closeAdmModals() {
    document.querySelectorAll('.adm-modal-backdrop').forEach(m => {
        m.style.display = 'none';
    });
}

function printAdminArea(areaId, titleText) {
    const el = document.getElementById(areaId);
    if (!el) return window.print();
    const w = window.open('', '_blank', 'width=900,height=680');
    w.document.write(`
        <!DOCTYPE html>
        <html lang="vi">
        <head>
            <meta charset="UTF-8">
            <title>${escAdm(titleText)}</title>
            <style>
                body { font-family: "Times New Roman", Times, serif; padding: 20px; color: #000; }
                table { width: 100%; border-collapse: collapse; font-size: 15px; margin-bottom: 24px; }
                th, td { border: 1px solid #000; padding: 7px 10px; }
                .rep-header-main { text-align: center; font-weight: bold; font-size: 17px; }
                .rep-sub-month { text-align: center; font-weight: bold; }
            </style>
        </head>
        <body>${el.innerHTML}</body>
        </html>
    `);
    w.document.close();
    w.focus();
    setTimeout(() => {
        w.print();
        w.close();
    }, 200);
}

// =========================================================================
// YÊU CẦU 4: RENDER BẢNG & BIỂU ĐỒ CHART.JS
// =========================================================================
let activeChartInstance = null;
let currentReportData = null;
let currentReportCategory = null; // 'revenue' | 'occupancy' | 'service'

const REPORT_CATEGORY_META = {
    revenue: {
        title: 'Thống kê Doanh thu theo loại phòng',
        chartTitle: 'Biểu đồ doanh thu theo loại phòng (VNĐ)',
        chartType: 'bar'
    },
    occupancy: {
        title: 'Thống kê Mật độ sử dụng phòng',
        chartTitle: 'Tỷ lệ lấp đầy theo từng hạng phòng (%)',
        chartType: 'doughnut'
    },
    service: {
        title: 'Thống kê Doanh thu & Tần suất Dịch vụ',
        chartTitle: 'Biểu đồ doanh thu theo dịch vụ (VNĐ)',
        chartType: 'bar'
    }
};

function togglePeriodInputs() {
    const type = document.getElementById('repPeriodType').value;
    document.getElementById('repMonth').style.display = (type === 'month') ? 'inline-block' : 'none';
    document.getElementById('repQuarter').style.display = (type === 'quarter') ? 'inline-block' : 'none';
}

function openReportCategory(category) {
    currentReportCategory = category;
    document.getElementById('repSelectorView').style.display = 'none';
    document.getElementById('repDetailView').style.display = 'block';
    localStorage.setItem('adminReportCategory', category);
    renderActiveReportView();
}

function backToReportSelector() {
    currentReportCategory = null;
    localStorage.removeItem('adminReportCategory');
    document.getElementById('repDetailView').style.display = 'none';
    document.getElementById('repSelectorView').style.display = 'block';
}

async function loadReportData() {
    const periodType = document.getElementById('repPeriodType').value;
    const month = document.getElementById('repMonth').value;
    const quarter = document.getElementById('repQuarter').value;
    const year = document.getElementById('repYear').value;

    const params = new URLSearchParams({
        period_type: periodType,
        month: month,
        quarter: quarter,
        year: year
    });
    const res = await fetch(`/admin/api/reports?${params.toString()}`);
    const json = await res.json();
    if (json.ok) {
        currentReportData = json.data;
        renderActiveReportView();
    }
}

function renderActiveReportView() {
    if (!currentReportData || !currentReportCategory) return;

    const data = currentReportData;
    const meta = REPORT_CATEGORY_META[currentReportCategory];
    document.getElementById('repCurrentCategoryTitle').innerText = meta.title;
    document.getElementById('repChartTitle').innerHTML = `<i class="fa-solid fa-chart-column" style="color:#0284c7;"></i> ${meta.chartTitle}`;
    document.getElementById('repPeriodBadge').innerText = `Kỳ báo cáo: ${data.periodLabel} (${data.totalDays} ngày)`;

    const kpiEl = document.getElementById('repKpiContainer');
    const theadEl = document.getElementById('modernReportThead');
    const tbodyEl = document.getElementById('modernReportTbody');
    const tfootEl = document.getElementById('modernReportTfoot');

    let chartLabels = [];
    let chartValues = [];
    let chartDatasetLabel = '';

    if (currentReportCategory === 'revenue') {
        const rows = data.revenueRows || [];
        kpiEl.innerHTML = `
            <div class="rep-kpi-box">
                <span>Tổng doanh thu phòng (${escAdm(data.shortPeriodLabel)})</span>
                <strong style="color:#0284c7;">${Number(data.tongDoanhThu || 0).toLocaleString('vi-VN')} VNĐ</strong>
            </div>
            <div class="rep-kpi-box">
                <span>Tổng lượt thuê phòng</span>
                <strong>${data.tongLuotThuePhong || 0} lượt</strong>
            </div>
            <div class="rep-kpi-box">
                <span>Số hạng phòng kinh doanh</span>
                <strong>${rows.length} loại phòng</strong>
            </div>
        `;

        theadEl.innerHTML = `
            <tr>
                <th style="width:55px; text-align:center;">STT</th>
                <th>Loại phòng</th>
                <th style="text-align:right;">Doanh thu</th>
                <th style="text-align:center;">Số lượt thuê</th>
                <th style="text-align:right; width:150px;">Tỷ lệ đóng góp</th>
            </tr>
        `;
        tbodyEl.innerHTML = rows.length
            ? rows.map(r => `
                <tr>
                    <td style="text-align:center;">${r.stt}</td>
                    <td><strong>${escAdm(r.tenLoai)}</strong></td>
                    <td style="text-align:right; font-weight:700; color:#0d3b66;">${Number(r.doanhThu || 0).toLocaleString('vi-VN')} VNĐ</td>
                    <td style="text-align:center;"><span class="st-pill st-trong">${r.soLuotThue} lượt</span></td>
                    <td style="text-align:right;">
                        <div class="rep-progress-wrap">
                            <div class="rep-progress-bar"><div class="rep-progress-fill" style="width:${Math.min(100, r.tyLe)}%"></div></div>
                            <span>${r.tyLe}%</span>
                        </div>
                    </td>
                </tr>`).join('')
            : '<tr><td colspan="5" style="text-align:center; padding:18px; color:#64748b;">Chưa có dữ liệu doanh thu trong kỳ này.</td></tr>';

        tfootEl.innerHTML = `
            <tr class="rep-table-footer-summary">
                <td colspan="2">Tổng cộng</td>
                <td style="text-align:right; color:#0284c7;">${Number(data.tongDoanhThu || 0).toLocaleString('vi-VN')} VNĐ</td>
                <td style="text-align:center;">${data.tongLuotThuePhong || 0} lượt</td>
                <td style="text-align:right;">100%</td>
            </tr>
        `;

        chartLabels = rows.map(x => x.tenLoai);
        chartValues = rows.map(x => x.doanhThu);
        chartDatasetLabel = 'Doanh thu (VNĐ)';

    } else if (currentReportCategory === 'occupancy') {
        const rows = data.occupancyRows || [];
        const usageList = data.typeUsageSummary || [];
        kpiEl.innerHTML = `
            <div class="rep-kpi-box">
                <span>Tổng số ngày phòng đã thuê</span>
                <strong style="color:#16a34a;">${data.tongNgayThue || 0} ngày</strong>
            </div>
            <div class="rep-kpi-box">
                <span>Công suất lấp đầy trung bình</span>
                <strong>${data.avgOccupancyPct || 0}%</strong>
            </div>
            <div class="rep-kpi-box">
                <span>Tổng số phòng khai thác</span>
                <strong>${rows.length} phòng</strong>
            </div>
        `;

        theadEl.innerHTML = `
            <tr>
                <th style="width:55px; text-align:center;">STT</th>
                <th>Phòng</th>
                <th>Hạng phòng</th>
                <th style="text-align:center;">Số ngày thuê</th>
                <th style="text-align:right; width:150px;">Tỷ lệ lấp đầy</th>
            </tr>
        `;
        tbodyEl.innerHTML = rows.length
            ? rows.map(r => `
                <tr>
                    <td style="text-align:center;">${r.stt}</td>
                    <td><strong>${escAdm(r.tenPhong)}</strong></td>
                    <td style="color:#475569;">${escAdm(r.tenLoai)}</td>
                    <td style="text-align:center;">${r.soNgayThue} / ${data.totalDays} ngày</td>
                    <td style="text-align:right;">
                        <div class="rep-progress-wrap">
                            <div class="rep-progress-bar"><div class="rep-progress-fill is-green" style="width:${Math.min(100, r.tyLe)}%"></div></div>
                            <span>${r.tyLe}%</span>
                        </div>
                    </td>
                </tr>`).join('')
            : '<tr><td colspan="5" style="text-align:center; padding:18px; color:#64748b;">Chưa có dữ liệu phòng.</td></tr>';

        tfootEl.innerHTML = `
            <tr class="rep-table-footer-summary">
                <td colspan="3">Tổng ngày thuê toàn khách sạn</td>
                <td style="text-align:center; color:#16a34a;">${data.tongNgayThue || 0} ngày</td>
                <td style="text-align:right;">${data.avgOccupancyPct || 0}%</td>
            </tr>
        `;

        chartLabels = usageList.map(x => `${x.tenLoai} (${x.soNgayThue} ngày)`);
        chartValues = usageList.map(x => x.tyLe);
        chartDatasetLabel = 'Tỷ lệ sử dụng (%)';

    } else if (currentReportCategory === 'service') {
        const rows = data.serviceRows || [];
        kpiEl.innerHTML = `
            <div class="rep-kpi-box">
                <span>Tổng doanh thu dịch vụ (${escAdm(data.shortPeriodLabel)})</span>
                <strong style="color:#d97706;">${Number(data.tongDoanhThuDichVu || 0).toLocaleString('vi-VN')} VNĐ</strong>
            </div>
            <div class="rep-kpi-box">
                <span>Tổng lượt sử dụng dịch vụ</span>
                <strong>${data.tongLuotDichVu || 0} lượt</strong>
            </div>
            <div class="rep-kpi-box">
                <span>Danh mục dịch vụ đang cung cấp</span>
                <strong>${rows.length} dịch vụ</strong>
            </div>
        `;

        theadEl.innerHTML = `
            <tr>
                <th style="width:55px; text-align:center;">STT</th>
                <th>Tên dịch vụ</th>
                <th style="text-align:right;">Đơn giá</th>
                <th style="text-align:center;">Số lượt dùng</th>
                <th style="text-align:right;">Doanh thu</th>
                <th style="text-align:right; width:145px;">Tỷ lệ</th>
            </tr>
        `;
        tbodyEl.innerHTML = rows.length
            ? rows.map(r => `
                <tr>
                    <td style="text-align:center;">${r.stt}</td>
                    <td><strong>${escAdm(r.tenDV)}</strong> <span style="font-size:12px; color:#64748b;">(${escAdm(r.donViTinh)})</span></td>
                    <td style="text-align:right;">${Number(r.donGia || 0).toLocaleString('vi-VN')}đ</td>
                    <td style="text-align:center;"><span class="st-pill st-ban">${r.soLuotSuDung} lượt</span></td>
                    <td style="text-align:right; font-weight:700; color:#0d3b66;">${Number(r.doanhThu || 0).toLocaleString('vi-VN')} VNĐ</td>
                    <td style="text-align:right;">
                        <div class="rep-progress-wrap">
                            <div class="rep-progress-bar"><div class="rep-progress-fill is-amber" style="width:${Math.min(100, r.tyLe)}%"></div></div>
                            <span>${r.tyLe}%</span>
                        </div>
                    </td>
                </tr>`).join('')
            : '<tr><td colspan="6" style="text-align:center; padding:18px; color:#64748b;">Chưa có dữ liệu dịch vụ trong kỳ này.</td></tr>';

        tfootEl.innerHTML = `
            <tr class="rep-table-footer-summary">
                <td colspan="3">Tổng cộng dịch vụ</td>
                <td style="text-align:center;">${data.tongLuotDichVu || 0} lượt</td>
                <td style="text-align:right; color:#d97706;">${Number(data.tongDoanhThuDichVu || 0).toLocaleString('vi-VN')} VNĐ</td>
                <td style="text-align:right;">100%</td>
            </tr>
        `;

        chartLabels = rows.map(x => x.tenDV);
        chartValues = rows.map(x => x.doanhThu);
        chartDatasetLabel = 'Doanh thu dịch vụ (VNĐ)';
    }

    // Vẽ biểu đồ Chart.js tương ứng
    const canvas = document.getElementById('activeReportChart');
    if (activeChartInstance) activeChartInstance.destroy();
    activeChartInstance = new Chart(canvas, {
        type: meta.chartType,
        data: {
            labels: chartLabels,
            datasets: [{
                label: chartDatasetLabel,
                data: chartValues,
                backgroundColor: ['#0284c7', '#16a34a', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6', '#ef4444'],
                borderRadius: meta.chartType === 'bar' ? 6 : 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: meta.chartType !== 'bar',
                    position: 'bottom'
                }
            },
            scales: meta.chartType === 'bar' ? { y: { beginAtZero: true } } : {}
        }
    });
}

// =========================================================================
// XUẤT / IN PHIẾU THEO ĐÚNG BIỂU MẪU CHUẨN ĐỀ BÀI
// =========================================================================
function exportOfficialReportForm() {
    if (!currentReportData || !currentReportCategory) return;
    const d = currentReportData;
    const wrap = document.getElementById('officialPrintTemplateWrap');

    if (currentReportCategory === 'revenue') {
        const rowsHtml = (d.revenueRows || []).map(r => `
            <tr>
                <td style="text-align:center;">${r.stt}</td>
                <td>${escAdm(r.tenLoai)}</td>
                <td style="text-align:right;">${Number(r.doanhThu || 0).toLocaleString('vi-VN')} VNĐ</td>
                <td style="text-align:center;">${r.soLuotThue}</td>
                <td style="text-align:right;">${r.tyLe}%</td>
            </tr>`).join('');

        wrap.innerHTML = `
            <table class="official-report-table">
                <thead>
                    <tr><th colspan="5" class="rep-header-main">BÁO CÁO DOANH THU ${escAdm(d.periodTitleUpper)}</th></tr>
                    <tr><td colspan="5" class="rep-sub-month">${escAdm(d.periodPrefixText)} ${escAdm(d.shortPeriodLabel)}</td></tr>
                    <tr>
                        <th style="width:55px; text-align:center;">STT</th>
                        <th>Loại phòng</th>
                        <th style="text-align:right;">Doanh thu</th>
                        <th style="text-align:center;">Số lượt thuê</th>
                        <th style="text-align:right;">Tỷ lệ</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
                <tfoot>
                    <tr>
                        <td colspan="5" style="font-weight:bold;">Tổng doanh thu: ${Number(d.tongDoanhThu || 0).toLocaleString('vi-VN')} VNĐ</td>
                    </tr>
                </tfoot>
            </table>
        `;
        printAdminArea('officialPrintTemplateWrap', `Báo cáo doanh thu ${d.shortPeriodLabel}`);

    } else if (currentReportCategory === 'occupancy') {
        const rowsHtml = (d.occupancyRows || []).map(r => `
            <tr>
                <td style="text-align:center;">${r.stt}</td>
                <td>${escAdm(r.tenPhong)}</td>
                <td style="text-align:center;">${r.soNgayThue}</td>
                <td style="text-align:right;">${r.tyLe}%</td>
            </tr>`).join('');

        wrap.innerHTML = `
            <table class="official-report-table">
                <thead>
                    <tr><th colspan="4" class="rep-header-main">BÁO CÁO MẬT ĐỘ SỬ DỤNG PHÒNG</th></tr>
                    <tr><td colspan="4" class="rep-sub-month">${escAdm(d.periodPrefixText)} ${escAdm(d.shortPeriodLabel)}</td></tr>
                    <tr>
                        <th style="width:55px; text-align:center;">STT</th>
                        <th>Phòng</th>
                        <th style="text-align:center;">Số ngày thuê</th>
                        <th style="text-align:right;">Tỷ lệ</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        `;
        printAdminArea('officialPrintTemplateWrap', `Báo cáo mật độ sử dụng phòng ${d.shortPeriodLabel}`);

    } else if (currentReportCategory === 'service') {
        const rowsHtml = (d.serviceRows || []).map(r => `
            <tr>
                <td style="text-align:center;">${r.stt}</td>
                <td>${escAdm(r.tenDV)}</td>
                <td style="text-align:right;">${Number(r.doanhThu || 0).toLocaleString('vi-VN')} VNĐ</td>
                <td style="text-align:center;">${r.soLuotSuDung}</td>
                <td style="text-align:right;">${r.tyLe}%</td>
            </tr>`).join('');

        wrap.innerHTML = `
            <table class="official-report-table">
                <thead>
                    <tr><th colspan="5" class="rep-header-main">BÁO CÁO DOANH THU DỊCH VỤ ${escAdm(d.periodTitleUpper)}</th></tr>
                    <tr><td colspan="5" class="rep-sub-month">${escAdm(d.periodPrefixText)} ${escAdm(d.shortPeriodLabel)}</td></tr>
                    <tr>
                        <th style="width:55px; text-align:center;">STT</th>
                        <th>Dịch vụ</th>
                        <th style="text-align:right;">Doanh thu</th>
                        <th style="text-align:center;">Số lượt sử dụng</th>
                        <th style="text-align:right;">Tỷ lệ</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
                <tfoot>
                    <tr>
                        <td colspan="5" style="font-weight:bold;">Tổng doanh thu dịch vụ: ${Number(d.tongDoanhThuDichVu || 0).toLocaleString('vi-VN')} VNĐ</td>
                    </tr>
                </tfoot>
            </table>
        `;
        printAdminArea('officialPrintTemplateWrap', `Báo cáo doanh thu dịch vụ ${d.shortPeriodLabel}`);
    }
}

async function saveMonthlyReportSnapshot() {
    if (!currentReportCategory) return;
    const meta = REPORT_CATEGORY_META[currentReportCategory];
    const res = await fetch('/admin/api/reports/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            periodType: document.getElementById('repPeriodType').value,
            month: document.getElementById('repMonth').value,
            quarter: document.getElementById('repQuarter').value,
            year: document.getElementById('repYear').value,
            loaiBaoCao: meta.title
        })
    });
    const json = await res.json();
    alert(json.message);
}
// =========================================================================
// YÊU CẦU 5B: QUẢN LÝ DANH SÁCH PHÒNG (TÌM KIẾM / THÊM / SỬA / XÓA)
// =========================================================================
function filterAdminRooms() {
    const kw = document.getElementById('fltAdmRoomKw').value.trim().toLowerCase();
    const lp = document.getElementById('fltAdmRoomType').value;
    const st = document.getElementById('fltAdmRoomStatus').value;

    const filtered = admRoomsData.filter(r => {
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

// =========================================================================
// YÊU CẦU 5A: QUY ĐỊNH CHUNG, LOẠI PHÒNG, LOẠI KHÁCH
// =========================================================================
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

document.addEventListener('DOMContentLoaded', () => {
    const bootEl = document.getElementById('adminBootData');
    currentReportData = bootEl?.dataset.report ? JSON.parse(bootEl.dataset.report) : null;
    admRoomsData = bootEl?.dataset.rooms ? JSON.parse(bootEl.dataset.rooms) : [];

    togglePeriodInputs();
    filterAdminRooms();

    const savedAdmTab = localStorage.getItem('adminActiveTab');
    if (savedAdmTab && document.getElementById(savedAdmTab)) {
        switchAdminTab(savedAdmTab, document.querySelector(`.adm-tab-btn[data-tab="${savedAdmTab}"]`));
    }

    const savedCat = localStorage.getItem('adminReportCategory');
    if (savedCat && REPORT_CATEGORY_META[savedCat]) {
        openReportCategory(savedCat);
    }
});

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

function openCustomerTypeModalFromBtn(btn) {
    openCustomerTypeModal({
        maLoaiKhach: btn.dataset.id,
        tenLoaiKhach: btn.dataset.name,
        heSo: Number(btn.dataset.coeff || 1.0),
        tyLePhuThu: Number(btn.dataset.surcharge || 0)
    });
}

// =========================================================================
// QUẢN LÝ DANH MỤC DỊCH VỤ (THÊM / SỬA / XÓA)
// =========================================================================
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