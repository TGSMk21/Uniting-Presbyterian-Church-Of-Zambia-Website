import RichText from "@/components/UniversalComponents/rich-text";
import { getActivities, getAnnouncements, getBranch, getDailyMessages, getPageContent, getProjects } from "@/Services/api";
import { glimpseItems } from "@/Utilities/projectItems.mjs";
import { branchSlides } from "@/Utilities/heroSlides.mjs";
import HeroCarousel from "@/components/UniversalComponents/hero-carousel";
import SafeImage from "@/components/UniversalComponents/safe-image";
import { pageFields } from "@/Utilities/pageContent.mjs";
import { imgSizeProps } from "@/Utilities/imageSizes.mjs";
import ContactForm from "@/components/UniversalComponents/contact-form";
import { directionsUrl } from "@/Utilities/churchLocator";
import { dateParts, longDate, time, timeRange } from "@/Utilities/dates.mjs";
import { plainDashes } from "@/Utilities/plainText.mjs";

export const revalidate = 3600;

export default async function BranchHome({ params }) {
  const { branch: slug } = await params;
  // The layout already 404s unknown branches; both requests are deduplicated by Next.
  const [branch, messages, content, announcementData, projectData, activityData] = await Promise.all([
    getBranch(slug),
    getDailyMessages(slug),
    getPageContent(slug),
    getAnnouncements(slug),
    getProjects(slug),
    getActivities(slug),
  ]);
  const glimpse = glimpseItems(projectData?.results, activityData?.results);
  const glimpseEvents = glimpse.filter((item) => item.kind === "Event");
  const glimpseProjects = glimpse.filter((item) => item.kind === "Project");
  const announcements = announcementData?.results || [];
  // The tagline, welcome text, year theme and first banner photo are stored on the branch itself.
  const f = pageFields(
    "branch",
    "home",
    {
      ...content?.pages?.home,
      tagline: branch?.tagline,
      welcome_text: branch?.welcome_text,
      year_theme_title: branch?.year_theme_title,
      year_theme_text: branch?.year_theme_text,
      hero_image: branch?.hero_image,
      hero_image_srcset: branch?.hero_image_srcset,
    },
    { branchName: branch?.name },
  );
  const msg = messages?.results?.[0] || null;
  const verse = msg?.verse_text
    ? { text: msg.verse_text, ref: msg.reference_verse }
    : { text: f.verse_text, ref: f.verse_ref };
  const formattedDate = msg?.date ? dateParts(msg.date) : null;
  const services = branch?.service_times || [];
  const firstService = services[0] || null;
  const factCard = (firstService || branch?.address)
    ? {
        service: firstService
          ? { title: firstService.title, day: firstService.day, time: time(firstService.start_time) }
          : null,
        address: branch?.address || "",
        directionsHref: branch ? directionsUrl(branch) : null,
      }
    : null;
  const year = new Date().getFullYear();

  return (
    <>

      <HeroCarousel slides={branchSlides(f, { hasServices: services.length > 0 })} label={branch?.name} factCard={factCard} />

      {f.year_theme_title && (
        <section className="year-theme">
          <div className="year-theme-inner">
            <div className="year-theme-label">{year} church theme</div>
            <h2 className="year-theme-title">
              {f.year_theme_title}
            </h2>
            {f.year_theme_text && (
              <>
                <div className="year-theme-divider" />
                <p className="year-theme-desc">
                  {f.year_theme_text}
                </p>
              </>
            )}
          </div>
        </section>
      )}

      <section className="daily-verse">
        <div className="daily-verse-inner">
          <p className="daily-verse-text">
            {verse.text}
          </p>
          <p className="daily-verse-ref">{verse.ref}</p>
        </div>
      </section>

      {/* Always shown, so visitors know where notices appear (owner's request, 2026-11-08). */}
      <section className="announce-section" id="announcements">
        <div className="section-inner announce-layout">
          <div className="announce-head">
            <h2 className="section-title">
              <RichText text={f.announcements_title} />
            </h2>
          </div>
          {announcements.length === 0 ? (
            <p className="announce-empty">{f.announcements_empty}</p>
          ) : (
          <ul className="announce-list">
            {announcements.map((item) => (
              <li key={item.id} className="announce-card" data-pinned={item.is_pinned || undefined}>
                <div className="announce-meta">
                  {item.is_pinned && <span className="announce-pin">Pinned</span>}
                  <time dateTime={item.starts_on}>{longDate(item.starts_on)}</time>
                </div>
                <h3 className="announce-title">{plainDashes(item.title)}</h3>
                {plainDashes(item.body).split(/\n\s*\n/).map((paragraph, i) => (
                  <p key={i} className="announce-body">{paragraph}</p>
                ))}
              </li>
            ))}
          </ul>
          )}
        </div>
      </section>

      {msg && (
        <section className="devotion">
          <div className="section-inner">
            <div className="section-header">
              <div>
                <h2 className="section-title">
                  <RichText text={f.devotion_title} />
                </h2>
              </div>
            </div>
            <div className="devotion-grid">
              <div className="devotion-visual">
                <div>
                  <h3 className="devotion-title">
                    {plainDashes(msg.title)}
                  </h3>
                  <p className="devotion-ref">{msg.reference_verse}</p>
                </div>
                {formattedDate && (
                  <div className="devotion-date-block">
                    <div className="devotion-date-day">{formattedDate.day}</div>
                    <div className="devotion-date-month">{formattedDate.monthLong}</div>
                  </div>
                )}
              </div>
              <div className="devotion-body">
                {plainDashes(msg.message).split(/\n\s*\n/).map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
                {msg.minister_name && (
                  <div className="devotion-attribution">
                    - <strong>{msg.minister_name}</strong>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {services.length > 0 && (
        <section className="schedule-section" id="schedule">
          <div className="section-inner">
            <div className="section-header">
              <div>
                <h2 className="section-title">
                  <RichText text={f.schedule_title} />
                </h2>
              </div>
            </div>
            <div className="schedule-grid">
              {services.map((item) => (
                <div key={item.id} className="schedule-card">
                  <div className="schedule-day">{item.day}</div>
                  <h3 className="schedule-name">{item.title}</h3>
                  <div className="schedule-meta">
                    <div className="schedule-meta-row">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <polyline points="12 6 12 12 16 14" />
                      </svg>
                      <span>{timeRange(item.start_time, item.end_time)}</span>
                    </div>
                    {item.location && (
                      <div className="schedule-meta-row">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                          <circle cx="12" cy="10" r="3" />
                        </svg>
                        <span>{item.location}</span>
                      </div>
                    )}
                    {item.details && (
                      <div className="schedule-meta-row">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                          <polyline points="22 4 12 14.01 9 11.01" />
                        </svg>
                        <span>{item.details}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {glimpse.length > 0 && (
        <section className="glimpse-section" aria-labelledby="glimpse-title">
          <div className="section-inner">
            <div className="glimpse-head">
              <div>
                <h2 id="glimpse-title" className="section-title">
                  <RichText text={f.glimpse_title} />
                </h2>
              </div>
              <a href={`/${slug}/projects-and-events`} className="btn-ghost glimpse-all">{f.glimpse_button}</a>
            </div>
            {glimpseEvents.length > 0 && (
              <ul className="event-rows glimpse-events">
                {glimpseEvents.map((item) => {
                  const meta = [item.when, item.time, item.location].filter(Boolean).join(", ");
                  return (
                    <li key={item.key} className="event-row-item">
                      <a href={`/${slug}/projects-and-events#${item.key}`} className="event-row">
                        <span className="event-row-stamp" aria-hidden="true">
                          <strong className="event-row-day">{item.day.number}</strong>
                          <span className="event-row-month">{item.day.month}</span>
                        </span>
                        <span className="event-row-body">
                          <span className="event-row-title">{item.title}</span>
                          {meta && <span className="event-row-meta">{meta}</span>}
                        </span>
                        {item.cover && (
                          <SafeImage
                            wrapClassName="event-row-thumb"
                            src={item.cover}
                            {...imgSizeProps(item.coverSrcset, "(max-width: 700px) 96px, 160px")}
                            alt=""
                            loading="lazy"
                          />
                        )}
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
            {glimpseProjects.length > 0 && (
              <ul className="pa-grid">
                {glimpseProjects.map((item) => (
                  <li key={item.key}>
                    <a href={`/${slug}/projects-and-events#${item.key}`} className="pa-card">
                      {item.cover && (
                        <SafeImage
                          wrapClassName="pa-media"
                          src={item.cover}
                          {...imgSizeProps(item.coverSrcset, "(max-width: 700px) 100vw, (max-width: 1050px) 50vw, 33vw")}
                          alt=""
                          loading="lazy"
                        />
                      )}
                      <span className="pa-card-body">
                        <span className={`pa-status pa-status-${item.status.tone}`}>{item.status.text}</span>
                        <span className="pa-card-title">{item.title}</span>
                        <span className="pa-card-meta">{item.when}, {item.progress}% done</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <section className="contact-section">
        <div className="section-inner">
          <div className="section-header" style={{ justifyContent: "center", textAlign: "center" }}>
            <div>
              <h2 className="section-title" style={{ maxWidth: "none" }}>
                <RichText text={f.contact_title} />
              </h2>
            </div>
          </div>
          <div className="contact-card">
            <p className="contact-sub">{f.contact_text}</p>
            <ContactForm branch={slug} />
          </div>
        </div>
      </section>

    </>
  );
}
