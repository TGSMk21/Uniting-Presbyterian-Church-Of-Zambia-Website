// A link that leads nowhere in the app: say so plainly and offer the way home.
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useT } from "../state/language";
import { Empty } from "../ui/Bits";
import { Screen } from "../ui/Screen";

export default function NotFound() {
  const t = useT();
  return (
    <Screen title={t("Not found")} back>
      <View style={styles.pad}>
        <Empty title={t("This page isn't in the app")} text={t("It may have moved. Today has everything from your branch.")} action={t("Go to Today")} onAction={() => router.replace("/")} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ pad: { paddingHorizontal: 16 } });
