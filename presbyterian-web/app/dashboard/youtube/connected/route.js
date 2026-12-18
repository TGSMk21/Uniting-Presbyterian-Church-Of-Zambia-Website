import { NextResponse } from "next/server";
import { cookies, headers } from "next/headers";
import { staffFetch } from "@/Services/staffApi";
import { ACCESS_COOKIE } from "@/Utilities/staffSession.mjs";
import { afterConnecting, googleAnswer } from "@/Utilities/youtubeConnect.mjs";

// Google sends people here after they sign in to connect their branch's YouTube channel
// (docs/design/STAFF-APP.md, T30). The API finishes connecting; this only passes Google's answer
// on, as the person signed in, and sends them back to their branch's page.
export const dynamic = "force-dynamic";

export async function GET(request) {
  const access = (await cookies()).get(ACCESS_COOKIE)?.value;
  const answer = googleAnswer(request.nextUrl.searchParams);
  const { status, data } = access
    ? await staffFetch("/staff-youtube/connected/", {
        method: "POST",
        body: answer,
        access,
        forwardedFor: (await headers()).get("x-forwarded-for"),
      })
    : { status: 401, data: null };
  const response = NextResponse.redirect(new URL(afterConnecting(status, data), request.url), 303);
  // Google's one-time code is in this address: keep it out of other sites' logs.
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
