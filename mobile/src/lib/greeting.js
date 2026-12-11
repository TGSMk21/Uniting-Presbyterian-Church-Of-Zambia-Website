// Home's greeting, in two parts: a plain salutation ("Good morning, Mary.") set large, and a
// short blessing under it that changes with the time of day, Sundays and the church year.
// Everything is chosen at once from the phone's clock, so it never flickers.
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
  "early-morning": "Good morning, {name}.",
  morning: "Good morning, {name}.",
  afternoon: "Good afternoon, {name}.",
  evening: "Good evening, {name}.",
  night: "Peace to you tonight, {name}.",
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
  "Christmas Day": {
    text: "Happy Christmas, {name}.",
    blessing: { text: "Unto us a child is born, unto us a son is given.", ref: "Isaiah 9:6" },
  },
  "Easter Day": {
    text: "Christ is risen, {name}.",
    blessing: { text: "The Lord is risen indeed.", ref: "Luke 24:34" },
  },
  "New Year's Day": {
    text: "Happy New Year, {name}.",
    blessing: { text: "Thou crownest the year with thy goodness.", ref: "Psalm 65:11" },
  },
  "Good Friday": {
    text: "Good Friday, {name}.",
    blessing: { text: "With his stripes we are healed.", ref: "Isaiah 53:5" },
  },
  "Pentecost": {
    text: "A blessed Pentecost, {name}.",
    blessing: { text: "Come, Holy Spirit.", ref: null },
  },
  "Palm Sunday": {
    text: "Hosanna, {name}.",
    blessing: { text: "Blessed is he that cometh in the name of the Lord.", ref: "Matthew 21:9" },
  },
};

export const BLESSINGS = {
  "early-morning": [
    { text: "My voice shalt thou hear in the morning, O Lord.", ref: "Psalm 5:3" },
    { text: "They are new every morning: great is thy faithfulness.", ref: "Lamentations 3:23" },
    { text: "Weeping may endure for a night, but joy cometh in the morning.", ref: "Psalm 30:5" },
    { text: "Cause me to hear thy lovingkindness in the morning.", ref: "Psalm 143:8" },
    { text: "O satisfy us early with thy mercy.", ref: "Psalm 90:14" },
    { text: "I will sing aloud of thy mercy in the morning.", ref: "Psalm 59:16" },
    { text: "He wakeneth morning by morning, he wakeneth mine ear.", ref: "Isaiah 50:4" },
    { text: "O God, thou art my God; early will I seek thee.", ref: "Psalm 63:1" },
  ],
  morning: [
    { text: "This is the day which the Lord hath made; we will rejoice and be glad in it.", ref: "Psalm 118:24" },
    { text: "Commit thy works unto the Lord, and thy thoughts shall be established.", ref: "Proverbs 16:3" },
    { text: "In all thy ways acknowledge him, and he shall direct thy paths.", ref: "Proverbs 3:6" },
    { text: "Be strong and of a good courage.", ref: "Joshua 1:9" },
    { text: "Seek ye first the kingdom of God, and his righteousness.", ref: "Matthew 6:33" },
    { text: "The joy of the Lord is your strength.", ref: "Nehemiah 8:10" },
    { text: "Let your light so shine before men.", ref: "Matthew 5:16" },
    { text: "Whatsoever ye do, do it heartily, as to the Lord.", ref: "Colossians 3:23" },
  ],
  afternoon: [
    { text: "Come unto me, all ye that labour and are heavy laden, and I will give you rest.", ref: "Matthew 11:28" },
    { text: "They that wait upon the Lord shall renew their strength.", ref: "Isaiah 40:31" },
    { text: "The Lord is thy shade upon thy right hand.", ref: "Psalm 121:5" },
    { text: "Be still, and know that I am God.", ref: "Psalm 46:10" },
    { text: "My grace is sufficient for thee.", ref: "2 Corinthians 12:9" },
    { text: "The Lord shall guide thee continually.", ref: "Isaiah 58:11" },
    { text: "He which hath begun a good work in you will perform it.", ref: "Philippians 1:6" },
    { text: "Casting all your care upon him; for he careth for you.", ref: "1 Peter 5:7" },
  ],
  evening: [
    { text: "Abide with us: for it is toward evening.", ref: "Luke 24:29" },
    { text: "Let not the sun go down upon your wrath.", ref: "Ephesians 4:26" },
    { text: "Peace be within thy walls.", ref: "Psalm 122:7" },
    { text: "Hitherto hath the Lord helped us.", ref: "1 Samuel 7:12" },
    { text: "Let my prayer be set forth before thee as incense.", ref: "Psalm 141:2" },
    { text: "It is a good thing to give thanks unto the Lord.", ref: "Psalm 92:1" },
    { text: "To shew forth thy faithfulness every night.", ref: "Psalm 92:2" },
    { text: "Cast thy burden upon the Lord, and he shall sustain thee.", ref: "Psalm 55:22" },
  ],
  night: [
    { text: "I will both lay me down in peace, and sleep.", ref: "Psalm 4:8" },
    { text: "He that keepeth thee will not slumber.", ref: "Psalm 121:3" },
    { text: "The darkness and the light are both alike to thee.", ref: "Psalm 139:12" },
    { text: "What time I am afraid, I will trust in thee.", ref: "Psalm 56:3" },
    { text: "The Lord bless thee, and keep thee.", ref: "Numbers 6:24" },
    { text: "Take therefore no thought for the morrow.", ref: "Matthew 6:34" },
    { text: "In the multitude of my thoughts within me thy comforts delight my soul.", ref: "Psalm 94:19" },
    { text: "When thou liest down, thou shalt not be afraid.", ref: "Proverbs 3:24" },
  ],
};

// Sunday lines, used on Sunday mornings and afternoons.
export const SUNDAY_BLESSINGS = [
  { text: "I was glad when they said unto me, Let us go into the house of the Lord.", ref: "Psalm 122:1" },
  { text: "Enter into his gates with thanksgiving, and into his courts with praise.", ref: "Psalm 100:4" },
  { text: "O come, let us worship and bow down.", ref: "Psalm 95:6" },
  { text: "Not forsaking the assembling of ourselves together.", ref: "Hebrews 10:25" },
  { text: "Thy word is a lamp unto my feet, and a light unto my path.", ref: "Psalm 119:105" },
  { text: "Serve the Lord with gladness.", ref: "Psalm 100:2" },
];

// Lines for the seasons of the church year, mixed in with the everyday ones.
export const SEASON_BLESSINGS = {
  advent: [
    { text: "Prepare ye the way of the Lord.", ref: "Isaiah 40:3" },
    { text: "The people that walked in darkness have seen a great light.", ref: "Isaiah 9:2" },
    { text: "Behold, a virgin shall conceive, and bear a son.", ref: "Isaiah 7:14" },
    { text: "Thy kingdom come.", ref: "Matthew 6:10" },
  ],
  christmas: [
    { text: "The Word was made flesh, and dwelt among us.", ref: "John 1:14" },
    { text: "Glory to God in the highest, and on earth peace.", ref: "Luke 2:14" },
    { text: "They shall call his name Emmanuel.", ref: "Matthew 1:23" },
    { text: "Unto us a child is born, unto us a son is given.", ref: "Isaiah 9:6" },
  ],
  lent: [
    { text: "Turn ye even to me with all your heart.", ref: "Joel 2:12" },
    { text: "Create in me a clean heart, O God.", ref: "Psalm 51:10" },
    { text: "Man shall not live by bread alone.", ref: "Matthew 4:4" },
    { text: "Draw nigh to God, and he will draw nigh to you.", ref: "James 4:8" },
  ],
  "holy-week": [
    { text: "He stedfastly set his face to go to Jerusalem.", ref: "Luke 9:51" },
    { text: "Watch and pray, that ye enter not into temptation.", ref: "Matthew 26:41" },
    { text: "He was wounded for our transgressions.", ref: "Isaiah 53:5" },
  ],
  easter: [
    { text: "He is not here: for he is risen.", ref: "Matthew 28:6" },
    { text: "O death, where is thy sting?", ref: "1 Corinthians 15:55" },
    { text: "Because I live, ye shall live also.", ref: "John 14:19" },
    { text: "Why seek ye the living among the dead?", ref: "Luke 24:5" },
  ],
  pentecost: [
    { text: "They were all filled with the Holy Ghost.", ref: "Acts 2:4" },
  ],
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

/**
 * The greeting for a moment: { salutation, gloss, blessing }, with the name filled in.
 * `gloss` explains a greeting in a local language, and is "" otherwise.
 */
export function pickGreetingSync(now, name, storage = globalThis.localStorage, rng = Math.random) {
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
