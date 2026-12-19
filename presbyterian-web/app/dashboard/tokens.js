import { cookies } from "next/headers";
import { ACCESS_COOKIE, ACCESS_MAX_AGE, REFRESH_COOKIE, REFRESH_MAX_AGE, cookieOptions } from "@/Utilities/staffSession.mjs";

// Not a server action: only the dashboard's own actions keep new tokens.
export async function saveTokens({ access, refresh }) {
  const store = await cookies();
  const production = process.env.NODE_ENV === "production";
  store.set(ACCESS_COOKIE, access, cookieOptions({ maxAge: ACCESS_MAX_AGE, production }));
  store.set(REFRESH_COOKIE, refresh, cookieOptions({ maxAge: REFRESH_MAX_AGE, production }));
}
