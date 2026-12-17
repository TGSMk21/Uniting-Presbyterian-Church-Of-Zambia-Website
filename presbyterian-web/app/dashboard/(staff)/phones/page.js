import { redirect } from "next/navigation";
import { endPhone } from "../../app-link-actions";
import { requireStaff, staffRequest } from "../../session";

export const metadata = { title: "Phones" };

const when = (iso) => new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lusaka",
}).format(new Date(iso));

// The phones this person is signed in to the UPCZ app on (docs/design/STAFF-APP.md).
export default async function Phones() {
  await requireStaff();
  const { status, data } = await staffRequest("/auth/app-sessions/");
  if (status === 401) redirect("/dashboard/login");
  if (status !== 200) throw new Error(`The staff API answered ${status}`);

  return (
    <main className="dash-main">
      <h1 className="dash-heading">Phones</h1>
      <p className="dash-text">
        The phones where you&apos;re signed in to the UPCZ app as staff. If you don&apos;t recognise one, or lost it, sign it
        out here. It stops working at once.
      </p>
      {data.length === 0 ? (
        <p className="dash-empty">You&apos;re not signed in to the app on any phone. In the app, open You, then Sign in as staff.</p>
      ) : (
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr><th>Phone</th><th>Signed in</th><th>Last used</th><th><span className="sr-only">Sign out</span></th></tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.id}>
                  <td>{row.device_name}</td>
                  <td>{when(row.created_at)}</td>
                  <td>{when(row.last_used_at)}</td>
                  <td>
                    <form action={endPhone.bind(null, row.id)}>
                      <button type="submit" className="dash-link-button">Sign out</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
