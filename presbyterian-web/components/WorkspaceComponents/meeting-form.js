"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import AttendeeChooser from "./attendee-chooser";
import { createMeeting, updateMeeting } from "@/app/dashboard/workspace-actions";
import { MOST_IN_SERIES, formValues, parsePlace, repeatChoices, seriesDates, seriesPreview } from "@/Utilities/meetings.mjs";
import { templateFor } from "@/Utilities/deliverables.mjs";

// Planning a meeting, or changing one (Task 8.3). Kept to what a clerk needs: what, who
// it's for, when, where and who's invited. The agenda is optional. A new meeting can repeat
// (T43): each date becomes its own meeting, and changes can cover the ones after it.
export default function MeetingForm({ places, templates = [], meeting = null, defaultDate = "" }) {
  const editing = Boolean(meeting);
  const [state, action, pending] = useActionState(editing ? updateMeeting.bind(null, meeting.id) : createMeeting, {});
  const [place, setPlace] = useState(places[0]?.value ?? "");
  const [chosen, setChosen] = useState([]);
  const [template, setTemplate] = useState(() => String(templateFor(templates, places[0]?.value)?.id ?? ""));
  const level = parsePlace(place)?.level;
  const choices = templates.filter((t) => t.level === level);
  const picked = choices.find((t) => String(t.id) === template);
  const choosePlace = (value) => {
    setPlace(value);
    setChosen([]);
    setTemplate(String(templateFor(templates, value)?.id ?? ""));
  };
  const when = editing ? formValues(meeting) : { date: defaultDate, start: "", end: "" };
  const [date, setDate] = useState(when.date);
  const [repeat, setRepeat] = useState("");
  const [ends, setEnds] = useState("count");
  const [count, setCount] = useState("12");
  const [until, setUntil] = useState("");
  const options = repeatChoices(date);
  const rule = options.some((o) => o.value === repeat) ? repeat : "";
  const days = rule ? seriesDates(rule, date, ends === "until" ? { until } : { count: Number(count) || 0 }) : [];
  const following = editing ? meeting.series?.following ?? 0 : 0;
  const plan = rule && days.length > 1 ? `Plan ${days.length} meetings` : "Plan it";

  return (
    <form action={action} className="dash-form ws-meeting-form">
      <label className="dash-field">
        <span>What is the meeting?</span>
        <input name="title" type="text" required maxLength={200} defaultValue={meeting?.title}
          placeholder="e.g. Session meeting" />
      </label>

      {!editing && (
        places.length > 1 ? (
          <label className="dash-field">
            <span>Who is it for?</span>
            <select name="place" value={place} onChange={(event) => choosePlace(event.target.value)}>
              {places.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        ) : (
          <>
            <input type="hidden" name="place" value={place} />
            <p className="ws-for">For {places[0]?.label}</p>
          </>
        )
      )}

      <div className="ws-when">
        <label className="dash-field">
          <span>Date</span>
          <input name="date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <label className="dash-field">
          <span>Starts</span>
          <input name="start" type="time" required defaultValue={when.start} />
        </label>
        <label className="dash-field">
          <span>Ends <span className="dash-optional">optional</span></span>
          <input name="end" type="time" defaultValue={when.end} />
        </label>
      </div>

      {!editing && (
        <div className="ws-repeat">
          <label className="dash-field">
            <span>Repeats</span>
            <select name="repeat" value={rule} onChange={(event) => setRepeat(event.target.value)}>
              <option value="">Does not repeat</option>
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {!date && <small>Choose the date first to see how it can repeat.</small>}
          </label>
          {rule && (
            <fieldset className="dash-choice ws-repeat-ends">
              <legend>Ends</legend>
              <label className="dash-check">
                <input type="radio" name="ends" value="count" checked={ends === "count"} onChange={() => setEnds("count")} />
                <span>After</span>
                <input name="count" type="number" min={2} max={MOST_IN_SERIES} step={1} value={count} inputMode="numeric"
                  aria-label="How many meetings" className="ws-repeat-count" disabled={ends !== "count"}
                  onChange={(event) => setCount(event.target.value)} />
                <span>meetings</span>
              </label>
              <label className="dash-check">
                <input type="radio" name="ends" value="until" checked={ends === "until"} onChange={() => setEnds("until")} />
                <span>On</span>
                <input name="until" type="date" value={until} min={date} aria-label="Date of the last meeting"
                  disabled={ends !== "until"} onChange={(event) => setUntil(event.target.value)} />
              </label>
              <p className="dash-help" aria-live="polite">
                {seriesPreview(days) || "Choose how many meetings, or the date of the last one."}
              </p>
              <p className="dash-help">Each date is its own meeting, with the same people and checklist. A series runs for up to a year.</p>
            </fieldset>
          )}
        </div>
      )}

      {following > 0 && (
        <fieldset className="ws-fieldset">
          <legend>Change which meetings?</legend>
          <p className="dash-help">{meeting.series.words}.</p>
          <div className="dash-choice">
            <label className="dash-check">
              <input type="radio" name="scope" value="this" defaultChecked /> <span>Only this meeting</span>
            </label>
            <label className="dash-check">
              <input type="radio" name="scope" value="following" />
              <span>This meeting and the {following === 1 ? "one" : following} after it</span>
            </label>
          </div>
          <p className="dash-help">If you move the day, the meetings after it move too, keeping the same pattern from the new day.</p>
        </fieldset>
      )}

      <label className="dash-field">
        <span>Where <span className="dash-optional">optional</span></span>
        <input name="venue" type="text" maxLength={200} defaultValue={meeting?.venue} placeholder="e.g. Church hall" />
      </label>
      <label className="dash-field">
        <span>Video call link <span className="dash-optional">optional</span></span>
        <input name="online_link" type="url" maxLength={200} defaultValue={meeting?.online_link}
          placeholder="https://" inputMode="url" />
      </label>
      <label className="dash-field">
        <span>Agenda <span className="dash-optional">optional</span></span>
        <textarea name="agenda" rows={5} maxLength={4000} defaultValue={meeting?.agenda}
          placeholder={"1. Opening prayer\n2. Minutes of the last meeting"} />
      </label>

      {!editing && (
        <fieldset className="ws-fieldset">
          <legend>Who should attend?</legend>
          <p className="dash-help">
            You&apos;re added automatically. Everyone you invite is told straight away{rule ? ", once for all the meetings" : ""}.
          </p>
          <AttendeeChooser place={place} chosen={chosen} onChange={setChosen} />
          <input type="hidden" name="attendees" value={JSON.stringify(chosen.map((p) => p.id))} />
        </fieldset>
      )}

      {!editing && choices.length > 0 && (
        <fieldset className="ws-fieldset">
          <legend>What should people bring?</legend>
          <label className="dash-field">
            <span className="sr-only">Checklist</span>
            <select name="template" value={template} onChange={(event) => setTemplate(event.target.value)}>
              {choices.map((t) => <option key={t.id} value={t.id}>The usual for a {t.name.toLowerCase()}</option>)}
              <option value="">Nothing for now</option>
            </select>
          </label>
          {picked && (
            <ul className="ws-checklist-preview">
              {picked.items.map((item) => (
                <li key={item.title}>
                  <span>{item.title}</span>
                  <span className="ws-muted">{item.who} · {item.days_before} {item.days_before === 1 ? "day" : "days"} before</span>
                </li>
              ))}
            </ul>
          )}
          <p className="dash-help">Each person is told what to prepare and when it&apos;s due. You can change any of it later.</p>
        </fieldset>
      )}

      {state.error && <p className="dash-error" role="alert">{state.error}</p>}
      <div className="ws-form-actions">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Saving…" : editing ? "Save changes" : chosen.length ? `${plan} and tell ${chosen.length}` : plan}
        </button>
        <Link href={editing ? `/dashboard/meetings/${meeting.id}` : "/dashboard/meetings"} className="btn-ghost">Cancel</Link>
      </div>
      {editing && <p className="dash-help">If you change the time or place, everyone invited is told.</p>}
    </form>
  );
}
