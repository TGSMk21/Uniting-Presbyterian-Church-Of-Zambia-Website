// Brief uplifting statements drawn from the church's bundled hymnbooks, used on Today
// whenever the member returns to Home from another screen during the same app session.
// On a fresh app open, Today always starts with the usual time-of-day greeting.
import { DEFAULT_LANGUAGE, getLanguage } from "./i18n/index.js";

export const HYMN_GREETING_KEY = "upcz.hymnGreeting";

export const HYMN_STATEMENTS = {
  english: [
    { number: 1, text: "Holy, Holy, Holy, Lord God Almighty" },
    { number: 6, text: "Praise to the Lord, the Almighty, the King of creation" },
    { number: 7, text: "O worship the King, all-glorious above" },
    { number: 9, text: "For His mercies shall endure, ever faithful, ever sure" },
    { number: 13, text: "The King of love my Shepherd is, whose goodness faileth never" },
    { number: 15, text: "The Lord's my Shepherd, I'll not want" },
    { number: 44, text: "Crown Him with many crowns, the Lamb upon His throne" },
    { number: 58, text: "More about Jesus would I know, more of His grace to others show" },
    { number: 73, text: "Lord, Thy word abideth, and our footsteps guideth" },
    { number: 92, text: "Come unto Me, ye weary, and I will give you rest" },
    { number: 102, text: "Rock of Ages, cleft for me, let me hide myself in Thee" },
    { number: 106, text: "My faith looks up to Thee, Thou Lamb of Calvary" },
    { number: 116, text: "Love Divine, all loves excelling, joy of heaven, to earth come down" },
    { number: 131, text: "Blessed assurance, Jesus is mine" },
    { number: 134, text: "Stayed upon Jehovah, hearts are fully blest" },
    { number: 138, text: "Be still, my soul, the Lord is on thy side" },
    { number: 144, text: "I need Thee every hour, most gracious Lord" },
    { number: 147, text: "Father, long before creation, Thou hast chosen us in love" },
    { number: 154, text: "Take time to be holy, speak oft with thy Lord" },
    { number: 169, text: "Take my life, and let it be consecrated, Lord, to Thee" },
    { number: 183, text: "Guide me, O Thou great Jehovah" },
    { number: 199, text: "What a Friend we have in Jesus" },
    { number: 203, text: "Jesus, with Thy Church abide; be her Saviour, Lord, and Guide" },
    { number: 208, text: "Abide with me; fast falls the eventide" },
    { number: 223, text: "God reveals His presence; let us now adore Him" },
    { number: 295, text: "Jesus is our Shepherd, His the voice we hear" },
    { number: 358, text: "Come to the Saviour, make no delay" },
    { number: 379, text: "Count your blessings, name them one by one" },
  ],
  chewa: [
    { number: 1, text: "Ndinu wakuyera, wamphamvu zonse" },
    { number: 7, text: "Tamani Ambuye, wamphamvu ndi Iye" },
    { number: 9, text: "Chifundo chake chonse ndichosatha nthawi zonse" },
    { number: 13, text: "Yehova ndiye Mbusa wanga, sindisowa konse" },
    { number: 14, text: "Mtima wanga lemekeza Mlungu wako ndi chimwemwe" },
    { number: 24, text: "Tiyeni timgwadire Kristuyo" },
    { number: 30, text: "Ife timakufunani, Inu wotonthoza mtima" },
    { number: 44, text: "Lambira Mfumuyo, ndi Yesu Mbuyathu" },
    { number: 59, text: "Chikondano chakechi nchachikulukuludi" },
    { number: 73, text: "Mbuye, Mawu anu atikondweretsa" },
    { number: 102, text: "Thanthwe long'ambikatu, ndibisale momwemu" },
    { number: 106, text: "Ndikhulupira Inu, Mwana wa Mulungutu" },
    { number: 131, text: "Ndidziwitsitsa Yesu ndi wanga" },
    { number: 134, text: "Tili ndi mtendere wopambanatu" },
    { number: 138, text: "Khalani duu, Ambuye adzatu" },
    { number: 144, text: "Ndifuna Inu Yesu, nthawiyi ndifuna" },
    { number: 147, text: "Mlungu ndi wachikhalire" },
    { number: 154, text: "Khalatu woyera, pempheratu m'tseri" },
    { number: 183, text: "Mbuye munditsogolere m'dziko muno" },
    { number: 199, text: "Bwenzi lathu ndiye Yesu, atikonda ifetu" },
    { number: 223, text: "Mulungu ali muno, tonse timgwadire" },
    { number: 295, text: "Yesu ndiye Mbusa, Mbusa wakukoma" },
    { number: 300, text: "Yesu ndiye Bwenzi lathu" },
    { number: 379, text: "Werengani madalitsotu anakupatsani Mlungudi" },
  ],
  tumbuka: [
    { number: 1, text: "Mtuŵa, Mtuŵa, Mtuŵa, Chiuta mwa mphavu" },
    { number: 3, text: "Tikumsopani Chiuta, mphavu zinu zithuwukwe" },
    { number: 4, text: "Mzimu wane, chindikanga Karonga wa kuchanya" },
    { number: 5, text: "Kose uko kuli ŵanthu ŵimbe Leza Themba" },
    { number: 6, text: "Ŵanthu ŵose pasi pano ŵatumbike Mlengi wawo" },
    { number: 15, text: "Tigomezge kwa Chiuta, wakata charu na ŵanthu" },
    { number: 21, text: "Chindikani Chiuta, Fumu ya uchizi" },
    { number: 24, text: "Lusungu lwinu, Fumu, ndusani nga mitambo" },
    { number: 57, text: "Mukwiza, Mponoski wane, Themba lane" },
    { number: 68, text: "Zani timbire Yesu Mponoski" },
    { number: 77, text: "Chiuta wali kumancha kutitemwa ise ta wake" },
    { number: 83, text: "Mwize A Mzimu Mutuŵa, mutovwire sono" },
    { number: 86, text: "Yesu, Yesu, Fumu yane" },
    { number: 97, text: "Dada withu, tiza panthazi pinu" },
    { number: 101, text: "Zani m'wongenge Chiuta, Iyo ndi murunji" },
    { number: 131, text: "Yesu ngwa lusungu kuponoska" },
    { number: 151, text: "Chiuta ndi Nguru yane mu suzgo" },
    { number: 251, text: "Yesu m'bwezi wane m'weme, zina linu nda chimwemwe" },
    { number: 301, text: "Ndikozgane na Yesu, wakaŵa wakuzika" },
    { number: 326, text: "Goneka mutu wako pa Yesu" },
    { number: 376, text: "Mukutipa ise dazi, tikumwongani Dada" },
    { number: 401, text: "Timchindike Yesu Fumu yikuru" },
    { number: 410, text: "Moyo wane uchindike Imwe mwabatuŵa" },
    { number: 450, text: "Mwa ŵanthu mose tiŵongenge Chiuta withu" },
  ],
};

export function collectionForLanguage(lang = DEFAULT_LANGUAGE) {
  if (lang === "tumbuka") return "tumbuka";
  if (lang === "chewa" || lang === "nyanja") return "chewa";
  return "english";
}

function readMemory(storage) {
  try {
    const value = JSON.parse(storage?.getItem(HYMN_GREETING_KEY) ?? "null");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function writeMemory(storage, memory) {
  try {
    storage?.setItem(HYMN_GREETING_KEY, JSON.stringify(memory));
  } catch {
    // Blocked storage: harmless, just means the next session could start on the same line.
  }
}

/**
 * Picks a brief statement from a hymn in the language's hymnbook, never repeating the
 * statement shown immediately before it.
 */
export function pickHymnGreeting(lang = getLanguage(), storage = globalThis.localStorage, rng = Math.random) {
  const collection = collectionForLanguage(lang);
  const pool = HYMN_STATEMENTS[collection] ?? HYMN_STATEMENTS.english;
  const memory = readMemory(storage);
  let index = Math.floor(rng() * pool.length);
  if (pool.length > 1 && index === memory[collection]) {
    index = (index + 1) % pool.length;
  }
  memory[collection] = index;
  writeMemory(storage, memory);
  const item = pool[index];
  return { collection, number: item.number, text: item.text };
}

/**
 * Tracks a single app session's Home visits in memory.
 * On first open after launching the app, returns "greeting" (the usual greeting).
 * After leaving Home for another screen and coming back, returns "hymn" each time.
 */
export function createHomeGreetingSession() {
  let leftHome = false;
  return {
    onFocus() {
      if (!leftHome) return "greeting";
      leftHome = false;
      return "hymn";
    },
    onBlur(isStillFocused) {
      if (!isStillFocused) leftHome = true;
    },
  };
}
