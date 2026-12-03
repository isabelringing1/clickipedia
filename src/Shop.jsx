import ShopCard from "./ShopCard";
import shopJson from "./Shop.json";
import { nextAutoCard } from "./shopCards.js";
import { canAffordCurrencies, nextWisdomCards } from "./wisdomCards.js";

function Shop(props) {
  const {
    knowledge,
    setKnowledge,
    setAutos,
    purchasedItems,
    setPurchasedItems,
    exitAvailable = false,
    onBuyExit,
    currencies,
    showWisdomCards = false,
    onBuyWisdomCard,
  } = props;
  const cards = shopJson["items"];

  const onBuy = (card) => {
    // Updates are relative to the current value: automation changes
    // knowledge many times a second, so a value captured at render time may
    // already be out of date when the player clicks.
    if (card.category == "auto") {
      setAutos((current) => current + 1);
    } else if (card.category == "exit") {
      onBuyExit?.();
    } else if (card.category == "wisdom") {
      // Spends the live currency balances, which may have moved on since
      // this render; nothing is bought if they no longer cover the cost.
      if (!onBuyWisdomCard?.(card)) return;
    } else {
      console.error("Did not recognize card category " + card.category);
      return;
    }
    if (typeof card.cost === "number") {
      setKnowledge((current) => current - card.cost);
    }
    setPurchasedItems((current) => {
      var newShopDict = { ...current };
      newShopDict[card.id] = true;
      if (card.next) {
        var nextCardId = cards[card.next];
        newShopDict[nextCardId] = { complete: false, quest: cards[nextCardId] };
      }
      return newShopDict;
    });
  };

  const shouldShowCard = (card) => {
    // The Exit stays hidden until the third Auto has been bought.
    if (
      card.category == "exit" &&
      (!exitAvailable || !purchasedItems["auto-opener-3"])
    ) {
      return false;
    }
    if (card.trigger > knowledge) {
      console.log("card " + card.id + " has trigger of " + card.trigger);
      return false;
    }
    return (
      !purchasedItems[card.id] && (!card.prev || purchasedItems[card.prev])
    );
  };

  const catalogCards = cards.filter(shouldShowCard);
  const nextAuto = nextAutoCard(purchasedItems);
  const visibleCards = [
    ...catalogCards,
    ...(nextAuto &&
    (nextAuto.trigger === undefined || nextAuto.trigger <= knowledge)
      ? [nextAuto]
      : []),
    ...(showWisdomCards ? nextWisdomCards(purchasedItems) : []),
  ];
  const canAfford = (card) =>
    typeof card.cost === "number"
      ? knowledge >= card.cost
      : canAffordCurrencies(card.cost, currencies);
  if (visibleCards.length == 0) {
    return null;
  }

  return (
    <section className="menu-panel shop-panel">
      <h2>Shop</h2>
      <div className="shop">
        {visibleCards.map((card, i) => {
          return (
            <ShopCard
              key={card.id ?? "shop-card-" + i}
              card={card}
              canBuy={canAfford(card)}
              attention={
                // Until the first Auto is bought, an affordable Auto pulses.
                card.category == "auto" &&
                !purchasedItems["auto-opener-1"] &&
                canAfford(card)
              }
              onBuy={onBuy}
            />
          );
        })}
      </div>
    </section>
  );
}

export default Shop;
