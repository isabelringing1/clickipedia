// The article panel: shows a sequence's vital article (or any Wikipedia
// article pasted in) so its quotes and images can be picked straight into
// the sequence. Highlighting text offers to add it as a quote that keeps its
// links, bold and italics; clicking an image offers to add it as an image
// item, downloaded into public/vital-sequences/<sequence>/.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import {
  articleUrl,
  captionOf,
  cleanArticle,
  defaultArticleLink,
  fileNameOf,
  inheritedStyle,
  localImageName,
  nodeToParagraphs,
  parseArticleLink,
  plainOf,
  slugify,
} from "./article.js";

const API = `${import.meta.env.BASE_URL}__sequence-editor/`;
const IMAGE_WIDTH = 1280;

function readLinks() {
  try {
    return JSON.parse(localStorage.getItem("sequenceEditor.articleLinks")) ?? {};
  } catch {
    return {};
  }
}

// The address of a file at most IMAGE_WIDTH wide, on upload.wikimedia.org.
async function imageFileUrl(lang, fileName) {
  const params = new URLSearchParams({
    action: "query",
    titles: `File:${fileName}`,
    prop: "imageinfo",
    iiprop: "url|size",
    iiurlwidth: String(IMAGE_WIDTH),
    format: "json",
    formatversion: "2",
    origin: "*",
  });
  const response = await fetch(`https://${lang}.wikipedia.org/w/api.php?${params}`);
  if (!response.ok) throw new Error(`Wikipedia answered ${response.status}.`);
  const info = (await response.json()).query?.pages?.[0]?.imageinfo?.[0];
  if (!info) throw new Error(`No file named "${fileName}".`);
  const url = new URL(info.width > IMAGE_WIDTH && info.thumburl ? info.thumburl : info.url);
  url.search = "";
  if (url.hostname === "thumb.wikimedia.org") url.hostname = "upload.wikimedia.org";
  return url.toString();
}

async function downloadImage(lang, fileName, folder) {
  const url = await imageFileUrl(lang, fileName);
  const response = await fetch(`${API}fetch-image`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, dir: folder, name: localImageName(fileName, url) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? response.statusText);
  return result.path;
}

function ArticlePanel({
  label,
  selectedItem,
  onAddQuote,
  onAppendQuote,
  onAddImage,
  onStackImages,
  onImagesChanged,
  onStatus,
}) {
  const [links, setLinks] = useState(readLinks);
  const link = links[label] ?? defaultArticleLink(label);
  const [draft, setDraft] = useState(link);
  const [backStack, setBackStack] = useState([]);
  const [article, setArticle] = useState(null);
  const [clip, setClip] = useState(null);
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef(null);
  const contentRef = useRef(null);

  useEffect(() => {
    localStorage.setItem("sequenceEditor.articleLinks", JSON.stringify(links));
  }, [links]);

  useEffect(() => {
    setDraft(link);
    setClip(null);
  }, [link]);

  useEffect(() => setBackStack([]), [label]);

  const go = useCallback(
    (next, { remember = true } = {}) => {
      const parsed = parseArticleLink(next);
      if (!parsed) {
        onStatus({ kind: "error", text: `"${next}" is not a Wikipedia article link.` });
        return;
      }
      const url = articleUrl(parsed);
      if (remember && url !== link) setBackStack((stack) => [...stack, link]);
      setLinks((current) => ({ ...current, [label]: url }));
    },
    [label, link, onStatus],
  );

  // Load the article whenever its link changes.
  useEffect(() => {
    const parsed = parseArticleLink(link);
    if (!parsed) return undefined;
    let cancelled = false;
    setArticle({ loading: true, parsed });
    fetch(
      `https://${parsed.lang}.wikipedia.org/api/rest_v1/page/html/${encodeURIComponent(
        parsed.title.replaceAll(" ", "_"),
      )}`,
    )
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(
            response.status === 404 ? `No article called "${parsed.title}".` : `Wikipedia answered ${response.status}.`,
          );
        }
        const doc = new DOMParser().parseFromString(await response.text(), "text/html");
        const title = doc.querySelector("title")?.textContent || parsed.title;
        return { parsed, title, html: cleanArticle(doc, parsed.lang) };
      })
      .then((loaded) => !cancelled && setArticle(loaded))
      .catch((error) => !cancelled && setArticle({ parsed, error: error.message }));
    return () => {
      cancelled = true;
    };
  }, [link]);

  // Jump to the section a link names.
  useLayoutEffect(() => {
    if (!article?.html || !scrollRef.current) return;
    const section = article.parsed.section;
    const target = section && contentRef.current?.querySelector(`[id="${CSS.escape(section)}"]`);
    scrollRef.current.scrollTop = target ? target.offsetTop - 8 : 0;
  }, [article]);

  // A position just below `rect`, inside the scrolling panel.
  const placeBelow = (rect) => {
    const scroller = scrollRef.current;
    const box = scroller.getBoundingClientRect();
    return {
      top: rect.bottom - box.top + scroller.scrollTop + 6,
      left: Math.max(8, Math.min(rect.left - box.left, box.width - 300)),
    };
  };

  const readSelection = () => {
    const selection = window.getSelection();
    const content = contentRef.current;
    if (!selection || selection.isCollapsed || !content) return;
    const range = selection.getRangeAt(0);
    if (!content.contains(range.commonAncestorContainer)) return;
    const fragment = range.cloneContents();
    const paragraphs = nodeToParagraphs(
      fragment,
      inheritedStyle(range.commonAncestorContainer, content),
    );
    const files = [...fragment.querySelectorAll("[data-seq-file]")].map((node) =>
      node.getAttribute("data-seq-file"),
    );
    if (!paragraphs.length && !files.length) return;
    setClip({ kind: "text", paragraphs, files, at: placeBelow(range.getBoundingClientRect()) });
  };

  useEffect(() => {
    const onChange = () => {
      const selection = window.getSelection();
      if (selection?.isCollapsed) {
        setClip((current) => (current?.kind === "text" ? null : current));
      }
    };
    document.addEventListener("selectionchange", onChange);
    return () => document.removeEventListener("selectionchange", onChange);
  }, []);

  const onContentClick = (event) => {
    const anchor = event.target.closest("a[href]");
    const file = event.target.closest("[data-seq-file]");
    if (anchor) event.preventDefault();
    if (file && window.getSelection()?.isCollapsed) {
      setClip({
        kind: "image",
        files: [file.getAttribute("data-seq-file")],
        at: placeBelow(file.getBoundingClientRect()),
      });
      return;
    }
    if (anchor && (event.metaKey || event.ctrlKey) && parseArticleLink(anchor.href)) {
      go(anchor.href);
    }
  };

  const fileElement = (index) =>
    contentRef.current?.querySelector(`[data-seq-file="${CSS.escape(index)}"]`);

  // The picked images, downloaded, as { src, alt } with the first's caption.
  const fetchImages = async (indexes) => {
    const folder = slugify(label, 10);
    const images = [];
    let caption = [];
    for (const index of indexes) {
      const element = fileElement(index);
      const fileName = element && fileNameOf(element);
      if (!fileName) continue;
      const src = await downloadImage(article.parsed.lang, fileName, folder);
      const runs = captionOf(element);
      if (!caption.length) caption = runs;
      const alt =
        element.querySelector("img")?.getAttribute("alt")?.trim() ||
        plainOf([runs]) ||
        fileName.replace(/\.[a-z0-9]+$/i, "");
      images.push({ src, alt, fileName });
    }
    if (!images.length) throw new Error("Could not find those images' files.");
    return { images, caption };
  };

  const run = async (task) => {
    setBusy(true);
    try {
      await task();
      setClip(null);
      window.getSelection()?.removeAllRanges();
    } catch (error) {
      onStatus({ kind: "error", text: `Could not add the image: ${error.message}` });
    } finally {
      setBusy(false);
    }
  };

  const addImages = () =>
    run(async () => {
      const { images, caption } = await fetchImages(clip.files);
      onAddImage(images, caption);
      onImagesChanged();
    });

  const stackImages = () =>
    run(async () => {
      const { images } = await fetchImages(clip.files);
      onStackImages(images);
      onImagesChanged();
    });

  const words = clip?.paragraphs ? plainOf(clip.paragraphs).split(/\s+/).filter(Boolean).length : 0;
  const linkCount = clip?.paragraphs
    ? clip.paragraphs.flat().filter((runPart) => runPart.style === "link").length
    : 0;
  const imageCount = clip?.files?.length ?? 0;

  return (
    <section className="article-panel">
      <div className="article-bar">
        <button
          type="button"
          className="icon-button"
          title="Back"
          disabled={!backStack.length}
          onClick={() => {
            const previous = backStack[backStack.length - 1];
            setBackStack((stack) => stack.slice(0, -1));
            go(previous, { remember: false });
          }}
        >
          ←
        </button>
        <input
          type="text"
          className="article-link"
          value={draft}
          placeholder="Paste a Wikipedia article link"
          onChange={(event) => setDraft(event.target.value)}
          onPaste={(event) => {
            const pasted = event.clipboardData.getData("text").trim();
            if (!pasted) return;
            event.preventDefault();
            setDraft(pasted);
            go(pasted);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") go(draft);
          }}
        />
        <button
          type="button"
          title={`Back to ${defaultArticleLink(label)}`}
          disabled={link === defaultArticleLink(label)}
          onClick={() => go(defaultArticleLink(label))}
        >
          Reset
        </button>
      </div>
      <div className="article-meta">
        {article?.title && (
          <a href={link} target="_blank" rel="noreferrer">
            {article.title} ↗
          </a>
        )}
        <span className="article-tip">
          Highlight text or click an image to add it · ⌘-click a link to open it here
        </span>
      </div>
      <div className="article-scroll" ref={scrollRef}>
        {article?.loading && <p className="article-note">Loading {article.parsed.title}…</p>}
        {article?.error && <p className="article-note error">{article.error}</p>}
        {article?.html && (
          <div
            className="article-content"
            ref={contentRef}
            onMouseUp={() => setTimeout(readSelection, 0)}
            onKeyUp={readSelection}
            onClick={onContentClick}
            dangerouslySetInnerHTML={{ __html: article.html }}
          />
        )}
        {clip && (
          <div
            className="clip-bar"
            style={{ top: clip.at.top, left: clip.at.left }}
            onMouseDown={(event) => event.preventDefault()}
          >
            {clip.paragraphs?.length > 0 && (
              <>
                <span className="clip-summary">
                  {words} words{linkCount ? ` · ${linkCount} links` : ""}
                  {clip.paragraphs.length > 1 ? ` · ${clip.paragraphs.length} paragraphs` : ""}
                </span>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    onAddQuote(clip.paragraphs);
                    setClip(null);
                    window.getSelection()?.removeAllRanges();
                  }}
                >
                  + Quote
                </button>
                {selectedItem?.type === "quote" && (
                  <button
                    type="button"
                    disabled={busy}
                    title={`Add as new paragraphs at the end of "${selectedItem.id}"`}
                    onClick={() => {
                      onAppendQuote(clip.paragraphs);
                      setClip(null);
                      window.getSelection()?.removeAllRanges();
                    }}
                  >
                    Append to {selectedItem.id}
                  </button>
                )}
              </>
            )}
            {imageCount > 0 && (
              <>
                <button type="button" className="primary" disabled={busy} onClick={addImages}>
                  {busy ? "Downloading…" : imageCount > 1 ? `+ Image (${imageCount} stacked)` : "+ Image"}
                </button>
                {selectedItem?.type === "image" && (
                  <button type="button" disabled={busy} onClick={stackImages}>
                    Stack onto {selectedItem.id}
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label="Close"
              onClick={() => setClip(null)}
            >
              ×
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export default ArticlePanel;
