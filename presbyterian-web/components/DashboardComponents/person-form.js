"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { addPerson, savePerson } from "@/app/dashboard/staff-actions";
import { BRANCH_ROLES, STAFF_ROLES, ministerGroups, suggestUsername } from "@/Utilities/staffAdmin.mjs";
import { LinkMessage } from "./link-message";

function Field({ label, help, error, optional, children }) {
  return (
    <label className="dash-field">
      <span>{label}{optional && <span className="dash-optional"> (optional)</span>}</span>
      {children}
      {help && <small>{help}</small>}
      {error && <span className="dash-field-error" role="alert">{error}</span>}
    </label>
  );
}

// The username and set-password link, shown once after adding someone (Task 7.2).
function Added({ added }) {
  return (
    <div className="dash-panel dash-handover" role="status">
      <h2 className="dash-subheading">Account made: {added.username}</h2>
      <p className="dash-text">
        Send them this message by WhatsApp or SMS. The link works once and stops working after 3 days; it won&apos;t be
        shown again. If it&apos;s lost, make a new one from their page.
      </p>
      <LinkMessage message={added.message} />
      <div className="dash-links">
        <Link href={`/dashboard/staff/${added.id}`} className="dash-link" prefetch={false}>See their account</Link>
        <Link href="/dashboard/staff" className="dash-link" prefetch={false}>Back to Staff</Link>
      </div>
    </div>
  );
}

// `id` is null when adding someone. `branches` and `ministers` are only given to superusers.
export default function PersonForm({ id, values, superuser, branches = [], ministers = [] }) {
  const isNew = id === null;
  const [state, action, pending] = useActionState(isNew ? addPerson : savePerson.bind(null, id), {
    added: null,
    error: null,
    fields: {},
    values: null,
  });
  const [firstName, setFirstName] = useState(values.first_name ?? "");
  const [lastName, setLastName] = useState(values.last_name ?? "");
  const [email, setEmail] = useState(values.email ?? "");
  const [branch, setBranch] = useState(values.branch ?? "");
  const [role, setRole] = useState(values.role || "content_editor");
  const [minister, setMinister] = useState(values.minister ?? "");
  const [username, setUsername] = useState(values.username ?? "");
  const [usernameEdited, setUsernameEdited] = useState(Boolean(values.username));

  if (state.added) return <Added added={state.added} />;

  const hasErrors = state.error || Object.keys(state.fields).length > 0;
  const invalid = (key) => (state.fields[key] ? true : undefined);
  const roleChoices = superuser ? STAFF_ROLES : BRANCH_ROLES;

  const onFirstNameChange = (event) => {
    const next = event.target.value;
    setFirstName(next);
    if (isNew && !usernameEdited) setUsername(suggestUsername(next, lastName));
  };

  const onLastNameChange = (event) => {
    const next = event.target.value;
    setLastName(next);
    if (isNew && !usernameEdited) setUsername(suggestUsername(firstName, next));
  };

  const onUsernameChange = (event) => {
    setUsernameEdited(true);
    setUsername(event.target.value);
  };

  return (
    <form action={action} className="dash-editor">
      <div className="dash-section">
        <Field label="First name" error={state.fields.first_name}>
          <input
            name="first_name"
            type="text"
            required={isNew}
            maxLength={150}
            value={firstName}
            onChange={onFirstNameChange}
            aria-invalid={invalid("first_name")}
          />
        </Field>
        <Field label="Last name" error={state.fields.last_name}>
          <input
            name="last_name"
            type="text"
            required={isNew}
            maxLength={150}
            value={lastName}
            onChange={onLastNameChange}
            aria-invalid={invalid("last_name")}
          />
        </Field>
        <Field label="Email" optional error={state.fields.email}>
          <input
            name="email"
            type="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={invalid("email")}
          />
        </Field>
        {superuser && (
          <Field label="Branch" error={state.fields.branch}>
            <select
              name="branch"
              value={branch}
              onChange={(event) => setBranch(event.target.value)}
              required
              aria-invalid={invalid("branch")}
            >
              <option value="">Choose a branch</option>
              {branches.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
            </select>
          </Field>
        )}
        <fieldset className="dash-role-group" aria-invalid={invalid("role")}>
          <legend>Role</legend>
          <div className="dash-role-cards">
            {roleChoices.map((option) => (
              <label key={option.value} className="dash-role-card">
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  checked={role === option.value}
                  onChange={(event) => setRole(event.target.value)}
                />
                <span className="dash-role-card-body">
                  <span className="dash-role-card-title">{option.label}</span>
                  <span className="dash-role-card-desc">{option.description}</span>
                </span>
              </label>
            ))}
          </div>
          {state.fields.role && <span className="dash-field-error" role="alert">{state.fields.role}</span>}
        </fieldset>
        {superuser && (
          <Field label="Minister" optional error={state.fields.minister}
            help="For a minister's own account: choose them here. It must be a branch admin of the minister's branch.">
            <select
              name="minister"
              value={minister}
              onChange={(event) => setMinister(event.target.value)}
              aria-invalid={invalid("minister")}
            >
              <option value="">Not a minister</option>
              {ministerGroups(ministers, branches, values.username).map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
        )}
        {isNew && (
          <Field
            label="Username"
            help="What they'll sign in with. You can change it now, but not later."
            error={state.fields.username}
          >
            <input
              name="username"
              type="text"
              required
              maxLength={150}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={onUsernameChange}
              aria-invalid={invalid("username")}
            />
          </Field>
        )}
      </div>
      <div className="dash-savebar">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Saving…" : isNew ? "Make the account" : "Save changes"}
        </button>
        <Link href={isNew ? "/dashboard/staff" : `/dashboard/staff/${id}`} className="dash-link" prefetch={false}>Cancel</Link>
        <p className="dash-savebar-status" role="status">
          {!pending && hasErrors && (
            <span className="dash-error">{state.error || "Nothing was saved. Please fix the boxes marked in red."}</span>
          )}
        </p>
      </div>
    </form>
  );
}
