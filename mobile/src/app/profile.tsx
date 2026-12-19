// Your name, email and branch. Saved on this phone only.
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { profileErrors } from "../lib/profile.js";
import { haptic } from "../platform/haptics";
import { useApp } from "../state/app";
import { useT } from "../state/language";
import { BranchList } from "../ui/BranchList";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Screen } from "../ui/Screen";
import { T } from "../ui/Text";

export default function ProfilePage() {
  const { profile, branches, saveProfile } = useApp();
  const t = useT();
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [branch, setBranch] = useState(profile.branchSlug);
  const [tried, setTried] = useState(false);
  const errors = profileErrors({ email });
  const changed = name !== profile.name || email !== profile.email || branch !== profile.branchSlug;

  const save = async () => {
    setTried(true);
    if (errors.email || !branch) {
      haptic.warn();
      return;
    }
    await saveProfile({ name, email, branchSlug: branch });
    haptic.success();
    if (router.canGoBack()) router.back();
  };

  return (
    <Screen title={t("Your details")} back>
      <View style={styles.pad}>
        <Field label={t("Your name")} value={name} onChangeText={setName} placeholder={t("Your first name")} autoCapitalize="words" maxLength={40} returnKeyType="next" />
        <Field
          label={t("Email (optional)")}
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          hint={t("Kept on this phone only.")}
          error={tried ? errors.email : null}
        />
      </View>
      <View style={styles.pad}>
        <T v="subhead" color="ink2" style={styles.label}>{t("Your branch")}</T>
        <BranchList branches={branches} value={branch} onChange={setBranch} findNearest />
        {tried && !branch ? <T v="footnote" color="red" style={styles.label}>{t("Choose your branch to carry on.")}</T> : null}
      </View>
      <View style={styles.pad}>
        <Button label={t("Save")} onPress={() => void save()} disabled={!changed} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 20, gap: 14 },
  label: { marginLeft: 4 },
});
