from eapp.services.admin.report_ops import AdminReportMixin
from eapp.services.admin.rule_ops import AdminRuleMixin
from eapp.services.admin.catalog_ops import AdminCatalogMixin


class AdminService(AdminReportMixin, AdminRuleMixin, AdminCatalogMixin):
    pass