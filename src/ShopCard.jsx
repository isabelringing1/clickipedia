import CurrencyIcon from "./CurrencyIcon";
import { CURRENCIES } from "./game/currencies.js";

function CardCost({ cost }) {
  if (typeof cost === "number") {
    return <>Cost: {cost} Knowledge</>;
  }
  return (
    <>
      Cost:
      {CURRENCIES.filter(({ id }) => cost[id] > 0).map((currency) => (
        <span
          className="shop-card-currency"
          key={currency.id}
          aria-label={`${cost[currency.id]} ${
            cost[currency.id] === 1 ? currency.singular : currency.plural
          }`}
        >
          <CurrencyIcon currency={currency.id} className="shop-currency-icon" />
          {cost[currency.id].toLocaleString()}
        </span>
      ))}
    </>
  );
}

function ShopCard(props) {
  const { card, canBuy, attention = false, onBuy } = props;
  var cn = "shop-card";
  if (!canBuy) {
    cn += " disabled";
  }
  if (attention) {
    cn += " shop-card-attention";
  }
  return (
    <div
      className={cn}
      onClick={() => {
        if (canBuy) onBuy(card);
      }}
    >
      <div className="shop-card-title shop-text">{card.title}</div>
      {card.desc && (
        <div className="shop-card-desc shop-text">{card.desc}</div>
      )}
      <div className="shop-card-cost shop-text">
        <CardCost cost={card.cost} />
      </div>
    </div>
  );
}

export default ShopCard;
