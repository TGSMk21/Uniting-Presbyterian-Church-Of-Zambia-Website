// Chinyanja (Nyanja, as spoken in Zambia): the app's words (T38). A draft: a Nyanja speaker at
// the church checks it before release. Nyanja and Chewa are close, so this starts from the Chewa
// words and changes what Zambian Nyanja says differently; a speaker can change any of it here.
import chewa from "./chewa.js";

export default {
  months: ["Januwale", "Febuluwale", "Machi", "Epulo", "Meyi", "Juni", "Julai", "Ogasiti", "Seputembala", "Okutobala", "Novembala", "Disembala"],
  weekdays: ["Lamulungu", "Lolemba", "Lachiwili", "Lachitatu", "Lachinai", "Lachisanu", "Loweluka"],
  weekdaysShort: ["Mul", "Lol", "Wil", "Tat", "Nai", "San", "Low"],
  strings: {
    ...chewa.strings,
    "Back": "Bwelelani",
    "Choose your language": "Sankhani chinenelo chanu",
    "Language": "Chinenelo",
    "Good morning, {name}.": "Mwauka bwanji, {name}.",
    "Good afternoon, {name}.": "Mwaswela bwanji, {name}.",
    "Not translated yet, shown in English": "Sichinasinthidwe, chili mu Chingelezi",
    "Partly translated, the rest in English": "Chasinthidwa pang'ono, zina zili mu Chingelezi",
    "English Hymns": "Nyimbo za Chingelezi",
    "Sermons, messages and notices stay in the language your branch writes them in.": "Maulaliki, mauthenga ndi zilengezo zimakhala m'chinenelo chomwe nthambi yanu yalembela.",
    "The app will speak to you in this language. You can change it later in You.": "Pulogalamu iyi idzalankhula nanu m'chinenelo ichi. Mungasinthe pambuyo pake mu Inu.",
    "Which branch do you attend?": "Mumapemphela ku nthambi iti?",
    "When a service is live": "Mapemphelo akamachitika pompano",
    "When {branch} starts a live service": "{branch} ikayamba mapemphelo pompano",
    "Services, meetings and gatherings at your branch appear here when they are announced.": "Mapemphelo, misonkhano ndi zochitika za nthambi yanu zimaonekela pano zikalengezedwa.",
    "Restart the app": "Tsegulaninso pulogalamu",
    "Try again": "Yeselaninso",
    "Give again": "Pelekaninso",
    "Give": "Pelekani",
    "Give {amount}": "Pelekani {amount}",
    "Go to Today": "Pitani ku Lelo",
    "Today": "Lelo",
    "Today at your branch": "Lelo ku nthambi yanu",
    "Today's verse": "Vesi la lelo",
    "Today's verse, {ref}": "Vesi la lelo, {ref}",
    "Read today's message": "Welengani uthenga wa lelo",
    "Tap the heart on today's message to keep it here.": "Dinani mtima pa uthenga wa lelo kuti muusunge pano.",
    "It may have moved. Today has everything from your branch.": "Mwina lasunthidwa. Lelo lili ndi zonse za nthambi yanu.",
    "Your tithe, offering or a project, with Mobile Money": "Chakhumi, chopeleka kapena pulojekiti, kudzela mu Mobile Money",
    "Offering": "Chopeleka",
    "With Mobile Money": "Kudzela mu Mobile Money",
    // T39: the Bible and the events button.
    "Next": "Chotsatila",
    "The church is adding the Bible in English, Chichewa and Chitumbuka. It will be here when it is ready, and you will be able to read it without the internet.": "Mpingo ukuika Baibulo mu Chingelezi, Chichewa ndi Chitumbuka. Lidzakhala pano likakonzeka, ndipo mudzatha kuliwelenga popanda intaneti.",
    // T42: the nearest branch.
    "Find the nearest branch to me": "Pezani nthambi imene ili pafupi ndi ine",
    "Or choose another": "Kapena sankhani inzake",
    "We couldn't find where you are just now. Please try again, or choose your branch from the list.": "Sitinathe kupeza kumene muli pakali pano. Chonde yeselaninso, kapena sankhani nthambi yanu pa mndandanda.",
    "Your phone's location is turned off. Turn it on and try again, or choose your branch from the list.": "Malo a foni yanu azimitsidwa. Ayatseni ndipo yeselaninso, kapena sankhani nthambi yanu pa mndandanda.",
  },
};
