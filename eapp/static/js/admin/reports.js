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
    AdminState.currentReportCategory = category;
    document.getElementById('repSelectorView').style.display = 'none';
    document.getElementById('repDetailView').style.display = 'block';
    localStorage.setItem('adminReportCategory', category);
    renderActiveReportView();
}

function backToReportSelector() {
    AdminState.currentReportCategory = null;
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
        AdminState.currentReportData = json.data;
        renderActiveReportView();
    }
}

function renderActiveReportView() {
    const data = AdminState.currentReportData;
    const category = AdminState.currentReportCategory;
    if (!data || !category) return;

    const meta = REPORT_CATEGORY_META[category];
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

    if (category === 'revenue') {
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

    } else if (category === 'occupancy') {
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

    } else if (category === 'service') {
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

    const canvas = document.getElementById('activeReportChart');
    if (AdminState.activeChartInstance) AdminState.activeChartInstance.destroy();
    AdminState.activeChartInstance = new Chart(canvas, {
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

function exportOfficialReportForm() {
    const d = AdminState.currentReportData;
    const category = AdminState.currentReportCategory;
    if (!d || !category) return;

    const wrap = document.getElementById('officialPrintTemplateWrap');

    if (category === 'revenue') {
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

    } else if (category === 'occupancy') {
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

    } else if (category === 'service') {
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
    const category = AdminState.currentReportCategory;
    if (!category) return;
    const meta = REPORT_CATEGORY_META[category];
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