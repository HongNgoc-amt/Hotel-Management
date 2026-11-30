document.addEventListener('DOMContentLoaded', () => {
    const bootEl = document.getElementById('adminBootData');
    AdminState.currentReportData = bootEl?.dataset.report ? JSON.parse(bootEl.dataset.report) : null;
    AdminState.admRoomsData = bootEl?.dataset.rooms ? JSON.parse(bootEl.dataset.rooms) : [];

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