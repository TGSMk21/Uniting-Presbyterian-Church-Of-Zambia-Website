'use client';
import Link from "next/link";
import CrestLogo from "./crest-logo";

export default function FooterClient({ brand, links, contact }) {
  const year = new Date().getFullYear();
  const siteLinks = [];
  const seen = new Set();
  for (const link of links || []) {
    if (!link?.href || seen.has(link.href)) continue;
    seen.add(link.href);
    siteLinks.push(link);
  }

  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-top">
          <div className="footer-brand">
            <Link href={brand.href} className="nav-brand" style={{ marginBottom: "0.5rem" }}>
              {/* Always the church's crest and motto on the navy footer; a branch's own
                  logo shows in the top bar. */}
              <CrestLogo className="footer-crest" />
              <div className="nav-title" style={{ color: "white" }}>
                {brand.name}
                {brand.sub && <span style={{ color: "rgba(255,255,255,0.6)" }}>{brand.sub}</span>}
              </div>
            </Link>
            <p className="footer-brand-desc">{brand.description}</p>
          </div>

          <div className="footer-group">
            <div className="footer-col-title">This site</div>
            <ul className="footer-links">
              {siteLinks.map((l) => (
                <li key={l.href}><Link href={l.href}>{l.label}</Link></li>
              ))}
            </ul>
          </div>

          <div className="footer-group">
            <div className="footer-col-title">Get in touch</div>
            <ul className="footer-links">
              {contact?.email && <li><a href={`mailto:${contact.email}`}>Email us</a></li>}
              {contact?.facebook && (
                <li><a href={contact.facebook} target="_blank" rel="noopener noreferrer">Facebook</a></li>
              )}
              {contact?.youtube && (
                <li><a href={contact.youtube} target="_blank" rel="noopener noreferrer">YouTube</a></li>
              )}
              {contact?.give && (
                <li><a href={contact.give} target="_blank" rel="noopener noreferrer">Give</a></li>
              )}
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <div>&copy; {year} Uniting Presbyterian Church in Zambia</div>
          <div><Link href="/privacy">Privacy</Link></div>
        </div>
      </div>
    </footer>
  );
}
