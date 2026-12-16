// Touch feedback on the moments that matter: a tab, a toggle, a gift received.
// Android's own feedback (performHapticFeedback) is crisp and respects the phone's settings.
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

const android = Platform.OS === "android";

export const haptic = {
  select() {
    if (android) void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick).catch(() => {});
    else if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
  },
  tap() {
    if (android) void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click).catch(() => {});
    else if (Platform.OS === "ios") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },
  toggle(on: boolean) {
    if (android) {
      void Haptics.performAndroidHapticsAsync(on ? Haptics.AndroidHaptics.Toggle_On : Haptics.AndroidHaptics.Toggle_Off).catch(() => {});
    } else if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
  },
  success() {
    if (android) void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm).catch(() => {});
    else if (Platform.OS === "ios") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
  warn() {
    if (android) void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Reject).catch(() => {});
    else if (Platform.OS === "ios") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  },
};
