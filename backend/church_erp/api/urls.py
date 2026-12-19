from django.urls import path, include
from rest_framework.routers import DefaultRouter, SimpleRouter
from church_erp.core.views import BranchViewSet, MinisterViewSet
from church_erp.content.social_views import StaffPostViewSet
from church_erp.content.views import ActivityViewSet, AnnouncementViewSet, ProjectViewSet, SermonViewSet
from church_erp.media_library.views import MediaAssetViewSet
from church_erp.ai_messages.views import DailyMessageViewSet
from church_erp.ai_messages.staff_messages import StaffMessageViewSet
from church_erp.ai_messages.staff_writings import StaffWritingViewSet
from church_erp.media_library.staff_media import StaffMediaViewSet
from church_erp.accounts.staff_people import StaffPeopleViewSet
from church_erp.accounts.access_requests import RequestAccessView, StaffRequestViewSet
from church_erp.core.staff_branches import StaffBranchViewSet
from church_erp.core.changes import StaffChangeViewSet
from church_erp.content.staff_hymns import StaffHymnViewSet
from church_erp.core.staff_overview import StaffOverviewView
from church_erp.core.staff_presbyteries import StaffPresbyteryViewSet
from church_erp.workspace.deliverables import AttentionView, DeliverableViewSet, TemplateViewSet
from church_erp.workspace.documents import DocumentViewSet
from church_erp.workspace.meetings import CalendarFeedView, MeetingViewSet, calendar_feed
from church_erp.workspace.notify import NotificationViewSet
from church_erp.workspace.structure_views import AppointmentViewSet, BranchOfficeView, MeView as WorkspaceMeView, PeopleView, StructureView
from church_erp.finance.views import GivingRecordViewSet
from church_erp.api.views import backup_database, check_giving, generate_daily_messages, run_giving_payouts, sync_youtube
from church_erp.finance.staff_wallets import StaffWalletViewSet
from church_erp.finance.staff_giving import (
    StaffGiftViewSet, StaffGivingNoticesView, StaffGivingOverviewView, StaffPayoutViewSet,
)
from church_erp.api.app_push import AppDeviceForgetView, AppDeviceView
from church_erp.accounts.app_sessions import AppSessionRefreshView, AppSessionStartView, AppSignOutView, AppStaffMeView
from church_erp.finance.app_views import AppGiftCancelView, AppGiftView, AppGivingView, lipila_webhook
from church_erp.api.app_home import AppHomeView
from church_erp.api.app_content import (
    AppAnnouncementsView, AppEventsView, AppFavouritesCheckView, AppHymnCollectionsView, AppHymnsView,
    AppMessageDetailView, AppMessagesView, AppSermonsView,
)
from church_erp.content.page_content_views import PageContentPageView, PageContentView, PageImageView
from church_erp.content.staff_content import (
    BranchDetailsView,
    StaffActivityViewSet,
    StaffAnnouncementViewSet,
    StaffMinisterViewSet,
    StaffProjectViewSet,
    StaffSermonViewSet,
    StaffServiceTimeViewSet,
)
from church_erp.content.facebook_views import (
    FacebookChoicesView, FacebookChooseView, FacebookConnectedView, FacebookConnectView, FacebookDisconnectView,
    FacebookStatusView, facebook_data_deletion, facebook_data_deletion_status, facebook_deauthorize,
)
from church_erp.content.youtube_connect_views import (
    BranchYouTubeConnectView, BranchYouTubeDisconnectView, BranchYouTubeView, YouTubeConnectedView,
)
from church_erp.content.youtube_live_views import (
    LiveDetailView, LiveEndView, LiveResumeView, LiveStartView, LiveStatusView,
)

router = DefaultRouter()
router.register(r'branches', BranchViewSet)
router.register(r'ministers', MinisterViewSet)
router.register(r'sermons', SermonViewSet)
router.register(r'projects', ProjectViewSet)
router.register(r'activities', ActivityViewSet)
router.register(r'announcements', AnnouncementViewSet)
router.register(r'media', MediaAssetViewSet)
router.register(r'daily-messages', DailyMessageViewSet)
router.register(r'giving-records', GivingRecordViewSet)

# The dashboard's addresses for one branch's content: /api/staff/<branch slug>/sermons/ and so on.
staff_router = SimpleRouter()
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/sermons', StaffSermonViewSet, basename='staff-sermons')
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/projects', StaffProjectViewSet, basename='staff-projects')
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/activities', StaffActivityViewSet, basename='staff-activities')
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/announcements', StaffAnnouncementViewSet, basename='staff-announcements')
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/posts', StaffPostViewSet, basename='staff-posts')
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/ministers', StaffMinisterViewSet, basename='staff-ministers')
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/services', StaffServiceTimeViewSet, basename='staff-services')
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/messages', StaffMessageViewSet, basename='staff-messages')
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/writings', StaffWritingViewSet, basename='staff-writings')
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/media', StaffMediaViewSet, basename='staff-media')
staff_router.register(r'staff-people', StaffPeopleViewSet, basename='staff-people')
staff_router.register(r'staff-hymns', StaffHymnViewSet, basename='staff-hymns')
staff_router.register(r'staff-requests', StaffRequestViewSet, basename='staff-requests')
staff_router.register(r'staff-branches', StaffBranchViewSet, basename='staff-branches')
staff_router.register(r'staff-changes', StaffChangeViewSet, basename='staff-changes')
staff_router.register(r'staff-presbyteries', StaffPresbyteryViewSet, basename='staff-presbyteries')
staff_router.register(r'staff-giving-wallets', StaffWalletViewSet, basename='staff-giving-wallets')
# A branch's giving: its finance admin and superusers only (docs/design/GIVING.md).
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/giving', StaffGiftViewSet, basename='staff-giving')
staff_router.register(r'staff/(?P<scope>[-a-zA-Z0-9_]+)/payouts', StaffPayoutViewSet, basename='staff-payouts')
# The shared workspace (AGENT_EXECUTION_PLAN.md, Phase 8).
staff_router.register(r'workspace/appointments', AppointmentViewSet, basename='workspace-appointments')
staff_router.register(r'workspace/meetings', MeetingViewSet, basename='workspace-meetings')
staff_router.register(r'workspace/deliverables', DeliverableViewSet, basename='workspace-deliverables')
staff_router.register(r'workspace/documents', DocumentViewSet, basename='workspace-documents')
staff_router.register(r'workspace/templates', TemplateViewSet, basename='workspace-templates')
staff_router.register(r'workspace/notifications', NotificationViewSet, basename='workspace-notifications')

urlpatterns = [
    path('', include(router.urls)),
    path('', include(staff_router.urls)),
    path('auth/', include('church_erp.accounts.urls')),
    path('access-requests/', RequestAccessView.as_view(), name='access-request'),
    path('page-content/<slug:scope>/', PageContentView.as_view(), name='page-content'),
    path('page-content/<slug:scope>/<slug:page>/', PageContentPageView.as_view(), name='page-content-page'),
    path('page-content/<slug:scope>/<slug:page>/images/<slug:key>/', PageImageView.as_view(), name='page-image'),
    path('staff/<slug:scope>/details/', BranchDetailsView.as_view(), name='staff-branch-details'),
    # Connecting a branch's YouTube channel (docs/design/STAFF-APP.md, T30).
    path('staff/<slug:scope>/youtube/', BranchYouTubeView.as_view(), name='staff-branch-youtube'),
    path('staff/<slug:scope>/youtube/connect/', BranchYouTubeConnectView.as_view(), name='staff-branch-youtube-connect'),
    path('staff/<slug:scope>/youtube/disconnect/', BranchYouTubeDisconnectView.as_view(),
         name='staff-branch-youtube-disconnect'),
    path('staff-youtube/connected/', YouTubeConnectedView.as_view(), name='staff-youtube-connected'),
    # Posting to Facebook pages by themselves (docs/design/SOCIAL.md, stage 2, T34).
    path('staff/<slug:scope>/facebook/', FacebookStatusView.as_view(), name='staff-facebook'),
    path('staff/<slug:scope>/facebook/connect/', FacebookConnectView.as_view(), name='staff-facebook-connect'),
    path('staff/<slug:scope>/facebook/disconnect/', FacebookDisconnectView.as_view(), name='staff-facebook-disconnect'),
    path('staff-facebook/connected/', FacebookConnectedView.as_view(), name='staff-facebook-connected'),
    path('staff-facebook/choices/', FacebookChoicesView.as_view(), name='staff-facebook-choices'),
    path('staff-facebook/choose/', FacebookChooseView.as_view(), name='staff-facebook-choose'),
    # Meta's callbacks, signed with the app secret.
    path('facebook/deauthorize/', facebook_deauthorize, name='facebook-deauthorize'),
    path('facebook/data-deletion/', facebook_data_deletion, name='facebook-data-deletion'),
    path('facebook/data-deletion/<str:code>/', facebook_data_deletion_status, name='facebook-data-deletion-status'),
    # Going live from the app (docs/design/STAFF-APP.md, T31).
    path('staff/<slug:scope>/live/', LiveStatusView.as_view(), name='staff-branch-live'),
    path('staff/<slug:scope>/live/start/', LiveStartView.as_view(), name='staff-branch-live-start'),
    path('staff/<slug:scope>/live/<int:pk>/', LiveDetailView.as_view(), name='staff-branch-live-detail'),
    path('staff/<slug:scope>/live/<int:pk>/resume/', LiveResumeView.as_view(), name='staff-branch-live-resume'),
    path('staff/<slug:scope>/live/<int:pk>/end/', LiveEndView.as_view(), name='staff-branch-live-end'),
    path('staff-overview/', StaffOverviewView.as_view(), name='staff-overview'),
    path('staff-giving-overview/', StaffGivingOverviewView.as_view(), name='staff-giving-overview'),
    path('staff-giving-notices/', StaffGivingNoticesView.as_view(), name='staff-giving-notices'),
    path('app/home/', AppHomeView.as_view(), name='app-home'),
    path('app/sermons/', AppSermonsView.as_view(), name='app-sermons'),
    path('app/events/', AppEventsView.as_view(), name='app-events'),
    path('app/announcements/', AppAnnouncementsView.as_view(), name='app-announcements'),
    path('app/hymns/collections/', AppHymnCollectionsView.as_view(), name='app-hymn-collections'),
    path('app/hymns/', AppHymnsView.as_view(), name='app-hymns'),
    path('app/favourites/check/', AppFavouritesCheckView.as_view(), name='app-favourites-check'),
    path('app/messages/', AppMessagesView.as_view(), name='app-messages'),
    path('app/messages/<int:pk>/', AppMessageDetailView.as_view(), name='app-message-detail'),
    # Staff signed in on the app (docs/design/STAFF-APP.md).
    path('app/staff/session/', AppSessionStartView.as_view(), name='app-staff-session'),
    path('app/staff/refresh/', AppSessionRefreshView.as_view(), name='app-staff-refresh'),
    path('app/staff/sign-out/', AppSignOutView.as_view(), name='app-staff-sign-out'),
    path('app/staff/me/', AppStaffMeView.as_view(), name='app-staff-me'),
    path('app/devices/', AppDeviceView.as_view(), name='app-devices'),
    path('app/devices/forget/', AppDeviceForgetView.as_view(), name='app-devices-forget'),
    path('app/giving/', AppGivingView.as_view(), name='app-giving'),
    path('app/giving/<str:token>/', AppGiftView.as_view(), name='app-gift'),
    path('app/giving/<str:token>/cancel/', AppGiftCancelView.as_view(), name='app-gift-cancel'),
    path('payments/lipila/webhook/', lipila_webhook, name='lipila-webhook'),
    path('workspace/me/', WorkspaceMeView.as_view(), name='workspace-me'),
    path('workspace/structure/', StructureView.as_view(), name='workspace-structure'),
    path('workspace/branches/<slug:slug>/', BranchOfficeView.as_view(), name='workspace-branch'),
    path('workspace/people/', PeopleView.as_view(), name='workspace-people'),
    path('workspace/attention/', AttentionView.as_view(), name='workspace-attention'),
    path('workspace/calendar-feed/', CalendarFeedView.as_view(), name='workspace-calendar-feed'),
    path('workspace/calendar/<str:token>.ics', calendar_feed, name='workspace-calendar'),
    path('tasks/sync-youtube/', sync_youtube, name='sync-youtube'),
    path('tasks/daily-messages/', generate_daily_messages, name='generate-daily-messages'),
    path('tasks/backup/', backup_database, name='backup-database'),
    path('tasks/giving-check/', check_giving, name='giving-check'),
    path('tasks/giving-payouts/', run_giving_payouts, name='giving-payouts'),
]
