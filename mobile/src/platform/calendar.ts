// The phone's own calendar, in the shape src/lib/calendarStore.js expects.
import * as Calendar from "expo-calendar";
import { Platform } from "react-native";

type Details = { title: string; startDate: Date; endDate: Date; location: string; notes: string; timeZone: string };

async function writableCalendar() {
  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const writable = calendars.filter((c) => c.allowsModifications);
  return writable.find((c) => c.isPrimary) ?? writable.find((c) => c.isVisible !== false) ?? writable[0] ?? null;
}

export const phoneCalendar = {
  available: Platform.OS === "android" || Platform.OS === "ios",
  async permission() {
    const current = await Calendar.getCalendarPermissions();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await Calendar.requestCalendarPermissions()).granted;
  },
  async create(details: Details) {
    const calendar = await writableCalendar();
    if (!calendar) throw new Error("no calendar");
    const event = await calendar.createEvent(details);
    return event.id;
  },
  async remove(id: string) {
    const event = await Calendar.ExpoCalendarEvent.get(id);
    await event.delete();
  },
};
