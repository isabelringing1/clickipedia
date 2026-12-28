// How wide an event image is shown beside the description: an article
// thumbnail's default width. An image's own displayWidth, if it has one,
// sets how wide it shows instead, beside the description or under it.
export const SIDE_IMAGE_WIDTH = 220;
// An image this many times wider than tall (a strip, like Counting's bone)
// goes under the description instead.
export const STRIP_IMAGE_RATIO = 2;

// How an image is laid out in an event's box: { side, width, src }: beside
// the description or under it, how wide, and which file to show (the 2x
// one when it is shown wider than the 1x one, so it stays sharp).
export function imageLayout(image) {
  const side = image.width < image.height * STRIP_IMAGE_RATIO;
  const width =
    image.displayWidth > 0
      ? Math.round(image.displayWidth)
      : side
        ? Math.min(image.width, SIDE_IMAGE_WIDTH)
        : image.width;
  const larger = image.srcSet?.split(/\s+/)[0];
  const src = width > image.width && larger ? larger : image.src;
  return { side, width, src };
}
