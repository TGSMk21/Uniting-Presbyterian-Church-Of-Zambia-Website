// Staff: go live on the branch's YouTube channel (docs/design/STAFF-APP.md, T31). The branch's
// minister and its media team choose a title, who can watch, the camera and the quality, then
// start from the camera. The server makes the YouTube broadcast and ends it; the phone sends the
// picture and sound straight to YouTube.
import { useNetworkState } from "expo-network";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CAMERAS, WHO_CAN_WATCH, dataWarning, livePaths, liveProblem, qualityChoices, serviceTitle, startedWords,
  titleProblem, youtubeWords,
} from "../../lib/goLive.js";
import { DEFAULT_QUALITY, quality } from "../../lib/live.js";
import { ActivityIndicator, Linking, StyleSheet, View } from "react-native";
import { useStaff } from "../../state/staff";
import { Empty } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Field } from "../../ui/Field";
import { Group } from "../../ui/Group";
import { LiveStage, type LiveState } from "../../ui/LiveStage";
import { Screen } from "../../ui/Screen";
import { Segmented } from "../../ui/Segmented";
import { NotSignedIn, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type Broadcast = {
  id: number;
  title: string;
  privacy: string;
  watch_url: string;
  started_by: string;
  started_at: string;
  ended_at: string | null;
  yours: boolean;
};

type Status = {
  branch: { slug: string; name: string };
  can_go_live: boolean;
  set_up: boolean;
  connected: boolean;
  needs_connecting_again: boolean;
  channel_title: string;
  current: Broadcast | null;
};

type Step = "setup" | "camera" | "done";
type Privacy = "public" | "unlisted";
type Camera = "back" | "front";
type Quality = "standard" | "clear";

const POLL_MS = 20000;

export default function GoLive() {
  const staff = useStaff();
  const { c } = useTheme();
  const { request } = staff;
  const branch = staff.me?.go_live ?? null;
  const network = useNetworkState();

  const [status, setStatus] = useState<Status | null>(null);
  const [loadProblem, setLoadProblem] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("setup");
  const [title, setTitle] = useState(() => serviceTitle());
  const [titleError, setTitleError] = useState<string | null>(null);
  const [privacy, setPrivacy] = useState<Privacy>("public");
  const [camera, setCamera] = useState<Camera>("back");
  const [qualityKey, setQualityKey] = useState<Quality>(DEFAULT_QUALITY as Quality);
  // Continuing a service already running, rather than starting a new one.
  const [resuming, setResuming] = useState<Broadcast | null>(null);
  const [broadcast, setBroadcast] = useState<Broadcast | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [youtube, setYoutube] = useState("");
  const [phase, setPhase] = useState("ready");
  const [ending, setEnding] = useState(false);
  const [endProblem, setEndProblem] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const broadcastRef = useRef<Broadcast | null>(null);

  // Asking again for the branch's live status: bump this.
  const [asked, setAsked] = useState(0);
  const load = useCallback(() => setAsked((n) => n + 1), []);
  useEffect(() => {
    if (!branch) return;
    let current = true;
    void request(livePaths.status(branch.slug)).then(({ status: code, data }) => {
      if (!current) return;
      if (code === 200) {
        setStatus(data as Status);
        setLoadProblem(null);
      } else {
        setLoadProblem(liveProblem(code, data).message);
      }
    });
    return () => {
      current = false;
    };
  }, [branch, request, asked]);

  // What YouTube shows, now and then, while the phone is sending.
  const sending = phase === "live" || phase === "reconnecting";
  useEffect(() => {
    if (!branch || !broadcast || !sending) return;
    let current = true;
    const ask = async () => {
      const { status: code, data } = await request(livePaths.detail(branch.slug, broadcast.id));
      if (current && code === 200) setYoutube(youtubeWords((data as { youtube?: { stage: string; health: string } }).youtube));
    };
    void ask();
    const every = setInterval(() => void ask(), POLL_MS);
    return () => {
      current = false;
      clearInterval(every);
    };
  }, [branch, broadcast, sending, request]);

  const onState = useCallback((state: LiveState) => setPhase(state.phase), []);

  if (staff.status !== "signed-in") return <Screen title="Go live" back><NotSignedIn /></Screen>;
  if (!branch) {
    return (
      <Screen title="Go live" back>
        <Empty
          title="Going live is for the media team"
          text="A branch's minister can go live, and names who else may on the website's dashboard."
        />
      </Screen>
    );
  }

  const connect = async (): Promise<string | null> => {
    setProblem(null);
    if (resuming) {
      const { status: code, data } = await request(livePaths.resume(branch.slug, resuming.id), { method: "POST" });
      if (code === 200) {
        const found = data as Broadcast & { ingest_url: string };
        setBroadcast(found);
        broadcastRef.current = found;
        return found.ingest_url;
      }
      setProblem(liveProblem(code, data).message);
      return null;
    }
    const { status: code, data } = await request(livePaths.start(branch.slug), { method: "POST", body: { title: title.trim(), privacy } });
    if (code === 201) {
      const made = data as Broadcast & { ingest_url: string };
      setBroadcast(made);
      broadcastRef.current = made;
      return made.ingest_url;
    }
    const why = liveProblem(code, data);
    setProblem(why.message);
    if (why.code === "already_live") void load();
    return null;
  };

  const tellServerItEnded = async (which: Broadcast | null) => {
    if (!which) return;
    setEnding(true);
    const { status: code, data } = await request(livePaths.end(branch.slug, which.id), { method: "POST" });
    setEnding(false);
    if (code === 200) {
      setEndProblem(null);
      setBroadcast(data as Broadcast);
    } else {
      setEndProblem(liveProblem(code, data).message);
    }
  };

  const onEnd = async () => {
    await tellServerItEnded(broadcastRef.current);
    setStep("done");
  };

  const openCamera = (continuing: Broadcast | null) => {
    if (!continuing) {
      const why = titleProblem(title);
      setTitleError(why);
      if (why) return;
    }
    setResuming(continuing);
    setProblem(null);
    setYoutube("");
    setStep("camera");
  };

  if (step === "camera") {
    return (
      <>
        <StatusBar hidden />
        <LiveStage
          quality={quality(qualityKey)}
          front={camera === "front"}
          title={resuming ? resuming.title : title.trim()}
          connect={connect}
          onEnd={onEnd}
          onLeave={() => {
            setStep("setup");
            void load();
          }}
          problem={problem}
          youtube={youtube}
          onState={onState}
        />
      </>
    );
  }

  if (step === "done") {
    const ended = broadcast;
    return (
      <Screen title="Service ended" back>
        <View style={styles.pad}>
          <T v="body" color="ink2">
            {endProblem
              ? "The phone has stopped sending, but YouTube still shows the service as live."
              : "The live service has ended. YouTube finishes the recording, then it appears in Sermons by itself."}
          </T>
          <Problem text={endProblem} />
          {endProblem ? (
            <Button label="Tell YouTube again" busy={ending} onPress={() => void tellServerItEnded(ended)} />
          ) : null}
          {ended ? <Button label="Watch on YouTube" kind="secondary" onPress={() => void Linking.openURL(ended.watch_url).catch(() => {})} /> : null}
          <Button
            label="Done"
            kind="secondary"
            onPress={() => {
              setStep("setup");
              setBroadcast(null);
              broadcastRef.current = null;
              setTitle(serviceTitle());
              void load();
            }}
          />
        </View>
      </Screen>
    );
  }

  const warning = dataWarning(network, qualityKey);
  const current = status?.current ?? null;
  const ready = status && status.connected && status.set_up;

  return (
    <Screen title="Go live" eyebrow={branch.name} back onRefresh={async () => load()}>
      {loadProblem ? <View style={styles.pad}><Problem text={loadProblem} /></View> : null}
      {!status && !loadProblem ? <ActivityIndicator style={styles.spinner} color={c.ink2} /> : null}
      {status && !status.set_up ? (
        <View style={styles.pad}>
          <Problem text="Going live isn't set up yet: the church's Google project is still to be made." />
        </View>
      ) : null}
      {status && status.set_up && !status.connected ? (
        <View style={styles.pad}>
          <Problem
            text={status.needs_connecting_again
              ? "Google no longer accepts the branch's YouTube permission. The minister connects the channel again on the website: Branch content, Details and YouTube."
              : "The branch's YouTube channel isn't connected yet. The minister connects it on the website: Branch content, Details and YouTube."}
          />
        </View>
      ) : null}
      {ready && current ? (
        <Group title="Live now" footer={`${startedWords(current)}. One service at a time per branch.`}>
          <View style={styles.inside}>
            <T v="headline">{current.title}</T>
            <Button label="Continue it on this phone" onPress={() => openCamera(current)} />
            <Button
              label={confirmEnd ? "Tap again to end it" : "End it"}
              kind="secondary"
              busy={ending}
              onPress={async () => {
                if (!confirmEnd) {
                  setConfirmEnd(true);
                  setTimeout(() => setConfirmEnd(false), 4000);
                  return;
                }
                setConfirmEnd(false);
                await tellServerItEnded(current);
                await load();
              }}
            />
            <Problem text={endProblem} />
          </View>
        </Group>
      ) : null}
      {ready && !current ? (
        <>
          <Group title="The service" footer={status.channel_title ? `On YouTube: ${status.channel_title}` : undefined}>
            <View style={styles.inside}>
              <Field
                label="Title"
                value={title}
                maxLength={100}
                onChangeText={(text) => {
                  setTitle(text);
                  setTitleError(null);
                }}
                error={titleError ?? undefined}
              />
            </View>
          </Group>
          <Group title="Who can watch" footer={WHO_CAN_WATCH.find((w) => w.key === privacy)?.detail}>
            <View style={styles.inside}>
              <Segmented options={WHO_CAN_WATCH as { key: Privacy; label: string }[]} value={privacy} onChange={setPrivacy} />
            </View>
          </Group>
          <Group title="Camera">
            <View style={styles.inside}>
              <Segmented options={CAMERAS as { key: Camera; label: string }[]} value={camera} onChange={setCamera} />
            </View>
          </Group>
          <Group title="Quality" footer={qualityChoices().find((q) => q.key === qualityKey)?.detail}>
            <View style={styles.inside}>
              <Segmented
                options={qualityChoices() as { key: Quality; label: string }[]}
                value={qualityKey}
                onChange={setQualityKey}
              />
            </View>
          </Group>
          <View style={styles.pad}>
            {warning ? <Problem text={warning} /> : null}
            <T v="footnote" color="ink2">
              Turn the phone sideways, and keep it plugged in to charge if you can. The screen stays on while you are live.
            </T>
            <Button label="Open the camera" onPress={() => openCamera(null)} />
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingVertical: 8, gap: 14 },
  inside: { padding: 16, gap: 12 },
  spinner: { marginTop: 40 },
});
