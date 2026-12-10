import { articlesPerSecond } from "./game/automation.js";
import { CURRENCIES } from "./game/currencies.js";
import { formatNumber } from "./format.js";
import { ShopButton } from "./Shop";

function formatResourceRate(rate, digits = 2) {
  const normalized = Math.abs(rate) < 0.5 / 10 ** digits ? 0 : rate;
  const formatted = formatNumber(normalized, digits);
  return `${normalized >= 0 ? "+" : ""}${formatted}/s`;
}

function Progress(props) {
  const {
    articles,
    knowledge,
    wisdom,
    autos = 0,
    showWisdom,
    knowledgeLabel = "Knowledge",
    knowledgeOffset = 1,
    rateMultiplier = 1,
  } = props;
  const displayedKnowledge = Math.max(0, knowledge - knowledgeOffset);
  // Every opened article also grants one Knowledge, so both grow at the
  // Autos' opening rate (an upper bound: re-opened articles grant nothing).
  const articleRate = articlesPerSecond(autos, rateMultiplier);
  const knowledgeRate = articleRate;

  return (
    <div className="progress-container">
      <div className="progress-stat-row">
        <span>Articles</span>
        <strong
          className="hover-tooltip resource-rate-tooltip number-rate-tooltip"
          data-tooltip={formatResourceRate(articleRate)}
          tabIndex="0"
        >
          {formatNumber(articles)}
        </strong>
      </div>
      <div className="progress-stat-row">
        <span>{knowledgeLabel}</span>
        <strong
          className="hover-tooltip resource-rate-tooltip number-rate-tooltip"
          data-tooltip={formatResourceRate(knowledgeRate)}
          tabIndex="0"
        >
          {formatNumber(displayedKnowledge)}
        </strong>
      </div>
      {showWisdom && (
        <div className="progress-stat-row">
          <span>Wisdom</span>
          <strong>
            {formatNumber(wisdom, 2)}
          </strong>
        </div>
      )}
    </div>
  );
}

// Category currencies, each shown once the player has earned their first,
// preceded by the current room's Autos/per-room limit (or just a count when
// `roomAutoLimit` is null), in a section of its own, when `showAutoCount` is
// set, and followed by Effort, once unlocked, in a section of its own.
// Shown to the hundredth, rounded down so a balance never looks
// affordable before it is.
function formatHundredths(value) {
  return formatNumber(Math.floor(value * 100 + 1e-9) / 100, 2);
}

export function CurrencyStats({
  currencies = {},
  currencyRates = {},
  earnedCurrencies = {},
  showAutoCount = false,
  roomAutos = 0,
  roomAutoLimit = 0,
  // { value, max, rate } once Effort is unlocked, else null.
  effort = null,
  // The next Auto on offer, shown as a button under Autos, or null.
  autoOffer = null,
  // { gain, max } Effort upgrades, shown as buttons under Effort.
  effortOffers = null,
  rateMultiplier = 1,
}) {
  const shown = CURRENCIES.filter(
    ({ id }) => earnedCurrencies[id] || (currencies[id] ?? 0) > 0,
  );
  const showAutos = showAutoCount || autoOffer;
  const autoCount = (
    <strong>
      {formatNumber(roomAutos)}
      {roomAutoLimit !== null && `/${formatNumber(roomAutoLimit)}`}
    </strong>
  );
  if (shown.length === 0 && !showAutos && !effort) {
    return null;
  }
  return (
    <>
      {/* Autos, in their own section above the currencies. */}
      {showAutos && (
        <div className="progress-container currency-stats">
          {autoOffer ? (
            // The whole row buys the next Auto, its price under the name.
            <ShopButton
              offer={autoOffer}
              label="Autos"
              // What one more Auto adds to the room's opening rate.
              tooltip={`+${(
                articlesPerSecond(roomAutos + 1, rateMultiplier) -
                articlesPerSecond(roomAutos, rateMultiplier)
              ).toFixed(1)} Pages/sec`}
            >
              {autoCount}
            </ShopButton>
          ) : (
            <div className="progress-stat-row">
              <span>Autos</span>
              {autoCount}
            </div>
          )}
        </div>
      )}
      {shown.length > 0 && (
        <div className="progress-container currency-stats">
          {shown.map((currency) => (
            <div className="progress-stat-row" key={currency.id}>
              <span
                className="currency-underline"
                // The same color as the currency's column in the room tree.
                style={{ "--currency-color": currency.color }}
              >
                {currency.name}
              </span>
              <strong
                className="hover-tooltip resource-rate-tooltip number-rate-tooltip"
                data-tooltip={formatResourceRate(currencyRates[currency.id] ?? 0, 3)}
                tabIndex="0"
              >
                {formatHundredths(currencies[currency.id] ?? 0)}
              </strong>
            </div>
          ))}
        </div>
      )}
      {/* Effort, in its own section under the currencies. */}
      {effort && (
        <div className="progress-container currency-stats">
          <div className="progress-stat-row">
            <span>Effort</span>
            {/* The balance, with the maximum under it. */}
            <span className="stat-row-value">
              <strong
                className="hover-tooltip resource-rate-tooltip number-rate-tooltip"
                data-tooltip={
                  effort.value >= effort.max
                    ? "Full"
                    : formatResourceRate(effort.rate, 0)
                }
                tabIndex="0"
              >
                {/* Rounded down, so a balance never looks affordable before
                    it is. */}
                {formatNumber(Math.floor(effort.value))}
              </strong>
              <span className="shop-button-cost">
                Max: {formatNumber(effort.max)}
              </span>
            </span>
          </div>
          {effortOffers && (
            <>
              <ShopButton offer={effortOffers.gain} label="+ Speed" />
              <ShopButton offer={effortOffers.max} label="+ Max" />
            </>
          )}
        </div>
      )}
    </>
  );
}

export function AutomationStatus({ autos, automationStatus, showZero = false }) {
  if (autos == 0 && !showZero) {
    return null;
  }
  const rate = formatNumber(articlesPerSecond(autos), 2);

  return (
    <div className="automation-status">
      <div className="progress-stat-row">
        <span
          className="hover-tooltip"
          data-tooltip={`${rate} pages/s`}
          tabIndex="0"
        >
          Autos
        </span>
        <strong>{formatNumber(autos)}</strong>
      </div>
      {automationStatus == "offline" && (
        <div className="progress-text red">
          Link graph unreachable. Retrying...
        </div>
      )}
    </div>
  );
}

export default Progress;
