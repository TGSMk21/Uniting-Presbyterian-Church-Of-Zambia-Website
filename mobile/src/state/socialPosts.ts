// Posts for Facebook and WhatsApp in the staff app (T33): the places this person looks after,
// the post type, and keeping the phone's reminders in step after a change.
import { postPlaces, postsPath } from "../lib/socialPosts.js";
import { syncPostReminders } from "../platform/reminders";
import { useStaff } from "./staff";

export type PostPlace = { slug: string; name: string; may_approve: boolean };
export type SocialPost = {
  id: number; branch: string | null; source_kind: string; source: string; title: string;
  facebook_text: string; whatsapp_text: string; link: string; picture: string; picture_from: "" | "upload" | "item" | "banner";
  status: "draft" | "waiting" | "approved";
  stage: "draft" | "sent_back" | "waiting" | "approved" | "planned" | "posted" | "missed";
  review_note: string; written_by_name: string; approved_by_name: string; approved_at: string | null;
  planned_for: string | null; planned_by_name: string; planned_by_me: boolean;
  posted_whatsapp_at: string | null; posted_whatsapp_by_name: string;
  posted_facebook_at: string | null; posted_facebook_by_name: string;
  may_approve: boolean; created_at: string; updated_at: string;
  // Facebook posting by itself (T34). Older servers leave these out.
  facebook_by_itself?: boolean; facebook_state?: "" | "scheduled" | "published" | "failed";
  facebook_url?: string; facebook_problem?: string;
};

// The place chosen (from the address, else the person's own branch first).
export function usePostPlace(wanted?: string) {
  const { me } = useStaff();
  const places = postPlaces(me) as PostPlace[];
  const place = places.find((p) => p.slug === wanted) ?? places[0] ?? null;
  return { places, place };
}

// After planning or marking a post: the reminders on this phone follow at once. `ask` shows
// the permission prompt, for someone who has just chosen a time.
export function useRefreshReminders() {
  const { request } = useStaff();
  return async (scope: string, ask = false) => {
    const { status, data } = await request(postsPath(scope, null, "reminders"));
    if (status === 200 && Array.isArray(data)) await syncPostReminders(data, scope, ask);
  };
}
