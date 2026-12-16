// Release signing reads the upload key from environment variables only. The keystore and its
// passwords are GitHub secrets and the owner's safe, never this repository (RELEASE.md).
// Without a keystore, the Play bundle (bundleRelease) stops rather than being debug-signed.
// A release APK for testing (assembleRelease) without the key keeps Expo's debug signing,
// so testers get the fast, optimised build they can install directly.
const { withAppBuildGradle } = require("expo/config-plugins");

const MARK = "// UPCZ release signing";

const BLOCK = `
${MARK} (plugins/withReleaseSigning.js)
def upczKeystore = System.getenv("UPCZ_KEYSTORE_PATH")
android {
    if (upczKeystore) {
        signingConfigs {
            upczRelease {
                storeFile file(upczKeystore)
                storePassword System.getenv("UPCZ_KEYSTORE_PASSWORD")
                keyAlias System.getenv("UPCZ_KEY_ALIAS")
                keyPassword System.getenv("UPCZ_KEY_PASSWORD")
            }
        }
        buildTypes.release.signingConfig = signingConfigs.upczRelease
    }
}
gradle.taskGraph.whenReady { graph ->
    def wantsBundle = graph.allTasks.any { it.project.name == "app" && it.name == "bundleRelease" }
    if (wantsBundle && !upczKeystore) {
        throw new GradleException("The Play bundle needs the upload key (UPCZ_KEYSTORE_PATH). See mobile/RELEASE.md.")
    }
}
`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes(MARK)) {
      mod.modResults.contents += BLOCK;
    }
    return mod;
  });
};
