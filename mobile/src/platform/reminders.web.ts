// A browser can't keep reminders: the switch says so instead.
export type ReminderStatus = "granted" | "denied" | "prompt" | "unavailable";
export const reminderStatus = async (): Promise<ReminderStatus> => "unavailable";
export const askForReminders = async (): Promise<ReminderStatus> => "unavailable";
export const scheduleEventReminders = async (_event: unknown, _branch: string) => false;
export const cancelEventReminders = async (_id: number | string) => {};
export const cancelAllReminders = async () => {};
export const syncReminders = async (_events: unknown[], _branch: string, _added: string[]) => {};
export const onReminderOpened = (_open: (eventId: string) => void) => () => {};
export const syncPostReminders = async (_posts: unknown[], _scope: string, _ask = false) => false;
export const onPostReminderOpened = (_open: (post: { id: string; scope: string }) => void) => () => {};
export const cancelPostReminders = async () => {};
