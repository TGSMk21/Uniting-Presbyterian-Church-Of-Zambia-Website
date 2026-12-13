from rest_framework import serializers

from .models import GivingRecord

# Set only by the app and Lipila, never by hand (docs/design/GIVING.md).
GATEWAY_FIELDS = (
    'source', 'client_key', 'receipt_token', 'fee', 'total_charged', 'network', 'external_id',
    'gateway_message', 'hold_reason', 'collection_sent_at', 'status_checked_at', 'received_at',
)
# Staff may only add notes to an app gift, or void it.
APP_GIFT_EDITABLE = {'notes', 'status'}


class GivingRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = GivingRecord
        exclude = ('client_key', 'receipt_token')
        read_only_fields = ('recorded_by', *GATEWAY_FIELDS)

    def validate(self, attrs):
        gift = self.instance
        if gift is not None and gift.source == 'app':
            changed = {name for name, value in attrs.items() if getattr(gift, name) != value}
            if changed - APP_GIFT_EDITABLE:
                raise serializers.ValidationError("A gift given through the app can't be changed, only voided or noted.")
            if 'status' in changed and attrs['status'] != GivingRecord.VOID:
                raise serializers.ValidationError({'status': ["A gift given through the app can only be voided."]})
        elif attrs.get('status', GivingRecord.RECEIVED) not in (GivingRecord.RECEIVED, GivingRecord.VOID):
            raise serializers.ValidationError({'status': ["Hand-entered giving is either received or voided."]})
        return attrs
