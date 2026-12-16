// First run: the crest and its motto, then two short questions on their own pages
// (your name, your branch), then the app. Email is optional and lives in You.
import { useEffect, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeInRight, FadeOutLeft, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { normalizeName } from "../lib/profile.js";
import { haptic } from "../platform/haptics";
import { useApp } from "../state/app";
import { BranchList, shortName } from "../ui/BranchList";
import { Button } from "../ui/Button";
import { Crest } from "../ui/Crest";
import { Field, type FieldRef } from "../ui/Field";
import { T } from "../ui/Text";
import { useTheme } from "../ui/theme";

type Step = "hello" | "name" | "branch";

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { c, reduceMotion } = useTheme();
  const { branches, finishFirstRun, profile } = useApp();
  const [step, setStep] = useState<Step>("hello");
  const [name, setName] = useState(profile.name);
  const [branch, setBranch] = useState(profile.branchSlug);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<FieldRef>(null);

  // Android's Back steps back through the questions before it leaves.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (step === "branch") setStep("name");
      else if (step === "name") setStep("hello");
      else return false;
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const enter = reduceMotion ? FadeIn.duration(200) : FadeInRight.duration(360);
  const leave = reduceMotion ? undefined : FadeOutLeft.duration(200);
  const chosen = branches.find((b) => b.slug === branch);
  const cleanName = normalizeName(name);

  const finish = async () => {
    if (!chosen || !cleanName) return;
    setSaving(true);
    haptic.success();
    await finishFirstRun({ name: cleanName, branchSlug: branch, email: profile.email });
  };

  return (
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: c.paper }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {step === "hello" && (
        <Animated.View key="hello" exiting={leave} style={[styles.fill, styles.hello, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.helloMiddle}>
            <Animated.View entering={reduceMotion ? FadeIn.duration(300) : ZoomIn.springify().damping(18).stiffness(140)}>
              <Crest height={150} />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(reduceMotion ? 0 : 380).duration(600)} style={styles.helloText}>
              <T v="largeTitle" center>Uniting Presbyterian Church in Zambia</T>
              <T v="callout" color="ink2" center style={styles.helloSub}>
                Sermons, daily messages, events and hymns from your branch, and giving with Mobile Money.
              </T>
            </Animated.View>
          </View>
          <Animated.View entering={FadeIn.delay(reduceMotion ? 0 : 700).duration(500)} style={styles.actions}>
            <Button
              label="Begin"
              onPress={() => {
                setStep("name");
                setTimeout(() => nameRef.current?.focus(), 420);
              }}
            />
          </Animated.View>
        </Animated.View>
      )}

      {step === "name" && (
        <Animated.View key="name" entering={enter} exiting={leave} style={[styles.fill, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.page}>
            <T v="label" color="red">Step 1 of 2</T>
            <T v="largeTitle" style={styles.question}>What should we call you?</T>
            <T v="callout" color="ink2" style={styles.explain}>For your greeting each day. Your name stays on this phone.</T>
            <Field
              ref={nameRef}
              big
              value={name}
              onChangeText={setName}
              placeholder="Your first name"
              accessibilityLabel="Your first name"
              autoCapitalize="words"
              autoComplete="given-name"
              textContentType="givenName"
              returnKeyType="next"
              maxLength={40}
              onSubmitEditing={() => cleanName && setStep("branch")}
            />
          </View>
          <View style={styles.actions}>
            <Button label="Continue" disabled={!cleanName} onPress={() => setStep("branch")} />
          </View>
        </Animated.View>
      )}

      {step === "branch" && (
        <Animated.View key="branch" entering={enter} style={styles.fill}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.page, { paddingTop: insets.top + 32, paddingBottom: 140 + insets.bottom }]}
          >
            <T v="label" color="red">Step 2 of 2</T>
            <T v="largeTitle" style={styles.question}>Which branch do you attend?</T>
            <T v="callout" color="ink2" style={styles.explain}>
              The app shows your branch's sermons, messages and events. You can change it later.
            </T>
            <BranchList branches={branches} value={branch} onChange={setBranch} />
          </ScrollView>
          <Animated.View
            entering={FadeIn.duration(300)}
            style={[styles.dock, { paddingBottom: insets.bottom + 16, backgroundColor: c.paper, borderTopColor: c.hairline }]}
          >
            <Button
              label={chosen ? `Start with ${shortName(chosen.name)}` : "Choose your branch"}
              disabled={!chosen || !cleanName}
              busy={saving}
              onPress={finish}
            />
          </Animated.View>
        </Animated.View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hello: { paddingHorizontal: 28 },
  helloMiddle: { flex: 1, alignItems: "center", justifyContent: "center", gap: 36 },
  helloText: { gap: 14, maxWidth: 360 },
  helloSub: { paddingHorizontal: 8 },
  page: { paddingHorizontal: 24, flexGrow: 1 },
  question: { marginTop: 10, marginBottom: 10 },
  explain: { marginBottom: 28 },
  actions: { paddingHorizontal: 24 },
  dock: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 14, paddingHorizontal: 24, borderTopWidth: StyleSheet.hairlineWidth },
});
