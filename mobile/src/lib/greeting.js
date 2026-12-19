// Home's greeting, in two parts: a plain salutation ("Good morning, Mary.") set large, and a
// short blessing under it that changes with the time of day, Sundays and the church year.
// Everything is chosen at once from the phone's clock, so it never flickers.
import { CATALOGS, DEFAULT_LANGUAGE, getLanguage, msg, translate } from "./i18n/index.js";
import { churchSeason } from "./season.js";

export const PARTS = ["early-morning", "morning", "afternoon", "evening", "night"];

export function partOfDay(date) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 8) return "early-morning";
  if (hour >= 8 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 22) return "evening";
  return "night";
}

export const SALUTATIONS = {
  "early-morning": msg("Good morning, {name}."),
  morning: msg("Good morning, {name}."),
  afternoon: msg("Good afternoon, {name}."),
  evening: msg("Good evening, {name}."),
  night: msg("Peace to you tonight, {name}."),
};

// Greetings in the church's languages, shown now and then in place of the English one, with
// a small note saying what they mean. Checked with speakers before each release.
export const LOCAL_SALUTATIONS = {
  "early-morning": [
    { text: "Mwauka bwanji, {name}?", gloss: "Good morning, in Nyanja" },
    { text: "Mwawuka uli, {name}?", gloss: "Good morning, in Tumbuka" },
    { text: "Mwashibukeni, {name}.", gloss: "Good morning, in Bemba" },
  ],
  morning: [
    { text: "Mwauka bwanji, {name}?", gloss: "Good morning, in Nyanja" },
    { text: "Mwawuka uli, {name}?", gloss: "Good morning, in Tumbuka" },
    { text: "Mwashibukeni, {name}.", gloss: "Good morning, in Bemba" },
  ],
  afternoon: [
    { text: "Mwaswela bwanji, {name}?", gloss: "Good afternoon, in Nyanja" },
  ],
  evening: [],
  night: [],
};

// Days with their own salutation. Keys are churchSeason()'s `day` names.
export const DAY_SALUTATIONS = {
  "Christmas Day": { text: msg("Happy Christmas, {name}."), blessing: msg("Unto us a child is born, unto us a son is given.") },
  "Easter Day": { text: msg("Christ is risen, {name}."), blessing: msg("He is risen indeed.") },
  "New Year's Day": { text: msg("Happy New Year, {name}."), blessing: msg("The Lord who kept you last year goes with you into this one.") },
  "Good Friday": { text: msg("Good Friday, {name}."), blessing: msg("He was pierced for our transgressions. By His wounds we are healed.") },
  "Pentecost": { text: msg("A blessed Pentecost, {name}."), blessing: msg("Come, Holy Spirit.") },
  "Palm Sunday": { text: msg("Hosanna, {name}."), blessing: msg("Blessed is He who comes in the name of the Lord.") },
};

export const BLESSINGS = {
  "early-morning": [
    "His mercies are new every morning. Great is His faithfulness.",
    "Before the house wakes, a quiet moment with God.",
    "Give Him the first minutes, and the day will follow.",
    "Weeping may stay for the night, but joy comes in the morning.",
    "The Lord who kept you through the night goes with you now.",
    "Let the morning bring word of His unfailing love.",
    "A new day, and grace enough for all of it.",
    "Morning by morning He wakens us to listen.",
    "Commit your work to the Lord, and your plans will stand.",
    "This is the day the Lord has made.",
    "Rise, and walk in the light of the Lord.",
    "You were kept through the night. Begin with thanks.",
  ],
  morning: [
    "May the work of your hands be established today.",
    "Whatever today asks of you, you do not face it alone.",
    "Be strong and courageous. The Lord your God goes with you.",
    "Do your work today as though for the Lord.",
    "Let your light shine at work, at school and at home.",
    "Cast your cares on Him. He cares for you.",
    "Seek first His kingdom, and the rest will follow.",
    "Peace I leave with you, said Jesus. Carry it with you today.",
    "In all your ways acknowledge Him, and He will make your paths straight.",
    "May you be a blessing to someone today.",
    "The joy of the Lord is your strength.",
    "Walk humbly, love mercy, do what is right.",
  ],
  afternoon: [
    "Halfway through the day, and still held by grace.",
    "Come to Me, all who are weary, and I will give you rest.",
    "Those who hope in the Lord will renew their strength.",
    "Take a breath. The Lord is near.",
    "The Lord is your shade at your right hand.",
    "Keep going. He who began a good work in you will finish it.",
    "Be still for a moment, and know that He is God.",
    "A kind word this afternoon can carry someone a long way.",
    "Pray for someone you will see this evening.",
    "Give thanks, even for an ordinary afternoon.",
    "His grace is sufficient, and His strength is made perfect in weakness.",
    "The Lord will guide you always and satisfy your needs.",
  ],
  evening: [
    "Thank God for today, the easy parts and the hard ones.",
    "May there be peace within your walls tonight.",
    "Gather your family, and give thanks together.",
    "Lay the day's worries down. He will carry them.",
    "The Lord has brought you this far.",
    "As the sun goes down, let His word close the day.",
    "Count the day's mercies, one by one.",
    "Do not let the sun go down on your anger.",
    "Rest from your work. God rested too.",
    "His faithfulness stays with you through the night.",
    "Abide with us, Lord, for it is evening.",
    "The day is done. You were not alone in any of it.",
  ],
  night: [
    "In peace I will lie down and sleep, for You alone keep me safe.",
    "He who keeps you will not slumber.",
    "Leave tomorrow in God's hands, and rest.",
    "Cast your cares on Him tonight. He is awake.",
    "Even the darkness is not dark to Him.",
    "Still awake? You are not alone in the quiet.",
    "Rest well. His mercies will be new in the morning.",
    "Whatever today was, it is finished. Sleep in peace.",
    "The Lord bless you and keep you tonight.",
    "Be still. He watches over you and yours.",
    "When I am afraid, I will trust in You.",
    "The Lord is your keeper, now and always.",
  ],
};

// Sunday lines, used on Sunday mornings and afternoons.
export const SUNDAY_BLESSINGS = [
  "I was glad when they said to me, Let us go to the house of the Lord.",
  "A day to rest, to worship and to be together.",
  "Come as you are. There is a place for you.",
  "May the word you hear today take root.",
  "Worship with gladness, and greet someone new.",
  "Enter His gates with thanksgiving and His courts with praise.",
];

// Lines for the seasons of the church year, mixed in with the everyday ones.
export const SEASON_BLESSINGS = {
  advent: [
    "Prepare the way of the Lord.",
    "We wait, and we make ready. The light is coming.",
    "Make room for Him this Advent.",
    "The people walking in darkness have seen a great light.",
  ],
  christmas: [
    "The Word became flesh and dwelt among us.",
    "Glory to God in the highest, and on earth peace.",
    "Emmanuel: God with us.",
    "Unto us a child is born.",
  ],
  lent: [
    "Return to the Lord with all your heart.",
    "Create in me a clean heart, O God.",
    "Lent is for coming back, slowly and honestly.",
    "We do not live on bread alone.",
  ],
  "holy-week": [
    "This is the week of the cross.",
    "He set His face toward Jerusalem.",
    "Watch and pray with Him this week.",
  ],
  easter: [
    "Christ is risen. He is risen indeed.",
    "The tomb is empty, and death has lost its sting.",
    "Because He lives, we live also.",
    "Why do you look for the living among the dead?",
  ],
  pentecost: ["Come, Holy Spirit."],
  epiphany: [],
  ordinary: [],
};

export function fillName(text, name) {
  return text
    .replaceAll("{name}", name ?? "")
    .replace(/,\s*([.?!,])/g, "$1")
    .replace(/,\s*$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const MEMORY_KEY = "upcz.greeting";

function readMemory(storage) {
  try {
    const value = JSON.parse(storage?.getItem(MEMORY_KEY) ?? "null");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function writeMemory(storage, memory) {
  try {
    storage?.setItem(MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // Blocked storage: the greeting may repeat, which is harmless.
  }
}

// Picks from a pool without repeating the last pick from that same pool.
function pickFrom(pool, key, memory, rng) {
  let index = Math.floor(rng() * pool.length);
  if (pool.length > 1 && index === memory[key]) index = (index + 1) % pool.length;
  memory[key] = index;
  return pool[index];
}

// A language's own blessings (T38), from its catalog; none means the English ones, translated
// where the catalog has them.
function ownBlessings(lang, key) {
  const list = CATALOGS[lang]?.blessings?.[key];
  return Array.isArray(list) && list.length ? list : null;
}

/**
 * The greeting for a moment: { salutation, gloss, blessing }, with the name filled in.
 * `gloss` explains a greeting in a local language, and is "" otherwise.
 * In a language other than English the whole greeting is in that language (T38).
 */
export function pickGreetingSync(now, name, storage = globalThis.localStorage, rng = Math.random, lang = getLanguage()) {
  if (lang !== DEFAULT_LANGUAGE) return pickInLanguage(now, name, storage, rng, lang);
  const part = partOfDay(now);
  const { season, day } = churchSeason(now);
  const memory = readMemory(storage);
  let salutation = SALUTATIONS[part];
  let gloss = "";
  let blessing;

  const special = DAY_SALUTATIONS[day];
  if (special && part !== "night") {
    salutation = special.text;
    blessing = special.blessing;
  } else {
    const locals = LOCAL_SALUTATIONS[part];
    if (locals.length && rng() < 0.25) {
      const local = pickFrom(locals, `local:${part}`, memory, rng);
      salutation = local.text;
      gloss = local.gloss;
    }
    const sunday = now.getDay() === 0 && (part === "morning" || part === "early-morning" || part === "afternoon");
    const seasonal = SEASON_BLESSINGS[season] ?? [];
    if (sunday && rng() < 0.6) blessing = pickFrom(SUNDAY_BLESSINGS, "sunday", memory, rng);
    else if (seasonal.length && part !== "night" && rng() < 0.4) blessing = pickFrom(seasonal, `season:${season}`, memory, rng);
    else blessing = pickFrom(BLESSINGS[part], part, memory, rng);
  }

  writeMemory(storage, memory);
  return { salutation: fillName(salutation, name), gloss, blessing };
}

function pickInLanguage(now, name, storage, rng, lang) {
  const part = partOfDay(now);
  const { day } = churchSeason(now);
  const memory = readMemory(storage);
  const tr = (text) => translate(lang, text);
  let salutation = tr(SALUTATIONS[part]);
  let blessing;
  const special = DAY_SALUTATIONS[day];
  if (special && part !== "night") {
    salutation = tr(special.text);
    blessing = tr(special.blessing);
  } else {
    const sunday = now.getDay() === 0 && (part === "morning" || part === "early-morning" || part === "afternoon");
    const sundayOwn = ownBlessings(lang, "sunday");
    const own = ownBlessings(lang, part);
    if (sunday && sundayOwn && rng() < 0.6) blessing = pickFrom(sundayOwn, `${lang}:sunday`, memory, rng);
    else if (own) blessing = pickFrom(own, `${lang}:${part}`, memory, rng);
    else blessing = tr(pickFrom(BLESSINGS[part], part, memory, rng));
  }
  writeMemory(storage, memory);
  return { salutation: fillName(salutation, name), gloss: "", blessing };
}
