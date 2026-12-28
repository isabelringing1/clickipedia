import { createRoot } from "react-dom/client";

import GenesisEventEditor from "../GenesisEventEditor.jsx";
import "../style/App.css";
import "../style/Wikipedia.css";

// A personal authoring tool. It needs the dev server's save endpoint, so it
// refuses to run anywhere else.
if (import.meta.env.DEV) {
  createRoot(document.getElementById("root")).render(<GenesisEventEditor />);
} else {
  document.getElementById("root").textContent =
    "The event text editor only runs under npm run dev.";
}
