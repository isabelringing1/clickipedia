import { describe, expect, it } from "vitest";
import { doubleThumbUrl, imageFiles, parseWikiImageLink } from "./wikiImageLink.js";

describe("parseWikiImageLink", () => {
  it("reads upload.wikimedia.org thumbnails and files", () => {
    expect(
      parseWikiImageLink(
        "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/Campfire_Pinecone.png/250px-Campfire_Pinecone.png",
      ),
    ).toEqual({ lang: "en", fileName: "Campfire Pinecone.png", article: null });
    expect(
      parseWikiImageLink(
        "https://upload.wikimedia.org/wikipedia/commons/2/23/Image-Al-Kit%C4%81b.jpg",
      ).fileName,
    ).toBe("Image-Al-Kitāb.jpg");
  });

  it("reads file pages and an article's media viewer", () => {
    expect(parseWikiImageLink("https://en.wikipedia.org/wiki/File:Foo_bar.jpg")).toEqual({
      lang: "en",
      fileName: "Foo bar.jpg",
      article: null,
    });
    expect(
      parseWikiImageLink("https://commons.wikimedia.org/wiki/File:Foo.jpg").fileName,
    ).toBe("Foo.jpg");
    expect(
      parseWikiImageLink("https://en.m.wikipedia.org/wiki/Stone_Age#/media/File:Axe.jpg"),
    ).toEqual({ lang: "en", fileName: "Axe.jpg", article: "Stone Age" });
  });

  it("reads links from other languages' Wikipedias", () => {
    expect(
      parseWikiImageLink("https://de.wikipedia.org/wiki/Gentechnik#/media/Datei:GFP_Mice_01.jpg"),
    ).toEqual({ lang: "de", fileName: "GFP Mice 01.jpg", article: "Gentechnik" });
    expect(parseWikiImageLink("https://de.wikipedia.org/wiki/Datei:GFP_Mice_01.jpg")).toEqual({
      lang: "de",
      fileName: "GFP Mice 01.jpg",
      article: null,
    });
    expect(
      parseWikiImageLink("https://fr.wikipedia.org/wiki/Feu#/media/Fichier:X.jpg"),
    ).toEqual({ lang: "fr", fileName: "X.jpg", article: "Feu" });
    expect(
      parseWikiImageLink("https://upload.wikimedia.org/wikipedia/de/a/ab/Lokal.jpg").lang,
    ).toBe("de");
  });

  it("refuses anything else", () => {
    expect(parseWikiImageLink("https://en.wikipedia.org/wiki/Campfire")).toBeNull();
    expect(
      parseWikiImageLink("https://en.wikipedia.org/wiki/Star_Wars:_Episode_IV"),
    ).toBeNull();
    expect(parseWikiImageLink("https://example.com/a.png")).toBeNull();
    expect(parseWikiImageLink("not a link")).toBeNull();
  });
});

describe("imageFiles", () => {
  it("uses a 250px thumbnail with its 500px one for 2x", () => {
    const thumb =
      "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/X.png/250px-X.png";
    expect(doubleThumbUrl(thumb)).toBe(thumb.replace("250px", "500px"));
    expect(
      imageFiles({
        url: "https://upload.wikimedia.org/wikipedia/commons/0/0f/X.png",
        width: 1000,
        height: 1332,
        thumburl: thumb,
        thumbwidth: 250,
        thumbheight: 333,
      }),
    ).toEqual({
      src: thumb,
      srcSet: `${thumb.replace("250px", "500px")} 2x`,
      width: 250,
      height: 333,
    });
  });

  it("uses a small file as it is", () => {
    expect(
      imageFiles({
        url: "https://upload.wikimedia.org/wikipedia/commons/d/d1/I.png",
        width: 200,
        height: 90,
        thumburl: "https://upload.wikimedia.org/x",
        thumbwidth: 200,
      }),
    ).toEqual({
      src: "https://upload.wikimedia.org/wikipedia/commons/d/d1/I.png",
      width: 200,
      height: 90,
    });
  });

  it("drops the API's tracking query and thumb host", () => {
    const files = imageFiles({
      url: "https://upload.wikimedia.org/wikipedia/commons/0/0f/X.png?utm_source=en.wikipedia.org&utm_content=original",
      width: 400,
      height: 533,
      thumburl:
        "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0f/X.png/250px-X.png?utm_source=en.wikipedia.org",
      thumbwidth: 250,
      thumbheight: 333,
    });
    expect(files.src).toBe(
      "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/X.png/250px-X.png",
    );
    expect(files.srcSet).toBe("https://upload.wikimedia.org/wikipedia/commons/0/0f/X.png 2x");
  });
});
