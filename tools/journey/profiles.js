// The journey model's players: every choice a player makes that the game does
// not decide, named here so it can be argued with. Times are in seconds of
// the game being open unless they say minutes or hours.
//
// Clickipedia only runs while its tab is open (automation and Reasoning stop
// when it is hidden or closed), so a player's time is split three ways:
//   active  at the screen: clicks links, presses Think, does quests, buys things
//   away    the tab is open but nobody is looking (AFK): Autos and Auto Thinkers run,
//           nothing is bought and announced quests wait
//   closed  between sessions: nothing happens at all
// "Played time" is active + away: the time the game is open.

export const PROFILES = [
  {
    id: "hardcore",
    name: "Hardcore",
    color: "#f47230",
    about:
      "Long sessions with short AFK breaks. Checks the shop every few seconds, plans two Wisdom cards ahead, rebalances Autos into the rooms whose currency it needs, picks room categories by need and does almost every quest.",
    sessionMinutes: [75, 120],
    activeMinutes: [20, 40],
    awayMinutes: [1, 3],
    breakHours: [1, 4],
    checkSeconds: [4, 8],
    // New articles a second it opens by hand while active (reading,
    // following links), and the share of active time it spends doing so.
    clickRate: 0.6,
    clickShare: 0.6,
    introQuestSeconds: 45,
    questTry: 0.95,
    questSeconds: 75,
    // How it buys: "plan" weighs each purchase by how much sooner it brings
    // the next Wisdom cards; "first" buys the first thing it can afford.
    style: "plan",
    lookahead: 2,
    // Wisdom cards ahead it weighs an Auto Thinker against (it pays back
    // slowly, so a short lookahead would never buy one).
    thinkerLookahead: 8,
    // Noise on its estimates (0: perfect within its lookahead).
    misjudge: 0.08,
    // Chance a check-in it also buys something on impulse.
    impulse: 0,
    // Chance a check-in it moves Autos to the rooms it needs most.
    rebalance: 1,
    // Chance it picks a new room's category by need (else the first offered).
    pickByNeed: 0.95,
    // Chance it takes an offered category whose currency the next card asks
    // for and no room earns yet.
    pickMissing: 1,
    // It buys an Auto whenever it costs less than this many seconds of its
    // Knowledge income, to keep its economy growing.
    autoPayback: 150,
  },
  {
    id: "regular",
    name: "Regular",
    color: "#257de0",
    about:
      "Medium sessions with regular breaks. Checks in every half minute, plans for the next Wisdom card with rougher estimates, sometimes buys on impulse, rebalances Autos now and then and does most quests.",
    sessionMinutes: [30, 60],
    activeMinutes: [8, 18],
    awayMinutes: [3, 10],
    breakHours: [3, 10],
    checkSeconds: [15, 35],
    clickRate: 0.45,
    clickShare: 0.4,
    introQuestSeconds: 90,
    questTry: 0.7,
    questSeconds: 120,
    style: "plan",
    lookahead: 1,
    thinkerLookahead: 5,
    misjudge: 0.35,
    impulse: 0.15,
    rebalance: 0.25,
    pickByNeed: 0.7,
    pickMissing: 0.95,
    autoPayback: 90,
  },
  {
    id: "casual",
    name: "Casual",
    color: "#00b894",
    about:
      "Short sessions with long AFK stretches. Checks in every minute or so and buys the first thing it can afford, takes the first category offered, never moves its Autos and does fewer quests, slowly.",
    sessionMinutes: [15, 30],
    activeMinutes: [4, 10],
    awayMinutes: [5, 15],
    breakHours: [8, 24],
    checkSeconds: [35, 75],
    clickRate: 0.35,
    clickShare: 0.3,
    introQuestSeconds: 150,
    questTry: 0.4,
    questSeconds: 180,
    style: "first",
    // Chance a check-in it buys anything at all.
    engage: 0.6,
    lookahead: 0,
    misjudge: 0,
    impulse: 0,
    rebalance: 0,
    // Now and then it does read what the next card asks for.
    pickByNeed: 0.3,
    pickMissing: 0.75,
    autoPayback: 0,
  },
];

export const PROFILE_BY_ID = Object.fromEntries(PROFILES.map((p) => [p.id, p]));
