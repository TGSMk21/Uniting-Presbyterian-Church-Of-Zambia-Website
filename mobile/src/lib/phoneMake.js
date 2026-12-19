import { t } from "./i18n/index.js";

// Some makers pause apps in the background, which can hold back reminders.
const MAKES = ["tecno", "infinix", "xiaomi", "redmi", "poco", "itel"];

export function needsBatteryGuide(brand = "") {
  const text = String(brand).toLowerCase();
  return MAKES.some((make) => text.includes(make));
}

export const batteryGuide = () =>
  t("Some phones pause apps in the background, which can delay reminders. On your phone, open Settings, then Apps, then UPCZ, then Battery, and choose Unrestricted or No restrictions. Allow notifications for the app too.");
