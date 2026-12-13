from django.contrib import admin

from church_erp.core.admin_mixins import BranchScopedAdmin, FinanceRoleRequired

from .models import GivingRecord
from .serializers import GATEWAY_FIELDS


@admin.register(GivingRecord)
class GivingRecordAdmin(FinanceRoleRequired, BranchScopedAdmin):
    list_display = ('giving_type', 'amount', 'currency', 'branch', 'member_name', 'payment_method', 'source', 'status', 'created_at')
    search_fields = ('member_name', 'member_phone', 'reference_number')
    list_filter = ('giving_type', 'payment_method', 'source', 'status', 'branch')
    readonly_fields = ('recorded_by', *GATEWAY_FIELDS)
    exclude = ('client_key', 'receipt_token')

    def get_readonly_fields(self, request, obj=None):
        fields = super().get_readonly_fields(request, obj)
        if obj is not None and obj.source == 'app':
            # A gift given through the app is Lipila's record: only notes can change here.
            return [field.name for field in obj._meta.fields if field.name not in ('notes', 'client_key', 'receipt_token')]
        return fields

    def save_model(self, request, obj, form, change):
        if not change:
            obj.recorded_by = request.user
        super().save_model(request, obj, form, change)
