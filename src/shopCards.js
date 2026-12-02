const AUTO_STARTING_COST = 25;
const AUTO_COST_MULTIPLIER = 1.25;

export function romanNumeral(number) {
  const numerals = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let remaining = number;
  let result = "";
  for (const [value, numeral] of numerals) {
    while (remaining >= value) {
      result += numeral;
      remaining -= value;
    }
  }
  return result;
}

export function autoCard(number) {
  return {
    id: `auto-opener-${number}`,
    title: `Auto ${romanNumeral(number)}`,
    category: "auto",
    desc: "Opens 1 article every 5 seconds.",
    cost: Math.round(
      AUTO_STARTING_COST * AUTO_COST_MULTIPLIER ** (number - 1),
    ),
    ...(number === 1
      ? { trigger: 10 }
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
  const autoNumber = romanNumeral(Number(card.id.split("-").at(-1)));
  const category = roomId === "general" ? "" : `${roomLabel} `;
  return {
    ...card,
    title: `${category}Auto ${autoNumber}`,
    desc: `Opens 1 new ${category}article every 5 seconds.`,
  };
}
