// What the app API sends (backend/app_api). Only the fields the app reads.
export type Verse = { text: string; ref: string };
export type Message = {
  id: number;
  title: string;
  reference_verse?: string;
  date: string;
  message?: string;
  verse_text?: string;
  minister_name?: string;
};
export type Sermon = {
  id: number;
  video_id: string;
  title: string;
  reference_verse?: string;
  preached_at: string;
  duration?: string;
  is_live?: boolean;
  minister_name?: string;
};
export type Photo = { id: number; url: string; thumb?: string };
export type ChurchEvent = {
  id: number;
  title: string;
  date: string;
  start_time?: string;
  end_time?: string;
  location?: string;
  details?: string;
  photos?: Photo[];
};
export type Notice = { id: number; title: string; body: string; starts_on: string; is_pinned: boolean };
export type Hymn = { id: number; collection: string; number: number; title: string; verses: string[]; chorus?: string; notes?: string };
export type HymnCollection = { collection: string; label: string; count: number };
export type BranchRef = { slug: string; name: string };

export type HomeData = {
  branch: BranchRef;
  // Where to follow the branch (T33); empty strings for the ones it hasn't set.
  links?: { facebook: string; whatsapp: string; youtube: string };
  date: string;
  verse: Verse | null;
  daily_message: Message | null;
  live: Sermon | null;
  sermons: Sermon[];
  events: ChurchEvent[];
  recent_events: ChurchEvent[];
};
