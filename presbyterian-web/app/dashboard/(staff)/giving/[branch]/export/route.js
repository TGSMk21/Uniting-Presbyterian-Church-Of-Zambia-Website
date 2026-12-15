import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { staffDownload } from "@/Services/staffApi";
import { ACCESS_COOKIE } from "@/Utilities/staffSession.mjs";
import { safeDisposition } from "@/Utilities/csvExport.mjs";
import { givingApiPath } from "@/Utilities/giving.mjs";
import { downloadGate } from "../../../../content-export";

// A branch's gifts as a CSV file, with the list's filters (docs/design/GIVING.md).
export async function GET(request, { params }) {
  const stop = await downloadGate(request);
  if (stop) return stop;
  const { branch } = await params;
  const path = givingApiPath(branch, "export", Object.fromEntries(request.nextUrl.searchParams));
  if (!path) return new NextResponse("Not found", { status: 404 });

  const access = (await cookies()).get(ACCESS_COOKIE)?.value;
  const forwardedFor = (await headers()).get("x-forwarded-for");
  const { status, body, disposition } = await staffDownload(path, { access, forwardedFor });
  if (status === 401) return NextResponse.redirect(new URL("/dashboard/login", request.url));
  if (status === 403 || status === 404) return new NextResponse("Not found", { status: 404 });
  if (status !== 200) return new NextResponse("The file couldn't be made right now. Please try again in a moment. If it keeps happening, tell the church office.", { status: 503 });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": safeDisposition(disposition),
      "Cache-Control": "no-store",
    },
  });
}
