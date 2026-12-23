// You: who you are in the app, what you've kept, giving, and the few settings there are.
import Constants from "expo-constants";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { sortAnnouncements } from "../lib/announcements.js";
import { readHistory } from "../lib/giving.js";
import { unreadCount } from "../lib/marks.js";
import { languageInfo, msg } from "../lib/i18n/index.js";
import { batteryGuide, needsBatteryGuide } from "../lib/phoneMake.js";
import { announcementsResource } from "../lib/resources.js";
import { haptic } from "../platform/haptics";
import { SITE_URL } from "../lib/staff.js";
import { openPage, PRIVACY_URL } from "../platform/links";
import { prefs } from "../platform/prefs";
import { askForReminders, reminderStatus, type ReminderStatus } from "../platform/reminders";
import { pushNote } from "../lib/push.js";
import { useApp } from "../state/app";
import { useLanguage } from "../state/language";
import { usePush } from "../state/push";
import { useStaff } from "../state/staff";
import type { Notice } from "../state/types";
import { useResource } from "../state/useResource";
import { Initial, Rise } from "../ui/Bits";
import { shortName } from "../ui/BranchList";
import { useCardStyle } from "../ui/Card";
import { Crest } from "../ui/Crest";
import { Group, Row, ToggleRow } from "../ui/Group";
import { BellRinging, Briefcase, Broadcast, Browser, CalendarDots, Translate, ChatCenteredText, HandHeart, Heart, IdentificationBadge, Info, Megaphone, PencilSimple, Receipt, ShareNetwork, ShieldCheck, SignOut, SunHorizon, Trash, YoutubeLogo } from "../ui/icons";
import { Press } from "../ui/Press";
import { Screen } from "../ui/Screen";
import { Segmented } from "../ui/Segmented";
import { T } from "../ui/Text";
import { useTheme } from "../ui/theme";

const REMINDER_TEXT: Record<ReminderStatus, string> = {
  granted: msg("On. You'll get a reminder the evening before and the morning of an event you add."),
  prompt: msg("Not asked yet. Tap to allow: you'll get a reminder the evening before and the morning of an event you add."),
  denied: msg("Turned off. To get reminders, allow notifications for UPCZ in your phone's settings."),
  unavailable: msg("Reminders work in the app on your phone."),
};

export default function You() {
  const { profile, branchName, favs, marks, wipe } = useApp();
  const staff = useStaff();
  const push = usePush();
  const { c, pref, setPref, appReduceMotion, setAppReduceMotion } = useTheme();
  const { lang, t } = useLanguage();
  const card = useCardStyle();
  const notices = useResource<{ announcements: Notice[] }>(profile.branchSlug ? announcementsResource(profile.branchSlug) : null);
  const unread = unreadCount(sortAnnouncements(notices.data?.announcements ?? []), marks);
  const kept = Object.values(favs).reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0);
  const [reminders, setReminders] = useState<ReminderStatus>("unavailable");
  const [historyCount, setHistoryCount] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const brand = (Platform.constants as { Brand?: string } | undefined)?.Brand ?? "";
  const version = Constants.expoConfig?.version ?? "";

  useFocusEffect(
    useCallback(() => {
      void reminderStatus().then(setReminders);
      void readHistory(prefs).then((list: unknown[]) => setHistoryCount(list.length));
      setConfirming(false);
    }, [setReminders, setConfirming]),
  );

  const erase = async () => {
    if (!confirming) {
      haptic.warn();
      setConfirming(true);
      return;
    }
    await push.forget();
    await staff.signOut();
    await wipe();
  };

  return (
    <Screen title={t("You")} back>
      <Rise i={0} style={styles.pad}>
        <Press onPress={() => router.push("/profile")} scaleTo={0.98} style={[card, styles.me]} accessibilityLabel={t("Edit your name, branch and email")}>
          <Initial name={profile.name} size={58} />
          <View style={styles.grow}>
            <T v="title2" numberOfLines={1}>{profile.name || t("Add your name")}</T>
            <T v="footnote" color="ink2" numberOfLines={1}>{branchName ? shortName(branchName) : t("Choose your branch")}</T>
            {profile.email ? <T v="footnote" color="ink3" numberOfLines={1}>{profile.email}</T> : null}
          </View>
          <View style={[styles.edit, { backgroundColor: c.sunken }]}>
            <PencilSimple size={16} color={c.ink} />
          </View>
        </Press>
      </Rise>

      <Rise i={1} style={styles.pad}>
        <Group>
          <Row
            icon={<HandHeart size={22} color={c.tint} weight="duotone" />}
            title={t("Give")}
            detail={t("Your tithe, offering or a project, with Mobile Money")}
            onPress={() => router.navigate("/give")}
          />
          <Row
            icon={<Receipt size={22} color={c.ink2} weight="duotone" />}
            title={t("Giving history")}
            value={historyCount ? String(historyCount) : ""}
            onPress={() => router.push("/giving-history")}
          />
          <Row icon={<Heart size={22} color={c.red} weight="duotone" />} title={t("Favourites")} value={kept ? String(kept) : ""} onPress={() => router.push("/favourites")} />
          <Row
            icon={<Megaphone size={22} color={c.ink2} weight="duotone" />}
            title={t("Notices")}
            value={unread ? t("{count} new", { count: unread }) : ""}
            onPress={() => router.push("/notices")}
          />
        </Group>
      </Rise>

      <Rise i={2} style={styles.pad}>
        <Group>
          <Row
            icon={<Translate size={22} color={c.ink2} weight="duotone" />}
            title={t("Language")}
            value={languageInfo(lang).native}
            onPress={() => router.push("/language")}
          />
        </Group>
        <T v="label" color="ink2" style={styles.groupTitle}>{t("Appearance")}</T>
        <View style={[card, styles.appearance]}>
          <Segmented
            options={[
              { key: "system", label: t("Phone") },
              { key: "light", label: t("Light") },
              { key: "dark", label: t("Dark") },
            ]}
            value={pref}
            onChange={setPref}
          />
          <T v="footnote" color="ink2" style={styles.appearanceNote}>
            {pref === "system" ? t("Follows your phone's light or dark setting.") : pref === "light" ? t("Always light.") : t("Always dark.")}
          </T>
        </View>
        <View style={styles.gap} />
        <Group>
          <ToggleRow title={t("Reduce motion")} detail={t("Gentle fades instead of movement")} value={appReduceMotion} onChange={setAppReduceMotion} />
        </Group>
      </Rise>

      <Rise i={3} style={styles.pad}>
        <Group title={t("Reminders")} footer={Platform.OS === "android" && needsBatteryGuide(brand) ? batteryGuide() : undefined}>
          <Row
            icon={<BellRinging size={22} color={c.ink2} weight="duotone" />}
            title={t("Event reminders")}
            detail={t(REMINDER_TEXT[reminders])}
            onPress={reminders === "prompt" ? () => void askForReminders().then(setReminders) : undefined}
          />
        </Group>
      </Rise>

      <Rise i={4} style={styles.pad}>
        <Group
          title={t("From your branch")}
          footer={pushNote({ available: push.available !== false, permission: push.permission, failed: push.failed })}
        >
          <ToggleRow
            icon={<Broadcast size={22} color={c.ink2} weight="duotone" />}
            title={t("When a service is live")}
            detail={branchName ? t("When {branch} starts a live service", { branch: shortName(branchName) }) : undefined}
            value={push.choice.live}
            onChange={(on) => void push.setSwitch("live", on)}
            disabled={!push.available || !profile.branchSlug}
          />
          <ToggleRow
            icon={<SunHorizon size={22} color={c.ink2} weight="duotone" />}
            title={t("Daily message and verse")}
            detail={t("Each morning, when your minister has written one")}
            value={push.choice.daily}
            onChange={(on) => void push.setSwitch("daily", on)}
            disabled={!push.available || !profile.branchSlug}
          />
          <ToggleRow
            icon={<CalendarDots size={22} color={c.ink2} weight="duotone" />}
            title={t("New events")}
            detail={t("When your branch adds an event")}
            value={push.choice.events}
            onChange={(on) => void push.setSwitch("events", on)}
            disabled={!push.available || !profile.branchSlug}
          />
          <ToggleRow
            icon={<Megaphone size={22} color={c.ink2} weight="duotone" />}
            title={t("New notices")}
            detail={t("When your branch sends a notice to members' phones")}
            value={push.choice.notices}
            onChange={(on) => void push.setSwitch("notices", on)}
            disabled={!push.available || !profile.branchSlug}
          />
        </Group>
      </Rise>

      <Rise i={5} style={styles.pad}>
        <StaffSection staff={staff} />
      </Rise>

      <Rise i={6} style={styles.pad}>
        <Group title={t("About")} footer={t("Your name and email stay on this phone. The app uses your branch to fetch its news. When you give, it sends only what the Give page lists.")}>
          {PRIVACY_URL ? (
            <Row icon={<ShieldCheck size={22} color={c.ink2} weight="duotone" />} title={t("Privacy policy")} onPress={() => void openPage(PRIVACY_URL)} />
          ) : (
            <Row
              icon={<ShieldCheck size={22} color={c.ink2} weight="duotone" />}
              title={t("Privacy policy")}
              detail={t("Published on the church's website with the app's release")}
            />
          )}
          <Row icon={<Info size={22} color={c.ink2} weight="duotone" />} title={t("Version")} value={version} />
        </Group>
      </Rise>

      <Rise i={7} style={styles.pad}>
        <Group>
          <Row
            icon={<Trash size={22} color={c.red} weight="duotone" />}
            title={confirming ? t("Tap again to erase everything on this phone") : t("Delete my information from this phone")}
            detail={t("Your name, branch, email, favourites, added events, reminders, giving history, a remembered Mobile Money number and saved content. Events you put in your phone's calendar stay there.")}
            danger
            chevron={false}
            onPress={() => void erase()}
          />
        </Group>
      </Rise>

      <View style={styles.colophon}>
        <Crest height={44} />
        <T v="footnote" color="ink3" center style={styles.church}>Uniting Presbyterian Church in Zambia</T>
      </View>
    </Screen>
  );
}

// Staff sign-in, quiet for members; once signed in, who you are and signing out
// (docs/design/STAFF-APP.md). The staff tools arrive here task by task.
function StaffSection({ staff }: { staff: ReturnType<typeof useStaff> }) {
  const { c } = useTheme();
  const { t } = useLanguage();
  const [confirming, setConfirming] = useState(false);
  const { status, me, offline, error } = staff;

  if (status === "signed-in") {
    const where = [me?.role_label, me?.branch ? shortName(me.branch.name) : ""].filter(Boolean).join(", ");
    const manages = (me?.content_branches?.length ?? 0) > 0;
    return (
      <Group
        title="Staff"
        footer={
          offline
            ? "You're offline. Staff details are from the last time the app was online."
            : manages || me?.workspace
              ? "Everything else is on the website's dashboard."
              : "Your role's work is on the website's dashboard."
        }
      >
        <Row
          icon={<IdentificationBadge size={22} color={c.tint} weight="duotone" />}
          title={me?.name ?? "Signed in as staff"}
          detail={where || undefined}
        />
        {me?.workspace ? (
          <Row
            icon={<Briefcase size={22} color={c.tint} weight="duotone" />}
            title="Workspace"
            detail="Meetings, work to prepare and documents"
            onPress={() => router.push("/staff/workspace")}
          />
        ) : null}
        {manages ? (
          <Row
            icon={<Megaphone size={22} color={c.ink2} weight="duotone" />}
            title="Notices"
            detail="Write, change or remove your branch's notices"
            onPress={() => router.push("/staff/notices")}
          />
        ) : null}
        {manages ? (
          <Row
            icon={<CalendarDots size={22} color={c.ink2} weight="duotone" />}
            title="Events"
            detail="Add events and their photos"
            onPress={() => router.push("/staff/events")}
          />
        ) : null}
        {manages ? (
          <Row
            icon={<YoutubeLogo size={22} color={c.ink2} weight="duotone" />}
            title="Sermons"
            detail="Add a sermon by its YouTube link, or hide one"
            onPress={() => router.push("/staff/sermons")}
          />
        ) : null}
        {manages ? (
          <Row
            icon={<ChatCenteredText size={22} color={c.ink2} weight="duotone" />}
            title="Daily messages"
            detail="Write, check and publish"
            onPress={() => router.push("/staff/messages")}
          />
        ) : null}
        {me?.post_branches?.length ? (
          <Row
            icon={<ShareNetwork size={22} color={c.ink2} weight="duotone" />}
            title="Social posts"
            detail="Approve, plan and post to WhatsApp and Facebook"
            onPress={() => router.push("/staff/posts")}
          />
        ) : null}
        {me?.go_live || me?.go_live_branches?.length ? (
          <Row
            icon={<Broadcast size={22} color={c.red} weight="duotone" />}
            title="Go live"
            detail={
              (me?.go_live_branches?.length ?? 0) > 1
                ? "Stream a service to a branch's YouTube or Facebook"
                : `Stream a service to ${shortName((me?.go_live ?? me?.go_live_branches?.[0])!.name)}'s YouTube or Facebook`
            }
            onPress={() => router.push("/staff/live")}
          />
        ) : null}
        <Row
          icon={<Browser size={22} color={c.ink2} weight="duotone" />}
          title="Open the dashboard"
          onPress={() => void openPage(`${SITE_URL}/dashboard`)}
        />
        <Row
          icon={<SignOut size={22} color={c.red} weight="duotone" />}
          title={confirming ? "Tap again to sign out of staff" : "Sign out of staff"}
          danger
          chevron={false}
          onPress={() => {
            if (!confirming) {
              haptic.warn();
              setConfirming(true);
              return;
            }
            setConfirming(false);
            void staff.signOut();
          }}
        />
      </Group>
    );
  }

  const busy = status === "signing-in" || status === "loading";
  return (
    <Group footer={error ?? undefined}>
      <Row
        icon={<IdentificationBadge size={22} color={c.ink2} weight="duotone" />}
        title={status === "signing-in" ? t("Signing in on the church's website") : t("Sign in as staff")}
        detail={t("For ministers and branch staff. You sign in on the church's website, then come back here.")}
        onPress={busy ? undefined : () => void staff.signIn()}
      />
    </Group>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 22 },
  me: { flexDirection: "row", alignItems: "center", gap: 16, padding: 18 },
  grow: { flex: 1, gap: 2 },
  edit: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  groupTitle: { marginLeft: 4, marginBottom: 8 },
  appearance: { padding: 12 },
  appearanceNote: { marginTop: 10, marginLeft: 4 },
  gap: { height: 12 },
  colophon: { alignItems: "center", marginTop: 12, gap: 10 },
  church: { marginTop: 4 },
});
