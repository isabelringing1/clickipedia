import { WISDOM_CARDS } from "./wisdomCards.js";

// What each Reconstruction's event on the Geneses tab says (see
// civilization.js for when one happens): its description, the No and Yes
// buttons (Yes needs the Reconstruction; a blank line, "\n\n", in the
// description starts a new paragraph), optionally its own title (else
// GENESIS_EVENT_TITLE) and, optionally, a Wikipedia image shown with the
// description like an article's thumbnail (its caption may link with
// [text](url)). Keyed by the
// Reconstruction's id (see wisdomCards.js); one without an entry shows
// placeholder text.

// The title of an event without its own.
export const GENESIS_EVENT_TITLE = "A Moment";

const EVENTS = {
  "wisdom-fire": {
    title: "A brisk night",
    desc: "When night falls, your family is cold. Your daughter coughs. The night sky above you is so wide and bright, as if no one has ever defied it.",
    no: "Go to sleep cold",
    yes: "Start a fire [Fire]",
    // From the Campfire article.
    image: {
      src: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/Campfire_Pinecone.png/250px-Campfire_Pinecone.png",
      srcSet:
        "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/Campfire_Pinecone.png/500px-Campfire_Pinecone.png 2x",
      width: 250,
      height: 333,
      caption: "A campfire made using twigs and pine cones.",
    },
  },
  "wisdom-counting": {
    title: "A Favor",
    desc: "Your neighbor returns your sheep, remarking of their good health. You survey your flock. Your gut tells you something is wrong, but you don’t want to make any false accusations.",
    no: "Bid him good bye",
    yes: "Tell him there’s 2 missing [Counting]",
    // From the Ishango bone article.
    image: {
      src: "https://upload.wikimedia.org/wikipedia/commons/d/d1/IshangoColumnC.png",
      width: 400,
      height: 90,
      caption: 'Second (or "right") column, from bottom to top.',
    },
  },
  "wisdom-oral-tradition": {
    title: "Progeny",
    desc: "There are so many things that your children don’t know.",
    no: "Let them fend for themselves",
    yes: "Tell them stories [Oral tradition]",
    // From the Storytelling article.
    image: {
      src: "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/John_Everett_Millais_%281829-1896%29_-_The_Boyhood_of_Raleigh_-_N01691_-_National_Gallery.jpg/250px-John_Everett_Millais_%281829-1896%29_-_The_Boyhood_of_Raleigh_-_N01691_-_National_Gallery.jpg",
      srcSet:
        "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/John_Everett_Millais_%281829-1896%29_-_The_Boyhood_of_Raleigh_-_N01691_-_National_Gallery.jpg/500px-John_Everett_Millais_%281829-1896%29_-_The_Boyhood_of_Raleigh_-_N01691_-_National_Gallery.jpg 2x",
      width: 250,
      height: 213,
      caption:
        "[The Boyhood of Raleigh](https://en.wikipedia.org/wiki/The_Boyhood_of_Raleigh) by Sir [John Everett Millais](https://en.wikipedia.org/wiki/John_Everett_Millais), oil on canvas, 1870.",
    },
  },
  "wisdom-agriculture": {
    title: "A bad winter",
    desc: "You’re tired of searching for food, chasing your next meal. The wild grains in the east are always bountiful; you wonder if there's a use for those dry seeds.",
    no: "Scrounge for food",
    yes: "Plant crops [Agriculture]",
    // From the History of agriculture article.
    image: {
      src: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Maler_der_Grabkammer_des_Sennudem_001.jpg/250px-Maler_der_Grabkammer_des_Sennudem_001.jpg",
      srcSet:
        "https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Maler_der_Grabkammer_des_Sennudem_001.jpg/500px-Maler_der_Grabkammer_des_Sennudem_001.jpg 2x",
      width: 250,
      height: 163,
      caption: "Ploughing with a yoke of horned cattle in Ancient Egypt. Painting from the burial chamber of Sennedjem, c. 1200 BC.",
    },
  },
  "wisdom-bow-and-arrow": {
    title: "On the hunt",
    desc: "The creatures in the forest are too quick for your spears, too strong for your darts. Something in the middle would be best.",
    no: "Let your prey escape",
    yes: "Learn archery [Bow and Arrow]",
    // From the Bow and arrow article.
    image: {
      src: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Scythians_shooting_with_bows_Kertch_antique_Panticapeum_Ukrainia_4th_century_BCE.jpg/250px-Scythians_shooting_with_bows_Kertch_antique_Panticapeum_Ukrainia_4th_century_BCE.jpg",
      srcSet:
        "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Scythians_shooting_with_bows_Kertch_antique_Panticapeum_Ukrainia_4th_century_BCE.jpg/500px-Scythians_shooting_with_bows_Kertch_antique_Panticapeum_Ukrainia_4th_century_BCE.jpg 2x",
      width: 250,
      height: 189,
      caption: "Scythians shooting with bows, Panticapeum (modern Kertch), 4th century BCE.",
    },
  },
  "wisdom-the-wheel": {
    title: "A moment of pain",
    desc: "Your family needs a house, but lugging materials day in and day out strainsc your back.\n\nAt least you can push the logs, make them roll. If only other things could move like that.",
    no: "Keep carrying",
    yes: "Put them on wheels [The Wheel]",
    // From the Wheel article.
    image: {
      src: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/85/Ljubljana_Marshes_Wheel_with_axle_%28oldest_wooden_wheel_yet_discovered%29.jpg/250px-Ljubljana_Marshes_Wheel_with_axle_%28oldest_wooden_wheel_yet_discovered%29.jpg",
      srcSet:
        "https://upload.wikimedia.org/wikipedia/commons/thumb/8/85/Ljubljana_Marshes_Wheel_with_axle_%28oldest_wooden_wheel_yet_discovered%29.jpg/500px-Ljubljana_Marshes_Wheel_with_axle_%28oldest_wooden_wheel_yet_discovered%29.jpg 2x",
      width: 250,
      height: 191,
      caption: "The Ljubljana Marshes Wheel with axle, the oldest wooden wheel yet discovered (c. 3130 BCE).",
    },
  },
  "wisdom-writing": {
    title: "Record-keeping",
    desc: "There are things the poets forget: the names of minor gods, the trade routes, the punishments for theft.",
    no: "Keep forgetting",
    yes: "Write them down [Writing]",
    // From the Writing article.
    image: {
      src: "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Cuneiform_tablet_of_merchant%27s_goods%2C_Ur_III_Period%2C_c._2100-2000_BC_-_Harvard_Semitic_Museum_-_Cambridge%2C_MA_-_DSC06143.jpg/250px-Cuneiform_tablet_of_merchant%27s_goods%2C_Ur_III_Period%2C_c._2100-2000_BC_-_Harvard_Semitic_Museum_-_Cambridge%2C_MA_-_DSC06143.jpg",
      srcSet:
        "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Cuneiform_tablet_of_merchant%27s_goods%2C_Ur_III_Period%2C_c._2100-2000_BC_-_Harvard_Semitic_Museum_-_Cambridge%2C_MA_-_DSC06143.jpg/500px-Cuneiform_tablet_of_merchant%27s_goods%2C_Ur_III_Period%2C_c._2100-2000_BC_-_Harvard_Semitic_Museum_-_Cambridge%2C_MA_-_DSC06143.jpg 2x",
      width: 250,
      height: 348,
      caption: "A cuneiform tablet.",
    },
  },
  "wisdom-money": {
    title: "At the market",
    desc: "A traveler offers you strange, glassy beads in exchange for barley. You roll them in your hand, skeptical.",
    no: "Decline",
    yes: "Accept [Money]",
    // From the Shell money article.
    image: {
      src: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/06/Cypraea-moneta-001.jpg/250px-Cypraea-moneta-001.jpg",
      srcSet:
        "https://upload.wikimedia.org/wikipedia/commons/thumb/0/06/Cypraea-moneta-001.jpg/500px-Cypraea-moneta-001.jpg 2x",
      width: 250,
      height: 71,
      caption: "1742 drawing of shells of the money cowry, Monetaria moneta.",
    },
  },
  "wisdom-astronomy": {
    title: "A clear night",
    desc: "What are those lights in the sky? Surely they are glimpses of God, harboring secrets of our existence, if only we are smart enough to find them.",
    no: "Live in ignorance",
    yes: "Look closer [Astronomy]",
    // From the Astronomy article.
    image: {
      src: "https://upload.wikimedia.org/wikipedia/commons/thumb/f/ff/Ct-33-planisphere.jpg/250px-Ct-33-planisphere.jpg",
      srcSet:
        "https://upload.wikimedia.org/wikipedia/commons/thumb/f/ff/Ct-33-planisphere.jpg/500px-Ct-33-planisphere.jpg 2x",
      width: 250,
      height: 248,
      caption: "A Babylonian planisphere (7th century BCE), an early astronomical instrument.",
    },
  },
};

// The event of Reconstruction `card`: { title, desc, no, yes, image }.
export function genesisEvent(card) {
  const event = EVENTS[card.id];
  return {
    title: event?.title ?? GENESIS_EVENT_TITLE,
    desc: event?.desc ?? `[${card.title} Event Description]`,
    no: event?.no ?? "No",
    yes: event?.yes ?? `Yes [${card.title}]`,
    image: event?.image ?? null,
  };
}

// The Reconstructions with their own event text, in timeline order (for
// Debug's preview of them).
export const WRITTEN_EVENT_CARDS = WISDOM_CARDS.filter((card) => EVENTS[card.id]);

// What each catastrophe (see CATASTROPHES in civilization.js) says. One
// with `byEra` reads differently by era: each entry covers the eras (ids,
// see ERAS) in its `eras`, with its own desc, optional `labels` for its
// buttons (by option id) and optional image, as a Reconstruction's.
const CATASTROPHE_TEXT = {
  war: {
    title: "War",
    desc: "Riders appear on the ridge at dawn, their spears catching the light. Their chieftain demands your fields, your herds, and your daughters.",
    byEra: [
      {
        eras: ["prehistory", "stone", "bronze"],
        desc: "The city-state to the south wants control of the trade routes. Decades of rivalry have left your people thirsty for blood. This peace won’t last.",
        labels: { diplomacy: "Reach an agreement", population: "Go to war" },
        // From the Sumer article.
        image: {
          src: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8b/Standard_of_Ur_chariots.jpg/500px-Standard_of_Ur_chariots.jpg",
          width: 400,
          height: 73,
          caption: "Early chariots on the [Standard of Ur](https://en.wikipedia.org/wiki/Standard_of_Ur), c. 2600 BC",
        },
      },
      {
        eras: ["classical", "medieval", "renaissance"],
        desc: "Rumors say the raiders on horseback pillage at night, leaving only devastation. Your home is only a matter of time.",
        labels: { diplomacy: "Beg for mercy", population: "Fight back" },
        // From the Looting article.
        image: {
          src: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Sebastiaan_Vrancx_%281573-1647%29_-_De_plundering_van_Wommelgem_%281625-1630%29_-_D%C3%BCsseldorf_Museum_Kunstpalast_15-08-2012_15-08-12.JPG/250px-Sebastiaan_Vrancx_%281573-1647%29_-_De_plundering_van_Wommelgem_%281625-1630%29_-_D%C3%BCsseldorf_Museum_Kunstpalast_15-08-2012_15-08-12.JPG",
          srcSet:
            "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Sebastiaan_Vrancx_%281573-1647%29_-_De_plundering_van_Wommelgem_%281625-1630%29_-_D%C3%BCsseldorf_Museum_Kunstpalast_15-08-2012_15-08-12.JPG/500px-Sebastiaan_Vrancx_%281573-1647%29_-_De_plundering_van_Wommelgem_%281625-1630%29_-_D%C3%BCsseldorf_Museum_Kunstpalast_15-08-2012_15-08-12.JPG 2x",
          width: 250,
          height: 161,
          caption:
            "The aftermath of the plundering of the village of [Wommelgem](https://en.wikipedia.org/wiki/Wommelgem) in 1589. [Eighty Years' War](https://en.wikipedia.org/wiki/Eighty_Years%27_War), painting by [Sebastiaen Vrancx](https://en.wikipedia.org/wiki/Sebastiaen_Vrancx)",
        },
      },
      {
        eras: ["industrial", "modern"],
        desc: "The dictator breathes death. Countries send prayers and little else, but you know the whole world will be punished if this fury is left untended.",
        labels: { diplomacy: "Send Negotiators", population: "Send Troops" },
        // From the Dictatorship article.
        image: {
          src: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/Marines-march-on-Government-Building-Seoul_1962-05-17.jpg/250px-Marines-march-on-Government-Building-Seoul_1962-05-17.jpg",
          srcSet:
            "https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/Marines-march-on-Government-Building-Seoul_1962-05-17.jpg/500px-Marines-march-on-Government-Building-Seoul_1962-05-17.jpg 2x",
          width: 250,
          height: 191,
          caption:
            "Soldiers occupy [Seoul](https://en.wikipedia.org/wiki/Seoul), South Korea, as part of the [May 16 coup](https://en.wikipedia.org/wiki/May_16_coup) that placed General [Park Chung Hee](https://en.wikipedia.org/wiki/Park_Chung_Hee) in power.",
        },
      },
      {
        eras: ["transhumanist", "interstellar"],
        desc: "The Mars Colony demands independence, citing unfair taxation on clean water. Earth may not be able to afford the loss.",
        labels: { diplomacy: "Come to an agreement", population: "Start a war" },
        // From the Colonization of Mars article.
        image: {
          src: "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Possible_exploration_of_the_surface_of_Mars.jpg/250px-Possible_exploration_of_the_surface_of_Mars.jpg",
          srcSet:
            "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Possible_exploration_of_the_surface_of_Mars.jpg/500px-Possible_exploration_of_the_surface_of_Mars.jpg 2x",
          width: 250,
          height: 324,
          caption:
            "Various technologies and devices for Mars are shown in this conceptual illustration of a Mars base.",
        },
      },
    ],
  },
  plague: {
    title: "Plague",
    desc: "A fever moves from house to house. The sick break out in dark sores, and the healthy begin to flee the city.",
    byEra: [
      {
        eras: ["prehistory", "stone", "bronze", "classical", "medieval", "renaissance"],
        desc: "A fever moves from house to house. The sick grow swollen lumps in the morning and stop breathing by night.\n\nPeople smear blood above their doors and pray, but it doesn’t feel like anyone is listening.",
        // From the Plagues of Egypt article.
        image: {
          src: "https://upload.wikimedia.org/wikipedia/commons/thumb/d/da/Spanish_15th_Century%2C_Massacre_of_the_Firstborn_and_Egyptian_Darkness%2C_c._1490%2C_NGA_3930.jpg/250px-Spanish_15th_Century%2C_Massacre_of_the_Firstborn_and_Egyptian_Darkness%2C_c._1490%2C_NGA_3930.jpg",
          srcSet:
            "https://upload.wikimedia.org/wikipedia/commons/thumb/d/da/Spanish_15th_Century%2C_Massacre_of_the_Firstborn_and_Egyptian_Darkness%2C_c._1490%2C_NGA_3930.jpg/500px-Spanish_15th_Century%2C_Massacre_of_the_Firstborn_and_Egyptian_Darkness%2C_c._1490%2C_NGA_3930.jpg 2x",
          width: 250,
          height: 178,
          caption:
            "Spanish 15th century, Massacre of the Firstborn and Egyptian Darkness, c. 1490, hand-colored woodcut",
        },
      },
      {
        eras: ["industrial", "modern"],
        desc: "A new type of virus originates from the jungle, ten times more contagious than the flu. People learn to look for those with frothing mouths and intense hallucinations. A pandemic is declared within weeks.",
        // From the COVID-19 pandemic article.
        image: {
          src: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/72/13981214000744637189356214810969_%D9%86%D8%B4%D8%B3%D8%AA_%D9%85%D8%AF%DB%8C%D8%B1%D8%A7%D9%86_%D8%B4%D9%87%D8%B1%DB%8C_%D8%A8%D8%A7_%D9%86%D9%85%D8%A7%DB%8C%D9%86%D8%AF%DA%AF%D8%A7%D9%86_%D8%B3%D8%A7%D8%B2%D9%85%D8%A7%D9%86_%D8%A8%D9%87%D8%AF%D8%A7%D8%B4%D8%AA_%D8%AC%D9%87%D8%A7%D9%86%DB%8C.jpg/250px-13981214000744637189356214810969_%D9%86%D8%B4%D8%B3%D8%AA_%D9%85%D8%AF%DB%8C%D8%B1%D8%A7%D9%86_%D8%B4%D9%87%D8%B1%DB%8C_%D8%A8%D8%A7_%D9%86%D9%85%D8%A7%DB%8C%D9%86%D8%AF%DA%AF%D8%A7%D9%86_%D8%B3%D8%A7%D8%B2%D9%85%D8%A7%D9%86_%D8%A8%D9%87%D8%AF%D8%A7%D8%B4%D8%AA_%D8%AC%D9%87%D8%A7%D9%86%DB%8C.jpg",
          srcSet:
            "https://upload.wikimedia.org/wikipedia/commons/thumb/7/72/13981214000744637189356214810969_%D9%86%D8%B4%D8%B3%D8%AA_%D9%85%D8%AF%DB%8C%D8%B1%D8%A7%D9%86_%D8%B4%D9%87%D8%B1%DB%8C_%D8%A8%D8%A7_%D9%86%D9%85%D8%A7%DB%8C%D9%86%D8%AF%DA%AF%D8%A7%D9%86_%D8%B3%D8%A7%D8%B2%D9%85%D8%A7%D9%86_%D8%A8%D9%87%D8%AF%D8%A7%D8%B4%D8%AA_%D8%AC%D9%87%D8%A7%D9%86%DB%8C.jpg/500px-13981214000744637189356214810969_%D9%86%D8%B4%D8%B3%D8%AA_%D9%85%D8%AF%DB%8C%D8%B1%D8%A7%D9%86_%D8%B4%D9%87%D8%B1%DB%8C_%D8%A8%D8%A7_%D9%86%D9%85%D8%A7%DB%8C%D9%86%D8%AF%DA%AF%D8%A7%D9%86_%D8%B3%D8%A7%D8%B2%D9%85%D8%A7%D9%86_%D8%A8%D9%87%D8%AF%D8%A7%D8%B4%D8%AA_%D8%AC%D9%87%D8%A7%D9%86%DB%8C.jpg 2x",
          width: 250,
          height: 152,
          caption:
            "[World Health Organization](https://en.wikipedia.org/wiki/World_Health_Organization) representatives holding joint meeting with [Tehran](https://en.wikipedia.org/wiki/Tehran) city administrators in March 2020",
        },
      },
      {
        eras: ["transhumanist", "interstellar"],
        desc: "A synthetic virus with anarchist origins creates a pandemic on interplanetary levels. The nanotechnology outsmarts antibiotics and vaccines, survives airlock and temperatures close to absolute zero.",
        // From the Synthetic virology article.
        image: {
          src: "https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/PhiX174.jpg/250px-PhiX174.jpg",
          srcSet:
            "https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/PhiX174.jpg/500px-PhiX174.jpg 2x",
          width: 250,
          height: 230,
          caption:
            "The capsid structure of the bacteriophage ΦX174, the first DNA virus synthesized de novo.",
        },
      },
    ],
  },
  famine: {
    title: "Famine",
    desc: "The rains never came. The granaries are empty, and the children have stopped asking for food.",
  },
  // Placeholder text, to be written.
  disaster: {
    title: "Natural Disaster",
    desc: "The ground shakes and the rivers rise. Homes are lost overnight, and the land your people knew is no longer safe.",
  },
};

// A catastrophe's { title, desc, labels, image } in the era `eraId` (see
// ERAS): labels by option id, each one missing keeping the option's own.
export function catastropheEvent(id, eraId) {
  const text = CATASTROPHE_TEXT[id];
  if (!text) return { title: id, desc: "", labels: {}, image: null };
  const variant = text.byEra?.find((entry) => entry.eras.includes(eraId));
  return {
    title: text.title,
    desc: variant?.desc ?? text.desc,
    labels: variant?.labels ?? {},
    image: variant?.image ?? null,
  };
}

// Each era's version of the catastrophes worded by era (see byEra), for
// Debug's preview of them: [{ id, eraId, title, desc, labels, image }],
// eraId the first era the version covers.
export const ERA_CATASTROPHE_PREVIEWS = Object.entries(CATASTROPHE_TEXT).flatMap(
  ([id, text]) =>
    (text.byEra ?? []).map((entry) => ({
      id,
      eraId: entry.eras[0],
      ...catastropheEvent(id, entry.eras[0]),
    })),
);

// The image of a new era's Gifts, by era id (see ERAS). An era missing
// here shows none.
const ERA_GIFT_IMAGES = {
  // From the Stone Age article.
  stone: {
    src: "https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Kiuruveden_reik%C3%A4kirves_-_Stone_axe_of_Kiuruvesi.jpg/250px-Kiuruveden_reik%C3%A4kirves_-_Stone_axe_of_Kiuruvesi.jpg",
    srcSet:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Kiuruveden_reik%C3%A4kirves_-_Stone_axe_of_Kiuruvesi.jpg/500px-Kiuruveden_reik%C3%A4kirves_-_Stone_axe_of_Kiuruvesi.jpg 2x",
    width: 250,
    height: 368,
    // Shown narrower than other side images, so the box stays short.
    sideWidth: 140,
    caption:
      "Stone Age [hand axe](https://en.wikipedia.org/wiki/Hand_axe) engraved with human face found from [Kiuruvesi](https://en.wikipedia.org/wiki/Kiuruvesi), [Finland](https://en.wikipedia.org/wiki/Finland)",
  },
};

// The Gifts' box: { title, desc, image }, on the civilization `civName`
// reaching `era` (one of ERAS).
export function giftEvent(era, civName) {
  return {
    title: era.name,
    desc: `${civName} has entered the ${era.name}.\n\nChoose a gift:`,
    image: ERA_GIFT_IMAGES[era.id] ?? null,
  };
}
