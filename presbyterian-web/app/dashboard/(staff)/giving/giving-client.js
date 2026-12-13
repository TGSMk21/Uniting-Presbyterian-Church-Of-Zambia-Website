"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GIVING_TYPES } from "@/Utilities/giving.mjs";
import {
  addGift, clearNotices, releaseGift, saveNotes, saveWallet, setPayouts, settlePayout, voidGift,
} from "./giving-actions";

function Message({ result }) {
  if (!result) return null;
  return <p className={result.error ? "dash-error" : "dash-text"} role="status">{result.error || result.ok}</p>;
}

// Runs a server action, shows its answer and refreshes the page's figures.
function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState(null);
  const run = (action, after) => start(async () => {
    const answer = await action();
    setResult(answer);
    if (answer?.ok) {
      after?.();
      router.refresh();
    }
  });
  return { pending, result, run };
}

function CodeField({ name = "code" }) {
  return (
    <label className="dash-field">
      <span>Code from your authenticator app</span>
      <input name={name} inputMode="numeric" autoComplete="one-time-code" required maxLength={20} />
    </label>
  );
}

export function AddGiftForm({ branch, projects, today }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("offering");
  const { pending, result, run } = useAction();
  if (!open) {
    return (
      <>
        <button type="button" className="btn-primary" onClick={() => setOpen(true)}>Add cash or bank giving</button>
        <Message result={result} />
      </>
    );
  }
  return (
    <section className="dash-panel dash-section" aria-labelledby="add-gift">
      <h2 id="add-gift" className="dash-subheading">Add cash or bank giving</h2>
      <p className="dash-text">For Sunday collections and bank transfers. Gifts made in the app are added by themselves.</p>
      <form className="dash-form" action={(form) => run(() => addGift(branch, null, form), () => setOpen(false))}>
        <label className="dash-field">
          <span>Kind of giving</span>
          <select name="giving_type" value={type} onChange={(event) => setType(event.target.value)}>
            {GIVING_TYPES.filter((t) => t.value !== "project" || projects.length > 0).map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </label>
        {type === "project" && (
          <label className="dash-field">
            <span>Project</span>
            <select name="project" required>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
        )}
        <label className="dash-field">
          <span>Amount (kwacha)</span>
          <input name="amount" type="number" min="0.01" step="0.01" required />
        </label>
        <label className="dash-field">
          <span>How it was given</span>
          <select name="payment_method" defaultValue="cash">
            <option value="cash">Cash</option>
            <option value="bank">Bank transfer</option>
          </select>
        </label>
        <label className="dash-field">
          <span>Date received</span>
          <input name="date" type="date" max={today} defaultValue={today} required />
        </label>
        <label className="dash-field">
          <span>Name <em className="dash-optional">optional: leave empty for anonymous giving</em></span>
          <input name="member_name" maxLength={200} />
        </label>
        <label className="dash-field">
          <span>Reference <em className="dash-optional">optional, such as a bank slip number</em></span>
          <input name="reference_number" maxLength={100} />
        </label>
        <label className="dash-field">
          <span>Notes <em className="dash-optional">optional</em></span>
          <input name="notes" maxLength={500} />
        </label>
        <div className="dash-savebar">
          <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Add"}</button>
          <button type="button" className="dash-quiet-button" onClick={() => setOpen(false)}>Cancel</button>
        </div>
        <Message result={result} />
      </form>
    </section>
  );
}

// Notes, voiding and (for superusers) releasing a held gift.
export function GiftActions({ branch, gift, superuser }) {
  const [open, setOpen] = useState(null);
  const { pending, result, run } = useAction();
  const app = gift.source === "app";
  const canVoid = gift.status !== "void" && (!app || superuser) && !(app && gift.payout_reference);
  const canRelease = superuser && gift.status === "held";
  const close = () => setOpen(null);

  return (
    <div className="dash-gift-actions">
      <span className="dash-links">
        <button type="button" className="dash-link" onClick={() => setOpen(open === "notes" ? null : "notes")}>Notes</button>
        {canRelease && <button type="button" className="dash-link" onClick={() => setOpen(open === "release" ? null : "release")}>Release</button>}
        {canVoid && <button type="button" className="dash-link dash-link-danger" onClick={() => setOpen(open === "void" ? null : "void")}>Void</button>}
      </span>
      {open === "notes" && (
        <form className="dash-form" action={(form) => run(() => saveNotes(branch, gift.id, form.get("notes")), close)}>
          <label className="dash-field">
            <span>Notes</span>
            <textarea name="notes" rows={2} defaultValue={gift.notes} maxLength={2000} />
          </label>
          <button type="submit" className="btn-primary" disabled={pending}>Save notes</button>
        </form>
      )}
      {open === "void" && (
        <form className="dash-form" action={(form) => run(() => voidGift(branch, gift.id, form.get("reason"), form.get("code")), close)}>
          <p className="dash-text">A voided record stays in the list and is no longer counted. This can&apos;t be undone.</p>
          <label className="dash-field">
            <span>Why is it being voided?</span>
            <input name="reason" required maxLength={300} />
          </label>
          {app && <CodeField />}
          <button type="submit" className="dash-danger-button" disabled={pending}>Void this record</button>
        </form>
      )}
      {open === "release" && (
        <form className="dash-form" action={(form) => run(() => releaseGift(branch, gift.id, form.get("note"), form.get("code")), close)}>
          <p className="dash-text">Release only after checking the payment in Lipila&apos;s dashboard. It will then count and be paid out.</p>
          <label className="dash-field">
            <span>What did you check?</span>
            <input name="note" required maxLength={300} />
          </label>
          <CodeField />
          <button type="submit" className="btn-primary" disabled={pending}>Release</button>
        </form>
      )}
      <Message result={result} />
    </div>
  );
}

export function SettlePayout({ branch, payout }) {
  const [open, setOpen] = useState(false);
  const { pending, result, run } = useAction();
  if (!open) {
    return (
      <>
        <button type="button" className="dash-link" onClick={() => setOpen(true)}>Settle</button>
        <Message result={result} />
      </>
    );
  }
  return (
    <form className="dash-form"
      action={(form) => run(() => settlePayout(branch, payout.id, form.get("outcome"), form.get("note"), form.get("code")), () => setOpen(false))}>
      <p className="dash-text">
        Check this payout in Lipila&apos;s dashboard first. Paid: the branch received it. Failed: it never arrived,
        and its gifts go in the next payout.
      </p>
      <label className="dash-field">
        <span>What Lipila shows</span>
        <select name="outcome" defaultValue="paid">
          <option value="paid">Paid</option>
          <option value="failed">Failed</option>
        </select>
      </label>
      <label className="dash-field">
        <span>What did you check?</span>
        <input name="note" required maxLength={300} />
      </label>
      <CodeField />
      <div className="dash-savebar">
        <button type="submit" className="btn-primary" disabled={pending}>Settle</button>
        <button type="button" className="dash-quiet-button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <Message result={result} />
    </form>
  );
}

export function PayoutsSwitch({ on }) {
  const [asking, setAsking] = useState(false);
  const { pending, result, run } = useAction();
  if (on) {
    return (
      <>
        <button type="button" className="dash-danger-button" disabled={pending}
          onClick={() => window.confirm("Stop all payouts to every branch?") && run(() => setPayouts(false))}>
          Turn payouts off
        </button>
        <Message result={result} />
      </>
    );
  }
  if (!asking) {
    return (
      <>
        <button type="button" className="btn-primary" onClick={() => setAsking(true)}>Turn payouts on</button>
        <Message result={result} />
      </>
    );
  }
  return (
    <form className="dash-form" action={(form) => run(() => setPayouts(true, form.get("code")), () => setAsking(false))}>
      <CodeField />
      <div className="dash-savebar">
        <button type="submit" className="btn-primary" disabled={pending}>Turn payouts on</button>
        <button type="button" className="dash-quiet-button" onClick={() => setAsking(false)}>Cancel</button>
      </div>
      <Message result={result} />
    </form>
  );
}

export function ClearNotices() {
  const { pending, result, run } = useAction();
  return (
    <>
      <button type="button" className="dash-link" disabled={pending} onClick={() => run(() => clearNotices())}>Mark all as read</button>
      <Message result={result} />
    </>
  );
}

export function WalletForm({ wallet, branches }) {
  const [open, setOpen] = useState(false);
  const { pending, result, run } = useAction();
  if (!open) {
    return (
      <>
        <button type="button" className={wallet ? "dash-link" : "btn-primary"} onClick={() => setOpen(true)}>
          {wallet ? "Change" : "Add a wallet"}
        </button>
        <Message result={result} />
      </>
    );
  }
  return (
    <form className="dash-form dash-panel" action={(form) => run(() => saveWallet(null, form), () => setOpen(false))}>
      {wallet ? <input type="hidden" name="id" value={wallet.id} /> : (
        <label className="dash-field">
          <span>Branch</span>
          <select name="branch" required>
            {branches.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
          </select>
        </label>
      )}
      <label className="dash-field">
        <span>Mobile Money number</span>
        <input name="number" required inputMode="tel" defaultValue={wallet ? `0${wallet.number.slice(3)}` : ""}
          placeholder="0971234567" maxLength={16} />
      </label>
      <label className="dash-field">
        <span>Name the wallet is registered in</span>
        <input name="name_on_wallet" required maxLength={200} defaultValue={wallet?.name_on_wallet ?? ""} />
      </label>
      <label className="dash-field">
        <span>Daily limit (kwacha)</span>
        <input name="daily_limit" type="number" min="10" step="1" defaultValue={wallet ? Number(wallet.daily_limit) : 20000} />
      </label>
      {wallet && (
        <label className="dash-check">
          <input type="checkbox" name="payouts_paused" defaultChecked={wallet.payouts_paused} /> Pause payouts to this branch
        </label>
      )}
      <p className="dash-text">
        A new or changed number gets a K1 check from Lipila, and no gifts are paid to it for 24 hours. Every superuser
        and the branch&apos;s finance admin are told.
      </p>
      <CodeField />
      <div className="dash-savebar">
        <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" className="dash-quiet-button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <Message result={result} />
    </form>
  );
}
