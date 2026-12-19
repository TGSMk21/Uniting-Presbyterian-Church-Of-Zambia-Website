"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { browserSupportsWebAuthn, startRegistration } from "@simplewebauthn/browser";
import {
  addPasskey, choosePreferred, makeRecoveryCodes, passkeyAddOptions, removeApp, removePasskey,
  sendTestCode, setEmailCodes,
} from "@/app/dashboard/two-step-actions";
import { WAY_NAMES, passkeyProblem } from "@/Utilities/twoStep.mjs";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lusaka" });

function day(iso) {
  return iso ? DATE.format(new Date(iso)) : "";
}

// Asks for the password before something that makes the account easier to get into.
function PasswordCheck({ label, confirmLabel, onConfirm, onCancel, busy, danger = true }) {
  const id = useId();
  const [value, setValue] = useState("");
  return (
    <form
      className="dash-two-step-confirm"
      onSubmit={(event) => { event.preventDefault(); onConfirm(value); }}
    >
      <label className="dash-field" htmlFor={id}>
        <span>{label}</span>
        <input id={id} type="password" autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)} autoFocus required />
      </label>
      <div className="dash-links">
        <button type="submit" className={danger ? "dash-danger-button" : "btn-primary"} disabled={busy}>{busy ? "Checking…" : confirmLabel}</button>
        <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

function RecoveryCodes({ codes, onDone }) {
  return (
    <section className="dash-panel dash-two-step-codes" aria-labelledby="recovery-codes-title">
      <h2 id="recovery-codes-title" className="dash-subheading">Save your recovery codes</h2>
      <p className="dash-text">
        If you lose your phone or security key, each of these codes lets you sign in once. Write them
        down or print them and keep them somewhere safe. They won&apos;t be shown again.
      </p>
      <ul className="dash-codes">
        {codes.map((code) => <li key={code}>{code}</li>)}
      </ul>
      <button type="button" className="btn-primary" onClick={onDone}>I&apos;ve saved them</button>
    </section>
  );
}

export default function TwoStepSettings({ initial, suggestedName = "Passkey" }) {
  const [status, setStatus] = useState(initial);
  const [busy, setBusy] = useState(null);
  const [asking, setAsking] = useState(null); // what's waiting for the password
  const [message, setMessage] = useState({ error: null, notice: null });
  const [codes, setCodes] = useState(null);
  const [name, setName] = useState(suggestedName);
  const nameId = useId();

  async function run(key, action) {
    setBusy(key);
    setMessage({ error: null, notice: null });
    try {
      const result = await action();
      if (result.status) setStatus(result.status);
      if (result.codes) setCodes(result.codes);
      setMessage({ error: result.error || null, notice: result.notice || null });
      if (!result.error) setAsking(null);
      return result;
    } finally {
      setBusy(null);
    }
  }

  async function addOne() {
    setMessage({ error: null, notice: null });
    if (!browserSupportsWebAuthn()) {
      setMessage({ error: "This browser can't make passkeys. Try Chrome, Edge, Safari or Firefox, or use the authenticator app.", notice: null });
      return;
    }
    setBusy("add");
    try {
      const { options, error } = await passkeyAddOptions();
      if (!options) {
        setMessage({ error, notice: null });
        return;
      }
      let credential;
      try {
        credential = await startRegistration({ optionsJSON: options });
      } catch (problem) {
        setMessage({ error: passkeyProblem(problem, true), notice: null });
        return;
      }
      const result = await addPasskey(credential, name);
      if (result.status) setStatus(result.status);
      if (!result.error) setName(suggestedName);
      if (result.codes) setCodes(result.codes);
      setMessage({ error: result.error || null, notice: result.notice || null });
    } finally {
      setBusy(null);
    }
  }

  const ways = status.methods;
  const email = status.email;

  return (
    <div className="dash-two-step-sections">
      <p className="dash-notice" role="status" hidden={!message.notice}>{message.notice}</p>
      <p className="dash-error" role="alert">{message.error}</p>

      {codes && <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />}

      {ways.length > 1 && (
        <section className="dash-panel" aria-labelledby="first-way">
          <h2 id="first-way" className="dash-subheading">Asked for first</h2>
          <p className="dash-help">Sign-in starts with this one. The others are under &quot;Use another way&quot;.</p>
          <fieldset className="dash-choice">
            <legend className="sr-only">Asked for first</legend>
            {ways.map((way) => (
              <label key={way} className="dash-check">
                <input
                  type="radio" name="preferred" value={way} checked={status.preferred === way}
                  disabled={busy !== null}
                  onChange={() => run("preferred", () => choosePreferred(way))}
                />
                <span>{WAY_NAMES[way]}</span>
              </label>
            ))}
          </fieldset>
        </section>
      )}

      <section className="dash-panel" aria-labelledby="email-way">
        <div className="dash-panel-head">
          <h2 id="email-way" className="dash-subheading">Code by email</h2>
          <span className={`dash-badge ${email.on ? "dash-badge-success" : "dash-badge-neutral"}`}>{email.on ? "On" : "Off"}</span>
        </div>
        {!email.ready ? (
          <p className="dash-help">Codes by email can&apos;t be sent yet. Until they can, use a passkey or the authenticator app.</p>
        ) : !email.address ? (
          <p className="dash-help">Your account has no email address. Ask your branch&apos;s administrator to add one.</p>
        ) : email.on ? (
          <>
            <p className="dash-text">A 6-digit code goes to <strong>{email.address}</strong> each time you sign in. It works for 10 minutes.</p>
            <div className="dash-links">
              <button type="button" className="btn-ghost" disabled={busy !== null} onClick={() => run("test", sendTestCode)}>
                {busy === "test" ? "Sending…" : "Send a test code"}
              </button>
              {email.can_turn_off && asking !== "email-off" && (
                <button type="button" className="dash-danger-button" disabled={busy !== null} onClick={() => setAsking("email-off")}>Turn off</button>
              )}
            </div>
            {!email.can_turn_off && <p className="dash-help">Your role needs two-step login, so codes by email stay on.</p>}
            {asking === "email-off" && (
              <PasswordCheck
                label="Your password, to turn off codes by email"
                confirmLabel="Turn off codes by email"
                busy={busy === "email-off"}
                onCancel={() => setAsking(null)}
                onConfirm={(value) => run("email-off", () => setEmailCodes(false, value))}
              />
            )}
          </>
        ) : (
          <>
            <p className="dash-text">Get a 6-digit code at <strong>{email.address}</strong> each time you sign in.</p>
            <button type="button" className="btn-primary" disabled={busy !== null} onClick={() => run("email-on", () => setEmailCodes(true))}>
              {busy === "email-on" ? "Turning on…" : "Turn on codes by email"}
            </button>
          </>
        )}
      </section>

      <section className="dash-panel" aria-labelledby="passkey-way">
        <div className="dash-panel-head">
          <h2 id="passkey-way" className="dash-subheading">Passkeys</h2>
          <span className={`dash-badge ${status.passkeys.length ? "dash-badge-success" : "dash-badge-neutral"}`}>
            {status.passkeys.length ? "On" : "Off"}
          </span>
        </div>
        <p className="dash-help">
          Your phone or computer&apos;s fingerprint, face or screen lock, or a security key. Nothing to type,
          and it only works on this website.
        </p>
        {status.passkeys.length > 0 && (
          <ul className="dash-rows">
            {status.passkeys.map((passkey) => (
              <li key={passkey.id} className="dash-two-step-row">
                <div>
                  <span className="dash-row-title">{passkey.name}</span>
                  <span className="dash-row-meta">
                    Added {day(passkey.created_at)}{passkey.last_used_at ? ` · last used ${day(passkey.last_used_at)}` : " · not used yet"}
                  </span>
                </div>
                {asking !== `passkey-${passkey.id}` && (
                  <button type="button" className="dash-link-button dash-two-step-remove" disabled={busy !== null} onClick={() => setAsking(`passkey-${passkey.id}`)}
                    aria-label={`Remove the passkey ${passkey.name}`}>
                    Remove
                  </button>
                )}
                {asking === `passkey-${passkey.id}` && (
                  <PasswordCheck
                    label={`Your password, to remove "${passkey.name}"`}
                    confirmLabel="Remove passkey"
                    busy={busy === "remove"}
                    onCancel={() => setAsking(null)}
                    onConfirm={(value) => run("remove", () => removePasskey(passkey.id, value))}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="dash-two-step-add">
          <label className="dash-field" htmlFor={nameId}>
            <span>Name for the new passkey</span>
            <input id={nameId} type="text" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="button" className={status.passkeys.length ? "btn-ghost" : "btn-primary"} disabled={busy !== null} onClick={addOne}>
            {busy === "add" ? "Waiting for your passkey…" : "Add a passkey"}
          </button>
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="app-way">
        <div className="dash-panel-head">
          <h2 id="app-way" className="dash-subheading">Authenticator app</h2>
          <span className={`dash-badge ${status.app ? "dash-badge-success" : "dash-badge-neutral"}`}>{status.app ? "On" : "Off"}</span>
        </div>
        <p className="dash-help">A 6-digit code from an app such as Google Authenticator or Microsoft Authenticator.</p>
        {status.app ? (
          <>
            {asking !== "app" && (
              <button type="button" className="dash-danger-button" disabled={busy !== null} onClick={() => setAsking("app")}>Remove the app</button>
            )}
            {asking === "app" && (
              <PasswordCheck
                label="Your password, to remove the authenticator app"
                confirmLabel="Remove the app"
                busy={busy === "app"}
                onCancel={() => setAsking(null)}
                onConfirm={(value) => run("app", () => removeApp(value))}
              />
            )}
          </>
        ) : (
          <Link href="/dashboard/two-factor/app" className={status.passkeys.length || email.on ? "btn-ghost" : "btn-primary"} prefetch={false}>
            Set up the authenticator app
          </Link>
        )}
      </section>

      {(status.app || status.passkeys.length > 0) && (
        <section className="dash-panel" aria-labelledby="recovery-way">
          <h2 id="recovery-way" className="dash-subheading">Recovery codes</h2>
          <p className="dash-help">
            For when you lose your phone or security key. {status.recovery_codes_left === 1 ? "1 code is" : `${status.recovery_codes_left} codes are`} left.
          </p>
          {asking !== "codes" && (
            <button type="button" className="btn-ghost" disabled={busy !== null} onClick={() => setAsking("codes")}>Make new recovery codes</button>
          )}
          {asking === "codes" && (
            <PasswordCheck
              label="Your password, to make new codes (the old ones stop working)"
              confirmLabel="Make new codes"
              danger={false}
              busy={busy === "codes"}
              onCancel={() => setAsking(null)}
              onConfirm={(value) => run("codes", () => makeRecoveryCodes(value))}
            />
          )}
        </section>
      )}
    </div>
  );
}
