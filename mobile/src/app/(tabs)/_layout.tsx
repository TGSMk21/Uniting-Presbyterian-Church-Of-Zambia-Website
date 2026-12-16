// Four tabs over one blurred page: the pages render inside the blur target, so the floating
// bar frosts whatever scrolls under it.
import { TabList, TabSlot, TabTrigger, Tabs } from "expo-router/ui";
import { useRef } from "react";
import { StyleSheet } from "react-native";
import { BlurTarget, type ViewRef } from "../../ui/Chrome";
import { FloatingBar, TabButton, TABS } from "../../ui/TabBar";

export default function TabsLayout() {
  const target = useRef<ViewRef>(null);
  return (
    <Tabs style={styles.fill}>
      <BlurTarget target={target} style={styles.fill}>
        <TabSlot style={styles.fill} />
      </BlurTarget>
      <TabList asChild>
        <FloatingBar target={target}>
          {TABS.map((t) => (
            <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
              <TabButton label={t.label} Icon={t.Icon} />
            </TabTrigger>
          ))}
        </FloatingBar>
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
