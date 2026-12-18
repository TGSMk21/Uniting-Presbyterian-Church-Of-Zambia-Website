import { NextResponse } from "next/server";
import { cookies, headers } from "next/headers";
import { staffFetch } from "@/Services/staffApi";
import { ACCESS_COOKIE } from "@/Utilities/staffSession.mjs";
import { CHOICE_COOKIE, CHOICE_PATH, CHOICE_SECONDS, afterConnecting, facebookAnswer } from "@/Utilities/facebookConnect.mjs";

// Facebook sends people here after they sign in to connect their branch's page
// (docs/design/SOCIAL.md, T34). The API finishes connecting; this only passes Facebook's answer
// on, as the person signed in, and sends them back to the Social posts page, or to choose a page.
export const dynamic = "force-dynamic";

export async function GET(request) {
  const access = (await cookies()).get(ACCESS_COOKIE)?.value;
  const answer = facebookAnswer(request.nextUrl.searchParams);
  const { status, data } = access
    ? await staffFetch("/staff-facebook/connected/", {
        method: "POST",
        body: answer,
        access,
        forwardedFor: (await headers()).get("x-forwarded-for"),
      })
    : { status: 401, data: null };
  const { path, choose } = afterConnecting(status, data);
  const response = NextResponse.redirect(new URL(path, request.url), 303);
  if (choose) {
    // The key for choosing a page stays out of addresses and away from the page's scripts.
    response.cookies.set(CHOICE_COOKIE, choose, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: CHOICE_PATH, maxAge: CHOICE_SECONDS,
    });
  }
  // Facebook's one-time code is in this address: keep it out of other sites' logs.
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
