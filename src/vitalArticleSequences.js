// Sequence content lives separately from the renderer so every vital article
// can have its own Wikipedia excerpts and images without adding component
// logic. Materials can be added one article at a time.
//
// Text item:
// {
//   type: "quote",
//   paragraphs: [
//     [
//       { text: "Ordinary text. " },
//       { text: "Wikipedia-style link", style: "link" },
//       { text: "Italic text", style: "emphasis" },
//       { text: "Bold text", style: "strong" },
//     ],
//   ],
//   layout: { top: "8%", left: "5%", width: "58%", rotate: "-1deg" },
// }
//
// Image item:
// {
//   type: "image",
//   src: "/sequence-images/example.jpg",
//   alt: "A useful description of the image",
//   caption: [{ text: "Caption with a " }, { text: "blue link", style: "link" }],
//   layout: { top: "28%", right: "5%", width: "30%", rotate: "2deg" },
// }
const humanImage = (filename) =>
  `${import.meta.env.BASE_URL}vital-sequences/human/${filename}`;

export const VITAL_ARTICLE_SEQUENCES = Object.freeze({
  Human: [
    {
      id: "human-introduction",
      type: "quote",
      paragraphs: [
        [
          { text: "Humans", style: "strong" },
          { text: " (" },
          { text: "Homo sapiens", style: "emphasis" },
          {
            text: ", meaning 'thinking man' or 'wise man', and collectively referred to as 'mankind' or 'humanity') are the most abundant and widespread ",
          },
          { text: "species", style: "link" },
          { text: " of " },
          { text: "primates", style: "link" },
          { text: ", characterized by " },
          { text: "bipedalism", style: "link" },
          {
            text: ", minimal body hair, and large, complex brains enabling the development of advanced ",
          },
          { text: "technology", style: "link" },
          { text: ", " },
          { text: "culture", style: "link" },
          { text: ", and " },
          { text: "language", style: "link" },
          { text: "." },
        ],
      ],
      layout: {
        top: "4%",
        left: "3%",
        width: "72%",
        rotate: "-0.7deg",
      },
    },
    {
      id: "akha-couple",
      type: "image",
      src: humanImage("akha-couple.jpg"),
      alt: "An adult Akha couple in northern Thailand",
      caption: [
        { text: "Male", style: "link" },
        { text: " (left) and " },
        { text: "female", style: "link" },
        { text: " (right) adult humans of the " },
        { text: "Akha people", style: "link" },
        {
          text: " in northern Thailand. The male is carrying the stem of a banana plant, which will be fed to their pigs.",
        },
      ],
      layout: {
        top: "18%",
        right: "4%",
        width: "25%",
        rotate: "1.4deg",
      },
    },
    {
      id: "curiosity",
      type: "quote",
      paragraphs: [
        [
          { text: "Curiosity", style: "link" },
          {
            text: " and the human desire to understand and influence the environment have motivated humanity's development of ",
          },
          { text: "art", style: "link" },
          { text: ", " },
          { text: "science", style: "link" },
          { text: ", " },
          { text: "philosophy", style: "link" },
          { text: ", " },
          { text: "religion", style: "link" },
          { text: ", " },
          { text: "mythology", style: "link" },
          { text: ", and other fields of knowledge." },
        ],
      ],
      layout: {
        bottom: "5%",
        left: "5%",
        width: "60%",
        rotate: "0.8deg",
      },
    },
    {
      id: "neowise",
      type: "image",
      src: humanImage("neowise.jpg"),
      alt: "Comet NEOWISE above a person using a telescope",
      caption: [
        { text: "Space", style: "link" },
        { text: " and " },
        { text: "telescopes", style: "link" },
        { text: " have been a quintessential symbol for " },
        { text: "curiosity", style: "link" },
        { text: "." },
      ],
      layout: {
        top: "3%",
        right: "15%",
        width: "40%",
        rotate: "-1.2deg",
      },
    },
    {
      id: "human-mind",
      type: "quote",
      paragraphs: [
        [
          { text: "The " },
          { text: "human mind", style: "link" },
          { text: " is capable of " },
          { text: "introspection", style: "link" },
          { text: " (" },
          { text: "metacognition", style: "link" },
          { text: "), private thought, " },
          { text: "imagination", style: "link" },
          { text: ", " },
          { text: "volition", style: "link" },
          { text: ", and forming views on existence." },
        ],
      ],
      layout: {
        top: "34%",
        left: "13%",
        width: "65%",
        rotate: "-1.5deg",
      },
    },
    {
      id: "childbirth",
      type: "quote",
      paragraphs: [
        [
          { text: "Human childbirth", style: "link" },
          {
            text: " is dangerous, with a high risk of complications and death. Both the mother and the father typically provide care for human offspring, who are helpless at birth.",
          },
        ],
      ],
      layout: {
        bottom: "4%",
        right: "4%",
        width: "58%",
        rotate: "1deg",
      },
    },
    {
      id: "children",
      type: "image",
      images: [
        {
          src: humanImage("child-boy.png"),
          alt: "A boy holding a bowl",
        },
        {
          src: humanImage("child-girl.png"),
          alt: "A girl making peace signs with both hands",
        },
      ],
      caption: [
        { text: "Boy and girl before " },
        { text: "puberty", style: "link" },
        { text: " (" },
        { text: "children", style: "link" },
        { text: ")" },
      ],
      layout: {
        top: "5%",
        left: "3%",
        width: "24%",
        rotate: "-0.8deg",
      },
    },
    {
      id: "genetic-similarity",
      type: "quote",
      paragraphs: [
        [
          {
            text: "While no humans – not even monozygotic twins – are genetically identical,",
          },
          { text: "[175]", style: "link" },
          {
            text: " two humans on average will have a genetic similarity of 99.5%-99.9%.",
          },
        ],
      ],
      layout: {
        top: "14%",
        right: "3%",
        width: "64%",
        rotate: "0.7deg",
      },
    },
    {
      id: "hair-colors",
      type: "image",
      src: humanImage("hair-colors.jpg"),
      alt: "A collage showing five human hair colors",
      caption: [
        {
          text: "A variety of human hair colors; from top left, clockwise: ",
        },
        { text: "black", style: "link" },
        { text: ", " },
        { text: "brown", style: "link" },
        { text: ", " },
        { text: "blonde", style: "link" },
        { text: ", " },
        { text: "white", style: "link" },
        { text: ", " },
        { text: "red", style: "link" },
      ],
      layout: {
        bottom: "1%",
        left: "34%",
        width: "25%",
        rotate: "-1.1deg",
      },
    },
    {
      id: "hunter-gatherers",
      type: "quote",
      paragraphs: [
        [
          { text: "Early humans", style: "link" },
          { text: " were " },
          { text: "hunter-gatherers", style: "link" },
          { text: ", before the invention of " },
          { text: "agriculture", style: "link" },
          { text: " and " },
          { text: "domestication of animals", style: "link" },
          { text: " led to permanent settlement in the " },
          { text: "Fertile Crescent", style: "link" },
          { text: " and other " },
          { text: "cradles of civilization", style: "link" },
          { text: "." },
        ],
      ],
      layout: {
        top: "7%",
        left: "5%",
        width: "64%",
      },
    },
    {
      id: "lucy-skeleton",
      type: "image",
      src: humanImage("lucy-skeleton.jpg"),
      alt: "A reconstruction of the Lucy skeleton in a museum display",
      caption: [
        { text: "Reconstruction of " },
        { text: "Lucy", style: "link" },
        { text: ", the first " },
        { text: "Australopithecus afarensis", style: "link" },
        { text: " skeleton found" },
      ],
      layout: {
        top: "4%",
        right: "4%",
        width: "24%",
      },
    },
    {
      id: "environmental-destruction",
      type: "quote",
      paragraphs: [
        [
          { text: "This " },
          { text: "expansion", style: "link" },
          { text: ", combined with " },
          { text: "industrialization", style: "link" },
          { text: ", has led to " },
          { text: "environmental destruction", style: "link" },
          { text: " and " },
          { text: "pollution", style: "link" },
          {
            text: " that significantly contributes to the ongoing ",
          },
          { text: "mass extinction", style: "link" },
          { text: " of many other forms of life." },
        ],
      ],
      layout: {
        bottom: "3%",
        left: "3%",
        width: "65%",
      },
    },
    {
      id: "bison-skulls",
      type: "image",
      src: humanImage("bison-skulls.jpg"),
      alt: "Two men standing beside a large pile of American bison skulls",
      caption: [
        {
          text: "Two men next to a pile of ",
        },
        { text: "American bison", style: "link" },
        {
          text: " skulls awaiting industrial processing and conversion into fertilizer in the United States, in 1892.",
        },
      ],
      layout: {
        top: "18%",
        left: "6%",
        width: "45%",
      },
    },
    {
      id: "adaptability",
      type: "quote",
      paragraphs: [
        [
          {
            text: "Humans are one of the most adaptable species, despite having a low or narrow tolerance for many of the Earth's ",
          },
          { text: "extreme environments", style: "link" },
          { text: "." },
        ],
      ],
      layout: {
        top: "37%",
        right: "4%",
        width: "60%",
      },
    },
    {
      id: "family-love",
      type: "image",
      src: humanImage("family-love.jpg"),
      alt: "A parent kissing a baby on the cheek",
      caption: [
        { text: "Human parents often display " },
        { text: "familial love", style: "link" },
        { text: " for their children." },
      ],
      layout: {
        bottom: "2%",
        right: "6%",
        width: "42%",
      },
    },
  ],
});

export function getVitalArticleSequence(label) {
  const sequence = VITAL_ARTICLE_SEQUENCES[label];
  return Array.isArray(sequence) && sequence.length > 0 ? sequence : null;
}

