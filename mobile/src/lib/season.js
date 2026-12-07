// The church year, worked out from the date alone, so Home can say "Second week of Advent"
// or "Good Friday" with no network. Dates are handled as plain calendar days (no time zone).

const DAY = 86_400_000;
const ORDINALS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh"];

function dayNumber(y, m, d) {
  return Date.UTC(y, m, d) / DAY;
}

// Easter Sunday for a year (the Gregorian "anonymous" computus), as [month (0-based), day].
export function easterDate(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month - 1, day];
}

// Advent Sunday: the fourth Sunday before Christmas Day.
function adventSunday(year) {
  const christmas = dayNumber(year, 11, 25);
  const weekday = new Date(christmas * DAY).getUTCDay();
  return christmas - (weekday === 0 ? 7 : weekday) - 21;
}

function week(from, today) {
  return Math.floor((today - from) / 7) + 1;
}

/**
 * Where a date sits in the church year.
 * Returns { season, label, day } where `season` is one of advent, christmas, epiphany, lent,
 * holy-week, easter, pentecost or ordinary; `day` names a special day, or is null.
 */
export function churchSeason(date) {
  const y = date.getFullYear();
  const today = dayNumber(y, date.getMonth(), date.getDate());
  const [em, ed] = easterDate(y);
  const easter = dayNumber(y, em, ed);
  const ash = easter - 46;
  const palm = easter - 7;
  const pentecost = easter + 49;
  const advent = adventSunday(y);
  const christmas = dayNumber(y, 11, 25);
  const epiphany = dayNumber(y, 0, 6);

  const special = new Map([
    [dayNumber(y, 0, 1), "New Year's Day"],
    [epiphany, "Epiphany"],
    [ash, "Ash Wednesday"],
    [palm, "Palm Sunday"],
    [easter - 3, "Maundy Thursday"],
    [easter - 2, "Good Friday"],
    [easter - 1, "Holy Saturday"],
    [easter, "Easter Day"],
    [easter + 39, "Ascension Day"],
    [pentecost, "Pentecost"],
    [pentecost + 7, "Trinity Sunday"],
    [christmas - 1, "Christmas Eve"],
    [christmas, "Christmas Day"],
  ]);
  const day = special.get(today) ?? null;

  if (today >= christmas || today < epiphany) {
    return { season: "christmas", label: "Christmas", day };
  }
  if (today >= advent) {
    return { season: "advent", label: `${ORDINALS[week(advent, today) - 1]} week of Advent`, day };
  }
  if (today < ash) return { season: "epiphany", label: "Season after Epiphany", day };
  // Lent's weeks count from its first Sunday; Ash Wednesday's few days belong to the first.
  if (today < palm) return { season: "lent", label: `${ORDINALS[Math.max(1, week(ash + 4, today)) - 1]} week of Lent`, day };
  if (today < easter) return { season: "holy-week", label: "Holy Week", day };
  if (today < pentecost) return { season: "easter", label: `${ORDINALS[week(easter, today) - 1]} week of Easter`, day };
  if (today === pentecost) return { season: "pentecost", label: "Pentecost", day };
  return { season: "ordinary", label: "Ordinary Time", day };
}

/** The short line Home shows under the date: the special day if there is one, else the season. */
export function seasonLine(date) {
  const { label, day } = churchSeason(date);
  return day ?? label;
}
