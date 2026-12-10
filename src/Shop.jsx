import { nextAutoCard } from "./shopCards.js";
import { nextEffortCards } from "./game/effort.js";
import { formatNumber } from "./format.js";

// What can be bought in Knowledge, each offer shown beside the stat it
// raises: the next Auto under Autos, and the Effort upgrades under
// Effort. Returns { auto, effort: { gain, max } }, each offer
// { card, canBuy, attention, buy }, or null when not on offer.
export function shopOffers({
  knowledge,
  setKnowledge,
  setAutos,
  autos = 0,
  autoCapacity = Infinity,
  purchasedItems,
  setPurchasedItems,
  showEffortUpgrades = false,
}) {
  const buy = (card) => {
    // Updates are relative to the current value: automation changes
    // knowledge many times a second, so a value captured at render time may
    // already be out of date when the player clicks.
    if (card.category == "auto") {
      // Every Auto needs a place in a room.
      if (autos >= autoCapacity) return;
      setAutos((current) => current + 1);
    }
    // Effort upgrades need only be recorded: Effort's maximum and
    // rate follow from the upgrades bought.
    setKnowledge((current) => current - card.cost);
    setPurchasedItems((current) => ({ ...current, [card.id]: true }));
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
  const autoShown = nextAuto.trigger === undefined || nextAuto.trigger <= knowledge;
  const canBuyAuto = autos < autoCapacity && knowledge >= nextAuto.cost;

  let effort = null;
  if (showEffortUpgrades) {
    const [max, gain] = nextEffortCards(purchasedItems);
    effort = {
      max: offer(max, knowledge >= max.cost),
      gain: offer(gain, knowledge >= gain.cost),
    };
  }

  return {
    auto: autoShown
      ? // Until the first Auto is bought, an affordable Auto pulses.
        offer(nextAuto, canBuyAuto, !purchasedItems["auto-opener-1"] && canBuyAuto)
      : null,
    effort,
  };
}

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
          {formatNumber(card.cost)} Knowledge
        </span>
      </span>
      {children}
    </button>
  );
}
