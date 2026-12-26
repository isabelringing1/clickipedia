import { CURRENCIES } from "./game/currencies.js";
import { useContext } from "react";
import { BalancesContext } from "./balancesContext.js";
import { formatNumber } from "./format.js";

// One part of a price, such as "12 STEM", in bold once the player holds
// `amount` of `resource` (an id in BalancesContext), so a price shows at a
// glance which of its parts are already covered. Never bold when `bold` is
// false.
export function CostPart({ resource, amount, bold = true, children }) {
  const balances = useContext(BalancesContext);
  const covered =
    bold && balances !== null && Math.floor(balances[resource] ?? 0) >= amount;
  return (
    <span className={covered ? "cost-covered" : undefined}>{children}</span>
  );
}

// `reasoning`, when given, is added to the end of a currency cost. `bold`
// false leaves every part unbolded, covered or not.
export function CardCost({ cost, underline = false, reasoning = 0, bold = true }) {
  if (typeof cost === "number") {
    return (
      <>
        Cost:{" "}
        <CostPart resource="knowledge" amount={cost} bold={bold}>
          {formatNumber(cost)} Knowledge
        </CostPart>
      </>
    );
  }
  // "Cost: 5 H&S + 2 Culture", each currency name on its column's color, or
  // underlined in that color when `underline` is set.
  return (
    <>
      Cost:{" "}
      {CURRENCIES.filter(({ id }) => cost[id] > 0).map((currency, index) => (
        <span key={currency.id}>
          {index > 0 && " + "}
          <CostPart
            resource={currency.id}
            amount={cost[currency.id]}
            bold={bold}
          >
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
          </CostPart>
        </span>
      ))}
      {reasoning > 0 && (
        <span className="cost-reasoning">
          {CURRENCIES.some(({ id }) => cost[id] > 0) && " + "}
          <CostPart resource="reasoning" amount={reasoning} bold={bold}>
            {formatNumber(reasoning)} Reasoning
          </CostPart>
        </span>
      )}
    </>
  );
}

function ShopCard(props) {
  const { card, canBuy, attention = false, bold = true, onBuy } = props;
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
        <CardCost cost={card.cost} reasoning={card.reasoning} bold={bold} />
      </div>
    </div>
  );
}

export default ShopCard;
