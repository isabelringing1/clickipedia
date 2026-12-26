// Sequence content lives in vitalArticleSequences.json so it can be edited
// with the dev-only sequence editor (npm run dev, then open
// /clickipedia/sequence-editor.html). Each label maps to an ordered list of
// items:
//
// Text item:
// {
//   "id": "unique-id",
//   "type": "quote",
//   "paragraphs": [
//     [
//       { "text": "Ordinary text. " },
//       { "text": "Wikipedia-style link", "style": "link" },
//       { "text": "Italic text", "style": "emphasis" },
//       { "text": "Bold text", "style": "strong" }
//     ]
//   ],
//   "layout": { "top": "8%", "left": "5%", "width": "58%", "rotate": "-1deg" }
// }
//
// Image item ("images": [{ "src", "alt" }, ...] shows several stacked):
// {
//   "id": "unique-id",
//   "type": "image",
//   "src": "vital-sequences/human/example.jpg",
//   "alt": "A useful description of the image",
//   "caption": [{ "text": "Caption with a " }, { "text": "blue link", "style": "link" }],
//   "layout": { "top": "28%", "right": "5%", "width": "30%", "rotate": "2deg" }
// }
//
// Image paths are relative to public/ unless they start with a scheme or "/".
import { resolveSequenceItem } from "./sequenceItems.js";
import sequenceData from "./vitalArticleSequences.json";

export function resolveSequences(data, base) {
  return Object.freeze(
    Object.fromEntries(
      Object.entries(data).map(([label, items]) => [
        label,
        items.map((item) => resolveSequenceItem(item, base)),
      ]),
    ),
  );
}

export const VITAL_ARTICLE_SEQUENCES = resolveSequences(sequenceData);

export function getVitalArticleSequence(label) {
  const sequence = VITAL_ARTICLE_SEQUENCES[label];
  return Array.isArray(sequence) && sequence.length > 0 ? sequence : null;
}

// Placeholder shown for Epiphanies that have no sequence yet, so every
// Understand click still plays a (short) sequence.
const TEMP_LAYOUTS = [
  { top: "10%", left: "6%", width: "36%", rotate: "-1deg" },
  { top: "14%", right: "6%", width: "36%", rotate: "1.2deg" },
  { bottom: "12%", left: "30%", width: "36%", rotate: "-0.5deg" },
];

export function getTempVitalArticleSequence(label) {
  return TEMP_LAYOUTS.map((layout, index) => ({
    id: `temp-${label}-${index}`,
    type: "quote",
    paragraphs: [[{ text: "Temp" }]],
    layout,
  }));
}
