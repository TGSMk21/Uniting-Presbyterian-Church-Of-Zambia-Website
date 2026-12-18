// Staff: one post for Facebook and WhatsApp. Where it stands, the next step (send to the
// minister, approve or send back), Post to WhatsApp and Post to Facebook once it is approved,
// marking where it went, the words, and the picture (docs/design/SOCIAL.md, stage 1, T33).
// When the branch's Facebook page is connected, Facebook posts it by itself (T34).
import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import {
  COPIED_FOR_FACEBOOK, NOTE_MAX, PICTURE_FROM, facebookHandles, facebookNote, postsPath, stepProblem, whenLine, wordsFor,
} from "../../lib/socialPosts.js";
import { UPLOAD_TIMEOUT_MS } from "../../lib/staffContent.js";
import { haptic } from "../../platform/haptics";
import { photoForm, pickPhoto } from "../../platform/photos";
import { shareToFacebook, shareToWhatsApp, type ShareResult } from "../../platform/postShare";
import { useStaff } from "../../state/staff";
import { usePostPlace, useRefreshReminders, type SocialPost } from "../../state/socialPosts";
import { Button } from "../../ui/Button";
import { shortName } from "../../ui/BranchList";
import { Card } from "../../ui/Card";
import { Field } from "../../ui/Field";
import { Group, Row } from "../../ui/Group";
import { ArrowUUpLeft, Camera, CheckCircle, FacebookLogo, Images, PencilSimple, WhatsappLogo } from "../../ui/icons";
import { StageTag, Words } from "../../ui/PostParts";
import { RoundButton, Screen } from "../../ui/Screen";
import { NotSignedIn, Problem, RemoveRow } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type Busy = "" | "step" | "whatsapp" | "facebook" | "picture" | "remove";
type Platform = "whatsapp" | "facebook";
const NAMES: Record<Platform, string> = { whatsapp: "WhatsApp", facebook: "Facebook" };

// What to tell them after the share menu or Facebook opened.
function afterShare(platform: Platform, result: ShareResult) {
  const notes: string[] = [];
  if (platform === "facebook") notes.push(result.copied ? COPIED_FOR_FACEBOOK : "The words couldn't be copied. Use Copy under Facebook below.");
  if (result.pictureMissing) notes.push("The picture couldn't be fetched, so only the words were shared. Try again when you're online.");
  if (result.opened === "failed") notes.push(`${NAMES[platform]} didn't open. Copy the words below and post them by hand.`);
  else notes.push(`When it has gone out, mark it as posted on ${NAMES[platform]} below.`);
  return notes.join(" ");
}

export default function StaffPost() {
  const params = useLocalSearchParams<{ scope?: string; id?: string }>();
  const staff = useStaff();
  const { place } = usePostPlace(params.scope);
  const refreshReminders = useRefreshReminders();
  const { c } = useTheme();
  const id = params.id && /^\d+$/.test(params.id) ? Number(params.id) : null;
  const [post, setPost] = useState<SocialPost | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [noting, setNoting] = useState(false);
  const [busy, setBusy] = useState<Busy>("");
  const [shared, setShared] = useState<string | null>(null);
  const [unmarking, setUnmarking] = useState<Platform | null>(null);
  const latest = useRef(0);
  const signedIn = staff.status === "signed-in";
  const { request } = staff;
  const scope = place?.slug ?? "";

  const load = useCallback(async () => {
    if (!id || !scope || !signedIn) return;
    const ticket = ++latest.current;
    const { status, data } = await request(postsPath(scope, id));
    if (ticket !== latest.current) return;
    if (status === 200) {
      setPost(data as SocialPost);
      setProblem(null);
    } else {
      setProblem(stepProblem(status, data));
    }
  }, [id, scope, signedIn, request]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // A step: send, approve, send back or mark. The answer is the post as it now stands.
  const step = async (action: string, body?: object) => {
    if (!post) return false;
    setBusy("step");
    setProblem(null);
    const { status, data } = await request(postsPath(scope, post.id, action), { method: "POST", body: body ?? {} });
    setBusy("");
    if (status === 200) {
      haptic.success();
      setPost(data as SocialPost);
      return true;
    }
    haptic.warn();
    setProblem(stepProblem(status, data));
    return false;
  };

  const share = async (platform: Platform) => {
    if (!post) return;
    setBusy(platform);
    setShared(null);
    const result = platform === "whatsapp" ? await shareToWhatsApp(post) : await shareToFacebook(post);
    setBusy("");
    setShared(afterShare(platform, result));
  };

  const mark = async (platform: Platform) => {
    if (!post) return;
    const done = !post[`posted_${platform}_at`];
    if (!done && unmarking !== platform) {
      haptic.warn();
      setUnmarking(platform);
      return;
    }
    setUnmarking(null);
    if (await step("posted", { platform, done })) {
      setShared(null);
      void refreshReminders(scope);
    }
  };

  const picture = async (source: "camera" | "library" | "remove") => {
    if (!post) return;
    setProblem(null);
    let options: { method: string; body?: FormData; timeoutMs?: number } = { method: "DELETE" };
    if (source !== "remove") {
      const picked = await pickPhoto(source);
      if ("denied" in picked) {
        setProblem("The camera isn't allowed for UPCZ. You can allow it in your phone's settings, or choose a picture instead.");
        return;
      }
      if ("failed" in picked) {
        setProblem("That picture couldn't be opened. Please choose another.");
        return;
      }
      if (!("photo" in picked)) return;
      options = { method: "POST", body: await photoForm(picked.photo), timeoutMs: UPLOAD_TIMEOUT_MS };
    }
    setBusy("picture");
    const { status, data } = await request(postsPath(scope, post.id, "picture"), options);
    setBusy("");
    if (status === 200) {
      haptic.success();
      setPost(data as SocialPost);
    } else {
      haptic.warn();
      setProblem(stepProblem(status, data));
    }
  };

  const remove = async () => {
    if (!post) return;
    setBusy("remove");
    const { status, data } = await request(postsPath(scope, post.id), { method: "DELETE" });
    setBusy("");
    if (status === 204 || status === 404) {
      haptic.success();
      void refreshReminders(scope);
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: "/staff/posts", params: { scope } });
      return;
    }
    setProblem(stepProblem(status, data));
  };

  if (!signedIn) return <Screen title="Post" back><NotSignedIn /></Screen>;
  if (!place || !id) return <Screen title="Post" back><View style={styles.pad}><Problem text="This post couldn't be found. Someone may have deleted it." /></View></Screen>;
  if (!post) {
    return (
      <Screen title="Post" eyebrow={shortName(place.name)} back onRefresh={load}>
        <View style={styles.pad}>{problem ? <Problem text={problem} /> : <T v="footnote" color="ink2">Loading the post.</T>}</View>
      </Screen>
    );
  }

  const posted = post.stage === "posted";
  const working = busy !== "";
  const whatsapp = wordsFor(post, "whatsapp");
  const facebook = wordsFor(post, "facebook");
  const by = post.written_by_name ? `, by ${post.written_by_name}` : "";
  // Facebook posts it by itself: no sharing to Facebook, and no marking it by hand.
  const byItself = facebookHandles(post);
  const fbNote = facebookNote(post);
  // The main button is the first place it still has to go; none once it has gone to both.
  const main: Platform | null = whatsapp && !post.posted_whatsapp_at ? "whatsapp"
    : facebook && !post.posted_facebook_at && !byItself ? "facebook" : null;

  return (
    <Screen
      title={post.title}
      eyebrow={shortName(place.name)}
      back
      onRefresh={load}
      right={posted ? undefined : (
        <RoundButton onPress={() => router.push({ pathname: "/staff/post-edit", params: { scope, id: String(post.id) } })} label="Change the post">
          <PencilSimple size={20} color={c.ink} weight="bold" />
        </RoundButton>
      )}
    >
      <View style={styles.pad}>
        <Card style={styles.status}>
          <StageTag stage={post.stage} />
          <T v="callout">{whenLine(post)}</T>
          <T v="footnote" color="ink2">{post.source}{by}.</T>
        </Card>
        {post.stage === "sent_back" ? (
          <Card style={styles.status}>
            <T v="subhead" color="red">The minister sent it back</T>
            <T v="callout" selectable>{post.review_note}</T>
          </Card>
        ) : null}
        {fbNote?.tone === "done" ? (
          <Card style={styles.status}>
            <View style={styles.fbLine}>
              <FacebookLogo size={22} color={c.success} weight="fill" />
              <T v="callout" style={styles.fbText}>{fbNote.text}</T>
            </View>
            {fbNote.url ? (
              <Button label="See it on Facebook" kind="secondary" small onPress={() => void Linking.openURL(fbNote.url).catch(() => {})} />
            ) : null}
          </Card>
        ) : null}
        {fbNote?.tone === "problem" ? <Problem text={fbNote.text} /> : null}
        {post.stage === "missed" ? (
          <Problem text="The planned day has passed. Post it now and mark it, or give it a new time." />
        ) : null}
      </View>

      <View style={styles.pad}>
        {post.status === "draft" ? (
          <>
            <Button
              label={post.may_approve ? "Approve" : "Send to the minister"}
              icon={<CheckCircle size={20} color={c.onPrimary} weight="bold" />}
              onPress={() => void step("submit")}
              busy={busy === "step"}
              disabled={working}
            />
            <T v="footnote" color="ink2" center>
              {post.may_approve ? "As the minister, your own posts need no second approval." : "The minister approves it, or sends it back with a note."}
            </T>
          </>
        ) : null}

        {post.status === "waiting" && post.may_approve ? (
          <>
            <Button label="Approve" onPress={() => void step("approve")} busy={busy === "step" && !noting} disabled={working} />
            {noting ? (
              <>
                <Field
                  label="What should change?"
                  value={note}
                  onChangeText={setNote}
                  maxLength={NOTE_MAX}
                  multiline
                  textAlignVertical="top"
                  style={styles.note}
                  autoCapitalize="sentences"
                  autoFocus
                />
                <Button
                  label="Send back with this note"
                  kind="secondary"
                  onPress={() => void step("send-back", { note }).then((ok) => ok && (setNoting(false), setNote("")))}
                  busy={busy === "step"}
                  disabled={working || !note.trim()}
                />
                <Button label="Cancel" kind="quiet" small onPress={() => setNoting(false)} />
              </>
            ) : (
              <Button label="Send back" kind="secondary" icon={<ArrowUUpLeft size={18} color={c.ink} />} onPress={() => setNoting(true)} disabled={working} />
            )}
          </>
        ) : null}
        {post.status === "waiting" && !post.may_approve ? (
          <T v="callout" color="ink2" center>Waiting for the minister to approve it.</T>
        ) : null}

        {post.status === "approved" ? (
          <>
            {whatsapp ? (
              <Button
                label="Post to WhatsApp"
                kind={main === "whatsapp" ? "primary" : "secondary"}
                icon={<WhatsappLogo size={20} color={main === "whatsapp" ? c.onPrimary : c.ink} weight="fill" />}
                onPress={() => void share("whatsapp")}
                busy={busy === "whatsapp"}
                disabled={working}
              />
            ) : null}
            {facebook && !byItself ? (
              <Button
                label="Post to Facebook"
                kind={main === "facebook" ? "primary" : "secondary"}
                icon={<FacebookLogo size={20} color={main === "facebook" ? c.onPrimary : c.ink} weight="fill" />}
                onPress={() => void share("facebook")}
                busy={busy === "facebook"}
                disabled={working}
              />
            ) : null}
            {shared ? (
              <Card style={styles.status}>
                <T v="callout" accessibilityLiveRegion="polite">{shared}</T>
              </Card>
            ) : null}
          </>
        ) : null}
        <Problem text={problem} />
      </View>

      {post.status === "approved" ? (
        <View style={styles.pad}>
          <Group
            title="Where it went"
            footer={unmarking ? "Only mark it as not posted if it was marked by mistake."
              : byItself ? "Mark WhatsApp once you have shared it there."
              : posted ? "Mark the other one when it goes out too." : "Once you have posted it, mark where it went."}
          >
            {(["whatsapp", "facebook"] as Platform[]).map((platform) => {
              const at = post[`posted_${platform}_at`];
              const name = post[`posted_${platform}_by_name`];
              const automatic = platform === "facebook" && byItself;
              return (
                <Row
                  key={platform}
                  icon={platform === "whatsapp"
                    ? <WhatsappLogo size={22} color={at ? c.success : c.ink2} weight={at ? "fill" : "duotone"} />
                    : <FacebookLogo size={22} color={at ? c.success : c.ink2} weight={at ? "fill" : "duotone"} />}
                  title={unmarking === platform ? `Tap again to mark as not posted on ${NAMES[platform]}`
                    : at ? `Posted on ${NAMES[platform]}` : automatic ? "Facebook posts it by itself" : `Mark as posted on ${NAMES[platform]}`}
                  detail={at && name ? `By ${name}` : undefined}
                  right={at ? <CheckCircle size={22} color={c.success} weight="fill" /> : undefined}
                  chevron={false}
                  onPress={working || automatic ? undefined : () => void mark(platform)}
                />
              );
            })}
          </Group>
        </View>
      ) : null}

      <View style={styles.pad}>
        <Words platform="WhatsApp" text={whatsapp} />
        <Words platform="Facebook" text={facebook} />
      </View>

      <View style={styles.pad}>
        <Card style={styles.status}>
          <T v="headline">Picture</T>
          {post.picture ? (
            <>
              <Image source={{ uri: post.picture }} style={[styles.picture, { backgroundColor: c.sunken }]} contentFit="cover" accessibilityLabel="The post's picture" />
              <T v="footnote" color="ink2">{(PICTURE_FROM as Record<string, string>)[post.picture_from] ?? ""}</T>
            </>
          ) : (
            <T v="footnote" color="ink2">No picture. Add one, or the post goes out with words only.</T>
          )}
          {!posted ? (
            <View style={styles.row}>
              <Button label="Choose" kind="secondary" small icon={<Images size={18} color={c.ink} />} onPress={() => void picture("library")} busy={busy === "picture"} disabled={working} style={styles.flex} />
              <Button label="Take" kind="secondary" small icon={<Camera size={18} color={c.ink} />} onPress={() => void picture("camera")} disabled={working} style={styles.flex} />
            </View>
          ) : null}
          {!posted && post.status === "approved" && !post.may_approve ? (
            <T v="footnote" color="ink2">It is approved. Another picture sends it back to the minister.</T>
          ) : null}
          {!posted && post.picture_from === "upload" ? (
            <Button label="Go back to the item's own picture" kind="quiet" small onPress={() => void picture("remove")} disabled={working} />
          ) : null}
        </Card>
      </View>

      {posted ? (
        <View style={styles.pad}>
          <T v="footnote" color="ink2" center>It has gone out, so it can't be changed. Write a new post if something needs correcting.</T>
        </View>
      ) : (
        <View style={styles.pad}>
          <RemoveRow what="post" onRemove={() => void remove()} busy={busy === "remove"} footer="It is gone for good. The notice, event or sermon it came from stays." />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16, gap: 12 },
  status: { padding: 18, gap: 8 },
  fbLine: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  fbText: { flex: 1 },
  note: { minHeight: 110 },
  picture: { width: "100%", aspectRatio: 1.6, borderRadius: 12 },
  row: { flexDirection: "row", gap: 10 },
  flex: { flex: 1 },
});
