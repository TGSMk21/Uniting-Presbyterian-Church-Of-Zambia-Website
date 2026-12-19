// Giving history: gifts given from this phone, saved locally so receipts work offline.
// Any gift still waiting or held for checking refreshes automatically when online.
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  giftLabel,
  giftStatusMeta,
  historySummary,
  kwacha,
  needsRefresh,
  readHistory,
  refreshHistory,
} from "../lib/giving.js";
import { formatDate, tn } from "../lib/i18n/index.js";
import { prefs } from "../platform/prefs";
import { useT } from "../state/language";
import { Empty, Rise } from "../ui/Bits";
import { shortName } from "../ui/BranchList";
import { useCardStyle } from "../ui/Card";
import { GiftStatusBadge, type Gift } from "../ui/GivingParts";
import { CaretRight } from "../ui/icons";
import { Press } from "../ui/Press";
import { Screen } from "../ui/Screen";
import { T } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { fonts } from "../ui/tokens";

function giftShortDate(gift: Gift) {
  const raw = gift.received_at || gift.created_at;
  return raw ? formatDate(String(raw).slice(0, 10), "short") : "";
}

export default function GivingHistory() {
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const [list, setList] = useState<Gift[] | null>(null);
  const [offlineNote, setOfflineNote] = useState(false);

  const load = useCallback(async (checkServer: boolean) => {
    const saved = (await readHistory(prefs)) as Gift[];
    setList(saved);
    if (!checkServer && !saved.some((item) => needsRefresh(item))) return;
    const res = await refreshHistory(prefs);
    setList(res.list as Gift[]);
    setOfflineNote(Boolean(res.offline));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load]),
  );

  const summary = useMemo(() => historySummary(list ?? []), [list]);

  return (
    <Screen title={t("Giving history")} back onRefresh={() => load(true)}>
      {list === null ? (
        <View style={styles.pad}>
          <View style={[styles.skel, { height: 112, backgroundColor: c.sunken }]} />
          <View style={[styles.skel, { height: 180, backgroundColor: c.sunken }]} />
        </View>
      ) : list.length === 0 ? (
        <Empty
          title={t("No gifts yet")}
          text={t("Gifts you give through the app appear here with their receipts.")}
          action={t("Give")}
          onAction={() => router.navigate("/give")}
        />
      ) : (
        <>
          <T v="callout" color="ink2" style={styles.lede}>
            {t("Gifts given from this phone. Saved here so your receipts work offline.")}
          </T>

          {offlineNote ? (
            <View style={[styles.note, { backgroundColor: c.sunken }]}>
              <T v="footnote" color="ink2">
                {t("Couldn't reach the church's server. Showing what is saved on this phone.")}
              </T>
            </View>
          ) : null}

          {summary.receivedCount > 0 ? (
            <Rise i={0} style={styles.pad}>
              <View style={[card, styles.summary]}>
                <T v="label" color="ink2">{t("Total received")}</T>
                <T style={[styles.summaryAmount, { color: c.ink }]}>{kwacha(summary.receivedTotal)}</T>
                <T v="footnote" color="ink2">
                  {tn(summary.receivedCount, "1 gift received on this phone", "{count} gifts received on this phone")}
                </T>
              </View>
            </Rise>
          ) : null}

          <Rise i={summary.receivedCount > 0 ? 1 : 0} style={styles.pad}>
            <T v="label" color="ink2" style={styles.groupTitle}>{t("Your gifts")}</T>
            <View style={[card, styles.rows]}>
              {list.map((gift, index) => {
                const key = gift.token || gift.reference || String(index);
                const when = giftShortDate(gift);
                const place = gift.branch?.name ? shortName(gift.branch.name) : "";
                const sub = [place, when].filter(Boolean).join(" · ");
                const muted = gift.status === "void" || gift.status === "failed";
                const statusLabel = giftStatusMeta(gift.status).label;
                return (
                  <Press
                    key={key}
                    onPress={() => router.push({ pathname: "/gift/[token]", params: { token: key } })}
                    scaleTo={0.985}
                    feedback="tap"
                    style={[
                      styles.row,
                      index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline },
                    ]}
                    accessibilityLabel={[giftLabel(gift), kwacha(gift.amount), sub, statusLabel].filter(Boolean).join(", ")}
                  >
                    <View style={styles.grow}>
                      <T v="headline" numberOfLines={1}>{giftLabel(gift)}</T>
                      {sub ? <T v="footnote" color="ink2" numberOfLines={1}>{sub}</T> : null}
                      <View style={styles.badge}>
                        <GiftStatusBadge status={gift.status} />
                      </View>
                    </View>
                    <View style={styles.right}>
                      <T
                        v="headline"
                        color={muted ? "ink2" : "ink"}
                        style={styles.amount}
                      >
                        {kwacha(gift.amount)}
                      </T>
                      <CaretRight size={16} color={c.ink3} weight="bold" />
                    </View>
                  </Press>
                );
              })}
            </View>
          </Rise>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  lede: { paddingHorizontal: 20, marginTop: -6, marginBottom: 20 },
  pad: { paddingHorizontal: 16, marginBottom: 22 },
  skel: { borderRadius: 18, marginBottom: 14 },
  note: { marginHorizontal: 16, marginBottom: 16, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  summary: { padding: 20, gap: 4 },
  summaryAmount: { fontVariant: ["lining-nums"], fontFamily: fonts.display, fontSize: 38, lineHeight: 46 },
  groupTitle: { marginLeft: 4, marginBottom: 8 },
  rows: { overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  grow: { flex: 1, gap: 2 },
  badge: { marginTop: 4 },
  right: { flexDirection: "row", alignItems: "center", gap: 6 },
  amount: { fontVariant: ["lining-nums", "tabular-nums"] },
});
