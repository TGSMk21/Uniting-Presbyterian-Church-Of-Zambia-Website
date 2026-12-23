// The Bible shelf: the three Bibles standing as covers side by side (matching the hymnbook
// shelf), plus a quick card underneath to continue reading where the member left off.
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useBible, type Bible } from "../../state/bible";
import { useLanguage } from "../../state/language";
import { Empty, Rise } from "../../ui/Bits";
import { useCardStyle } from "../../ui/Card";
import { BookOpenText, CaretRight, Cross, MagnifyingGlass } from "../../ui/icons";
import { Press } from "../../ui/Press";
import { Screen } from "../../ui/Screen";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

const COVER_TITLE: Record<string, string> = {
  gnt: "GNT",
  kjv: "KJV",
  chewa: "Chewa",
};

const COVER_SUBTITLE: Record<string, string> = {
  gnt: "Good News Bible",
  kjv: "King James Version",
  chewa: "Baibulo la Chichewa",
};

const bookName = (bible: Bible, id: string) => bible.books.find((b) => b.id === id)?.name ?? id;

export default function BibleTab() {
  const { bibles, bible, place, chooseBible } = useBible();
  const { t } = useLanguage();
  const { c } = useTheme();
  const card = useCardStyle();

  if (!bibles.length) {
    return (
      <Screen title={t("Bible")} tabbed>
        <Empty
          title={t("The Bible is on its way")}
          text={t("The church is adding the Bible in English, Chichewa and Chitumbuka. It will be here when it is ready, and you will be able to read it without the internet.")}
        />
      </Screen>
    );
  }

  const openBible = (code: string) => {
    chooseBible(code);
    router.push("/bible-read");
  };

  return (
    <Screen title={t("Bible")} tabbed>
      <T v="callout" color="ink2" style={styles.lede}>
        {t("Choose a Bible to read. Good News Bible works without the internet, and other chapters save as you open them.")}
      </T>

      <View style={styles.searchPad}>
        <Press
          onPress={() => router.push("/bible-search")}
          scaleTo={0.985}
          feedback="tap"
          accessibilityRole="button"
          accessibilityLabel={t("Search the Bible")}
          style={[styles.searchBar, { backgroundColor: c.sunken }]}
        >
          <MagnifyingGlass size={18} color={c.ink3} />
          <T v="body" color="ink3" numberOfLines={1} style={styles.grow}>{t("Phrase, verse or topic")}</T>
        </Press>
      </View>

      <View style={styles.shelf}>
        {bibles.map((b, i) => {
          const coverTitle = COVER_TITLE[b.code] || b.tabLabel || b.short || b.name;
          const subtitle = COVER_SUBTITLE[b.code] || b.name;
          return (
            <Rise key={b.code} i={i} style={styles.slot}>
              <Press
                onPress={() => openBible(b.code)}
                scaleTo={0.96}
                feedback="tap"
                accessibilityRole="button"
                accessibilityLabel={subtitle}
                style={[styles.cover, { backgroundColor: c.deep }]}
              >
                <View style={styles.inset} pointerEvents="none" />
                <View style={styles.spine} pointerEvents="none" />
                <View style={styles.coverTop}>
                  <Cross size={34} color="rgba(255,255,255,0.9)" weight="duotone" />
                </View>
                <View style={styles.coverMid}>
                  <T v="title2" center style={styles.coverName} numberOfLines={1} adjustsFontSizeToFit>
                    {coverTitle}
                  </T>
                  <View style={styles.coverRule} />
                  <T v="label" center style={styles.coverKind}>{t("Bible")}</T>
                </View>
              </Press>
              <T v="footnote" color="ink2" center style={styles.lang} numberOfLines={2}>
                {subtitle}
              </T>
            </Rise>
          );
        })}
      </View>

      {bible && place ? (
        <Rise i={bibles.length} style={styles.pad}>
          <T v="label" color="ink2" style={styles.groupTitle}>{t("Continue reading")}</T>
          <Press
            onPress={() => router.push("/bible-read")}
            scaleTo={0.985}
            accessibilityRole="button"
            accessibilityLabel={`${t("Continue reading")}: ${bookName(bible, place.book)} ${place.chapter}, ${bible.name}`}
            style={[card, styles.continueRow]}
          >
            <View style={[styles.continueBadge, { backgroundColor: c.sunken }]}>
              <BookOpenText size={20} color={c.tint} weight="duotone" />
            </View>
            <View style={styles.grow}>
              <T v="headline" numberOfLines={1}>{`${bookName(bible, place.book)} ${place.chapter}`}</T>
              <T v="footnote" color="ink2" numberOfLines={1}>{COVER_SUBTITLE[bible.code] || bible.name}</T>
            </View>
            <CaretRight size={16} color={c.ink3} weight="bold" />
          </Press>
        </Rise>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  lede: { paddingHorizontal: 20, marginBottom: 16 },
  searchPad: { paddingHorizontal: 16, marginBottom: 20 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 16,
    minHeight: 50,
  },
  shelf: { flexDirection: "row", paddingHorizontal: 16, gap: 12, marginBottom: 28 },
  slot: { flex: 1 },
  cover: {
    aspectRatio: 0.66,
    borderRadius: 6,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
    overflow: "hidden",
    justifyContent: "center",
    gap: 14,
    paddingVertical: 16,
    paddingLeft: 14,
    paddingRight: 8,
    boxShadow: "0px 2px 3px rgba(10,14,40,0.18), 0px 12px 24px rgba(10,14,40,0.18)",
  },
  inset: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    margin: 6,
    marginLeft: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    borderRadius: 4,
  },
  spine: { position: "absolute", left: 0, top: 0, bottom: 0, width: 6, backgroundColor: "rgba(0,0,0,0.22)" },
  coverTop: { alignItems: "center" },
  coverMid: { alignItems: "center" },
  coverName: { color: "#FFFFFF", fontSize: 21, lineHeight: 25 },
  coverRule: { width: 18, height: 1, backgroundColor: "rgba(255,255,255,0.45)", marginVertical: 7 },
  coverKind: { color: "rgba(255,255,255,0.72)", fontSize: 9.5, letterSpacing: 2.2 },
  lang: { marginTop: 10, paddingHorizontal: 2 },
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  groupTitle: { marginLeft: 4, marginBottom: 8 },
  continueRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, paddingHorizontal: 16 },
  continueBadge: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  grow: { flex: 1, gap: 2 },
});
