import { useEffect, useState } from "react";
import { ROOMS_REVEAL_AUTOS } from "./game/autoRooms.js";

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
  activeView,
  onToggleVitalArticles,
  showDonationBanner,
  onToggleDonationBanner,
  onGiveCurrency,
  forceReconstructions,
  onToggleReconstructions,
}) {
  const [showDebug, setShowDebug] = useState(false);
  const [autosInput, setAutosInput] = useState(String(autos));
  // Left blank: whatever is entered replaces the current Knowledge.
  const [knowledgeInput, setKnowledgeInput] = useState("");
  const [wisdomInput, setWisdomInput] = useState(String(wisdom));
  const enabled = isLocalHost();

  useEffect(() => {
    setAutosInput(String(autos));
  }, [autos]);

  useEffect(() => {
    setWisdomInput(String(wisdom));
  }, [wisdom]);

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

  const applyWisdom = (event) => {
    event.preventDefault();
    const nextWisdom = Number(wisdomInput);
    if (Number.isFinite(nextWisdom) && nextWisdom >= 0) {
      setWisdom(nextWisdom);
    }
  };

  return (
    <aside className="debug" aria-label="Debug menu">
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
        onClick={onToggleVitalArticles}
      >
        {activeView === "vital" ? "Show Categories" : "Show Epiphanies"}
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
        onClick={onGiveCurrency}
      >
        +10,000 Each Currency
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
