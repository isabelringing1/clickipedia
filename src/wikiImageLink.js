// Turns a pasted Wikipedia image link into an event image as
// genesisEventText.json keeps it: { source, sourceLang, src, srcSet, width,
// height, caption } (see genesisEvents.js; sourceLang only when the article
// is not on the English Wikipedia). Used by the Geneses event text editor.

// How wide an image's file is shown at 1x: an article thumbnail's width.
export const THUMB_WIDTH = 250;

const decode = (part) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};
const fileTitle = (name) => decode(name).replaceAll("_", " ");

// What the file namespace is called on Wikipedias in other languages (the
// API takes "File:" on all of them): a file page's link uses its own
// language's name.
const FILE_NAMESPACES = [
  "File", "Image", "Datei", "Bild", "Fichier", "Archivo", "Imagen",
  "Immagine", "Plik", "Bestand", "Arquivo", "Imagem", "Файл", "Fil",
  "Tiedosto", "Soubor", "Súbor", "Fájl", "Dosya", "Berkas", "Tập tin",
  "Αρχείο", "Датотека", "Файл", "ファイル", "画像", "文件", "檔案", "파일",
  "ملف", "پرونده", "קובץ", "चित्र", "ไฟล์",
];
const FILE_PAGE = new RegExp(
  `^(?:${FILE_NAMESPACES.map((name) => name.replaceAll(" ", "[ _]")).join("|")}):(.+)$`,
  "i",
);

// What a link points at: { lang, fileName, article } (article null when the
// link names none), or null when it is not a Wikipedia or Wikimedia image
// link. Takes:
//   https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/X.png/250px-X.png
//   https://upload.wikimedia.org/wikipedia/commons/0/0f/X.png
//   https://en.wikipedia.org/wiki/File:X.png
//   https://commons.wikimedia.org/wiki/File:X.png
//   https://en.wikipedia.org/wiki/Campfire#/media/File:X.png
// and the same on any language's Wikipedia, with its own name for files
// (https://de.wikipedia.org/wiki/Gentechnik#/media/Datei:X.jpg).
export function parseWikiImageLink(link) {
  let url;
  try {
    url = new URL(String(link).trim());
  } catch {
    return null;
  }
  const host = url.hostname;
  const wikipedia = host.match(/^(?:([a-z-]+)\.)?(?:m\.)?wikipedia\.org$/);
  const lang = wikipedia?.[1] && wikipedia[1] !== "www" ? wikipedia[1] : "en";

  if (host === "upload.wikimedia.org") {
    // /wikipedia/<wiki>/[thumb/]<a>/<ab>/<name>[/<size>px-<name>]
    const parts = url.pathname.split("/").filter(Boolean);
    const at = parts[2] === "thumb" ? 3 : 2;
    const name = parts[at + 2];
    if (parts[0] !== "wikipedia" || !name) return null;
    // A file kept on one language's Wikipedia rather than on Commons is
    // looked up there.
    const wiki = /^[a-z-]+$/.test(parts[1]) && parts[1] !== "commons" ? parts[1] : "en";
    return { lang: wiki, fileName: fileTitle(name), article: null };
  }

  if (!wikipedia && host !== "commons.wikimedia.org") return null;

  // The media viewer's link always names a file, in whatever language.
  const media = decode(url.hash).match(/^#\/media\/[^:/]+:(.+)$/);
  const page = url.pathname.match(/^\/wiki\/(.+)$/)?.[1];
  const file = page && decode(page).match(FILE_PAGE);
  if (media) {
    return {
      lang,
      fileName: fileTitle(media[1]),
      article: page && !file ? fileTitle(page) : null,
    };
  }
  if (file) return { lang, fileName: fileTitle(file[1]), article: null };
  return null;
}

// A file's url as the event text keeps it: on upload.wikimedia.org (the API
// may answer with thumb.wikimedia.org), without the API's tracking query.
export function cleanFileUrl(url) {
  const clean = new URL(url);
  clean.search = "";
  clean.hash = "";
  if (clean.hostname === "thumb.wikimedia.org") {
    clean.hostname = "upload.wikimedia.org";
  }
  return clean.toString();
}

// The 500px file of a 250px thumbnail's url, for the 2x srcSet.
export function doubleThumbUrl(thumbUrl) {
  return thumbUrl.replace(`/${THUMB_WIDTH}px-`, `/${THUMB_WIDTH * 2}px-`);
}

// The image's src, srcSet, width and height from the API's imageinfo
// (fetched with iiurlwidth=THUMB_WIDTH): a 250px thumbnail with its 500px
// one for 2x screens, or the file itself when it is no wider than that.
export function imageFiles(info) {
  const url = cleanFileUrl(info.url);
  if (!info.thumburl || info.width <= THUMB_WIDTH) {
    return { src: url, width: info.width, height: info.height };
  }
  const thumb = cleanFileUrl(info.thumburl);
  return {
    src: thumb,
    srcSet: `${info.width >= THUMB_WIDTH * 2 ? doubleThumbUrl(thumb) : url} 2x`,
    width: info.thumbwidth,
    height: info.thumbheight,
  };
}

// A caption's HTML as the event text writes it: plain text, with each link
// to an article as [text](url). `base` is the wiki's address, for Parsoid's
// "./Article" links.
export function captionText(node, base) {
  let text = "";
  for (const child of node.childNodes) {
    if (child.nodeType === 3) {
      text += child.textContent;
    } else if (child.nodeType === 1) {
      const tag = child.tagName.toLowerCase();
      if (tag === "style" || tag === "script" || tag === "sup") continue;
      const href = child.getAttribute("href");
      const inner = captionText(child, base);
      if (tag === "a" && href && inner.trim()) {
        const target = href.startsWith("./")
          ? `${base}/wiki/${href.slice(2)}`
          : href.startsWith("/wiki/")
            ? `${base}${href}`
            : href.startsWith("//")
              ? `https:${href}`
              : href;
        // Red links and the like keep their text only.
        text += /^https?:\/\//.test(target) && !target.includes("action=edit")
          ? `[${inner}](${target})`
          : inner;
      } else {
        text += inner;
      }
    }
  }
  return text.replace(/\s+/g, " ").trim();
}

// The caption the article `article` gives the file `fileName`, or null.
async function articleCaption(lang, article, fileName) {
  const base = `https://${lang}.wikipedia.org`;
  const response = await fetch(
    `${base}/api/rest_v1/page/html/${encodeURIComponent(article.replaceAll(" ", "_"))}`,
  );
  if (!response.ok) return null;
  const doc = new DOMParser().parseFromString(await response.text(), "text/html");
  const wanted = fileName.replaceAll(" ", "_");
  for (const figure of doc.querySelectorAll("figure")) {
    const ref =
      figure.querySelector("[resource]")?.getAttribute("resource") ??
      figure.querySelector("a[href]")?.getAttribute("href") ??
      "";
    // "./File:X.jpg", or "./Datei:X.jpg" on the German Wikipedia.
    const name = decode(ref).replace(/^(?:.*\/)?[^/:]+:/, "");
    if (name.replaceAll(" ", "_") !== wanted) continue;
    const caption = figure.querySelector("figcaption");
    return caption ? captionText(caption, base) || null : null;
  }
  return null;
}

// The image a pasted link points at, as an event image, fetched from the
// Wikipedia API. Throws when the link is not an image link or the file is
// not found.
export async function resolveWikiImage(link) {
  const parsed = parseWikiImageLink(link);
  if (!parsed) throw new Error("Not a Wikipedia image link.");
  const { lang, fileName, article } = parsed;
  const params = new URLSearchParams({
    action: "query",
    titles: `File:${fileName}`,
    prop: "imageinfo",
    iiprop: "url|size|extmetadata",
    iiurlwidth: String(THUMB_WIDTH),
    format: "json",
    formatversion: "2",
    origin: "*",
  });
  const response = await fetch(`https://${lang}.wikipedia.org/w/api.php?${params}`);
  if (!response.ok) throw new Error(`Wikipedia answered ${response.status}.`);
  const page = (await response.json()).query?.pages?.[0];
  const info = page?.imageinfo?.[0];
  if (!info) throw new Error(`No file named "${fileName}".`);

  let caption = null;
  if (article) {
    caption = await articleCaption(lang, article, fileName).catch(() => null);
  }
  if (!caption) {
    const description = info.extmetadata?.ImageDescription?.value;
    if (description) {
      const doc = new DOMParser().parseFromString(description, "text/html");
      caption = captionText(doc.body, `https://${lang}.wikipedia.org`);
    }
  }
  return {
    ...(article ? { source: article } : {}),
    // The article is on another language's Wikipedia.
    ...(article && lang !== "en" ? { sourceLang: lang } : {}),
    ...imageFiles(info),
    caption: caption ?? "",
  };
}
