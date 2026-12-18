---
name: upcz-ui-design
description: The UPCZ design system for the Android app (mobile/), the public website and the staff dashboard (presbyterian-web/). Use before creating or changing any screen, page, component, style, icon, animation or interface wording in this repository, and when reviewing such a change.
---

# UPCZ UI design

Before you change anything people see or touch, read `docs/design/UI-UX.md` in full. It holds
the tokens, components, patterns, wording rules and checks for each surface.

Then:

1. **Name the surface**: the app (`mobile/`), the public website (`presbyterian-web/app/(national)`
   and `app/[branch]`, styled in `app/globals.css`) or the dashboard
   (`presbyterian-web/app/dashboard`, styled in `app/dashboard/dashboard.css`). Each has its own
   design language; never mix them.
2. **Reuse** the components and classes listed for that surface. Use tokens only: no new colours,
   gradients, glows or card shadows.
3. **Write the words** to the house rules: plain English, sentence case, no em or en dashes, no
   exclamation marks, "branch" not "congregation", errors as full sentences ending in "." or "?".
4. **Cover the states**: loading, empty, error, offline, signed out, long text; light and dark;
   reduced motion; larger text; 360 px wide.
5. **Run the checks** in section 7 of the guide and look at screenshots before handing over.
6. **Keep the docs true**: update `docs/design/UI-UX.md` when you add a token, component or
   pattern, and `FEATURES.md` (at the repository root) when a feature changes.
