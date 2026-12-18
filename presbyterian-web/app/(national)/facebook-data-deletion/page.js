import Link from "next/link";
import { connection } from "next/server";
import { getFacebookDeletion } from "@/Services/api";
import { isDeletionCode } from "@/Utilities/facebookConnect.mjs";

export const metadata = {
  title: "Facebook data deletion | Uniting Presbyterian Church in Zambia",
  description: "How to remove what UPCZ keeps when a branch's Facebook page is connected, and the state of a deletion request.",
  robots: { index: false },
};

// Meta sends people here after they ask Facebook to delete what UPCZ keeps about them
// (docs/design/SOCIAL.md, T34). With a confirmation code, it shows what was done.
export default async function FacebookDataDeletion({ searchParams }) {
  await connection();
  const code = (await searchParams)?.code;
  const valid = isDeletionCode(code);
  const found = valid ? await getFacebookDeletion(code) : null;
  const removed = found?.pages_removed ?? 0;

  return (
    <main>
      <section className="page-banner">
        <div className="page-banner-inner">
          <span className="page-banner-label">Facebook pages</span>
          <h1 style={{ fontFamily: "var(--font-playfair)" }}>Facebook data deletion</h1>
        </div>
      </section>
      <section className="page-section">
        <div className="page-section-inner prose">
          {valid && found && (
            <div role="status">
              <h2>Your request is done</h2>
              <p>
                Confirmation code <strong>{found.code}</strong>.{" "}
                {removed
                  ? `${removed === 1 ? "The Facebook page" : `${removed} Facebook pages`} you connected ${removed === 1 ? "was" : "were"} removed from UPCZ, with ${removed === 1 ? "its" : "their"} permission. UPCZ no longer posts to ${removed === 1 ? "it" : "them"}.`
                  : "UPCZ held no Facebook page connected by you. Nothing of yours is kept."}
              </p>
            </div>
          )}
          {valid && !found && (
            <p role="alert">
              There is no deletion request with this code, or our server didn&rsquo;t answer. Please look again in a few
              minutes, or contact the church through the <Link href="/contact">contact page</Link>.
            </p>
          )}
          <h2>What UPCZ keeps</h2>
          <p>
            When a branch&rsquo;s minister or a national admin connects a Facebook page on the church&rsquo;s
            dashboard, UPCZ keeps the page&rsquo;s ID and name, the ID Facebook gives the person who connected it,
            and the page&rsquo;s permission to publish posts, kept encrypted. Nothing else about the person&rsquo;s
            Facebook account is kept.
          </p>
          <h2>How to remove it</h2>
          <ul>
            <li>
              <strong>On the dashboard:</strong> open Social posts, then press Disconnect on the Facebook page card.
              It is removed at once.
            </li>
            <li>
              <strong>On Facebook:</strong> open Settings and privacy, Settings, then Business integrations (or Apps
              and websites), and remove UPCZ. Facebook tells UPCZ, and the pages you connected are removed by
              themselves.
            </li>
            <li>
              <strong>By asking Facebook to delete your data:</strong> on the same page, choose to remove UPCZ and
              delete its data. You are sent back here with a confirmation code.
            </li>
          </ul>
          <p>
            Posts that already went out stay on the page, as they belong to the page. Its admins can delete them on
            Facebook. Read the full <Link href="/privacy">privacy policy</Link>.
          </p>
        </div>
      </section>
    </main>
  );
}
