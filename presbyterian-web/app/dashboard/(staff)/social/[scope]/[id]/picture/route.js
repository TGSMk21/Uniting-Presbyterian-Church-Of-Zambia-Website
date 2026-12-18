import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { staffDownload } from "@/Services/staffApi";
import { ACCESS_COOKIE } from "@/Utilities/staffSession.mjs";
import { isPostId, isPostScope } from "@/Utilities/socialPosts.mjs";
import { downloadGate } from "../../../../../content-export";

const PICTURE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const DISPOSITION = /^attachment; filename="[a-z0-9-]{1,60}\.(jpg|png|webp|gif)"$/;

// A post's picture as a file to save and post by hand, passed on from the API.
export async function GET(request, { params }) {
  const stop = await downloadGate(request);
  if (stop) return stop;
  const { scope, id } = await params;
  if (!isPostScope(scope) || !isPostId(id)) return new NextResponse("Not found", { status: 404 });

  const access = (await cookies()).get(ACCESS_COOKIE)?.value;
  const forwardedFor = (await headers()).get("x-forwarded-for");
  const { status, body, disposition, contentType } = await staffDownload(
    `/staff/${encodeURIComponent(scope)}/posts/${id}/picture-file/`, { access, forwardedFor },
  );
  if (status === 401) return NextResponse.redirect(new URL("/dashboard/login", request.url));
  if (status === 403 || status === 404) return new NextResponse("This post has no picture to download.", { status: 404 });
  const type = (contentType || "").split(";")[0].trim();
  if (status !== 200 || !PICTURE_TYPES.has(type)) {
    return new NextResponse("The picture couldn't be fetched right now. Please try again in a moment.", { status: 503 });
  }
  return new NextResponse(body, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": DISPOSITION.test(disposition || "") ? disposition : 'attachment; filename="post.jpg"',
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
