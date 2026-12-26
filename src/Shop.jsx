import { nextAutoCard } from "./shopCards.js";
import { nextReasoningCards } from "./game/reasoning.js";
import { formatNumber } from "./format.js";
import { CostPart } from "./ShopCard.jsx";

// The shop offers, each shown beside the stat it raises: the next Auto
// Opener under Autos, and the Reasoning upgrades under Reasoning, all
// bought in Knowledge. Returns
// { auto, reasoning: { thinker, expand } }, each offer
// { card, canBuy, attention, buy }, or null when not on offer. The next
// Auto Thinker and the next Expand are on offer once `revealedReasoning`
// says so ({ thinker, expand }; see App.jsx).
export function shopOffers({
  // Articles opened: the first Auto is offered once there are enough.
  articles = 0,
  knowledge,
  setKnowledge,
  setAutos,
  autos = 0,
  autoCapacity = Infinity,
  // True while the player is in a room that holds all the Autos it can:
  // no Auto can be bought there.
  roomFull = false,
  purchasedItems,
  setPurchasedItems,
  showReasoningUpgrades = false,
  revealedReasoning = { thinker: true, expand: true },
  // Called with a Reasoning upgrade's card once it is bought.
  onReasoningUpgrade = () => {},
}) {
  const buy = (card) => {
    // Updates are relative to the current value: automation changes
    // knowledge many times a second, so a value captured at render time may
    // already be out of date when the player clicks.
    if (card.category == "auto") {
      // Every Auto needs a place in a room.
      if (autos >= autoCapacity || roomFull) return;
      setAutos((current) => current + 1);
    }
    // Reasoning upgrades need only be recorded once paid for: Reasoning's
    // maximum and rate follow from the upgrades bought.
    setKnowledge((current) => current - card.cost);
    setPurchasedItems((current) => ({ ...current, [card.id]: true }));
    if (card.category === "reasoning") onReasoningUpgrade(card);
  };

  const offer = (card, canBuy, attention = false) => ({
    card,
    canBuy,
    attention,
    buy: () => {
      if (canBuy) buy(card);
    },
  });

  const nextAuto = nextAutoCard(purchasedItems);
  const autoShown =
    nextAuto.articleTrigger === undefined || nextAuto.articleTrigger <= articles;
  const canBuyAuto =
    autos < autoCapacity && !roomFull && knowledge >= nextAuto.cost;

  let reasoningOffers = null;
  if (showReasoningUpgrades) {
    const { thinker, expand } = nextReasoningCards(purchasedItems);
    reasoningOffers = {
      thinker: revealedReasoning.thinker
        ? offer(thinker, knowledge >= thinker.cost)
        : null,
      expand: revealedReasoning.expand
        ? offer(expand, knowledge >= expand.cost)
        : null,
    };
  }

  return {
    auto: autoShown
      ? // Until the first Auto is bought, an affordable Auto pulses.
        offer(nextAuto, canBuyAuto, !purchasedItems["auto-opener-1"] && canBuyAuto)
      : null,
    reasoning: reasoningOffers,
  };
}

const RESOURCE_NAMES = {
  knowledge: "Knowledge",
  reasoning: "Reasoning",
  wisdom: "Wisdom",
};

// A stat-row-wide buy button: `label` with the price under it on the left,
// `children` (such as a count) on the right. The tooltip is `tooltip`, or
// else the offer's description.
export function ShopButton({ offer, label, tooltip, children }) {
  const { card, canBuy, attention, buy } = offer;
  return (
    <button
      type="button"
      className={
        "progress-stat-row stat-row-button hover-tooltip" +
        (attention ? " shop-button-attention" : "")
      }
      data-tooltip={tooltip ?? card.desc}
      disabled={!canBuy}
      onClick={buy}
    >
      <span className="stat-row-button-name">
        {label}
        <span className="shop-button-cost">
          <CostPart resource={card.resource ?? "knowledge"} amount={card.cost}>
            {formatNumber(card.cost)}{" "}
            {RESOURCE_NAMES[card.resource] ?? "Knowledge"}
          </CostPart>
        </span>
      </span>
      {children}
    </button>
  );
}
