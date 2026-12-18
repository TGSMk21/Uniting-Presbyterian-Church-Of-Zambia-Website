import { branchTag, contentTag } from '@/Utilities/pageContent.mjs'
import { BRANCH_LIST_TAG, UPCOMING_ACTIVITIES_TAG, sectionTag, todayInZambia } from '@/Utilities/branchContent.mjs'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api'

const TIMEOUT_MS = 10000

// Returns null on any failure (HTTP error, timeout, API unreachable) so pages
// render an empty state instead of crashing — including during `next build`.
async function fetchAPI(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`
  try {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...options.headers },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...options,
    })
    if (!res.ok) return null
    return await res.json()
  } catch (err) {
    console.error(`API request failed: ${url}`, err)
    return null
  }
}

// --- Branches ---
// The dashboard clears the tag when staff change service times.
export async function getBranches() {
  return fetchAPI(`/branches/`, { next: { revalidate: 3600, tags: [BRANCH_LIST_TAG] } })
}

export async function getBranch(slug) {
  return fetchAPI(`/branches/${encodeURIComponent(slug)}/`, { next: { revalidate: 3600, tags: [branchTag(slug)] } })
}

// Changed page wording for "national" or a branch slug. The dashboard clears the
// tag on save, so edits show straight away.
export async function getPageContent(scope) {
  return fetchAPI(`/page-content/${encodeURIComponent(scope)}/`, { next: { revalidate: 3600, tags: [contentTag(scope)] } })
}

// --- Branch-scoped content ---
// The dashboard clears these tags when staff save, so changes show straight away.
function cachedFor(...tags) {
  return { next: { revalidate: 3600, tags } }
}

export async function getSermons(branch, page = 1) {
  return fetchAPI(`/sermons/?branch=${branch}&page=${page}`, cachedFor(sectionTag('sermons', branch)))
}

// video_id is only unique within a branch, so the branch is required.
export async function getSermonByVideoId(branch, videoId) {
  return fetchAPI(
    `/sermons/${encodeURIComponent(videoId)}/?branch=${encodeURIComponent(branch)}`,
    cachedFor(sectionTag('sermons', branch)),
  )
}

export async function getProjects(branch) {
  return fetchAPI(`/projects/?branch=${branch}`, cachedFor(sectionTag('projects', branch)))
}

// Newest day first, so a long history never pushes upcoming activities off the first page.
export async function getActivities(branch) {
  return fetchAPI(`/activities/?branch=${branch}&ordering=-date`, cachedFor(sectionTag('activities', branch)))
}

// Every active branch's activities from today on, soonest first.
export async function getUpcomingActivities() {
  // The calendar day in Zambia: just after midnight there, UTC is still on yesterday.
  const today = todayInZambia()
  return fetchAPI(`/activities/?date__gte=${today}`, { next: { revalidate: 3600, tags: [UPCOMING_ACTIVITIES_TAG] } })
}

// General announcements whose dates are current, pinned first.
export async function getAnnouncements(branch) {
  return fetchAPI(`/announcements/?branch=${branch}`, cachedFor(sectionTag('announcements', branch)))
}

export async function getMinisters(branch) {
  return fetchAPI(`/ministers/?branch=${branch}`, cachedFor(sectionTag('ministers', branch)))
}

export async function getDailyMessages(branch) {
  return fetchAPI(`/daily-messages/?branch=${branch}`, cachedFor(sectionTag('messages', branch)))
}

// --- Facebook data deletion (T34) ---
// What was done for a deletion request Meta passed on, by its confirmation code. Never cached.
export async function getFacebookDeletion(code) {
  return fetchAPI(`/facebook/data-deletion/${encodeURIComponent(code)}/`, { next: { revalidate: 0 } })
}
