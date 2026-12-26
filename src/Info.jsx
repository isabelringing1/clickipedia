import { useRef, useState } from "react";
import PassagewayDoor from "./assets/passageway-door.png";
import Flower from "./assets/flower.png";

// "20261001" -> "2026-10-01"
function formatDumpDate(dumpDate) {
  return /^\d{8}$/.test(dumpDate)
    ? `${dumpDate.slice(0, 4)}-${dumpDate.slice(4, 6)}-${dumpDate.slice(6)}`
    : dumpDate;
}

function Info(props) {
  const {
    info,
    setInfo,
    reset,
    exportSave,
    importSave,
    snapshot,
    graphVersion,
    savesPersist,
  } = props;
  const fileInput = useRef(null);
  const [notice, setNotice] = useState("");

  const onFileChosen = async (e) => {
    const file = e.target.files[0];
    // Allow choosing the same file again after a failed attempt.
    e.target.value = "";
    if (!file) {
      return;
    }
    setNotice("");
    const problem = await importSave(file);
    if (problem) {
      setNotice(problem);
    }
  };

  var infoHtml = (
    <div className="info-div">
      <div className="info-text">
        Welcome to Clickipedia! Can you gain all knowledge?
      </div>
      <div className="info-text info-credit">
        <span>
          Made by{" "}
          <a href="https://isabisabel.com" target="_blank" rel="noreferrer">
            Isabel
          </a>
        </span>
        <a
          href="https://isabisabel.com"
          target="_blank"
          rel="noreferrer"
          aria-hidden="true"
          tabIndex={-1}
        >
          <img src={Flower} alt="" className="info-flower" />
        </a>
      </div>
      <div className="info-text info-note">
        Your game uses English Wikipedia as of{" "}
        {formatDumpDate(snapshot.dumpDate)}
        {graphVersion && ` (v${graphVersion})`}
      </div>
      {!savesPersist && (
        <div className="info-text info-note red">
          This browser is not keeping saves. Export your save to keep your
          progress.
        </div>
      )}
      {notice != "" && <div className="info-text info-note red">{notice}</div>}
      <div className="info-actions">
        <button className="info-action" onClick={exportSave}>
          Export Save
        </button>
        <button
          className="info-action"
          onClick={() => fileInput.current.click()}
        >
          Import Save
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          style={{ display: "none" }}
          onChange={onFileChosen}
        />
        <button className="info-action reset-button" onClick={reset}>
          Reset Game
        </button>
      </div>
    </div>
  );

  var endingHtml = (
    <div className="info-div">
      <div className="info-text">Congrats on getting your first cluster!</div>
      <div className="info-text">
        This is as far as the game goes at the moment. Clickipedia was made
        (very quickly) for{" "}
        <a href="https://wikigamejam.org/">WikiGameJam NYC 2025</a>.
      </div>
      <div className="info-text">
        If you have any feedback, please reach out to{" "}
        <a href="mailto:isabelringing1@gmail.com">Isabel</a>. Thanks for
        playing!
      </div>
    </div>
  );

  const passagewayHtml = (
    <div className="info-div passageway-info" role="dialog" aria-modal="true">
      <h2>Exit Found.</h2>
      <figure className="passageway-figure">
        <div className="passageway-image-frame">
          <img src={PassagewayDoor} alt="A partly open wooden door" />
        </div>
        <figcaption>
          <span>A door</span>
        </figcaption>
      </figure>
      <div className="info-text passageway-message">
        You can now leave.
      </div>
      <button
        className="info-action passageway-close"
        type="button"
        onClick={() => setInfo("")}
      >
        Close
      </button>
    </div>
  );

  const onClick = (e) => {
    if (e.target.closest(".info-div")) {
      return;
    }
    setNotice("");
    setInfo("");
  };

  return (
    info != "" && (
      <div
        className={`info-container${info === "passageway" ? " passageway-overlay" : ""}`}
        onClick={onClick}
      >
        {info === "info"
          ? infoHtml
          : info === "passageway"
            ? passagewayHtml
            : endingHtml}
      </div>
    )
  );
}

export default Info;
