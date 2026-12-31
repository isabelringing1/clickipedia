// Helpers for the sequence editor's article panel: loading a Wikipedia
// article, and turning a highlighted part of it into sequence items whose
// text keeps its links, bold and italics.

// Wikipedia's title for each vital article, where the label differs.
const ARTICLE_TITLES = {
  "Human History": "Human history",
};

const decode = (part) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

export function slugify(text, maxWords = 6) {
  return (
    String(text)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean)
      .slice(0, maxWords)
      .join("-") || "item"
  );
}

export function defaultArticleLink(label) {
  const title = ARTICLE_TITLES[label] ?? label;
  return `https://en.wikipedia.org/wiki/${title.replaceAll(" ", "_")}`;
}

// What a pasted article link (or a bare title) points at: { lang, title,
// section } with section null when the link names none; null when it is not
// a Wikipedia article. Takes
//   https://en.wikipedia.org/wiki/Human
//   https://en.m.wikipedia.org/wiki/Human#Evolution
//   https://de.wikipedia.org/wiki/Mensch
//   https://en.wikipedia.org/w/index.php?title=Human
//   Human history
export function parseArticleLink(input) {
  const text = String(input ?? "").trim();
  if (!text) return null;
  let url;
  try {
    url = new URL(text);
  } catch {
    // A bare title.
    if (/[[\]{}|<>]/.test(text)) return null;
    return { lang: "en", title: text.replaceAll("_", " "), section: null };
  }
  const host = url.hostname.match(/^(?:([a-z-]+)\.)?(?:m\.)?wikipedia\.org$/);
  if (!host) return null;
  const lang = host[1] && host[1] !== "www" ? host[1] : "en";
  const page =
    url.pathname.match(/^\/wiki\/(.+)$/)?.[1] ??
    (url.pathname === "/w/index.php" ? url.searchParams.get("title") : null);
  if (!page) return null;
  const title = decode(page).replaceAll("_", " ");
  // A file page or the media viewer is not an article.
  if (/^[^:]+:/.test(title) && /^(File|Image|Special|Category|Template|Help):/i.test(title)) {
    return null;
  }
  const hash = decode(url.hash.slice(1));
  const section = hash && !hash.startsWith("/media/") ? hash.replaceAll(" ", "_") : null;
  return { lang, title, section };
}

export function articleUrl({ lang, title, section }) {
  return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(
    title.replaceAll(" ", "_"),
  ).replaceAll("%2F", "/")}${section ? `#${section}` : ""}`;
}

// Parts of the article that never belong in a quote.
const SKIP = [
  "style",
  "script",
  "link",
  "meta",
  "sup.reference",
  "sup.mw-ref",
  "[typeof~='mw:Extension/ref']",
  ".mw-editsection",
  ".mw-cite-backlink",
  "[typeof^='mw:File']",
  "figure",
  ".mw-empty-elt",
].join(",");

const BLOCKS = new Set([
  "p", "li", "dd", "dt", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote",
  "div", "section", "tr", "figcaption", "ul", "ol", "dl", "table", "caption",
]);

// A run has one style: a link always shows as a link; otherwise the
// innermost of bold and italic wins (bold italic reads as italic).
const inner = (outer, own) => (outer === "link" ? outer : (own ?? outer));
const outer = (innerStyle, own) => (own === "link" ? own : (innerStyle ?? own));

function styleOf(element) {
  const tag = element.tagName.toLowerCase();
  if (tag === "a" && element.getAttribute("href") && !element.closest("sup")) return "link";
  if (tag === "b" || tag === "strong") return "strong";
  if (tag === "i" || tag === "em" || tag === "cite") return "emphasis";
  return null;
}

// The style an element and its ancestors up to `root` give text inside it.
export function inheritedStyle(node, root) {
  let style = null;
  for (let at = node; at && at !== root; at = at.parentNode) {
    if (at.nodeType === 1) style = outer(style, styleOf(at));
  }
  return style;
}

// Math is shown as its readable text, not its TeX source.
function mathText(element) {
  const math = element.querySelector("math");
  if (!math) return element.textContent;
  const copy = math.cloneNode(true);
  copy.querySelectorAll("annotation, annotation-xml").forEach((node) => node.remove());
  return copy.textContent;
}

// Collapses whitespace, merges neighbouring runs of one style and trims the
// paragraph's ends.
export function tidyRuns(runs) {
  const merged = [];
  for (const run of runs) {
    const text = run.text.replace(/\s+/g, " ");
    if (!text) continue;
    const last = merged[merged.length - 1];
    if (last && (last.style ?? null) === (run.style ?? null)) {
      last.text += text;
    } else {
      merged.push(run.style ? { text, style: run.style } : { text });
    }
  }
  // Spaces that were doubled across runs.
  for (let i = 1; i < merged.length; i += 1) {
    if (merged[i - 1].text.endsWith(" ") && merged[i].text.startsWith(" ")) {
      merged[i].text = merged[i].text.slice(1);
    }
  }
  // A space before a full stop or comma left behind by a removed citation.
  for (const run of merged) {
    run.text = run.text.replace(/ ([.,;:])/g, "$1");
  }
  for (let i = 1; i < merged.length; i += 1) {
    if (/^[.,;:]/.test(merged[i].text) && merged[i - 1].text.endsWith(" ")) {
      merged[i - 1].text = merged[i - 1].text.slice(0, -1);
    }
  }
  if (merged.length) {
    merged[0].text = merged[0].text.trimStart();
    merged[merged.length - 1].text = merged[merged.length - 1].text.trimEnd();
  }
  return merged.filter((run) => run.text);
}

// Paragraphs of styled runs, as the sequence data keeps them, from a node or
// a fragment of the article. `baseStyle` is the style the fragment sits in.
export function nodeToParagraphs(root, baseStyle = null) {
  const paragraphs = [];
  let current = [];
  const flush = () => {
    const runs = tidyRuns(current);
    if (runs.length) paragraphs.push(runs);
    current = [];
  };
  const walk = (node, style) => {
    if (node.nodeType === 3) {
      current.push({ text: node.textContent, style });
      return;
    }
    if (node.nodeType !== 1 && node.nodeType !== 11) return;
    if (node.nodeType === 1) {
      if (node.matches(SKIP)) return;
      if (node.matches(".mwe-math-element")) {
        current.push({ text: mathText(node), style });
        return;
      }
      if (node.tagName.toLowerCase() === "br") {
        flush();
        return;
      }
    }
    const tag = node.nodeType === 1 ? node.tagName.toLowerCase() : "";
    const block = BLOCKS.has(tag);
    if (block) flush();
    const own = node.nodeType === 1 ? inner(style, styleOf(node)) : style;
    for (const child of node.childNodes) walk(child, own);
    if (block) flush();
    // Table cells read as separate words.
    if (tag === "td" || tag === "th") current.push({ text: " ", style: null });
  };
  walk(root, baseStyle);
  flush();
  return paragraphs;
}

export function plainOf(paragraphs) {
  return paragraphs.map((runs) => runs.map((run) => run.text).join("")).join(" ");
}

// The file an image in the article shows, e.g. "Akha couple.jpg".
export function fileNameOf(element) {
  const img = element.matches?.("img") ? element : element.querySelector?.("img");
  const resource =
    img?.getAttribute("resource") ??
    element.querySelector?.("a[href*=':']")?.getAttribute("href") ??
    "";
  const name = decode(resource).replace(/^(?:.*\/)?[^/:]+:/, "");
  return name ? name.replaceAll("_", " ") : null;
}

// The caption that goes with an image in the article, as one paragraph.
export function captionOf(file) {
  const caption =
    file.querySelector("figcaption") ??
    file.closest(".gallerybox")?.querySelector(".gallerytext") ??
    null;
  if (!caption) return [];
  return tidyRuns(nodeToParagraphs(caption).flatMap((runs, i) => (i ? [{ text: " " }, ...runs] : runs)));
}

// A local file name for a downloaded image: a slug of the file's name with
// the extension of what was downloaded (an SVG comes back as a PNG).
export function localImageName(fileName, url) {
  const ext = (url.match(/\.([a-z0-9]+)$/i)?.[1] ?? "jpg").toLowerCase();
  const base = slugify(fileName.replace(/\.[a-z0-9]+$/i, ""), 8);
  return `${base}.${ext === "jpeg" ? "jpg" : ext}`;
}

// Strips what the editor should not run or be styled by, makes link and
// image addresses absolute, and marks every image so a click can find it.
export function cleanArticle(doc, lang) {
  const body = doc.body;
  body
    .querySelectorAll("script, style, link, meta, noscript, .mw-editsection, .navbox, .navbox-styles")
    .forEach((node) => node.remove());
  for (const element of body.querySelectorAll("*")) {
    for (const attribute of [...element.attributes]) {
      if (/^on/i.test(attribute.name)) element.removeAttribute(attribute.name);
    }
  }
  const base = `https://${lang}.wikipedia.org`;
  for (const a of body.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href");
    if (href.startsWith("./")) a.setAttribute("href", `${base}/wiki/${href.slice(2)}`);
    else if (href.startsWith("/")) a.setAttribute("href", href.startsWith("//") ? `https:${href}` : `${base}${href}`);
    a.setAttribute("draggable", "false");
  }
  const fixSrc = (value) => (value.startsWith("//") ? `https:${value}` : value);
  let index = 0;
  for (const img of body.querySelectorAll("img")) {
    img.setAttribute("src", fixSrc(img.getAttribute("src") ?? ""));
    const srcset = img.getAttribute("srcset");
    if (srcset) {
      img.setAttribute(
        "srcset",
        srcset.split(",").map((part) => fixSrc(part.trim())).join(", "),
      );
    }
    img.setAttribute("draggable", "false");
    img.removeAttribute("loading");
    const file = img.closest("[typeof^='mw:File']");
    const width = Number(img.getAttribute("width") ?? 0);
    // Icons and flags are left alone.
    if (file && img.getAttribute("resource") && (width === 0 || width >= 60)) {
      file.setAttribute("data-seq-file", String(index));
      index += 1;
    }
  }
  return body.innerHTML;
}
