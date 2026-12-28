import { useEffect, useState } from "react";
import { EVENT_CHANCE } from "./game/civilization.js";
import { ROOMS_REVEAL_AUTOS } from "./game/autoRooms.js";
import { formatDuration } from "./format.js";

const isLocalHost = () => {
  const host = window.location.hostname;
  return (
    host === "localhost" ||
    host === "::1" ||
    host === "[::1]" ||
    /^127(?:\.\d{1,3}){3}$/.test(host)
  );
};

function Debug({
  autos,
  setAutos,
  setKnowledge,
  wisdom,
  setWisdom,
  showDonationBanner,
  onToggleDonationBanner,
  onGiveCurrency,
  // Puts the save where a player is when Geneses unlocks.
  onSkipToGeneses,
  // Sets every category currency (Reconstructions' currencies) to a value.
  setCurrency,
  onStartEvent,
  // Brings a catastrophe to the civilization playing on Geneses.
  onForceCatastrophe,
  // Shows every written Reconstruction event in order on Geneses.
  onPreviewEvents,
  forceReconstructions,
  onToggleReconstructions,
  activeView,
  onToggleVitalArticles,
  genesisSpeed,
  setGenesisSpeed,
  // The debug chance, in percent, of a Reconstruction's event on its year,
  // or null for the game's.
  genesisEventChance,
  setGenesisEventChance,
  // When the game began (ms since the epoch): its total time shows.
  startedAt,
}) {
  const [showDebug, setShowDebug] = useState(false);
  // Now, kept current each second while the menu shows, for the total time.
  const [now, setNow] = useState(() => Date.now());
  const [autosInput, setAutosInput] = useState(String(autos));
  // Left blank: whatever is entered replaces the current Knowledge.
  const [knowledgeInput, setKnowledgeInput] = useState("");
  // Left blank too: whatever is entered becomes every category currency.
  const [currencyInput, setCurrencyInput] = useState("");
  const [wisdomInput, setWisdomInput] = useState(String(wisdom));
  // Blank uses each era's own speed.
  const [genesisSpeedInput, setGenesisSpeedInput] = useState(
    genesisSpeed ? String(genesisSpeed) : "",
  );
  // Blank uses the game's chance.
  const [eventChanceInput, setEventChanceInput] = useState(
    genesisEventChance === null ? "" : String(genesisEventChance),
  );
  const enabled = isLocalHost();

  useEffect(() => {
    setAutosInput(String(autos));
  }, [autos]);

  useEffect(() => {
    setWisdomInput(String(wisdom));
  }, [wisdom]);

  useEffect(() => {
    setGenesisSpeedInput(genesisSpeed ? String(genesisSpeed) : "");
  }, [genesisSpeed]);

  useEffect(() => {
    setEventChanceInput(
      genesisEventChance === null ? "" : String(genesisEventChance),
    );
  }, [genesisEventChance]);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    const onKeyDown = (event) => {
      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");

      if (event.code === "KeyD" && !isEditing && !event.metaKey && !event.ctrlKey) {
        setShowDebug((shown) => !shown);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !showDebug) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [enabled, showDebug]);

  if (!enabled || !showDebug) {
    return null;
  }

  const applyAutos = (event) => {
    event.preventDefault();
    const nextAutos = Number(autosInput);
    if (Number.isInteger(nextAutos) && nextAutos >= 0) {
      setAutos(nextAutos);
    }
  };

  const applyKnowledge = (event) => {
    event.preventDefault();
    if (knowledgeInput.trim() === "") return;
    const nextKnowledge = Number(knowledgeInput);
    if (Number.isFinite(nextKnowledge) && nextKnowledge >= 0) {
      setKnowledge(nextKnowledge);
      setKnowledgeInput("");
    }
  };

  const applyCurrency = (event) => {
    event.preventDefault();
    if (currencyInput.trim() === "") return;
    const nextCurrency = Number(currencyInput);
    if (Number.isFinite(nextCurrency) && nextCurrency >= 0) {
      setCurrency(nextCurrency);
      setCurrencyInput("");
    }
  };

  const applyWisdom = (event) => {
    event.preventDefault();
    const nextWisdom = Number(wisdomInput);
    if (Number.isFinite(nextWisdom) && nextWisdom >= 0) {
      setWisdom(nextWisdom);
    }
  };

  const applyGenesisSpeed = (event) => {
    event.preventDefault();
    const nextSpeed = Number(genesisSpeedInput);
    // Blank or 0 goes back to each era's own speed.
    if (Number.isFinite(nextSpeed) && nextSpeed >= 0) {
      setGenesisSpeed(nextSpeed);
    }
  };

  const applyEventChance = (event) => {
    event.preventDefault();
    // Blank goes back to the game's chance.
    const text = eventChanceInput.trim();
    setGenesisEventChance(text === "" ? null : Number(text));
  };

  return (
    <aside className="debug" aria-label="Debug menu">
      {Number.isFinite(startedAt) && (
        <p className="debug-total-time">
          Total time: {formatDuration(now - startedAt)}
        </p>
      )}
      <form className="debug-entry" onSubmit={applyAutos}>
        <label htmlFor="debug-autos">Auto openers</label>
        <input
          id="debug-autos"
          type="number"
          min="0"
          step="1"
          value={autosInput}
          onChange={(event) => setAutosInput(event.target.value)}
        />
        <button type="submit">Set</button>
      </form>
      <form className="debug-entry" onSubmit={applyKnowledge}>
        <label htmlFor="debug-knowledge">Knowledge</label>
        <input
          id="debug-knowledge"
          type="number"
          min="0"
          step="1"
          value={knowledgeInput}
          onChange={(event) => setKnowledgeInput(event.target.value)}
        />
        <button type="submit">Set</button>
      </form>
      <form className="debug-entry" onSubmit={applyCurrency}>
        <label htmlFor="debug-currency">Currencies</label>
        <input
          id="debug-currency"
          type="number"
          min="0"
          step="1"
          value={currencyInput}
          onChange={(event) => setCurrencyInput(event.target.value)}
        />
        <button type="submit">Set</button>
      </form>
      <form className="debug-entry" onSubmit={applyWisdom}>
        <label htmlFor="debug-wisdom">Wisdom</label>
        <input
          id="debug-wisdom"
          type="number"
          min="0"
          step="0.01"
          value={wisdomInput}
          onChange={(event) => setWisdomInput(event.target.value)}
        />
        <button type="submit">Set</button>
      </form>
      <form className="debug-entry" onSubmit={applyGenesisSpeed}>
        <label htmlFor="debug-genesis-speed">Geneses years/sec</label>
        <input
          id="debug-genesis-speed"
          type="number"
          min="0"
          placeholder="By era"
          step="any"
          value={genesisSpeedInput}
          onChange={(event) => setGenesisSpeedInput(event.target.value)}
        />
        <button type="submit">Set</button>
      </form>
      <form className="debug-entry" onSubmit={applyEventChance}>
        <label htmlFor="debug-genesis-event-chance">Event chance %</label>
        <input
          id="debug-genesis-event-chance"
          type="number"
          min="0"
          max="100"
          step="any"
          placeholder={String(EVENT_CHANCE * 100)}
          value={eventChanceInput}
          onChange={(event) => setEventChanceInput(event.target.value)}
        />
        <button type="submit">Set</button>
      </form>
      <button
        className="debug-navigation"
        type="button"
        onClick={() => setAutos(Math.max(autos, ROOMS_REVEAL_AUTOS))}
      >
        Unlock Rooms
      </button>
      <button
        className="debug-navigation"
        type="button"
        onClick={onToggleDonationBanner}
      >
        {showDonationBanner ? "Hide Banner" : "Show Banner"}
      </button>
      <button
        className="debug-navigation"
        type="button"
        onClick={onSkipToGeneses}
      >
        Skip to Geneses
      </button>
      <button
        className="debug-navigation"
        type="button"
        onClick={onGiveCurrency}
      >
        +10,000 Each Currency
      </button>
      {onStartEvent && (
        <button
          className="debug-navigation"
          type="button"
          onClick={onStartEvent}
        >
          Start Event
        </button>
      )}
      {onForceCatastrophe && (
        <button
          className="debug-navigation"
          type="button"
          onClick={onForceCatastrophe}
        >
          Force Catastrophe
        </button>
      )}
      {onPreviewEvents && (
        <button
          className="debug-navigation"
          type="button"
          onClick={onPreviewEvents}
        >
          Preview Moments
        </button>
      )}
      <button
        className="debug-navigation"
        type="button"
        onClick={onToggleVitalArticles}
      >
        {activeView === "vital" ? "Show Categories" : "Show Epiphanies"}
      </button>
      <button
        className="debug-navigation"
        type="button"
        onClick={onToggleReconstructions}
      >
        {forceReconstructions
          ? "Force Reconstructions: On"
          : "Force Reconstructions: Off"}
      </button>
    </aside>
  );
}

export default Debug;
