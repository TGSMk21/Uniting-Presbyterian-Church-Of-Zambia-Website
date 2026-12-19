// First run, after the opening: the language the app speaks (T38), the crest and its motto, then two
// short questions on their own pages (your name, your branch), then the app. Email is optional and
// lives in You. Choosing a language changes the words at once, so the rest is in that language.
import { useEffect, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeInRight, FadeOutLeft } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { normalizeName } from "../lib/profile.js";
import { haptic } from "../platform/haptics";
import { useApp } from "../state/app";
import { useLanguage } from "../state/language";
import { BranchList, shortName } from "../ui/BranchList";
import { Button } from "../ui/Button";
import { Crest } from "../ui/Crest";
import { Field, type FieldRef } from "../ui/Field";
import { LanguageList } from "../ui/LanguageList";
import { T } from "../ui/Text";
import { useTheme } from "../ui/theme";

type Step = "language" | "hello" | "name" | "branch";

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { c, reduceMotion } = useTheme();
  const { branches, finishFirstRun, profile } = useApp();
  const { lang, choose, t } = useLanguage();
  const [step, setStep] = useState<Step>("language");
  const [name, setName] = useState(profile.name);
  const [branch, setBranch] = useState(profile.branchSlug);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<FieldRef>(null);

  // Android's Back steps back through the questions before it leaves.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (step === "branch") setStep("name");
      else if (step === "name") setStep("hello");
      else if (step === "hello") setStep("language");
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
      {step === "language" && (
        <Animated.View key="language" entering={FadeIn.duration(reduceMotion ? 200 : 400)} exiting={leave} style={styles.fill}>
          <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 28, paddingBottom: 140 + insets.bottom }]}>
            <Crest height={52} />
            <T v="largeTitle" style={styles.question} accessibilityRole="header">{t("Choose your language")}</T>
            <T v="callout" color="ink2" style={styles.explain}>{t("The app will speak to you in this language. You can change it later in You.")}</T>
            <LanguageList value={lang} onChange={(code) => void choose(code)} />
          </ScrollView>
          <View style={[styles.dock, { paddingBottom: insets.bottom + 16, backgroundColor: c.paper, borderTopColor: c.hairline }]}>
            <Button label={t("Continue")} onPress={() => setStep("hello")} />
          </View>
        </Animated.View>
      )}

      {step === "hello" && (
        <Animated.View key="hello" entering={enter} exiting={leave} style={[styles.fill, styles.hello, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.helloMiddle}>
            <Animated.View entering={FadeIn.duration(400)}>
              <Crest height={84} />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(reduceMotion ? 0 : 160).duration(520)} style={styles.helloText}>
              <T v="largeTitle" center>Uniting Presbyterian Church in Zambia</T>
              <T v="callout" color="ink2" center style={styles.helloSub}>
                {t("Sermons, daily messages, events and hymns from your branch.")}
              </T>
            </Animated.View>
          </View>
          <Animated.View entering={FadeIn.delay(reduceMotion ? 0 : 360).duration(400)} style={styles.actions}>
            <Button
              label={t("Begin")}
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
            <T v="label" color="red">{t("Step {step} of {steps}", { step: 1, steps: 2 })}</T>
            <T v="largeTitle" style={styles.question}>{t("What is your first name?")}</T>
            <T v="callout" color="ink2" style={styles.explain}>{t("We use it to greet you each day. It stays on this phone.")}</T>
            <Field
              ref={nameRef}
              big
              value={name}
              onChangeText={setName}
              placeholder={t("Your first name")}
              accessibilityLabel={t("Your first name")}
              autoCapitalize="words"
              autoComplete="given-name"
              textContentType="givenName"
              returnKeyType="next"
              maxLength={40}
              onSubmitEditing={() => cleanName && setStep("branch")}
            />
          </View>
          <View style={styles.actions}>
            <Button label={t("Continue")} disabled={!cleanName} onPress={() => setStep("branch")} />
          </View>
        </Animated.View>
      )}

      {step === "branch" && (
        <Animated.View key="branch" entering={enter} style={styles.fill}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.page, { paddingTop: insets.top + 32, paddingBottom: 140 + insets.bottom }]}
          >
            <T v="label" color="red">{t("Step {step} of {steps}", { step: 2, steps: 2 })}</T>
            <T v="largeTitle" style={styles.question}>{t("Which branch do you attend?")}</T>
            <T v="callout" color="ink2" style={styles.explain}>
              {t("The app shows your branch's sermons, messages and events. You can change it later.")}
            </T>
            <BranchList branches={branches} value={branch} onChange={setBranch} findNearest />
          </ScrollView>
          <Animated.View
            entering={FadeIn.duration(300)}
            style={[styles.dock, { paddingBottom: insets.bottom + 16, backgroundColor: c.paper, borderTopColor: c.hairline }]}
          >
            <Button
              label={chosen ? t("Start with {branch}", { branch: shortName(chosen.name) }) : t("Choose your branch")}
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
  helloMiddle: { flex: 1, alignItems: "center", justifyContent: "center", gap: 28 },
  helloText: { gap: 12, maxWidth: 340 },
  helloSub: { paddingHorizontal: 8 },
  page: { paddingHorizontal: 24, flexGrow: 1 },
  question: { marginTop: 10, marginBottom: 10 },
  explain: { marginBottom: 28 },
  actions: { paddingHorizontal: 24 },
  dock: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 14, paddingHorizontal: 24, borderTopWidth: StyleSheet.hairlineWidth },
});
