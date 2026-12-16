// A link that leads nowhere in the app: say so plainly and offer the way home.
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Empty } from "../ui/Bits";
import { Screen } from "../ui/Screen";

export default function NotFound() {
  return (
    <Screen title="Not found" back>
      <View style={styles.pad}>
        <Empty title="This page isn't in the app" text="It may have moved. Today has everything from your branch." action="Go to Today" onAction={() => router.replace("/")} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ pad: { paddingHorizontal: 16 } });
