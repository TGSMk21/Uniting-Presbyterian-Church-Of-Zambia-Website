// One gift from Giving history: full receipt when received, live status check and
// cancellation when still waiting, or a plain explanation when cancelled or failed.
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { StyleSheet, View } from "react-native";
import {
  cancelGift,
  clearPending,
  failureReason,
  FINAL,
  followGift,
  giftLabel,
  kwacha,
  needsRefresh,
  networkName,
  readHistory,
  readPending,
  saveGiftToHistory,
} from "../../lib/giving.js";
import { formatDate } from "../../lib/i18n/index.js";
import { haptic } from "../../platform/haptics";
import { prefs } from "../../platform/prefs";
import { useT } from "../../state/language";
import { Empty } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { useCardStyle } from "../../ui/Card";
import { CancelConfirmCard, GiftStatusBadge, ReceiptActions, ReceiptCard, ReceiptLine, type Gift } from "../../ui/GivingParts";
import { CheckCircle, WarningCircle } from "../../ui/icons";
import { Screen } from "../../ui/Screen";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { fonts } from "../../ui/tokens";

export default function GiftDetail() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const receiptRef = useRef<ComponentRef<typeof View>>(null);
  const [gift, setGift] = useState<Gift | null | undefined>(undefined);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const applyGift = useCallback(async (next: Gift) => {
    setGift(next);
    await saveGiftToHistory(prefs, next).catch(() => {});
    if (FINAL.has(next.status)) {
      const pending = (await readPending(prefs).catch(() => null)) as { token?: string } | null;
      if (pending?.token && pending.token === next.token) {
        await clearPending(prefs).catch(() => {});
      }
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const key = String(token ?? "");
    void readHistory(prefs).then(async (raw) => {
      if (!alive) return;
      const saved = raw as unknown as Gift[];
      const found = saved.find((item) => item.token === key || item.reference === key) ?? null;
      if (found) {
        setGift(found);
        if (needsRefresh(found)) {
          const answer = await followGift(found.token);
          if (alive && answer.ok && answer.gift) await applyGift(answer.gift as Gift);
        }
        return;
      }
      const answer = await followGift(key);
      if (!alive) return;
      if (answer.ok && answer.gift) await applyGift(answer.gift as Gift);
      else setGift(null);
    });
    return () => {
      alive = false;
    };
  }, [token, applyGift]);

  const checkNow = useCallback(async () => {
    if (!gift?.token) return;
    setChecking(true);
    setCheckError(null);
    const answer = await followGift(gift.token);
    setChecking(false);
    if (answer.ok && answer.gift) {
      const next = answer.gift as Gift;
      await applyGift(next);
      if (next.status === "received") haptic.success();
    } else if (!answer.gone) {
      setCheckError(answer.error ?? t("Couldn't reach the church's server. Check your internet connection and try again."));
    }
  }, [gift, applyGift, t]);

  const cancelNow = useCallback(async () => {
    if (!gift?.token) return;
    setCancelling(true);
    setCancelError(null);
    const answer = await cancelGift(gift.token);
    setCancelling(false);
    if (answer.ok && answer.gift) {
      const next = answer.gift as Gift;
      setConfirmCancel(false);
      await applyGift(next);
      if (next.status === "received") haptic.success();
      else haptic.warn();
    } else {
      haptic.warn();
      setCancelError(answer.error ?? t("Couldn't cancel this gift. Please try again."));
    }
  }, [gift, applyGift, t]);

  if (gift === undefined) {
    return (
      <Screen title={t("Gift")} back>
        <View style={styles.pad}>
          <View style={[styles.skel, { height: 220, backgroundColor: c.sunken }]} />
        </View>
      </Screen>
    );
  }

  if (gift === null) {
    return (
      <Screen title={t("Gift")} back>
        <Empty
          title={t("Gift not found")}
          text={t("This gift isn't saved on this phone.")}
          action={t("Giving history")}
          onAction={() => router.replace("/giving-history")}
        />
      </Screen>
    );
  }

  const when = gift.received_at || gift.created_at;
  const waiting = gift.status === "pending" || gift.status === "no_answer";
  const received = gift.status === "received";
  const held = gift.status === "held";
  const cancelled = gift.status === "void";

  if (received || held) {
    return (
      <Screen title={t("Gift receipt")} back onRefresh={held ? checkNow : undefined}>
        <View style={styles.pad}>
          <View style={styles.headIcon}>
            <CheckCircle size={56} color={c.success} weight="fill" />
          </View>
          <T v="title" center style={styles.title}>{held ? t("Your payment arrived") : t("Thank you")}</T>
          {held ? (
            <T v="callout" color="ink2" center style={styles.sub}>
              {gift.message || t("Your payment arrived and is being checked by the church's treasurer.")}
            </T>
          ) : null}

          <ReceiptCard gift={gift} cardRef={receiptRef} />
          {received ? <ReceiptActions gift={gift} cardRef={receiptRef} /> : null}
          {held ? (
            <View style={styles.actions}>
              <Button label={t("Check status")} kind="secondary" busy={checking} onPress={() => void checkNow()} />
              {checkError ? <T v="footnote" color="ink2" center>{checkError}</T> : null}
            </View>
          ) : null}
        </View>
      </Screen>
    );
  }

  return (
    <Screen title={t("Gift")} back onRefresh={waiting ? checkNow : undefined}>
      <View style={[styles.pad, styles.centre]}>
        {waiting ? (
          <GiftStatusBadge status={gift.status} />
        ) : (
          <WarningCircle size={54} color={cancelled ? c.ink2 : c.red} weight="light" />
        )}
        <T v="title" center>
          {waiting
            ? t("Waiting for payment")
            : cancelled
              ? t("This gift was cancelled")
              : t("The payment didn't go through")}
        </T>
        <T v="callout" color="ink2" center>
          {waiting
            ? gift.message || t("Check your phone and enter your Mobile Money PIN.")
            : cancelled
              ? t("If a Mobile Money prompt still appears on your phone, tap Cancel or ignore it. No money is taken unless you enter your PIN.")
              : String(failureReason(gift.reason))}
        </T>

        <View style={[card, styles.detailCard]}>
          <T style={[styles.detailAmount, { color: c.ink }]} center>{kwacha(gift.amount)}</T>
          <T v="callout" color="ink2" center>
            {t("{kind} for {branch}", { kind: giftLabel(gift), branch: gift.branch?.name ?? t("your branch") })}
          </T>
          <View style={[styles.rule, { borderColor: c.hairline }]} />
          {gift.reference ? <ReceiptLine k={t("Reference")} v={gift.reference} /> : null}
          {gift.network ? <ReceiptLine k={t("Network")} v={networkName(gift.network)} /> : null}
          {Number(gift.fee) > 0 ? (
            <ReceiptLine k={t("Total")} v={t("{total} (fee {fee})", { total: kwacha(gift.total), fee: kwacha(gift.fee) })} />
          ) : null}
          {when ? <ReceiptLine k={t("Date")} v={formatDate(when, "dateTime")} /> : null}
        </View>

        {checkError ? <T v="footnote" color="ink2" center>{checkError}</T> : null}

        {waiting ? (
          <View style={styles.actions}>
            <Button label={t("Check status")} kind="secondary" busy={checking} onPress={() => void checkNow()} />
            {confirmCancel ? (
              <CancelConfirmCard
                busy={cancelling}
                error={cancelError}
                onConfirm={() => void cancelNow()}
                onKeepWaiting={() => {
                  setConfirmCancel(false);
                  setCancelError(null);
                }}
              />
            ) : (
              <Button
                label={t("Cancel payment")}
                kind="quiet"
                onPress={() => {
                  haptic.warn();
                  setConfirmCancel(true);
                  setCancelError(null);
                }}
              />
            )}
          </View>
        ) : (
          <View style={styles.actions}>
            <Button label={t("Give again")} onPress={() => router.navigate("/give")} />
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 24 },
  centre: { alignItems: "center", gap: 12, paddingTop: 8 },
  skel: { borderRadius: 18 },
  headIcon: { alignItems: "center", marginTop: 4 },
  title: { marginTop: 10 },
  sub: { marginTop: 8 },
  detailCard: { alignSelf: "stretch", padding: 20, gap: 6, marginTop: 6 },
  detailAmount: { fontVariant: ["lining-nums"], fontFamily: fonts.display, fontSize: 40, lineHeight: 48 },
  rule: { borderTopWidth: 1, borderStyle: "dashed", marginVertical: 12 },
  actions: { alignSelf: "stretch", gap: 10, marginTop: 14 },
});
