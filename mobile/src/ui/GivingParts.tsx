// Shared giving pieces (docs/design/GIVING.md): receipt card, share/save actions,
// status dot label, and the inline cancel confirmation used on Waiting and Gift detail.
import { useState, type ComponentRef, type RefObject } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { giftLabel, giftStatusMeta, kwacha, networkName, receiptText } from "../lib/giving.js";
import { formatDate } from "../lib/i18n/index.js";
import { sharePicture, shareText } from "../platform/share";
import { useT } from "../state/language";
import { Button } from "./Button";
import { useCardStyle } from "./Card";
import { Crest } from "./Crest";
import { DownloadSimple, ShareNetwork } from "./icons";
import { T } from "./Text";
import { useTheme } from "./theme";
import { fonts, type Palette } from "./tokens";

export type Gift = {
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

export function GiftStatusBadge({ status }: { status: string }) {
  const { c } = useTheme();
  const { label, tone } = giftStatusMeta(status);
  const color = (tone in c ? tone : "ink2") as keyof Palette;
  return (
    <View style={styles.tag}>
      <View style={[styles.dot, { backgroundColor: c[color] }]} />
      <T v="caption" color={color}>{label}</T>
    </View>
  );
}

// The receipt is drawn as a flat card so it can be shared as text or saved as a picture.
export function ReceiptCard({ gift, cardRef }: { gift: Gift; cardRef?: RefObject<ComponentRef<typeof View> | null> }) {
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const when = gift.received_at || gift.created_at;
  return (
    <View ref={cardRef} collapsable={false} style={[card, styles.receipt]}>
      <View style={styles.receiptHead}>
        <Crest height={46} />
      </View>
      <T style={[styles.receiptAmount, { color: c.ink }]} center>{kwacha(gift.amount)}</T>
      <T v="callout" color="ink2" center>
        {t("{kind} for {branch}", { kind: giftLabel(gift), branch: gift.branch?.name ?? t("your branch") })}
      </T>
      <View style={[styles.receiptRule, { borderColor: c.hairline }]} />
      {gift.reference ? <ReceiptLine k={t("Reference")} v={gift.reference} /> : null}
      {gift.transaction_id ? (
        <ReceiptLine k={t("{network} transaction", { network: networkName(gift.network) || "Mobile Money" })} v={gift.transaction_id} />
      ) : null}
      {Number(gift.fee) > 0 ? (
        <ReceiptLine k={t("Total paid")} v={t("{total} (fee {fee})", { total: kwacha(gift.total), fee: kwacha(gift.fee) })} />
      ) : null}
      {when ? <ReceiptLine k={t("Date")} v={formatDate(when, "dateTime")} /> : null}
    </View>
  );
}

export function ReceiptActions({ gift, cardRef }: { gift: Gift; cardRef: RefObject<ComponentRef<typeof View> | null> }) {
  const { c } = useTheme();
  const t = useT();
  const [note, setNote] = useState<string | null>(null);
  return (
    <>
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
            const result = await sharePicture(cardRef, t("Gift receipt"));
            if (result === "unavailable") setNote(t("Saving a picture works in the app on your phone."));
            else if (result === "failed") setNote(t("Couldn't make the picture. You can share the receipt as text."));
          }}
          style={styles.grow}
        />
      </View>
      {note ? <T v="footnote" color="ink2" center style={styles.note}>{note}</T> : null}
    </>
  );
}

export function ReceiptLine({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.receiptLine}>
      <T v="footnote" color="ink2">{k}</T>
      <T v="subhead" selectable style={styles.receiptValue}>{v}</T>
    </View>
  );
}

// Inline confirmation before cancelling an in-progress Mobile Money payment.
export function CancelConfirmCard({
  busy,
  error,
  onConfirm,
  onKeepWaiting,
  onLeave,
}: {
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onKeepWaiting: () => void;
  onLeave?: () => void;
}) {
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();
  return (
    <Animated.View entering={FadeIn.duration(200)} style={[card, styles.cancelCard]}>
      <T v="headline" center>{t("Cancel this payment?")}</T>
      <T v="footnote" color="ink2" center>
        {t("If a Mobile Money prompt arrives on your phone, tap Cancel or ignore it. No money is taken unless you enter your PIN.")}
      </T>
      {error ? <T v="footnote" center style={{ color: c.red }}>{error}</T> : null}
      <View style={styles.cancelActions}>
        <Button label={t("Cancel this payment")} kind="secondary" busy={busy} onPress={onConfirm} />
        <Button label={t("Keep waiting")} kind="quiet" small disabled={busy} onPress={onKeepWaiting} />
        {error && onLeave ? <Button label={t("Back to Give")} kind="quiet" small disabled={busy} onPress={onLeave} /> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tag: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  receipt: { marginTop: 22, padding: 22, gap: 6 },
  receiptHead: { alignItems: "center", marginBottom: 12 },
  receiptAmount: { fontVariant: ["lining-nums"], fontFamily: fonts.display, fontSize: 46, lineHeight: 52 },
  receiptRule: { borderTopWidth: 1, borderStyle: "dashed", marginVertical: 14 },
  receiptLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 12, paddingVertical: 4 },
  receiptValue: { flexShrink: 1, textAlign: "right" },
  receiptActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  grow: { flex: 1 },
  note: { marginTop: 8 },
  cancelCard: { alignSelf: "stretch", padding: 18, gap: 10, marginTop: 6 },
  cancelActions: { alignSelf: "stretch", gap: 6, marginTop: 4 },
});
