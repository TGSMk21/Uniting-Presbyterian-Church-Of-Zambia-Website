// Shared form wrapper (T15, U-37, U-32): keeps form fields to one readable
// 44rem column left-aligned with PageHeader, removes outer white cards,
// separates fieldsets with a hairline, and leaves bottom room for the sticky
// save bar.
export default function FormPage({ children, className = "" }) {
  const classes = className ? `dash-form-page ${className}` : "dash-form-page";
  return <div className={classes}>{children}</div>;
}
