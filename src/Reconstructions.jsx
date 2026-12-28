import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CardCost } from "./ShopCard";
import { fetchWikiPreview } from "./util.js";
import { formatNumber, formatYear } from "./format.js";
import {
  WISDOM_CARDS,
  canAffordCurrencies,
  cardVerbs,
} from "./wisdomCards.js";

// How far the pointer moves before a press becomes a drag (and so no longer
// counts as a click on a card).
const DRAG_THRESHOLD_PX = 4;
// How long the timeline takes to glide to the next entry after a purchase.
const TWEEN_MS = 700;

// How many entries past the next one to buy the player may see. Later ones
// are hidden. The last one shown is only half seen: its right half fades
// out, and the timeline scrolls no further than its middle.
const LOOKAHEAD = 2;

// The space before each entry follows, loosely, how long after the one
// before it came: GAP_MIN_PX for a decade or less, up to GAP_MAX_PX for
// a hundred thousand years or more, on a log scale. Not to scale, but
// close dates bunch up and distant ones spread out.
const GAP_MIN_PX = 10;
const GAP_MAX_PX = 200;
function entryGap(fromYear, toYear) {
  const years = Math.max(1, toYear - fromYear);
  const share = Math.min(1, Math.max(0, (Math.log10(years) - 1) / 4));
  return Math.round(GAP_MIN_PX + share * (GAP_MAX_PX - GAP_MIN_PX));
}

const easeInOutCubic = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

// How far from the timeline's edge the arrow to the next entry stops when
// that entry is scrolled out of view.
const ARROW_EDGE_INSET_PX = 16;
// The gap between the arrow and the top of the entry it points down at.
const ARROW_GAP_PX = 6;

// The width of the timeline's right fade, as .timeline-scroller's
// --timeline-fade works it out: min(22%, 220px).
const fadeWidth = (scroller) => Math.min(scroller.clientWidth * 0.22, 220);

// How far right the timeline may scroll: until the middle of the last entry
// shown (see LOOKAHEAD) reaches the right fade. No limit once the next entry
// to buy is within LOOKAHEAD of the end.
function maxScroll(scroller, nextId) {
  const end = scroller.scrollWidth - scroller.clientWidth;
  if (nextId === null) return end;
  const nextIndex = WISDOM_CARDS.findIndex((card) => card.id === nextId);
  const lastShown = WISDOM_CARDS[nextIndex + LOOKAHEAD];
  if (!lastShown) return end;
  const entry = scroller.querySelector(`[data-card-id="${lastShown.id}"]`);
  if (!entry) return end;
  const scrollerRect = scroller.getBoundingClientRect();
  const entryRect = entry.getBoundingClientRect();
  const limit =
    scroller.scrollLeft +
    entryRect.left +
    entryRect.width / 2 -
    (scrollerRect.right - fadeWidth(scroller));
  return Math.max(0, Math.min(end, limit));
}

// Scrolls the timeline, kept within its limits.
function setScroll(scroller, nextId, value) {
  scroller.scrollLeft = Math.max(
    0,
    Math.min(maxScroll(scroller, nextId), value),
  );
}

// The scroll position that shows the timeline for `nextId`, the next entry to
// buy: the far left before any are bought, the far right once all are, and
// otherwise that entry centered.
function scrollTarget(scroller, nextId) {
  const end = scroller.scrollWidth - scroller.clientWidth;
  if (nextId === WISDOM_CARDS[0].id) return 0;
  if (nextId === null) return end;
  const entry = scroller.querySelector(`[data-card-id="${nextId}"]`);
  if (!entry) return scroller.scrollLeft;
  // Both rects move together while the tab slides in, so their offset is
  // unaffected by the transition.
  const entryRect = entry.getBoundingClientRect();
  const scrollerRect = scroller.getBoundingClientRect();
  const target =
    scroller.scrollLeft +
    entryRect.left +
    entryRect.width / 2 -
    (scrollerRect.left + scrollerRect.width / 2);
  return Math.max(0, Math.min(end, target));
}

// A card's Wikipedia thumbnail, fetched once the card nears the visible part
// of the timeline.
function useThumbnail(article, cardRef, scrollerRef, hidden) {
  const [thumbnail, setThumbnail] = useState(null);
  useEffect(() => {
    const card = cardRef.current;
    // Entries hidden past the lookahead fetch nothing until shown.
    if (!card || hidden) return undefined;
    let cancelled = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        fetchWikiPreview(article).then((preview) => {
          if (!cancelled && preview?.thumbnail) setThumbnail(preview.thumbnail);
        });
      },
      { root: scrollerRef.current, rootMargin: "0px 600px" },
    );
    observer.observe(card);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [article, cardRef, scrollerRef, hidden]);
  return thumbnail;
}

function TimelineEntry({
  card,
  gap,
  state,
  canBuy,
  onBuy,
  scrollerRef,
  hidden,
  peek,
  firstFuture,
}) {
  const cardRef = useRef(null);
  const thumbnail = useThumbnail(card.article, cardRef, scrollerRef, hidden);
  const verbs = cardVerbs(card);
  return (
    <li
      className={`timeline-entry ${state}${canBuy ? " can-buy" : ""}${
        hidden ? " beyond" : ""
      }${peek ? " peek" : ""}`}
      data-card-id={card.id}
      style={gap ? { marginLeft: `${gap}px`, "--timeline-gap": `${gap}px` } : undefined}
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
    >
      {/* The present day: a line across the axis, halfway to the entry
          before the first future one, labelled above it. */}
      {firstFuture && (
        <span className="timeline-present" aria-hidden="true">
          <span className="timeline-present-label">Present day</span>
        </span>
      )}
      <div ref={cardRef} className="timeline-card">
        <span className="timeline-card-image">
          {thumbnail && (
            <img src={thumbnail} alt="" draggable={false} loading="lazy" />
          )}
        </span>
        <span className="timeline-card-copy">
          {state === "bought" ? (
            // Reconstructed entries link to their article, like the names
            // on the Epiphanies diagram.
            <a
              className="timeline-card-link"
              href={`https://en.wikipedia.org/wiki/${encodeURIComponent(
                card.article.replaceAll(" ", "_"),
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${card.article} on Wikipedia`}
              draggable={false}
            >
              <strong>{card.skill}</strong>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M14 4h6v6m0-6L10 14m8-1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" />
              </svg>
            </a>
          ) : (
            <strong>{card.skill}</strong>
          )}
          <span>{card.desc}</span>
        </span>
      </div>
      <span className="timeline-dot" aria-hidden="true" />
      <span className="timeline-year">{formatYear(card.year)}</span>
      <div className="timeline-cost">
        {state === "bought" ? (
          <>{verbs.done}</>
        ) : (
          <>
            <CardCost
              cost={card.cost}
              underline
              // Reasoning prices show even before Reasoning is unlocked, so
              // the player sees what is coming.
              reasoning={card.reasoning}
              // Only the next entry, the one that can be bought, shows
              // which parts of its price are covered.
              bold={state === "next"}
            />
            <button
              type="button"
              className="timeline-buy"
              disabled={!canBuy}
              onClick={() => onBuy(card)}
              aria-label={`${verbs.verb} ${card.skill} for +${formatNumber(card.knowledge)} Knowledge`}
              title={
                state === "locked"
                  ? `${verbs.verb} the earlier entries first`
                  : canBuy
                    ? undefined
                    : "Not enough currency"
              }
            >
              {verbs.verb}
              <span className="timeline-buy-reward">
                +{formatNumber(card.knowledge)} Knowledge
              </span>
            </button>
          </>
        )}
      </div>
    </li>
  );
}

// Reconstructions on a timeline from the discovery of Fire to Interstellar
// Travel, in chronological order and bought in that order, each with its
// year under the axis. Drag or use the
// scroll wheel to move along it.
function Reconstructions({
  purchasedItems = {},
  currencies,
  reasoning = 0,
  onBuy,
  active = false,
}) {
  const scrollerRef = useRef(null);
  const drag = useRef(null);
  const nextCard = WISDOM_CARDS.find((card) => !purchasedItems[card.id]);
  // The last entry the player may see (see LOOKAHEAD).
  const lastShownIndex =
    (nextCard ? WISDOM_CARDS.indexOf(nextCard) : WISDOM_CARDS.length) +
    LOOKAHEAD;
  const nextCardIdRef = useRef(nextCard?.id ?? null);
  nextCardIdRef.current = nextCard?.id ?? null;

  // The running glide's animation frame, if any. Dragging or the wheel
  // stops it, so the player is never fought for the timeline.
  const tweenFrame = useRef(null);
  const stopTween = () => {
    if (tweenFrame.current !== null) cancelAnimationFrame(tweenFrame.current);
    tweenFrame.current = null;
  };
  useEffect(() => stopTween, []);

  // Glides the timeline to `to`, eased, over TWEEN_MS.
  const glideTo = (to) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    stopTween();
    const from = scroller.scrollLeft;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / TWEEN_MS);
      setScroll(
        scroller,
        nextCardIdRef.current,
        from + (to - from) * easeInOutCubic(t),
      );
      tweenFrame.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    tweenFrame.current = requestAnimationFrame(step);
  };

  // The arrow over the next entry to buy, placed in the container's
  // coordinates. While that entry is in view it points down at it; scrolled
  // out of view, the arrow stays at that edge of the timeline and points
  // toward it, and clicking it glides back.
  const containerRef = useRef(null);
  const [arrow, setArrow] = useState(null);
  const placeArrow = () => {
    const container = containerRef.current;
    const scroller = scrollerRef.current;
    const nextId = nextCardIdRef.current;
    const card =
      nextId &&
      scroller?.querySelector(`[data-card-id="${nextId}"] .timeline-card`);
    if (!container || !card) {
      setArrow(null);
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const center = cardRect.left + cardRect.width / 2;
    const minX = scrollerRect.left + ARROW_EDGE_INSET_PX;
    const maxX = scrollerRect.right - ARROW_EDGE_INSET_PX;
    const direction = center < minX ? "left" : center > maxX ? "right" : "down";
    const x = Math.max(minX, Math.min(maxX, center));
    const next = {
      direction,
      x: Math.round(x - containerRect.left),
      y: Math.round(cardRect.top - ARROW_GAP_PX - containerRect.top),
    };
    setArrow((current) =>
      current &&
      current.direction === next.direction &&
      current.x === next.x &&
      current.y === next.y
        ? current
        : next,
    );
  };
  const placeArrowRef = useRef(placeArrow);
  placeArrowRef.current = placeArrow;

  // Each time the tab is opened, jumps to the next entry to buy (see
  // scrollTarget): Fire, at the far left, until one has been bought.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!active || !scroller) return;
    stopTween();
    const nextId = nextCardIdRef.current;
    setScroll(scroller, nextId, scrollTarget(scroller, nextId));
  }, [active]);

  // Re-places the arrow whenever the next entry changes or the timeline is
  // resized; scrolling re-places it too (see onScroll).
  useLayoutEffect(() => {
    placeArrowRef.current();
  });
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    const observer = new ResizeObserver(() => placeArrowRef.current());
    observer.observe(scroller);
    return () => observer.disconnect();
  }, []);

  // After a purchase on the tab, glides to the new next entry.
  const nextCardId = nextCard?.id ?? null;
  const previousNextCardId = useRef(nextCardId);
  useEffect(() => {
    if (previousNextCardId.current === nextCardId) return;
    previousNextCardId.current = nextCardId;
    const scroller = scrollerRef.current;
    if (!active || !scroller) return;
    glideTo(scrollTarget(scroller, nextCardId));
    // `active` is read, not watched: opening the tab jumps instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextCardId]);

  // The wheel scrolls sideways. Attached by hand: React's wheel listener is
  // passive, so it cannot stop the page from scrolling instead.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    const onWheel = (event) => {
      const delta =
        Math.abs(event.deltaY) > Math.abs(event.deltaX)
          ? event.deltaY
          : event.deltaX;
      if (delta === 0) return;
      event.preventDefault();
      stopTween();
      setScroll(
        scroller,
        nextCardIdRef.current,
        scroller.scrollLeft +
          (event.deltaMode === 1
            ? delta * 40
            : event.deltaMode === 2
              ? delta * scroller.clientWidth
              : delta),
      );
    };
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => scroller.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    stopTween();
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScroll: scrollerRef.current.scrollLeft,
      dragging: false,
    };
  };
  const onPointerMove = (event) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.startX;
    if (!state.dragging && Math.abs(dx) < DRAG_THRESHOLD_PX) return;
    if (!state.dragging) {
      state.dragging = true;
      scrollerRef.current.setPointerCapture(event.pointerId);
      scrollerRef.current.classList.add("dragging");
    }
    setScroll(scrollerRef.current, nextCardIdRef.current, state.startScroll - dx);
  };
  const endDrag = (event) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    scrollerRef.current.classList.remove("dragging");
    // Lets the click that ends a drag through only when no drag happened.
    if (!state.dragging) drag.current = null;
    else drag.current = { ...state, pointerId: null };
  };
  const onClickCapture = (event) => {
    if (drag.current?.dragging) {
      event.stopPropagation();
      event.preventDefault();
    }
    drag.current = null;
  };

  return (
    <div className="reconstructions" ref={containerRef}>
      {arrow && (
        <button
          type="button"
          className={`timeline-next-arrow ${arrow.direction}`}
          style={{ left: `${arrow.x}px`, top: `${arrow.y}px` }}
          disabled={arrow.direction === "down"}
          aria-label={`Back to ${nextCard?.skill ?? "the next entry"}`}
          title={arrow.direction === "down" ? undefined : `Back to ${nextCard?.skill}`}
          onClick={() =>
            glideTo(scrollTarget(scrollerRef.current, nextCardIdRef.current))
          }
        >
          <svg viewBox="0 0 12 8" aria-hidden="true">
            <path d="M0 0h12L6 8z" />
          </svg>
        </button>
      )}
      <div
        className="timeline-scroller"
        ref={scrollerRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        onDragStart={(event) => event.preventDefault()}
        // Anything else that scrolls the timeline (a resize, the keyboard)
        // is pulled back within its limit.
        onScroll={(event) => {
          const scroller = event.currentTarget;
          const max = maxScroll(scroller, nextCardIdRef.current);
          if (scroller.scrollLeft > max + 1) scroller.scrollLeft = max;
          placeArrow();
        }}
      >
        <div className="timeline-track">
          <div className="timeline-axis" aria-hidden="true" />
          <ol className="timeline-entries">
            {WISDOM_CARDS.map((card, index) => {
              const state = purchasedItems[card.id]
                ? "bought"
                : card === nextCard
                  ? "next"
                  : "locked";
              return (
                <TimelineEntry
                  key={card.id}
                  card={card}
                  gap={
                    index > 0
                      ? entryGap(WISDOM_CARDS[index - 1].year, card.year)
                      : 0
                  }
                  state={state}
                  canBuy={
                    state === "next" &&
                    canAffordCurrencies(card.cost, currencies) &&
                    reasoning >= card.reasoning
                  }
                  onBuy={onBuy}
                  scrollerRef={scrollerRef}
                  hidden={index > lastShownIndex}
                  peek={index === lastShownIndex}
                  firstFuture={
                    card.future && index > 0 && !WISDOM_CARDS[index - 1].future
                  }
                />
              );
            })}
          </ol>
          <div
            className={`timeline-era timeline-era-end${
              lastShownIndex >= WISDOM_CARDS.length - 1 ? "" : " beyond"
            }`}
          >
            Far future
          </div>
        </div>
      </div>
    </div>
  );
}

export default Reconstructions;
