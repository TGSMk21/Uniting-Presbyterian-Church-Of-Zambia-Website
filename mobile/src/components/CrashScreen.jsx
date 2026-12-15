import { Component } from "react";

// If any part of the app breaks while drawing, show what happened and a way
// back, never a blank screen (T24). Saved settings, favourites and gifts live
// in the phone's storage, so a restart loses nothing.
export const CRASH_TITLE = "Something in the app stopped working";
export const CRASH_TEXT =
  "Nothing saved on this phone has been lost. Restart the app to carry on. If it keeps happening, tell the church office which page you were on.";

export default class CrashScreen extends Component {
  constructor(props) {
    super(props);
    this.state = { crashed: false };
  }

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error, info) {
    // Kept on the phone's own log for anyone debugging with a cable; never shown.
    console.error("App crash", error, info?.componentStack);
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <main className="crash-screen" role="alert">
        <div className="card crash-card">
          <h1 className="t-title">{CRASH_TITLE}</h1>
          <p className="t-body">{CRASH_TEXT}</p>
          <button type="button" className="button button-primary" onClick={() => window.location.reload()}>
            Restart the app
          </button>
        </div>
      </main>
    );
  }
}
