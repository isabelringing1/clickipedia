// The first Autos have set prices; from the last of them on, each costs
// AUTO_COST_MULTIPLIER times the one before.
export const FIRST_AUTO_COSTS = [10, 17, 25];
const AUTO_COST_MULTIPLIER = 1.08;
// Articles opened before the first Auto Opener is offered.
const FIRST_AUTO_ARTICLES = 5;

function autoCost(number) {
  if (number <= FIRST_AUTO_COSTS.length) return FIRST_AUTO_COSTS[number - 1];
  const last = FIRST_AUTO_COSTS.length;
  return Math.round(
    FIRST_AUTO_COSTS[last - 1] * AUTO_COST_MULTIPLIER ** (number - last),
  );
}

export function autoCard(number) {
  return {
    id: `auto-opener-${number}`,
    title: "Auto Opener",
    category: "auto",
    desc: "Opens 1 article every 5 seconds.",
    cost: autoCost(number),
    ...(number === 1
      ? { articleTrigger: FIRST_AUTO_ARTICLES }
      : { prev: `auto-opener-${number - 1}` }),
  };
}

export function nextAutoCard(purchasedItems = {}) {
  let number = 1;
  while (purchasedItems[`auto-opener-${number}`]) {
    number += 1;
  }
  return autoCard(number);
}

export function cardForRoom(card, roomId, roomLabel) {
  if (card.category !== "auto") {
    return card;
  }
  const category = roomId === "general" ? "" : `${roomLabel} `;
  return {
    ...card,
    title: `${category}Auto Opener`,
    desc: `Opens 1 new ${category}article every 5 seconds.`,
  };
}
