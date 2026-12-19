import "./dashboard.css";

export const metadata = {
  // Staff pages say "Hymns · Dashboard | UPCZ", not the church's full name twice.
  title: { absolute: "Staff dashboard | UPCZ", template: "%s | UPCZ" },
  robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }) {
  return <div className="dash">{children}</div>;
}
