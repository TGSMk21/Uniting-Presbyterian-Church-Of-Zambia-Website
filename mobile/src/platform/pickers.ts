// Android's own date and time pickers, for staff forms. Each answers "YYYY-MM-DD" or
// "HH:MM", or null if the person closed the picker.
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { localIso } from "../lib/events.js";

function open(mode: "date" | "time", value: Date): Promise<Date | null> {
  return new Promise((resolve) => {
    DateTimePickerAndroid.open({
      value,
      mode,
      is24Hour: true,
      onChange: (event, date) => resolve(event.type === "set" && date ? date : null),
    });
  });
}

export async function pickDate(current: string): Promise<string | null> {
  const start = /^\d{4}-\d{2}-\d{2}$/.test(current) ? new Date(`${current}T12:00:00`) : new Date();
  const chosen = await open("date", start);
  return chosen ? localIso(chosen) : null;
}

export async function pickTime(current: string): Promise<string | null> {
  const start = new Date();
  const match = /^(\d{2}):(\d{2})$/.exec(current);
  start.setHours(match ? Number(match[1]) : 18, match ? Number(match[2]) : 0, 0, 0);
  const chosen = await open("time", start);
  if (!chosen) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(chosen.getHours())}:${pad(chosen.getMinutes())}`;
}
