// Language, from You (T38): the same list as at first open. A tap changes the app at once.
import { StyleSheet, View } from "react-native";
import { useLanguage } from "../state/language";
import { LanguageList } from "../ui/LanguageList";
import { Screen } from "../ui/Screen";
import { T } from "../ui/Text";

export default function LanguagePage() {
  const { lang, choose, t } = useLanguage();
  return (
    <Screen title={t("Language")} back>
      <View style={styles.pad}>
        <LanguageList value={lang} onChange={(code) => void choose(code)} />
        <T v="footnote" color="ink2" style={styles.note}>
          {t("Sermons, messages and notices stay in the language your branch writes them in.")}
        </T>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 20 },
  note: { marginHorizontal: 4, marginTop: 10 },
});
