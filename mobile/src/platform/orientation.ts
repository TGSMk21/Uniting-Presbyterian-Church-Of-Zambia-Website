// Going live films sideways (T31): the Go live camera turns the screen to landscape, and the rest
// of the app stays upright.
import * as ScreenOrientation from "expo-screen-orientation";

export async function sideways() {
  try {
    await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
  } catch {
    // The web build can't turn the screen; the page is shown as it is.
  }
}

export async function upright() {
  try {
    await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
  } catch {
    // As above.
  }
}
