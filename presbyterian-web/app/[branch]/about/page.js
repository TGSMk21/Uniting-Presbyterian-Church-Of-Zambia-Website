import BranchMap from "@/components/AboutComponents/branch-map";
import RichText from "@/components/UniversalComponents/rich-text";
import { getBranch, getMinisters, getPageContent } from "@/Services/api";
import { listLines, pageFields } from "@/Utilities/pageContent.mjs";
import { imgSizeProps } from "@/Utilities/imageSizes.mjs";
import { branchMapView, directionsUrl } from "@/Utilities/churchLocator";
import { time } from "@/Utilities/dates.mjs";

export const revalidate = 3600;

export default async function About({ params }) {
  const { branch: branchSlug } = await params;
  const [branch, ministersData, content] = await Promise.all([
    getBranch(branchSlug),
    getMinisters(branchSlug),
    getPageContent(branchSlug),
  ]);
  const f = pageFields("branch", "about", content?.pages?.about, { branchName: branch?.name });
  const ministers = ministersData?.results || [];
  const reverend = ministers[0];
  const bioParagraphs = (reverend?.bio || "").split(/\n\s*\n/).filter(Boolean);
  const visionPoints = listLines(f.vision_list);
  const hasVision = Boolean(f.vision_text) || visionPoints.length > 0;
  const services = branch?.service_times || [];
  const mapView = branchMapView(branch);
  const mapUrl = branch && (mapView || branch.address) ? directionsUrl(branch) : null;

  return (
    <div className="container mx-auto max-w-full overflow-hidden min-w-full min-h-screen w-full">
      <section className="page-banner">
        <div className="page-banner-inner">
          <h1>
            <RichText text={f.banner_title} />
          </h1>
          {f.banner_text && <p className="page-banner-desc">{f.banner_text}</p>}
        </div>
      </section>

      <main className="about-content">
        <div className="about-inner about-reading">
          {f.mission_text && (
            <section className="about-block">
              <h2 className="section-title">{f.mission_title}</h2>
              <p className="about-mission-text">{f.mission_text}</p>
            </section>
          )}

          {hasVision && (
            <section className="about-block">
              <h2 className="section-title">{f.vision_title}</h2>
              {f.vision_text && <p className="about-vision-text">{f.vision_text}</p>}
              {visionPoints.length > 0 && (
                <ul className="vision-list">
                  {visionPoints.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {reverend && (
            <section className="about-block reverend-section">
              <h2 className="section-title">
                <RichText text={f.minister_title} />
              </h2>
              <div className="reverend-row">
                {reverend.photo && (
                  <div className="reverend-photo">
                    <img
                      src={reverend.photo}
                      {...imgSizeProps(reverend.photo_srcset, "240px")}
                      alt={reverend.name}
                    />
                  </div>
                )}
                <div className="reverend-meta">
                  <h3 className="reverend-name">Rev. {reverend.name}</h3>
                  <p className="reverend-role">{f.minister_role}</p>
                  {bioParagraphs.map((paragraph, i) => (
                    <p key={i} className="reverend-bio">{paragraph}</p>
                  ))}
                </div>
              </div>
            </section>
          )}

          <section className="about-block find-us-section">
            <h2 className="section-title">
              <RichText text={f.find_title} />
            </h2>
            <div className="find-us-reading">
              {mapView ? (
                <BranchMap name={branch.name} view={mapView} directionsHref={mapUrl} />
              ) : (
                mapUrl && (
                  <p className="about-directions">
                    <a href={mapUrl} target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
                  </p>
                )
              )}

              <dl className="about-details">
                {branch?.address && (
                  <div>
                    <dt>Address</dt>
                    <dd>{branch.address}</dd>
                  </div>
                )}
                {services.length > 0 && (
                  <div>
                    <dt>Service times</dt>
                    <dd>{services.map((s) => `${s.day}, ${time(s.start_time)}`).join("; ")}</dd>
                  </div>
                )}
                {(branch?.contact_phone || branch?.contact_email) && (
                  <div>
                    <dt>Contact</dt>
                    <dd>
                      {branch.contact_phone && (
                        <a href={`tel:${branch.contact_phone.replace(/\s/g, "")}`}>{branch.contact_phone}</a>
                      )}
                      {branch.contact_phone && branch.contact_email && <br />}
                      {branch.contact_email && <a href={`mailto:${branch.contact_email}`}>{branch.contact_email}</a>}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
