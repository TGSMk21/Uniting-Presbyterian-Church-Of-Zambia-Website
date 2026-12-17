// The web preview has no Android pickers: a plain prompt stands in, so previews and the
// browser test can fill staff forms.
export async function pickDate(current: string): Promise<string | null> {
  const answer = globalThis.prompt?.("Date (YYYY-MM-DD)", current) ?? null;
  return answer && /^\d{4}-\d{2}-\d{2}$/.test(answer.trim()) ? answer.trim() : null;
}

export async function pickTime(current: string): Promise<string | null> {
  const answer = globalThis.prompt?.("Time (HH:MM)", current || "18:00") ?? null;
  return answer && /^([01]\d|2[0-3]):[0-5]\d$/.test(answer.trim()) ? answer.trim() : null;
}
