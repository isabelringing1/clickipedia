// A banner styled after Wikipedia's fundraising appeals. It sits at the top of
// the middle column, under the page tabs, and pushes the column's content
// down; the column scrolls while it is showing.

function DonationBanner({ onClose }) {
  const today = new Date();
  const weekday = today.toLocaleDateString("en-US", { weekday: "long" });
  const monthDay = today.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
  });

  return (
    <aside className="donation-banner" aria-label="Donation appeal">
      <button
        type="button"
        className="donation-banner-close"
        onClick={onClose}
        aria-label="Close"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M4.3 4.3l11.4 11.4M15.7 4.3L4.3 15.7" />
        </svg>
      </button>
      <h2 className="donation-banner-heading">
        <span className="donation-banner-icon" aria-hidden="true">
          i
        </span>
        Please feed me books.
      </h2>
      <div className="donation-banner-body">
        <p className="donation-banner-text">
          I've been feeling really bullish on books lately. Could you find me some books to read?
          We&apos;re sorry we&apos;ve made several attempts to reach you.
          It&apos;s {weekday}, {monthDay}, and Wikipedia is seeing fewer
          readers this year so your visit means a lot. We don&apos;t take your
          attention for granted, but we&apos;re asking you to give $2.75 if you
          can. Many readers donate because Wikipedia&apos;s a quiet space. No
          addictive algorithms, no paywalls, no slop&ndash;just human-created
          knowledge. Any contribution helps, whether it&apos;s $2.75 or $25.
        </p>
        <div className="donation-banner-actions">
          <button type="button" className="donation-banner-donate">
            Donate now
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M7.5 4l6 6-6 6" />
            </svg>
          </button>
          <button type="button" className="donation-banner-give">
            Give $2.75
          </button>
        </div>
      </div>
    </aside>
  );
}

export default DonationBanner;
