'use client';
import Link from "next/link";
import { SiFacebook, SiWhatsapp, SiYoutube } from "@icons-pack/react-simple-icons";
import CrestLogo from "./crest-logo";

const ICONS = { facebook: SiFacebook, whatsapp: SiWhatsapp, youtube: SiYoutube };

// `social` comes from socialLinks() in Utilities/socialLinks.mjs: only real addresses, empty
// ones left out, so no link here goes nowhere (docs/design/SOCIAL.md, T32).
export default function FooterClient({ brand, links, contact, social = [] }) {
  const year = new Date().getFullYear();
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-top">
          <div>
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
            {social.length > 0 && (
              <div className="footer-social">
                {social.map(({ kind, label, href }) => {
                  const Icon = ICONS[kind];
                  return (
                    <a key={kind} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label} (opens in a new tab)`}>
                      <Icon size={18} title="" aria-hidden="true" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div className="footer-col-title">Navigate</div>
            <ul className="footer-links">
              {links.map((l) => (
                <li key={l.href}><Link href={l.href}>{l.label}</Link></li>
              ))}
            </ul>
          </div>

          <div>
            <div className="footer-col-title">Church</div>
            <ul className="footer-links">
              <li><Link href={brand.href}>Home</Link></li>
              <li><Link href="/find-a-branch">Find a Branch</Link></li>
              <li><Link href="/privacy">Privacy</Link></li>
              <li><a href="#">Give</a></li>
            </ul>
          </div>

          <div>
            <div className="footer-col-title">Connect</div>
            <ul className="footer-links">
              {social.map(({ kind, label, href }) => (
                <li key={kind}><a href={href} target="_blank" rel="noopener noreferrer">{label}</a></li>
              ))}
              {contact?.email && <li><a href={`mailto:${contact.email}`}>Email Us</a></li>}
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <div>Copyright &copy; {year} {brand.name}. All rights reserved.</div>
          <div><Link href="/privacy">Privacy</Link></div>
        </div>
      </div>
    </footer>
  );
}
