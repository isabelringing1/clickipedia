// A small text format for editing sequence text runs in a textarea:
//   [[link text]]   **strong**   *emphasis*
// Paragraphs are separated by a blank line.
const TOKEN = /\[\[([\s\S]+?)\]\](?!\])|\*\*([\s\S]+?)\*\*|\*([^*\n]+?)\*/g;

export function parseInline(source) {
  const parts = [];
  let last = 0;
  for (const match of source.matchAll(TOKEN)) {
    if (match.index > last) {
      parts.push({ text: source.slice(last, match.index) });
    }
    if (match[1] !== undefined) {
      parts.push({ text: match[1], style: "link" });
    } else if (match[2] !== undefined) {
      parts.push({ text: match[2], style: "strong" });
    } else {
      parts.push({ text: match[3], style: "emphasis" });
    }
    last = match.index + match[0].length;
  }
  if (last < source.length) {
    parts.push({ text: source.slice(last) });
  }
  return parts;
}

export function serializeInline(content) {
  const parts = typeof content === "string" ? [{ text: content }] : (content ?? []);
  return parts
    .map((part) =>
      part.style === "link"
        ? `[[${part.text}]]`
        : part.style === "strong"
          ? `**${part.text}**`
          : part.style === "emphasis"
            ? `*${part.text}*`
            : part.text,
    )
    .join("");
}

export function parseParagraphs(source) {
  return source
    .split(/\n[ \t]*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map(parseInline);
}

export function serializeParagraphs(paragraphs) {
  return (paragraphs ?? []).map(serializeInline).join("\n\n");
}

export function plainText(content) {
  const parts = typeof content === "string" ? [{ text: content }] : (content ?? []);
  return parts.map((part) => part.text).join("");
}
