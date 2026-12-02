import coinIcon from "./assets/currency-coin.png";
import bitcoinIcon from "./assets/currency-bitcoin.svg";
import cellIcon from "./assets/currency-cell.svg";
import globeIcon from "./assets/currency-globe.svg";

const ICONS = {
  culture: bitcoinIcon,
  geography: globeIcon,
  history: coinIcon,
  stem: cellIcon,
};

function CurrencyIcon({ currency, className = "currency-icon" }) {
  return (
    <img className={className} src={ICONS[currency]} alt="" aria-hidden="true" />
  );
}

export default CurrencyIcon;
