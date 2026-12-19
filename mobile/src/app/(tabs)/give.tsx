// Give a tithe, an offering or a gift to a project with Mobile Money (docs/design/GIVING.md).
// Three steps: the form, waiting for the PIN on the phone, and the result with a receipt.
import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import {
  amountProblem,
  clearPending,
  displayPhone,
  failureReason,
  FINAL,
  followGift,
  giftLabel,
  KINDS,
  kwacha,
  loadGivingInfo,
  networkFor,
  networkName,
  newKey as makeKey,
  nextCheckIn,
  normalisePhone,
  parseAmount,
  QUICK_AMOUNTS,
  readNumber,
  readPending,
  receiptText,
  rememberNumber,
  RESEND_AFTER_MS,
  startGift,
  totalLine,
  writePending,
} from "../../lib/giving.js";
import { haptic } from "../../platform/haptics";
import { prefs } from "../../platform/prefs";
import { sharePicture, shareText } from "../../platform/share";
import { useApp } from "../../state/app";
import { Rise } from "../../ui/Bits";
import { BranchList, shortName } from "../../ui/BranchList";
import { Button } from "../../ui/Button";
import { useCardStyle } from "../../ui/Card";
import { Crest } from "../../ui/Crest";
import { Field } from "../../ui/Field";
import { Group, ToggleRow } from "../../ui/Group";
import { CaretDown, Check, CheckCircle, DeviceMobile, DownloadSimple, ShareNetwork, WarningCircle } from "../../ui/icons";
import { Press } from "../../ui/Press";
import { Screen } from "../../ui/Screen";
import { Segmented } from "../../ui/Segmented";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { fonts } from "../../ui/tokens";
import { formatDate } from "../../lib/i18n/index.js";
import { useT } from "../../state/language";

type Gift = {
  token: string;
  status: string;
  reference?: string;
  message?: string;
  reason?: string;
  amount?: string;
  fee?: string;
  total?: string;
  giving_type?: string;
  project?: string;
  branch?: { slug: string; name: string };
  network?: string;
  transaction_id?: string;
  created_at?: string;
  received_at?: string;
};
type Details = { branch: string; giving_type: string; project?: number; amount: string; phone: string; name: string };
type Answer = { ok: boolean; gift?: Gift; error?: string; repeat?: boolean; retry?: boolean; gone?: boolean };
type Phase = "loading" | "form" | "waiting" | "result";

const newKey = (): string => makeKey({ getRandomValues: (a: Uint8Array) => Crypto.getRandomValues(a) } as never);
// giving.js is plain JavaScript; these are the options it reads.
const loadInfo = loadGivingInfo as (o: { branch?: string; amount?: string }) => Promise<{ ok: boolean; data?: any; error?: string }>;

export default function Give() {
  const t = useT();
  const [phase, setPhase] = useState<Phase>("loading");
  const [gift, setGift] = useState<Gift | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  // What was sent, in memory only, so "Try again" can send the prompt again.
  const [lastDetails, setLastDetails] = useState<Details | null>(null);

  // A gift still waiting from before (the app was closed) is picked up again.
  useEffect(() => {
    let alive = true;
    void readPending(prefs).then((pending: { token: string; startedAt: number } | null) => {
      if (!alive) return;
      if (pending) {
        setGift({ token: pending.token, status: "pending" });
        setStartedAt(pending.startedAt);
        setPhase("waiting");
      } else setPhase("form");
    });
    return () => {
      alive = false;
    };
  }, []);

  const started = useCallback(async (next: Gift, details: Details) => {
    const at = Date.now();
    setLastDetails(details);
    await writePending(prefs, next, at).catch(() => {});
    setGift(next);
    setStartedAt(at);
    setPhase(FINAL.has(next.status) ? "result" : "waiting");
  }, []);

  const finish = useCallback(async () => {
    await clearPending(prefs).catch(() => {});
  }, []);

  const startOver = useCallback(async () => {
    await finish();
    setGift(null);
    setPhase("form");
  }, [finish]);


  return (
    <Screen title={t("Give")} eyebrow={phase === "form" ? t("With Mobile Money") : undefined} tabbed>
      {phase === "form" ? <GiveForm onStarted={started} /> : null}
      {phase === "waiting" && gift ? (
        <Waiting
          gift={gift}
          startedAt={startedAt}
          canResend={Boolean(lastDetails)}
          network={networkName(gift.network) || networkFor(lastDetails?.phone ?? "")}
          onUpdate={(next) => {
            setGift(next);
            if (FINAL.has(next.status)) {
              if (next.status === "received") haptic.success();
              else haptic.warn();
              setPhase("result");
            }
          }}
          onResend={async () => {
            const details = { ...(lastDetails as Details), key: newKey(), give_again: true };
            const answer: Answer = await startGift(details);
            if (answer.ok && answer.gift) await started(answer.gift, lastDetails as Details);
            return answer;
          }}
          onStartOver={startOver}
        />
      ) : null}
      {phase === "result" && gift ? (
        <Result
          gift={gift}
          onShown={finish}
          onDone={async () => {
            // Give is a tab: Done leaves a fresh form here and goes back to Today.
            await finish();
            setGift(null);
            setPhase("form");
            router.navigate("/");
          }}
          onAgain={startOver}
        />
      ) : null}
    </Screen>
  );
}

type Info =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; open: boolean; min?: string; max?: string; projects?: { id: number; title: string }[] };

function GiveForm({ onStarted }: { onStarted: (g: Gift, d: Details) => Promise<void> }) {
  const { profile, branches } = useApp();
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const [branch, setBranch] = useState(profile.branchSlug);
  const [pickBranch, setPickBranch] = useState(false);
  const [kind, setKind] = useState("tithe");
  const [project, setProject] = useState("");
  const [amount, setAmount] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [remember, setRemember] = useState(false);
  const [info, setInfo] = useState<Info>({ status: "loading" });
  const [quote, setQuote] = useState<{ amount: string; fee: string; total: string } | null>(null);
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Answer | null>(null);
  const [reload, setReload] = useState(0);
  const key = useRef({ value: "", for: "" });

  useEffect(() => {
    void readNumber(prefs).then((saved: string) => {
      if (saved) {
        setPhone((now) => now || `0${saved.slice(3)}`);
        setRemember(true);
      }
    });
  }, []);

  // Whether giving is open, the limits and the branch's projects.
  useEffect(() => {
    let alive = true;
    void loadInfo({ branch: branch || undefined }).then((answer) => {
      if (!alive) return;
      setInfo(answer.ok ? ({ status: "ready", ...answer.data } as Info) : { status: "error", error: answer.error ?? "" });
    });
    return () => {
      alive = false;
    };
  }, [branch, reload]);

  const projects = useMemo(() => (info.status === "ready" ? info.projects ?? [] : []), [info]);
  const limits = { min: Number(info.status === "ready" && info.min) || 1, max: Number(info.status === "ready" && info.max) || 10000 };
  const parsed: string | null = parseAmount(amount, limits);
  const number: string | null = normalisePhone(phone);
  const network: string = networkFor(phone);

  // The fee comes from the church's server, a moment after the amount stops changing.
  useEffect(() => {
    if (!parsed) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      void loadInfo({ amount: parsed }).then((answer) => {
        if (alive && answer.ok && answer.data?.amount === parsed) setQuote(answer.data);
      });
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [parsed]);
  const shownQuote = quote && quote.amount === parsed ? quote : null;

  const kindValue = kind === "project" && !projects.length ? "tithe" : kind;
  const projectValue =
    kindValue === "project" ? (projects.some((p) => String(p.id) === project) ? project : String(projects[0]?.id ?? "")) : "";

  const errors = {
    branch: branch ? "" : t("Choose your branch."),
    amount: amountProblem(amount, limits) as string,
    phone: number ? "" : t("Enter your Mobile Money number, such as 0971234567."),
  };
  const ready = !errors.branch && !errors.amount && !errors.phone && shownQuote && info.status === "ready" && info.open;
  const branchName = branches.find((b) => b.slug === branch)?.name ?? "";

  const give = async (giveAgain = false) => {
    setTouched(true);
    setProblem(null);
    if (!ready || !parsed || !number) {
      haptic.warn();
      return;
    }
    const details: Details = {
      branch,
      giving_type: kindValue,
      ...(kindValue === "project" ? { project: Number(projectValue) } : {}),
      amount: parsed,
      phone: number,
      name: name.trim(),
    };
    // The same details keep the same key, so pressing Give twice can't start two gifts.
    const signature = JSON.stringify(details);
    if (key.current.for !== signature) key.current = { value: newKey(), for: signature };
    setSending(true);
    const answer: Answer = await startGift({ ...details, key: key.current.value, give_again: giveAgain });
    setSending(false);
    if (answer.ok && answer.gift) {
      await rememberNumber(prefs, number, remember).catch(() => {});
      await onStarted(answer.gift, details);
    } else {
      haptic.warn();
      setProblem(answer);
    }
  };

  if (info.status === "loading") {
    return (
      <View style={styles.pad}>
        <View style={[styles.skel, { height: 150, backgroundColor: c.sunken }]} />
        <View style={[styles.skel, { height: 48, backgroundColor: c.sunken }]} />
      </View>
    );
  }
  if (info.status === "error") {
    return (
      <View style={[styles.pad, styles.centre]}>
        <T v="title2" center>{t("Giving couldn't open")}</T>
        <T v="callout" color="ink2" center>{info.error}</T>
        <Button
          label={t("Try again")}
          kind="secondary"
          small
          onPress={() => {
            setInfo({ status: "loading" });
            setReload((n) => n + 1);
          }}
        />
      </View>
    );
  }
  if (!info.open) {
    return (
      <View style={[styles.pad, styles.centre]}>
        <Crest height={64} />
        <T v="title2" center style={styles.closedTitle}>{t("Not open yet")}</T>
        <T v="callout" color="ink2" center>{t("Giving through the app isn't open yet. Please give at church for now.")}</T>
      </View>
    );
  }

  return (
    <>
      <T v="callout" color="ink2" style={styles.lede}>
        {t("Your phone asks for your Mobile Money PIN, and the gift goes straight to your branch.")}
      </T>

      {/* The amount, set large like the figure on an offering envelope. */}
      <Rise i={0} style={styles.pad}>
        <View style={[card, styles.amountCard]}>
          <T v="label" color="ink2">{t("Amount")}</T>
          <View style={[styles.amountRow, { borderBottomColor: touched && errors.amount ? c.red : c.hairline }]}>
            <T style={[styles.kwacha, { color: amount ? c.ink : c.ink3 }]}>K</T>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="0"
              placeholderTextColor={c.ink3}
              keyboardType="decimal-pad"
              accessibilityLabel={t("Amount in kwacha")}
              selectionColor={c.tint}
              cursorColor={c.tint}
              maxLength={9}
              maxFontSizeMultiplier={1.3}
              style={[styles.amountInput, { color: c.ink }]}
            />
          </View>
          <View style={styles.quick}>
            {QUICK_AMOUNTS.map((value: number) => {
              const on = parsed === value.toFixed(2);
              return (
                <Press
                  key={value}
                  onPress={() => {
                    haptic.select();
                    setAmount(String(value));
                  }}
                  scaleTo={0.94}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={t("{count} kwacha", { count: value })}
                  style={[styles.chip, { backgroundColor: on ? c.navy : c.sunken }]}
                >
                  <T v="subhead" style={{ color: on ? "#FFFFFF" : c.ink }}>K{value}</T>
                </Press>
              );
            })}
          </View>
          {touched && errors.amount ? <T v="footnote" style={{ color: c.red }}>{errors.amount}</T> : null}
        </View>
      </Rise>

      <Rise i={1} style={styles.pad}>
        <T v="label" color="ink2" style={styles.groupTitle}>{t("What you're giving")}</T>
        <Segmented
          options={(KINDS as { value: string; label: string }[])
            .filter((k) => k.value !== "project" || projects.length)
            .map((k) => ({ key: k.value, label: t(k.label) }))}
          value={kindValue}
          onChange={setKind}
        />
        {kindValue === "project" ? (
          <View style={[card, styles.projects]}>
            {projects.map((p, k) => {
              const on = String(p.id) === projectValue;
              return (
                <Press
                  key={p.id}
                  onPress={() => {
                    haptic.select();
                    setProject(String(p.id));
                  }}
                  scaleTo={0.985}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[styles.projectRow, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
                >
                  <T v="body" style={styles.grow}>{p.title}</T>
                  {on ? <Check size={18} color={c.tint} weight="bold" /> : null}
                </Press>
              );
            })}
          </View>
        ) : null}
      </Rise>

      <Rise i={2} style={styles.pad}>
        <T v="label" color="ink2" style={styles.groupTitle}>{t("To")}</T>
        <Press
          onPress={() => setPickBranch((v) => !v)}
          scaleTo={0.985}
          style={[card, styles.branchRow]}
          accessibilityLabel={branchName ? t("Branch: {branch}. Tap to change", { branch: branchName }) : t("Choose your branch")}
          accessibilityState={{ expanded: pickBranch }}
        >
          <View style={styles.grow}>
            <T v="headline">{branchName ? shortName(branchName) : t("Choose your branch")}</T>
            {branchName ? <T v="footnote" color="ink2">Uniting Presbyterian Church in Zambia</T> : null}
          </View>
          <View style={{ transform: [{ rotate: pickBranch ? "180deg" : "0deg" }] }}>
            <CaretDown size={16} color={c.ink3} weight="bold" />
          </View>
        </Press>
        {pickBranch ? (
          <Animated.View entering={FadeIn.duration(200)} style={styles.branchList}>
            <BranchList
              branches={branches}
              value={branch}
              onChange={(slug) => {
                setBranch(slug);
                setPickBranch(false);
              }}
            />
          </Animated.View>
        ) : null}
        {touched && errors.branch ? <T v="footnote" style={[styles.err, { color: c.red }]}>{errors.branch}</T> : null}
      </Rise>

      <Rise i={3} style={styles.pad}>
        <Field
          label={t("Your Mobile Money number")}
          value={phone}
          onChangeText={setPhone}
          placeholder="0971234567"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          hint={network ? `${network}, ${displayPhone(phone)}` : t("Airtel Money, MTN MoMo or Zamtel Kwacha")}
          error={touched && errors.phone ? errors.phone : null}
        />
        <View style={styles.gap} />
        <Group>
          <ToggleRow title={t("Remember this number")} detail={t("Kept on this phone only")} value={remember} onChange={setRemember} />
        </Group>
        <View style={styles.gap} />
        <Field
          label={t("Your name (optional)")}
          value={name}
          onChangeText={setName}
          autoComplete="name"
          maxLength={200}
          hint={t("Leave it empty to give anonymously.")}
        />
      </Rise>

      <Rise i={4} style={styles.pad}>
        <View style={[styles.total, { backgroundColor: c.sunken }]} accessibilityLiveRegion="polite">
          {parsed && shownQuote ? (
            <T v="callout">{totalLine(shownQuote)}</T>
          ) : parsed ? (
            <T v="footnote" color="ink2">{t("Working out the fee...")}</T>
          ) : (
            <T v="footnote" color="ink2">{t("The fee is added to your gift, so your branch receives all of it.")}</T>
          )}
        </View>

        {problem ? (
          <Animated.View entering={FadeIn.duration(200)} style={[styles.problem, { borderColor: c.red }]}>
            <WarningCircle size={20} color={c.red} />
            <View style={styles.grow}>
              <T v="callout">{problem.error}</T>
              {problem.repeat ? (
                <Button label={t("Give again")} kind="quiet" small onPress={() => void give(true)} style={styles.problemAction} />
              ) : problem.retry ? (
                <Button label={t("Try again")} kind="quiet" small onPress={() => void give(false)} style={styles.problemAction} />
              ) : null}
            </View>
          </Animated.View>
        ) : null}

        <Button
          label={shownQuote ? t("Give {amount}", { amount: kwacha(shownQuote.total) }) : t("Give")}
          busy={sending}
          disabled={sending || Boolean(touched && !ready)}
          onPress={() => void give(false)}
          style={styles.giveButton}
        />
        <T v="caption" color="ink3" center style={styles.privacy}>
          {t("Your number, the amount and your name, if you give it, are sent to the church and to Lipila, the payment service, to take the payment.")}
        </T>
      </Rise>
    </>
  );
}

function Pulse() {
  const { c, reduceMotion } = useTheme();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!reduceMotion) t.set(withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1, false));
  }, [reduceMotion, t]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.35 * (1 - t.value), transform: [{ scale: 1 + t.value * 0.7 }] }));
  return (
    <View style={styles.pulse}>
      {reduceMotion ? null : <Animated.View style={[styles.ring, { borderColor: c.tint }, ring]} />}
      <View style={[styles.phone, { backgroundColor: c.sunken }]}>
        <DeviceMobile size={40} color={c.ink} weight="light" />
      </View>
    </View>
  );
}

function Waiting({
  gift,
  startedAt,
  canResend,
  network,
  onUpdate,
  onResend,
  onStartOver,
}: {
  gift: Gift;
  startedAt: number;
  canResend: boolean;
  network: string;
  onUpdate: (g: Gift) => void;
  onResend: () => Promise<Answer>;
  onStartOver: () => void;
}) {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  const [resending, setResending] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const update = useRef(onUpdate);
  const over = useRef(onStartOver);
  useEffect(() => {
    update.current = onUpdate;
    over.current = onStartOver;
  });

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      const answer: Answer = await followGift(gift.token);
      if (!alive) return;
      if (answer.ok && answer.gift) {
        setTrouble(null);
        update.current(answer.gift);
        if (FINAL.has(answer.gift.status)) return;
      } else if (answer.gone) {
        over.current();
        return;
      } else setTrouble(answer.error ?? null);
      setNow(Date.now());
      timer = setTimeout(check, nextCheckIn(Date.now() - startedAt));
    };
    timer = setTimeout(check, gift.amount ? 2000 : 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // Restart only for a new gift.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gift.token]);

  const noAnswer = gift.status === "no_answer";
  const late = now - startedAt > RESEND_AFTER_MS || noAnswer;

  return (
    <View style={[styles.pad, styles.centre]} accessibilityLiveRegion="polite">
      <Pulse />
      {noAnswer ? (
        <>
          <T v="title" center>{t("We haven't heard back yet")}</T>
          <T v="callout" color="ink2" center>{gift.message}</T>
        </>
      ) : (
        <>
          <T v="title" center>{t("Check your phone and enter your Mobile Money PIN")}</T>
          {gift.amount ? (
            <T v="callout" color="ink2" center>
              {network
                ? t("{amount} to {branch}, with {network}.", { amount: kwacha(gift.total), branch: gift.branch?.name ?? "", network })
                : t("{amount} to {branch}.", { amount: kwacha(gift.total), branch: gift.branch?.name ?? "" })}
            </T>
          ) : null}
        </>
      )}
      {trouble ? <T v="footnote" color="ink2" center>{trouble}</T> : null}
      <T v="footnote" color="ink3" center>{t("You can close this page. The result will be here when you come back.")}</T>

      {late ? (
        <Animated.View entering={FadeIn.duration(240)} style={styles.resend}>
          <T v="headline" center>{t("Didn't get the prompt?")}</T>
          {canResend ? (
            <Button
              label={t("Try again")}
              kind="secondary"
              busy={resending}
              onPress={async () => {
                setResending(true);
                setResendError(null);
                const answer = await onResend();
                setResending(false);
                if (!answer.ok) setResendError(answer.error ?? null);
              }}
            />
          ) : (
            <Button label={t("Start again")} kind="secondary" onPress={onStartOver} />
          )}
          <T v="footnote" color="ink2" center>{t("Only enter your PIN once. If an earlier prompt arrives later, you can ignore it.")}</T>
          {resendError ? <T v="footnote" center style={{ color: "#C62828" }}>{resendError}</T> : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

function Result({ gift, onShown, onDone, onAgain }: { gift: Gift; onShown: () => void; onDone: () => void; onAgain: () => void }) {
  const { c, reduceMotion } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const receipt = useRef<ComponentRef<typeof View>>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    onShown();
  }, [onShown]);

  if (gift.status === "received" || gift.status === "held") {
    const held = gift.status === "held";
    const when = gift.received_at || gift.created_at;
    return (
      <View style={styles.pad}>
        <Animated.View entering={reduceMotion ? FadeIn : ZoomIn.springify().damping(16)} style={styles.okIcon}>
          <CheckCircle size={64} color={c.success} weight="fill" />
        </Animated.View>
        <T v="title" center style={styles.resultTitle}>{held ? t("Your payment arrived") : t("Thank you")}</T>
        {held ? <T v="callout" color="ink2" center style={styles.resultText}>{gift.message}</T> : null}

        {/* The receipt is drawn as a card so it can be saved as a picture. */}
        <View ref={receipt} collapsable={false} style={[card, styles.receipt]}>
          <View style={styles.receiptHead}>
            <Crest height={46} />
          </View>
          <T style={[styles.receiptAmount, { color: c.ink }]} center>{kwacha(gift.amount)}</T>
          <T v="callout" color="ink2" center>
            {t("{kind} for {branch}", { kind: giftLabel(gift), branch: gift.branch?.name ?? t("your branch") })}
          </T>
          <View style={[styles.receiptRule, { borderColor: c.hairline }]} />
          <ReceiptLine k={t("Reference")} v={gift.reference ?? ""} />
          {gift.transaction_id ? <ReceiptLine k={t("{network} transaction", { network: networkName(gift.network) || "Mobile Money" })} v={gift.transaction_id} /> : null}
          {Number(gift.fee) > 0 ? <ReceiptLine k={t("Total paid")} v={t("{total} (fee {fee})", { total: kwacha(gift.total), fee: kwacha(gift.fee) })} /> : null}
          {when ? (
            <ReceiptLine
              k={t("Date")}
              v={formatDate(when, "dateTime")}
            />
          ) : null}
        </View>

        {!held ? (
          <View style={styles.receiptActions}>
            <Button
              label={t("Share")}
              kind="secondary"
              small
              icon={<ShareNetwork size={17} color={c.tint} />}
              onPress={() => void shareText({ title: t("Gift receipt"), text: receiptText(gift) })}
              style={styles.grow}
            />
            <Button
              label={t("Save picture")}
              kind="secondary"
              small
              icon={<DownloadSimple size={17} color={c.tint} />}
              onPress={async () => {
                const result = await sharePicture(receipt, t("Gift receipt"));
                if (result === "unavailable") setNote(t("Saving a picture works in the app on your phone."));
                else if (result === "failed") setNote(t("Couldn't make the picture. You can share the receipt as text."));
              }}
              style={styles.grow}
            />
          </View>
        ) : null}
        {note ? <T v="footnote" color="ink2" center style={styles.resultText}>{note}</T> : null}
        <Button label={t("Done")} onPress={onDone} style={styles.giveButton} />
      </View>
    );
  }

  return (
    <View style={[styles.pad, styles.centre]} accessibilityLiveRegion="polite">
      <WarningCircle size={60} color={c.red} weight="light" />
      <T v="title" center>{gift.status === "void" ? t("This gift was cancelled") : t("The payment didn't go through")}</T>
      <T v="callout" color="ink2" center>{gift.status === "void" ? gift.message : String(failureReason(gift.reason))}</T>
      <View style={styles.failActions}>
        <Button label={t("Try again")} onPress={onAgain} />
        <Button label={t("Close")} kind="quiet" onPress={onDone} />
      </View>
    </View>
  );
}

function ReceiptLine({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.receiptLine}>
      <T v="footnote" color="ink2">{k}</T>
      <T v="subhead" selectable style={styles.receiptValue}>{v}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  lede: { paddingHorizontal: 20, marginTop: -6, marginBottom: 20 },
  pad: { paddingHorizontal: 16, marginBottom: 22 },
  centre: { alignItems: "center", gap: 12, paddingTop: 12 },
  closedTitle: { marginTop: 18 },
  skel: { borderRadius: 20, marginBottom: 14 },
  groupTitle: { marginLeft: 4, marginBottom: 8 },
  grow: { flex: 1 },
  gap: { height: 14 },
  err: { marginTop: 8, marginLeft: 4 },
  amountCard: { padding: 18, gap: 12 },
  amountRow: { flexDirection: "row", alignItems: "baseline", gap: 4, borderBottomWidth: 1, paddingBottom: 4 },
  kwacha: { fontFamily: fonts.display, fontSize: 48, lineHeight: 58 },
  amountInput: { flex: 1, fontVariant: ["lining-nums"], fontFamily: fonts.display, fontSize: 48, lineHeight: 58, padding: 0, minHeight: 58, outlineStyle: "none" } as object,
  quick: { flexDirection: "row", gap: 8 },
  chip: { flex: 1, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  projects: { marginTop: 12, overflow: "hidden" },
  projectRow: { flexDirection: "row", alignItems: "center", paddingVertical: 14, paddingHorizontal: 16, gap: 12 },
  branchRow: { flexDirection: "row", alignItems: "center", padding: 16, gap: 12 },
  branchList: { marginTop: 12 },
  total: { borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16 },
  problem: { flexDirection: "row", gap: 12, borderWidth: 1, borderRadius: 14, padding: 14, marginTop: 14 },
  problemAction: { alignSelf: "flex-start", marginTop: 6, marginLeft: -12 },
  giveButton: { marginTop: 18 },
  privacy: { marginTop: 12, paddingHorizontal: 12 },
  pulse: { width: 140, height: 140, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  ring: { position: "absolute", width: 96, height: 96, borderRadius: 48, borderWidth: 2 },
  phone: { width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center" },
  resend: { marginTop: 18, alignItems: "center", gap: 12, alignSelf: "stretch" },
  okIcon: { alignItems: "center", marginTop: 8 },
  resultTitle: { marginTop: 12 },
  resultText: { marginTop: 8 },
  receipt: { marginTop: 22, padding: 22, gap: 6 },
  receiptHead: { alignItems: "center", marginBottom: 12 },
  receiptAmount: { fontVariant: ["lining-nums"], fontFamily: fonts.display, fontSize: 46, lineHeight: 52 },
  receiptRule: { borderTopWidth: 1, borderStyle: "dashed", marginVertical: 14 },
  receiptLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 12, paddingVertical: 4 },
  receiptValue: { flexShrink: 1, textAlign: "right" },
  receiptActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  failActions: { alignSelf: "stretch", gap: 10, marginTop: 14 },
});
