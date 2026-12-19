import Link from "next/link";

export const metadata = {
  title: "Privacy policy for the UPCZ app",
  description:
    "What the UPCZ app does with your information: your details stay on your phone, and only a gift you choose to give is sent to the church and its payment service.",
  alternates: { canonical: "/privacy" },
};

// The privacy policy Google Play requires, published on the church’s own website.
// It must match what the app actually does (MOBILE_APP_PLAN.md, Phase 9).
export default function PrivacyPolicy() {
  return (
    <main>
      <section className="page-banner">
        <div className="page-banner-inner">
          <span className="page-banner-label">UPCZ app</span>
          <h1 style={{ fontFamily: "var(--font-playfair)" }}>Privacy policy</h1>
          <p>Last updated: 19 December 2026</p>
        </div>
      </section>
      <section className="page-section">
        <div className="page-section-inner prose">
          <p>
            The UPCZ app is the app of the Uniting Presbyterian Church in Zambia. This page explains, in plain
            words, what the app does with your information.
          </p>
          <h2>The short answer</h2>
          <p>
            <strong>Your details stay on your phone.</strong> The app sends information only when you choose to
            give with Mobile Money, and then only what is needed to take the payment (see Giving, below), or when
            you turn on messages from your branch (see Notifications, below). Members need no account and no password. Church staff sign in to do their work (see Church staff, below).
          </p>
          <h2>What the app asks for on first start</h2>
          <ul>
            <li><strong>Your name:</strong> used only to greet you on the home screen. Stored on your phone.</li>
            <li><strong>Your branch:</strong> used to show your branch’s sermons, events and announcements. Stored on your phone.</li>
            <li><strong>Your email address (optional):</strong> you can skip it. If you enter it, it is stored on your phone only and is never sent to the church or anyone else.</li>
          </ul>
          <h2>What the app reads from the internet</h2>
          <p>
            Apart from giving and notifications, the app only reads public church content (your branch’s sermons, daily messages,
            events, announcements and the hymn collections) from the church’s public website address. These
            requests contain only your branch’s name, and no personal information.
          </p>
          <p>
            Like any website, the church’s server and the companies that host it see your phone’s internet
            address when the app fetches content. It isn’t linked to your name or stored with anything you typed.
          </p>
          <p>
            Sermon pictures come from YouTube, which hosts the church’s videos. YouTube sees your phone’s
            internet address when a picture loads, as it does when you watch a video.
          </p>
          <h2>Giving</h2>
          <p>
            You can give a tithe, an offering or a gift to a branch project from the app, with Mobile Money
            (Airtel Money, MTN MoMo or Zamtel Kwacha). Giving is optional; nothing below happens unless you
            press Give.
          </p>
          <p>When you give, the app sends:</p>
          <ul>
            <li>the branch you are giving to, and whether it is a tithe, an offering or a project;</li>
            <li>the amount;</li>
            <li>your Mobile Money number, so your phone can be asked to approve the payment;</li>
            <li>your name, only if you type it (you can give anonymously).</li>
          </ul>
          <p>
            This goes to the church&rsquo;s server and to Lipila, the Zambian payment service the church uses,
            which passes the request to your mobile network. Your Mobile Money PIN is entered on your
            network&rsquo;s own prompt and is never seen by the app, the church or Lipila&rsquo;s staff.
          </p>
          <p>
            <strong>Who sees your gift:</strong> the finance admin of the branch you gave to, and the
            church&rsquo;s national administrators. Your phone number is shown to them partly hidden (for
            example 26097&bull;&bull;&bull;4567). Presbyteries and the synod do not see individual gifts.
            The church does not sell or share your information with anyone else, and does not use it for
            advertising or to contact you.
          </p>
          <p>
            <strong>How long it is kept:</strong> gifts are the church&rsquo;s financial records, so they are
            kept as long as the church must keep its accounts, and are not deleted when you delete the app.
            Lipila and your mobile network keep their own records of the payment under their own policies.
          </p>
          <p>
            <strong>On your phone:</strong> while a payment is waiting, the app keeps a code for that gift so it
            can show you the result if you close the app. Your number is saved only if you turn on
            &ldquo;Remember this number&rdquo;. Both are removed by Settings &rarr; Delete my information.
          </p>
          <h2>Finding the nearest branch</h2>
          <p>
            When you choose your branch, you can tap &ldquo;Find the nearest branch to me&rdquo;. Only then does the
            app ask your phone&rsquo;s permission to use your location, and only while you are using the app. Your
            phone works out where you are, and the app compares that with where each branch is, on your phone. Your location is never sent to the church or anyone else, and it is not saved. You can
            say no and choose your branch from the list instead.
          </p>
          <h2>Calendar and reminders</h2>
          <p>
            When you tap “Add to calendar” on an event, the app asks your phone’s permission, then adds that one
            event to your phone’s calendar and sets two reminders on your phone (the evening before and the
            morning of the event). Both happen entirely on your phone. You can remove them at any time by
            tapping “Added. Tap to remove”, or from your phone’s calendar and notification settings.
          </p>
          <h2>Notifications</h2>
          <p>
            When you first open the app and choose your branch, it asks your phone&rsquo;s permission to show
            notifications (Android 13 and newer ask this; older versions allow it when the app is installed).
            Event reminders are created and shown by your phone, not sent over the internet. You can turn
            notifications off in your phone&rsquo;s settings at any time, or remove an event&rsquo;s reminders by
            tapping it again in the app.
          </p>
          <p>
            If you allow notifications, the church sends your branch&rsquo;s messages to your phone through
            Google&rsquo;s Firebase Cloud Messaging: when a service is live, the daily message and verse, new
            events and new notices. You can turn each of these off in the app, under You. For this, the
            church&rsquo;s server keeps the address Google gives your phone for notifications, your branch, and
            which of the four you have on. It keeps nothing else about you: no name, number or location. Church
            staff who are signed in to the app are also told about what needs them, such as a post waiting for
            their approval, a daily message to check, a meeting invitation or work for them.
          </p>
          <p>
            Turning all four off, or Settings &rarr; Delete my information, removes your phone from the
            church&rsquo;s list straight away. A phone that has not opened the app for 90 days is removed
            automatically. Only live services are sent at night: everything else waits until the morning.
          </p>
          <h2>Favourites</h2>
          <p>Things you mark with a heart are saved on your phone only and work without internet.</p>
          <h2>Deleting your information</h2>
          <p>
            In the app, Settings → Delete my information removes everything the app saved on your phone: your
            details, favourites, added events, reminders, a remembered Mobile Money number and saved content. Events you put in your phone’s own
            calendar stay there until you delete them. Uninstalling the app also removes everything it saved.
          </p>
          <p>
            Records of gifts you made are kept by the church as explained under Giving. To ask about them,
            contact the church through the <Link href="/contact">contact page</Link>.
          </p>
          <h2>Crash reports</h2>
          <p>
            If the app crashes, Google Play may show the church anonymous technical crash reports (such as the
            phone model and app version) in the Play Console. These do not include your name, email or anything
            you typed, and the church does not use any other crash-tracking service.
          </p>
          <h2>Photos and videos</h2>
          <p>
            Sermon videos open in the YouTube app or your browser. For members, the app does not upload any
            photos or videos from your phone. Staff can add a photo to their branch&rsquo;s event, which then
            shows on the church&rsquo;s website and in the app.
          </p>
          <h2>Church staff</h2>
          <p>
            Staff sign in to the app through the church&rsquo;s website, with the same account they use for the
            website&rsquo;s dashboard. The app keeps their sign-in on the phone, protected by the phone, and they
            can sign out of any phone from the dashboard.
          </p>
          <h2>Connecting a branch&rsquo;s YouTube channel</h2>
          <p>
            A branch&rsquo;s minister, or a national admin, can connect the branch&rsquo;s YouTube channel on the
            dashboard by signing in with Google. UPCZ then receives the channel&rsquo;s ID and name, and
            permission to manage the channel&rsquo;s YouTube account. UPCZ uses it only to create, start and end
            the branch&rsquo;s live services when its minister or media team goes live from the app, and to
            show the channel&rsquo;s videos as the branch&rsquo;s sermons.
          </p>
          <p>
            Google&rsquo;s permission is kept encrypted on the church&rsquo;s server. It is never sent to phones,
            never shared with anyone else, never sold and never used for advertising. Removing it is immediate:
            press Disconnect on the dashboard, or remove UPCZ from the Google account&rsquo;s third-party access
            at <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.
            UPCZ&rsquo;s use of information received from Google APIs follows the{" "}
            <a href="https://developers.google.com/terms/api-services-user-data-policy">
              Google API Services User Data Policy
            </a>
            , including its Limited Use requirements.
          </p>
          <h2>Connecting a branch&rsquo;s Facebook page</h2>
          <p>
            A branch&rsquo;s minister, or a national admin, can connect the branch&rsquo;s Facebook page on the
            dashboard by signing in with Facebook. UPCZ then receives the page&rsquo;s ID and name, the ID Facebook
            gives the person who connected it, and permission to publish posts to that page. UPCZ uses it only to
            publish the branch&rsquo;s posts that its minister approved, at the time they were planned for, and to
            check that they went out.
          </p>
          <p>
            The page&rsquo;s permission is kept encrypted on the church&rsquo;s server. It is never sent to phones,
            never shared with anyone else, never sold and never used for advertising. UPCZ reads nothing else from
            the person&rsquo;s Facebook account. Removing it is immediate: press Disconnect on the dashboard, or
            remove UPCZ in Facebook&rsquo;s settings. See{" "}
            <Link href="/facebook-data-deletion">Facebook data deletion</Link> for every way to remove it.
          </p>
          <h2>Going live from the app</h2>
          <p>
            A branch&rsquo;s minister, and the people they name for its media team, can stream a service from
            the app to the branch&rsquo;s YouTube channel. Only then does the app ask for the phone&rsquo;s camera
            and microphone, and it uses them only while the Go live screen is open. The picture and sound go
            straight from the phone to YouTube; the church&rsquo;s server never receives or keeps them. YouTube
            keeps the recording on the branch&rsquo;s channel, under YouTube&rsquo;s own terms. Members&rsquo; phones
            are never asked for the camera or microphone.
          </p>
          <h2>Children</h2>
          <p>
            The app is for church members of all ages and does not ask anyone&rsquo;s age. Apart from giving,
            which needs a Mobile Money account, it collects no information from anyone, including children.
          </p>
          <h2>Changes and contact</h2>
          <p>
            If this policy changes, the new version is published on this page with a new date. Questions:
            contact the church through the <Link href="/contact">contact page</Link>.
          </p>
        </div>
      </section>
    </main>
  );
}
