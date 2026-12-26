// Articles in each category (ORES topic) of the snapshot the game ships,
// 20261001-topics-v2, from its reports/topic-audit.json. An article is in
// about 2.7 categories on average, so these add up to far more than the
// snapshot's 7,249,474 articles. The model uses them to tell when a
// category's rooms have opened everything they can.
export const SNAPSHOT_ARTICLES = 7_249_474;

export const TOPIC_SIZES = {
  africa: 197655, architecture: 252059, asia: 1042008, biography: 2429009,
  biology: 623115, books: 110069, "business-and-economics": 198897,
  "central-africa": 16922, "central-america": 58441, "central-asia": 21339,
  chemistry: 53927, "comics-and-anime": 50272, computing: 95648,
  "earth-and-environment": 122745, "east-asia": 241901, "eastern-africa": 46089,
  "eastern-europe": 328625, education: 184494, engineering: 127354,
  entertainment: 148823, europe: 1570391, fashion: 27964, films: 314303,
  "food-and-drink": 66361, geographical: 411312, history: 226776,
  "internet-culture": 66148, "libraries-and-information": 44592,
  linguistics: 230731, literature: 263992, mathematics: 49883, media: 1227391,
  "medicine-and-health": 144120, "military-and-warfare": 281708, music: 517851,
  "north-america": 1042680, "north-asia": 102488, "northern-africa": 49133,
  "northern-europe": 516001, oceania: 284061, "performing-arts": 99257,
  "philosophy-and-religion": 207907, physics: 38319,
  "politics-and-government": 507253, radio: 38177, society: 239929,
  software: 55191, "south-america": 133779, "south-asia": 312206,
  "southeast-asia": 130597, "southern-africa": 39268, "southern-europe": 266004,
  space: 52258, sports: 1220620, stem: 1169733, technology: 171607,
  television: 159282, transportation: 287141, "video-games": 46309,
  "visual-arts": 377781, "west-asia": 223982, "western-africa": 53735,
  "western-europe": 355503, women: 317461,
};
