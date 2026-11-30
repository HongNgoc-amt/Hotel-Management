// Trạng thái dùng chung giữa các file
window.AdminState = {
    admRoomsData: [],
    currentReportData: null,
    currentReportCategory: null, // 'revenue' | 'occupancy' | 'service'
    activeChartInstance: null
};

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