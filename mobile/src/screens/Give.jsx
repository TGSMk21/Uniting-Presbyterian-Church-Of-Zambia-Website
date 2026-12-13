// Give a tithe, an offering or a gift to a project with Mobile Money (docs/design/GIVING.md).
// Three steps: the form, waiting for the member to enter their PIN, and the result.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { CheckCircle } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { DeviceMobile } from "@phosphor-icons/react/dist/csr/DeviceMobile";
import { Image } from "@phosphor-icons/react/dist/csr/Image";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import { WarningCircle } from "@phosphor-icons/react/dist/csr/WarningCircle";
import Page from "./Page.jsx";
import Notice from "../components/Notice.jsx";
import { loadBranches } from "../lib/api.js";
import {
  FINAL, KINDS, QUICK_AMOUNTS, RESEND_AFTER_MS, amountProblem, clearPending, displayPhone, failureReason,
  followGift, giftLabel, kwacha, loadGivingInfo, networkFor, networkName, newKey, nextCheckIn, normalisePhone, parseAmount,
  readNumber, readPending, receiptText, rememberNumber, startGift, totalLine, writePending,
} from "../lib/giving.js";
import { shareReceiptPicture } from "../lib/receiptImage.js";
import { shareText } from "../lib/share.js";
import { getPrefs } from "../lib/storage.js";
import { SPRING_SNAPPY } from "../lib/motion.js";
import { tap } from "../lib/device.js";

function useBranches(prefs) {
  const [branches, setBranches] = useState([]);
  useEffect(() => {
    let alive = true;
    loadBranches({ prefs }).then((result) => alive && setBranches(result.branches));
    return () => { alive = false; };
  }, [prefs]);
  return branches;
}

export default function GivePage({ onBack, profile }) {
  const [prefs] = useState(() => getPrefs());
  const branches = useBranches(prefs);
  const [phase, setPhase] = useState("loading");
  const [gift, setGift] = useState(null);
  const [startedAt, setStartedAt] = useState(0);
  // What was sent, kept in memory only, so "Try again" can send the prompt again.
  const [lastDetails, setLastDetails] = useState(null);

  // A gift still waiting from before (the app was closed) is picked up again.
  useEffect(() => {
    let alive = true;
    readPending(prefs).then((pending) => {
      if (!alive) return;
      if (pending) {
        setGift({ token: pending.token, status: "pending" });
        setStartedAt(pending.startedAt);
        setPhase("waiting");
      } else {
        setPhase("form");
      }
    });
    return () => { alive = false; };
  }, [prefs]);

  const started = useCallback(async (newGift, details) => {
    const at = Date.now();
    setLastDetails(details);
    await writePending(prefs, newGift, at).catch(() => {});
    setGift(newGift);
    setStartedAt(at);
    setPhase(FINAL.has(newGift.status) ? "result" : "waiting");
  }, [prefs]);

  const finish = useCallback(async () => {
    await clearPending(prefs).catch(() => {});
  }, [prefs]);

  const startOver = useCallback(async () => {
    await finish();
    setGift(null);
    setPhase("form");
  }, [finish]);

  return (
    <Page title="Give" onBack={onBack}>
      {phase === "form" && <GiveForm prefs={prefs} profile={profile} branches={branches} onStarted={started} />}
      {phase === "waiting" && gift && (
        <Waiting gift={gift} startedAt={startedAt} canResend={Boolean(lastDetails)}
          network={networkName(gift.network) || networkFor(lastDetails?.phone)}
          onUpdate={(next) => {
            setGift(next);
            if (FINAL.has(next.status)) {
              tap();
              setPhase("result");
            }
          }}
          onResend={async () => {
            const details = { ...lastDetails, key: newKey(), give_again: true };
            const answer = await startGift(details);
            if (answer.ok) await started(answer.gift, details);
            return answer;
          }}
          onGone={startOver}
          onStartOver={startOver} />
      )}
      {phase === "result" && gift && <Result gift={gift} onDone={async () => { await finish(); onBack(); }} onAgain={startOver} onShown={finish} />}
    </Page>
  );
}

function GiveForm({ prefs, profile, branches, onStarted }) {
  const [branch, setBranch] = useState(profile?.branchSlug || "");
  const [kind, setKind] = useState("tithe");
  const [project, setProject] = useState("");
  const [amount, setAmount] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [remember, setRemember] = useState(false);
  const [info, setInfo] = useState({ status: "loading" });
  const [quote, setQuote] = useState(null);
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState(null);
  const [reload, setReload] = useState(0);
  const key = useRef({ value: newKey(), for: "" });

  useEffect(() => {
    readNumber(prefs).then((saved) => {
      if (saved) {
        setPhone((current) => current || `0${saved.slice(3)}`);
        setRemember(true);
      }
    });
  }, [prefs]);

  // Whether giving is open, the limits and the branch's projects.
  useEffect(() => {
    let alive = true;
    loadGivingInfo({ branch: branch || undefined }).then((answer) => {
      if (!alive) return;
      setInfo(answer.ok ? { status: "ready", ...answer.data } : { status: "error", error: answer.error });
    });
    return () => { alive = false; };
  }, [branch, reload]);

  const projects = useMemo(() => (info.status === "ready" ? info.projects ?? [] : []), [info]);
  const limits = { min: Number(info.min) || 1, max: Number(info.max) || 10000 };
  const parsed = parseAmount(amount, limits);
  const number = normalisePhone(phone);
  const network = networkFor(phone);

  // The fee comes from the church's server, a moment after the amount stops changing.
  useEffect(() => {
    if (!parsed) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      loadGivingInfo({ amount: parsed }).then((answer) => {
        if (alive && answer.ok && answer.data.amount === parsed) setQuote(answer.data);
      });
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [parsed]);
  const shownQuote = quote && quote.amount === parsed ? quote : null;

  const kindValue = kind === "project" && !projects.length ? "tithe" : kind;
  const projectValue = kindValue === "project" ? (projects.some((p) => String(p.id) === project) ? project : String(projects[0]?.id ?? "")) : "";

  const errors = {
    branch: branch ? "" : "Choose your branch.",
    amount: amountProblem(amount, limits),
    phone: number ? "" : "Enter your Mobile Money number, such as 0971234567.",
  };
  const ready = !errors.branch && !errors.amount && !errors.phone && shownQuote && info.status === "ready" && info.open;

  const give = async (giveAgain = false) => {
    setTouched(true);
    setProblem(null);
    if (!ready) return;
    const details = {
      branch,
      giving_type: kindValue,
      ...(kindValue === "project" ? { project: Number(projectValue) } : {}),
      amount: parsed,
      phone: number,
      name: name.trim(),
    };
    // The same details keep the same key, so pressing Give twice can't start two gifts.
    const signature = JSON.stringify(details);
    if (key.current.for !== signature) key.current = { value: newKey(), for: signature };
    setSending(true);
    const answer = await startGift({ ...details, key: key.current.value, give_again: giveAgain });
    setSending(false);
    if (answer.ok) {
      await rememberNumber(prefs, number, remember).catch(() => {});
      onStarted(answer.gift, details);
    } else {
      setProblem(answer);
    }
  };

  if (info.status === "loading") {
    return <div className="give-loading" aria-busy="true"><div className="skeleton sk-panel" /><div className="skeleton sk-line" /></div>;
  }
  if (info.status === "error") {
    return (
      <Notice kind="offline" action={
        <button type="button" className="button button-quiet notice-action" onClick={() => { setInfo({ status: "loading" }); setReload((n) => n + 1); }}>
          Try again
        </button>
      }>{info.error}</Notice>
    );
  }
  if (!info.open) {
    return (
      <Notice kind="info">
        Giving through the app isn&apos;t open yet. Please give at church for now.
      </Notice>
    );
  }

  return (
    <form className="form give-form" onSubmit={(event) => { event.preventDefault(); give(false); }} noValidate>
      <p className="t-callout screen-lede">
        Give your tithe or offering with Mobile Money. Your phone will ask for your PIN, and the gift goes to your branch.
      </p>

      <label className="field">
        <span className="field-label">Branch</span>
        <select className="input" value={branch} onChange={(event) => setBranch(event.target.value)}>
          {!branch && <option value="">Choose your branch</option>}
          {branches.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
        </select>
        {touched && errors.branch && <span className="field-error" role="alert">{errors.branch}</span>}
      </label>

      <fieldset className="field give-fieldset">
        <legend className="field-label">What you&apos;re giving</legend>
        <div className="segmented" role="radiogroup" aria-label="What you're giving">
          {KINDS.filter((k) => k.value !== "project" || projects.length).map((k) => {
            const on = kindValue === k.value;
            return (
              <button key={k.value} type="button" role="radio" aria-checked={on} className="segment"
                onClick={() => setKind(k.value)}>
                {on && <motion.span layoutId="give-kind-pill" className="segment-pill" transition={SPRING_SNAPPY} />}
                <span>{k.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {kindValue === "project" && (
        <label className="field">
          <span className="field-label">Project</span>
          <select className="input" value={projectValue} onChange={(event) => setProject(event.target.value)}>
            {projects.map((p) => <option key={p.id} value={String(p.id)}>{p.title}</option>)}
          </select>
        </label>
      )}

      <fieldset className="field give-fieldset">
        <legend className="field-label">Amount</legend>
        <div className="give-amounts" role="radiogroup" aria-label="Quick amounts">
          {QUICK_AMOUNTS.map((value) => {
            const on = parsed === value.toFixed(2);
            return (
              <button key={value} type="button" role="radio" aria-checked={on}
                className={`give-amount ${on ? "give-amount-on" : ""}`} onClick={() => setAmount(String(value))}>
                K{value}
              </button>
            );
          })}
        </div>
        <label className="give-amount-field">
          <span className="give-currency" aria-hidden="true">K</span>
          <input className="input give-amount-input" inputMode="decimal" autoComplete="off" placeholder="Another amount"
            aria-label="Amount in kwacha" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        {touched && errors.amount && <span className="field-error" role="alert">{errors.amount}</span>}
      </fieldset>

      <label className="field">
        <span className="field-label">Your Mobile Money number</span>
        <input className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="0971234567"
          value={phone} onChange={(event) => setPhone(event.target.value)} />
        {network && <span className="field-hint">{network}, {displayPhone(phone)}</span>}
        {touched && errors.phone && <span className="field-error" role="alert">{errors.phone}</span>}
      </label>

      <button type="button" className="list-row give-remember" role="switch" aria-checked={remember}
        onClick={() => setRemember((r) => !r)}>
        <span className="grow">
          <span className="t-body">Remember this number</span>
          <span className="t-caption block">Kept on this phone only</span>
        </span>
        <span className={`switch ${remember ? "switch-on" : ""}`} aria-hidden="true"><span className="switch-knob" /></span>
      </button>

      <label className="field">
        <span className="field-label">Your name <span className="field-optional">(optional)</span></span>
        <input className="input" type="text" autoComplete="name" value={name} maxLength={200}
          onChange={(event) => setName(event.target.value)} />
        <span className="field-hint">Leave it empty to give anonymously.</span>
      </label>

      <div className="give-total" aria-live="polite">
        {parsed && shownQuote ? <p className="t-body">{totalLine(shownQuote)}</p>
          : parsed ? <p className="t-caption">Working out the fee...</p>
            : <p className="t-caption">The fee is added to your gift, so your branch receives all of it.</p>}
      </div>

      {problem && (
        <Notice kind="error" action={problem.repeat ? (
          <button type="button" className="button button-quiet notice-action" onClick={() => give(true)}>Give again</button>
        ) : problem.retry ? (
          <button type="button" className="button button-quiet notice-action" onClick={() => give(false)}>Try again</button>
        ) : null}>
          {problem.error}
        </Notice>
      )}

      <div className="form-actions">
        <button type="submit" className="button button-primary" disabled={sending || (touched && !ready)}>
          {sending ? "Sending..." : shownQuote ? `Give ${kwacha(shownQuote.total)}` : "Give"}
        </button>
        <p className="t-caption give-privacy">
          Your number, the amount and your name, if you give it, are sent to the church and to Lipila, the
          payment service, to take the payment.
        </p>
      </div>
    </form>
  );
}

function Waiting({ gift, startedAt, canResend, network, onUpdate, onResend, onGone, onStartOver }) {
  const [now, setNow] = useState(() => Date.now());
  const [resending, setResending] = useState(false);
  const [resendError, setResendError] = useState(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let alive = true;
    let timer;
    const check = async () => {
      const answer = await followGift(gift.token);
      if (!alive) return;
      if (answer.ok) {
        setOffline(false);
        onUpdate(answer.gift);
        if (FINAL.has(answer.gift.status)) return;
      } else if (answer.gone) {
        onGone();
        return;
      } else {
        setOffline(true);
      }
      setNow(Date.now());
      timer = setTimeout(check, nextCheckIn(Date.now() - startedAt));
    };
    timer = setTimeout(check, gift.amount ? 2000 : 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // Restart only for a new gift.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gift.token]);

  const waited = now - startedAt;
  const noAnswer = gift.status === "no_answer";

  return (
    <section className="give-waiting" aria-live="polite">
      <DeviceMobile size={56} weight="light" className="give-waiting-icon" aria-hidden="true" />
      {noAnswer ? (
        <>
          <h2 className="t-title give-title">We haven&apos;t heard back yet</h2>
          <p className="t-body">{gift.message}</p>
        </>
      ) : (
        <>
          <h2 className="t-title give-title">Check your phone and enter your Mobile Money PIN</h2>
          {gift.amount && (
            <p className="t-body">
              {kwacha(gift.total)} to {gift.branch?.name}{network ? `, with ${network}` : ""}.
            </p>
          )}
        </>
      )}
      {offline && <p className="t-caption">No internet right now. The app will keep checking.</p>}
      <p className="t-caption">You can close this page. The result will be here when you come back.</p>

      {(waited > RESEND_AFTER_MS || noAnswer) && (
        <div className="give-resend">
          <p className="t-callout">Didn&apos;t get the prompt?</p>
          {canResend ? (
            <button type="button" className="button button-quiet" disabled={resending}
              onClick={async () => {
                setResending(true);
                setResendError(null);
                const answer = await onResend();
                setResending(false);
                if (!answer.ok) setResendError(answer.error);
              }}>
              {resending ? "Sending..." : "Try again"}
            </button>
          ) : (
            <button type="button" className="button button-quiet" onClick={onStartOver}>Start again</button>
          )}
          <p className="t-caption">Only enter your PIN once. If an earlier prompt arrives later, you can ignore it.</p>
          {resendError && <Notice kind="error">{resendError}</Notice>}
        </div>
      )}
    </section>
  );
}

function Result({ gift, onDone, onAgain, onShown }) {
  const [shareState, setShareState] = useState(null);
  useEffect(() => {
    onShown();
  }, [onShown]);

  if (gift.status === "received" || gift.status === "held") {
    const held = gift.status === "held";
    return (
      <section className="give-result" aria-live="polite">
        <CheckCircle size={56} weight="light" className="give-ok-icon" aria-hidden="true" />
        <h2 className="t-title give-title">
          {held ? "Your payment arrived" : `Thank you. ${kwacha(gift.amount)} received for ${gift.branch?.name}, ${giftLabel(gift).toLowerCase()}.`}
        </h2>
        {held && <p className="t-body">{gift.message}</p>}
        <dl className="give-receipt">
          <div><dt>Reference</dt><dd className="selectable">{gift.reference}</dd></div>
          {gift.transaction_id && <div><dt>{networkName(gift.network) || "Mobile Money"} transaction</dt><dd className="selectable">{gift.transaction_id}</dd></div>}
          {Number(gift.fee) > 0 && <div><dt>Total paid</dt><dd>{kwacha(gift.total)} (fee {kwacha(gift.fee)})</dd></div>}
        </dl>
        {!held && (
          <div className="give-receipt-actions">
            <button type="button" className="button button-quiet" onClick={async () => {
              const result = await shareText({ title: "Gift receipt", text: receiptText(gift) });
              if (result === "copied") setShareState("Copied");
            }}>
              <ShareNetwork size={20} /> Share
            </button>
            <button type="button" className="button button-quiet" onClick={async () => {
              const result = await shareReceiptPicture(gift);
              if (result === "failed") setShareState("Couldn't make the picture.");
            }}>
              <Image size={20} /> Save picture
            </button>
          </div>
        )}
        {shareState && <p className="t-caption" role="status">{shareState}</p>}
        <div className="form-actions">
          <button type="button" className="button button-primary" onClick={onDone}>Done</button>
        </div>
      </section>
    );
  }

  return (
    <section className="give-result" aria-live="polite">
      <WarningCircle size={56} weight="light" className="give-fail-icon" aria-hidden="true" />
      <h2 className="t-title give-title">{gift.status === "void" ? "This gift was cancelled" : "The payment didn't go through"}</h2>
      <p className="t-body">{gift.status === "void" ? gift.message : failureReason(gift.reason)}</p>
      <div className="form-actions">
        <button type="button" className="button button-primary" onClick={onAgain}>Try again</button>
        <button type="button" className="button button-quiet" onClick={onDone}>Close</button>
      </div>
    </section>
  );
}
