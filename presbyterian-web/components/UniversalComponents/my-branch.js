"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, House } from "lucide-react";
import { branchCookie, isBranchSlug, readBranchCookie } from "@/Utilities/myBranch.mjs";

// "My branch" (owner's request, 2026-11-08; moved inline in T13 / U-6): a member picks
// their branch once, it is kept in their own browser, and the main link then opens it.
// Nothing floats over page content. See Utilities/myBranch.mjs.
const CHANGED = "upcz-branch-change";

function subscribe(onChange) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

function useChosenBranch() {
  return useSyncExternalStore(subscribe, () => readBranchCookie(document.cookie), () => undefined);
}

function choose(slug) {
  if (!isBranchSlug(slug)) return;
  document.cookie = branchCookie(slug, { secure: window.location.protocol === "https:" });
  window.dispatchEvent(new Event(CHANGED));
}

// A small chip on a branch's card in Find a branch.
export function MakeMyBranch({ slug, name }) {
  const mine = useChosenBranch();
  if (mine === undefined) return null;
  if (mine === slug) {
    return <span className="mybranch-chip" data-mine><Check size={14} strokeWidth={2.5} aria-hidden="true" /> My branch</span>;
  }
  return (
    <button type="button" className="mybranch-chip" onClick={() => choose(slug)} aria-label={`Make ${name} my branch`}>
      <House size={14} strokeWidth={2} aria-hidden="true" /> Make {name} my branch
    </button>
  );
}

// The thin bar at the foot of every branch page.
export function MyBranchBar({ slug, name }) {
  const mine = useChosenBranch();
  if (mine === undefined) return null;
  return (
    <div className="mybranch-bar">
      {mine === slug ? (
        <p>
          <span className="mybranch-bar-mine">{name} is your branch.</span>
          <Link href="/find-a-branch">Change</Link>
          <Link href="/?all=1" prefetch={false}>Church-wide site</Link>
        </p>
      ) : (
        <p>
          <button type="button" className="mybranch-chip" onClick={() => choose(slug)}>
            Make {name} my branch
          </button>
          <Link href="/?all=1" prefetch={false}>Church-wide site</Link>
        </p>
      )}
    </div>
  );
}

// Inline strip directly under the national home hero (normal flow, never floating).
export function BranchPicker({ branches }) {
  const mine = useChosenBranch();
  const router = useRouter();
  const [picked, setPicked] = useState("");
  const [changing, setChanging] = useState(false);

  if (!branches?.length) return null;
  const chosen = mine ? branches.find((b) => b.slug === mine) : null;

  return (
    <section className="mybranch-strip" aria-label="Your branch">
      <div className="mybranch-strip-inner">
        {chosen && !changing ? (
          <p className="mybranch-strip-chosen">
            Your branch: <Link href={`/${chosen.slug}`}>{chosen.name}</Link>.{" "}
            <button
              type="button"
              className="mybranch-strip-change"
              onClick={() => { setPicked(chosen.slug); setChanging(true); }}
            >
              Change
            </button>
          </p>
        ) : (
          <form
            className="mybranch-pick"
            onSubmit={(event) => {
              event.preventDefault();
              if (!picked) return;
              choose(picked);
              setChanging(false);
              router.push(`/${picked}`);
            }}
          >
            <label htmlFor="mybranch-home-select" className="mybranch-strip-label">Your branch:</label>
            <div className="mybranch-select">
              <select
                id="mybranch-home-select"
                value={picked}
                onChange={(event) => setPicked(event.target.value)}
              >
                <option value="">Choose a branch</option>
                {branches.map((branch) => <option key={branch.slug} value={branch.slug}>{branch.name}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true" className="mybranch-select-arrow" />
            </div>
            <button type="submit" className="mybranch-go" disabled={!picked}>
              Open
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
