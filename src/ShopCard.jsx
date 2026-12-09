import { CURRENCIES } from "./game/currencies.js";
import { formatNumber } from "./format.js";

// `inspiration`, when given, is added to the end of a currency cost.
export function CardCost({ cost, underline = false, inspiration = 0 }) {
  if (typeof cost === "number") {
    return <>Cost: {formatNumber(cost)} Knowledge</>;
  }
  // "Cost: 5 H&S + 2 Culture", each currency name on its column's color, or
  // underlined in that color when `underline` is set.
  return (
    <>
      Cost:{" "}
      {CURRENCIES.filter(({ id }) => cost[id] > 0).map((currency, index) => (
        <span key={currency.id}>
          {index > 0 && " + "}
          {formatNumber(cost[currency.id])}{" "}
          {underline ? (
            <span
              className="currency-underline"
              style={{ "--currency-color": currency.color }}
            >
              {currency.name}
            </span>
          ) : (
            <span
              className="shop-card-currency"
              // The same color as the currency's column in the room tree.
              style={{ background: currency.color }}
            >
              {currency.name}
            </span>
          )}
        </span>
      ))}
      {inspiration > 0 && (
        <span className="cost-inspiration">
          {" + "}
          {formatNumber(inspiration)}{" "}
          {underline ? (
            "Inspiration"
          ) : (
            <span className="shop-card-currency inspiration-currency">
              Inspiration
            </span>
          )}
        </span>
      )}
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
