// Shared by the game's sequence overlay and the dev-only sequence editor.

// Quotes render narrower than the width their layout asks for.
export const QUOTE_WIDTH_SCALE = 0.8;

// Image paths in the sequence data are relative to public/ unless they start
// with a scheme or "/".
export function resolveSequenceImage(src, base = import.meta.env.BASE_URL) {
  if (!src || /^([a-z]+:|\/)/i.test(src)) {
    return src;
  }
  return `${base}${src}`;
}

export function resolveSequenceItem(item, base = import.meta.env.BASE_URL) {
  if (item.type !== "image") {
    return item;
  }
  const resolved = { ...item };
  if (item.src) {
    resolved.src = resolveSequenceImage(item.src, base);
  }
  if (item.images) {
    resolved.images = item.images.map((image) => ({
      ...image,
      src: resolveSequenceImage(image.src, base),
    }));
  }
  return resolved;
}
