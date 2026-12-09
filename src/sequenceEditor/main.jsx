import { createRoot } from "react-dom/client";

import SequenceEditor from "./SequenceEditor.jsx";
import "./editor.css";

// A personal authoring tool. It needs the dev server's save endpoint, so it
// refuses to run anywhere else.
if (import.meta.env.DEV) {
  createRoot(document.getElementById("root")).render(<SequenceEditor />);
} else {
  document.getElementById("root").textContent =
    "The sequence editor only runs under npm run dev.";
}
