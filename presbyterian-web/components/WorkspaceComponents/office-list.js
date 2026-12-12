"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { UserRound } from "lucide-react";
import { placeBranchInPresbytery } from "@/app/dashboard/staff-actions";
import { appointPerson, endAppointment } from "@/app/dashboard/workspace-actions";
import { useConfirm } from "@/components/DashboardComponents/confirm-dialog";
import { STRUCTURE_COLUMNS, officeRows } from "@/Utilities/workspace.mjs";
import PersonPicker from "./person-picker";

const ARROW_KEYS = new Set([
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "Home", "End", "PageUp", "PageDown",
]);

// Modal dialog wrapping the existing PersonPicker (T16, U-35).
function AppointDialog({ target, busy, error, onPick, onRemove, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (target) {
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
    }
  }, [target]);

  return (
    <dialog
      ref={ref}
      className="dash-dialog ws-appoint-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {target && (
        <>
          <h2 className="dash-subheading">
            {target.holder ? `Change ${target.position.name}` : `Appoint ${target.position.name}`}
          </h2>
          <p className="dash-text">{target.placeLabel}</p>
          <PersonPicker
            scope={target.scope}
            exclude={target.holder ? [target.holder.person.id] : []}
            autoFocus
            label={`Find the ${target.position.name}`}
            onPick={(person) => onPick(target, person)}
          />
          {error && <p className="dash-error" role="alert">{error}</p>}
          <div className="dash-dialog-actions">
            {target.holder && (
              <button type="button" className="dash-danger-button" disabled={busy} onClick={() => onRemove(target)}>
                Remove {target.holder.person.name}
              </button>
            )}
            <button type="button" className="dash-quiet-button" disabled={busy} onClick={onClose}>Cancel</button>
          </div>
        </>
      )}
    </dialog>
  );
}

// Top notice for branches not yet placed in a presbytery (T16, U-35).
// Superusers get an inline select per branch using the same PATCH /staff-branches/<slug>/ call.
export function UnplacedBranches({ branches, presbyteries, superuser }) {
  const router = useRouter();
  const [busySlug, setBusySlug] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState("");
  const keyboardRef = useRef(false);
  const pendingValueRef = useRef(new Map());

  if (!branches?.length) return null;

  async function place(branch, presbyterySlug) {
    if (!presbyterySlug) return;
    setBusySlug(branch.slug);
    setError(null);
    setStatus("");
    const result = await placeBranchInPresbytery(branch.slug, presbyterySlug);
    setBusySlug(null);
    if (result.signedOut) return window.location.assign("/dashboard/login");
    if (result.error) {
      setError(`${branch.name}: ${result.error}`);
      return;
    }
    const chosen = presbyteries.find((p) => p.slug === presbyterySlug);
    setStatus(`${branch.name} placed in ${chosen ? `${chosen.name} Presbytery` : "presbytery"}.`);
    router.refresh();
  }

  return (
    <section className="dash-notice dash-notice-warning ws-unplaced" aria-label="Unplaced branches">
      <p className="ws-unplaced-summary">
        Not in a presbytery yet: {branches.map((b) => b.name).join(", ")}.
      </p>
      {superuser && presbyteries.length > 0 && (
        <ul className="ws-unplaced-list">
          {branches.map((branch) => (
            <li key={branch.slug} className="ws-unplaced-item">
              <label className="ws-unplaced-label">
                <span>{branch.name}</span>
                <select
                  defaultValue=""
                  disabled={busySlug === branch.slug}
                  aria-label={`Place ${branch.name} in a presbytery`}
                  onPointerDown={() => { keyboardRef.current = false; }}
                  onKeyDown={(event) => {
                    if (ARROW_KEYS.has(event.key)) {
                      keyboardRef.current = true;
                    } else if (event.key === "Enter") {
                      keyboardRef.current = false;
                      const pendingVal = pendingValueRef.current.get(branch.slug);
                      if (pendingVal) {
                        pendingValueRef.current.delete(branch.slug);
                        place(branch, pendingVal);
                      }
                    }
                  }}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (keyboardRef.current) {
                      pendingValueRef.current.set(branch.slug, value);
                      return;
                    }
                    place(branch, value);
                  }}
                  onBlur={() => {
                    keyboardRef.current = false;
                    const pendingVal = pendingValueRef.current.get(branch.slug);
                    if (pendingVal) {
                      pendingValueRef.current.delete(branch.slug);
                      place(branch, pendingVal);
                    }
                  }}
                >
                  <option value="">Choose a presbytery</option>
                  {presbyteries.map((p) => (
                    <option key={p.slug} value={p.slug}>{p.name} Presbytery</option>
                  ))}
                </select>
              </label>
            </li>
          ))}
        </ul>
      )}
      {status && <p className="ws-unplaced-status" role="status">{status}</p>}
      {error && <p className="dash-error" role="alert">{error}</p>}
    </section>
  );
}

// One full-width table for the synod and every presbytery (T16, U-35).
export function StructureTable({ rows, canAppoint = false }) {
  const router = useRouter();
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirm, confirmDialog] = useConfirm();

  async function appoint(item, person) {
    setBusy(true);
    setError(null);
    const result = await appointPerson({
      person: person.id,
      position: item.position.id,
      branch: null,
      presbytery: item.level === "presbytery" ? item.place?.slug : null,
    });
    setBusy(false);
    if (result.signedOut) return window.location.assign("/dashboard/login");
    if (result.error) return setError(result.error);
    setTarget(null);
    router.refresh();
  }

  async function remove(item) {
    const sure = await confirm({
      title: `Remove ${item.holder.person.name} as ${item.position.name}?`,
      message: "They stop holding this office today. It stays in the records.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!sure) return;
    setBusy(true);
    setError(null);
    const result = await endAppointment(item.holder.id);
    setBusy(false);
    if (result.signedOut) return window.location.assign("/dashboard/login");
    if (result.error) return setError(result.error);
    setTarget(null);
    router.refresh();
  }

  return (
    <>
      <table className="dash-table ws-structure-table">
        <thead>
          <tr>
            <th scope="col">Body</th>
            {STRUCTURE_COLUMNS.map((col) => (
              <th key={col} scope="col">{col}</th>
            ))}
            <th scope="col">Branches</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className="ws-structure-place">{row.label}</th>
              {STRUCTURE_COLUMNS.map((col) => {
                const cell = row.offices[col];
                const position = cell?.position;
                const holder = cell?.holder;
                return (
                  <td key={col} data-label={col}>
                    <span className="ws-office-cell">
                      {holder ? (
                        <span className="ws-office-name">{holder.person.name}</span>
                      ) : (
                        <span className="dash-muted">Not appointed</span>
                      )}
                      {canAppoint && position && (
                        <button
                          type="button"
                          className="dash-link-button"
                          disabled={busy}
                          onClick={() => {
                            setError(null);
                            setTarget({
                              position,
                              holder,
                              level: row.level,
                              place: row.place,
                              placeLabel: row.label,
                              scope: row.scope,
                            });
                          }}
                        >
                          {holder ? "Change" : "Appoint"}
                        </button>
                      )}
                    </span>
                  </td>
                );
              })}
              <td data-label="Branches" className={row.branchesText === "None yet" ? "dash-muted" : undefined}>
                {row.branchesText}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <AppointDialog
        target={target}
        busy={busy}
        error={error}
        onPick={appoint}
        onRemove={remove}
        onClose={() => { setTarget(null); setError(null); }}
      />
      {confirmDialog}
    </>
  );
}

// Branch-level offices list (Session Clerk, Treasurer) for branch members, also using the dialog picker.
export default function OfficeList({ positions, level, officeBearers, place = null, scope = {}, canAppoint = false }) {
  const router = useRouter();
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirm, confirmDialog] = useConfirm();
  const rows = officeRows(positions, level, officeBearers);

  async function appoint(item, person) {
    setBusy(true);
    setError(null);
    const result = await appointPerson({
      person: person.id,
      position: item.position.id,
      branch: level === "branch" ? place?.slug : null,
      presbytery: level === "presbytery" ? place?.slug : null,
    });
    setBusy(false);
    if (result.signedOut) return window.location.assign("/dashboard/login");
    if (result.error) return setError(result.error);
    setTarget(null);
    router.refresh();
  }

  async function remove(item) {
    const sure = await confirm({
      title: `Remove ${item.holder.person.name} as ${item.position.name}?`,
      message: "They stop holding this office today. It stays in the records.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!sure) return;
    setBusy(true);
    setError(null);
    const result = await endAppointment(item.holder.id);
    setBusy(false);
    if (result.signedOut) return window.location.assign("/dashboard/login");
    if (result.error) return setError(result.error);
    setTarget(null);
    router.refresh();
  }

  if (rows.length === 0) return <p className="dash-text">No positions at this level yet.</p>;

  return (
    <>
      <ul className="ws-offices">
        {rows.map((row) => (
          <li key={row.position.id} className="ws-office">
            <div className="ws-office-main">
              <span className="ws-office-title">{row.position.name}</span>
              {row.holder ? (
                <span className="ws-office-holder"><UserRound size={15} aria-hidden="true" /> {row.holder.person.name}</span>
              ) : (
                <span className="ws-office-vacant">Not appointed</span>
              )}
            </div>
            {canAppoint && (
              <div className="ws-office-actions">
                <button
                  type="button"
                  className="dash-link-button"
                  disabled={busy}
                  onClick={() => {
                    setError(null);
                    setTarget({
                      position: row.position,
                      holder: row.holder,
                      level,
                      place,
                      placeLabel: place?.name || "",
                      scope,
                    });
                  }}
                >
                  {row.holder ? "Change" : "Appoint"}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <AppointDialog
        target={target}
        busy={busy}
        error={error}
        onPick={appoint}
        onRemove={remove}
        onClose={() => { setTarget(null); setError(null); }}
      />
      {confirmDialog}
    </>
  );
}
