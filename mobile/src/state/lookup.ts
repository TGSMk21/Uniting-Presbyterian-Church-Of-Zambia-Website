// Detail pages open from a list, a favourite or a reminder. They find their item in whatever
// is already saved on the phone, so they open at once and offline.
import { eventsResource, homeResource, sermonsResource } from "../lib/resources.js";
import { useApp } from "./app";
import type { ChurchEvent, HomeData, Sermon } from "./types";
import { useResource } from "./useResource";

export function useSermon(id: string | undefined) {
  const { profile, favs } = useApp();
  const slug = profile.branchSlug;
  const list = useResource<{ sermons: Sermon[] }>(slug ? sermonsResource(slug) : null);
  const home = useResource<HomeData>(slug ? homeResource(slug) : null);
  const match = (s: { id: number | string } | null | undefined) => s != null && String(s.id) === String(id);
  const fav = (favs.sermons as { id: number | string; snapshot?: Sermon }[]).find(match)?.snapshot;
  const sermon =
    list.data?.sermons?.find(match) ?? home.data?.sermons?.find(match) ?? (match(home.data?.live) ? home.data?.live : null) ?? fav ?? null;
  return { sermon, loading: !sermon && (list.status === "loading" || home.status === "loading"), refresh: list.refresh };
}

export function useChurchEvent(id: string | undefined) {
  const { profile } = useApp();
  const slug = profile.branchSlug;
  const list = useResource<{ events: ChurchEvent[] }>(slug ? eventsResource(slug) : null);
  const home = useResource<HomeData>(slug ? homeResource(slug) : null);
  const match = (e: ChurchEvent) => String(e.id) === String(id);
  const event = list.data?.events?.find(match) ?? home.data?.events?.find(match) ?? home.data?.recent_events?.find(match) ?? null;
  return { event, loading: !event && (list.status === "loading" || home.status === "loading"), refresh: list.refresh };
}
