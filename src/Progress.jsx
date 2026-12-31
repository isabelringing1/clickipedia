import { articlesPerSecond } from "./game/automation.js";
import { CURRENCIES } from "./game/currencies.js";
import { THINKER_RATE } from "./game/reasoning.js";
import { formatCurrency, formatNumber } from "./format.js";
import { ShopButton } from "./Shop";
import SmoothNumber from "./SmoothNumber.jsx";
import MouseTooltip from "./MouseTooltip.jsx";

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
    rateMultiplier = 1,
  } = props;
  // Autos open articles faster with each Vital Article; every new article
  // grants one Knowledge, so Knowledge grows with the opening rate (an upper
  // bound: articles already opened elsewhere grant nothing).
  const articleRate = articlesPerSecond(autos, rateMultiplier);
  const knowledgeRate = articleRate;

  return (
    <div className="progress-container">
      <MouseTooltip
        className="progress-stat-row"
        text={formatResourceRate(articleRate)}
      >
        <span>Articles</span>
        <strong tabIndex="0">
          <SmoothNumber value={articles} />
        </strong>
      </MouseTooltip>
      <MouseTooltip
        className="progress-stat-row"
        text={formatResourceRate(knowledgeRate)}
      >
        <span>{knowledgeLabel}</span>
        <strong tabIndex="0">
          <SmoothNumber value={knowledge} />
        </strong>
      </MouseTooltip>
      {showWisdom && (
        <div className="progress-stat-row">
          <span>Wisdom</span>
          <strong>
            <SmoothNumber value={wisdom} format={formatWhole} />
          </strong>
        </div>
      )}
      {/* How much the understood Epiphanies speed Autos up, as a percent
          over base, once there is one. */}
      {rateMultiplier > 1 && (
        <MouseTooltip
          className="progress-stat-row"
          text={`Auto Openers and Thinkers sped up ${formatNumber(
            Math.round((rateMultiplier - 1) * 100),
          )}%`}
        >
          <span>Auto boost</span>
          <strong tabIndex="0">
            {formatNumber(Math.round((rateMultiplier - 1) * 100))}%
          </strong>
        </MouseTooltip>
      )}
    </div>
  );
}

// Category currencies, each shown once the player has earned their first,
// preceded by the current room's Autos with its per-room limit under them
// (or just a count when `roomAutoLimit` is null), in a section of its own, when `showAutoCount` is
// set, and followed by Reasoning, once unlocked, in a section of its own.
function formatWhole(value) {
  return formatNumber(Math.floor(value));
}

export function CurrencyStats({
  currencies = {},
  currencyRates = {},
  earnedCurrencies = {},
  showAutoCount = false,
  roomAutos = 0,
  roomAutoLimit = 0,
  // { value, max, thinkers, rate } once Reasoning is unlocked, else null.
  reasoning = null,
  // The next Auto on offer, shown as a button under Autos, or null.
  autoOffer = null,
  // { thinker, expand } Reasoning upgrades, shown as buttons under Reasoning.
  reasoningOffers = null,
  // The Think button's handler, shown under Reasoning.
  onThink = null,
  // The Geneses upgrades on offer (Training, Settlers), shown in a section
  // of their own under Reasoning, or null.
  genesisOffers = null,
  // Civilizations started since the Geneses upgrades unlocked, shown above
  // them, or null to hide it.
  civilizationCount = null,
  // Vital Articles' multiplier on how fast Autos open articles and Auto
  // Thinkers think.
  rateMultiplier = 1,
}) {
  const shown = CURRENCIES.filter(
    ({ id }) => earnedCurrencies[id] || (currencies[id] ?? 0) > 0,
  );
  const showAutos = showAutoCount || autoOffer;
  // The count, with the room's limit under it, like Reasoning's maximum.
  const autoCount =
    roomAutoLimit === null ? (
      <strong>{formatNumber(roomAutos)}</strong>
    ) : (
      <span className="stat-row-value">
        <strong>{formatNumber(roomAutos)}</strong>
        <span className="shop-button-cost">
          Max: {formatNumber(roomAutoLimit)}
        </span>
      </span>
    );
  const showGenesis = genesisOffers?.length > 0 || civilizationCount !== null;
  if (shown.length === 0 && !showAutos && !reasoning && !showGenesis) {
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
              label="Auto Opener"
              // What one more Auto adds to the room's opening rate, or
              // "Full" when the room has no space for another.
              tooltip={
                roomAutoLimit !== null && roomAutos >= roomAutoLimit
                  ? "Full"
                  : `+${formatNumber(
                      articlesPerSecond(roomAutos + 1, rateMultiplier) -
                        articlesPerSecond(roomAutos, rateMultiplier),
                      2,
                    )} Pages/sec`
              }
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
            <MouseTooltip
              className="progress-stat-row"
              key={currency.id}
              text={formatResourceRate(currencyRates[currency.id] ?? 0, 3)}
            >
              <span
                className="currency-underline"
                // The same color as the currency's column in the room tree.
                style={{ "--currency-color": currency.color }}
              >
                {currency.name}
              </span>
              <strong tabIndex="0">
                <SmoothNumber
                  value={currencies[currency.id] ?? 0}
                  format={formatCurrency}
                />
              </strong>
            </MouseTooltip>
          ))}
        </div>
      )}
      {/* Reasoning, in its own section under the currencies. */}
      {reasoning && (
        <div className="progress-container currency-stats">
          <MouseTooltip
            className="progress-stat-row"
            ignore=".think-button"
            text={
              reasoning.value > reasoning.max
                ? "Over max: from an Event"
                : reasoning.value >= reasoning.max
                ? "Full"
                : formatResourceRate(reasoning.rate, 1)
            }
          >
            {/* The name, with the small Think button under it. */}
            <span className="reasoning-label">
              Reasoning
              {onThink && (
                <button
                  type="button"
                  className="topic-auto-buy think-button"
                  disabled={reasoning.value >= reasoning.max}
                  onClick={onThink}
                >
                  Think
                </button>
              )}
            </span>
            {/* The balance, with the maximum under it. */}
            <span className="stat-row-value">
              <strong
                className={
                  reasoning.value > reasoning.max ? "reasoning-over-max" : undefined
                }
                tabIndex="0"
              >
                {/* Rounded down, so a balance never looks affordable before
                    it is. Rolls only once an Auto Thinker earns it over
                    time: clicks on Think alone show at once. */}
                <SmoothNumber
                  value={reasoning.value}
                  format={formatWhole}
                  animate={(reasoning.thinkers ?? 0) > 0}
                />
              </strong>
              <span className="shop-button-cost">
                Max: {formatNumber(reasoning.max)}
              </span>
            </span>
          </MouseTooltip>
          {reasoningOffers && (
            <>
              {reasoningOffers.thinker && (
                <ShopButton
                  offer={reasoningOffers.thinker}
                  label="Auto Thinker"
                  // What one more adds, with the Epiphanies' boost.
                  tooltip={`+${formatNumber(
                    THINKER_RATE * rateMultiplier,
                    2,
                  )} Reasoning/sec`}
                >
                  {/* How many are bought, like Auto Opener's count. */}
                  <strong>{formatNumber(reasoning.thinkers ?? 0)}</strong>
                </ShopButton>
              )}
              {reasoningOffers.expand && (
                <ShopButton
                  offer={reasoningOffers.expand}
                  label={reasoningOffers.expand.card.title}
                />
              )}
            </>
          )}
        </div>
      )}
      {/* The Geneses upgrades, in their own section under Reasoning. */}
      {showGenesis && (
        <div className="progress-container currency-stats">
          {civilizationCount !== null && (
            <div className="progress-stat-row">
              <span>Civilizations</span>
              <strong>{formatNumber(civilizationCount)}</strong>
            </div>
          )}
          {(genesisOffers ?? []).map((offer) => (
            <ShopButton
              key={offer.card.id}
              offer={offer}
              label={offer.card.title}
            >
              {/* How many are bought, like Auto Thinker's count. */}
              <strong>{formatNumber(offer.card.number - 1)}</strong>
            </ShopButton>
          ))}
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
