// The topic tree shown on the Categories screen: four top-level columns,
// each holding topic rooms (leaf labels match topic-catalog.json).
export const TOPICS = [
  {
    label: "Culture",
    children: [
      { label: "Biography", children: ["Biography*", "Women"] },
      "Food and drink",
      "Internet culture",
      "Linguistics",
      "Literature",
      {
        label: "Media",
        children: [
          "Media*",
          "Books",
          "Entertainment",
          "Films",
          "Music",
          "Radio",
          "Software",
          "Television",
          "Video games",
        ],
      },
      "Performing arts",
      "Philosophy and religion",
      "Sports",
      {
        label: "Visual arts",
        children: [
          "Visual arts*",
          "Architecture",
          "Comics and Anime",
          "Fashion",
        ],
      },
    ],
  },
  {
    label: "Geography",
    children: [
      "Geographical",
      {
        label: "Regions",
        children: [
          {
            label: "Africa",
            children: [
              "Africa*",
              "Central Africa",
              "Eastern Africa",
              "Northern Africa",
              "Southern Africa",
              "Western Africa",
            ],
          },
          {
            label: "Americas",
            children: ["Central America", "North America", "South America"],
          },
          {
            label: "Asia",
            children: [
              "Asia*",
              "Central Asia",
              "East Asia",
              "North Asia",
              "South Asia",
              "Southeast Asia",
              "West Asia",
            ],
          },
          {
            label: "Europe",
            children: [
              "Europe*",
              "Eastern Europe",
              "Northern Europe",
              "Southern Europe",
              "Western Europe",
            ],
          },
          "Oceania",
        ],
      },
    ],
  },
  {
    label: "History and Society",
    children: [
      "Business and economics",
      "Education",
      "History",
      "Military and warfare",
      "Politics and government",
      "Society",
      "Transportation",
    ],
  },
  {
    label: "STEM",
    children: [
      "STEM*",
      "Biology",
      "Chemistry",
      "Computing",
      "Earth and environment",
      "Engineering",
      "Libraries & Information",
      "Mathematics",
      "Medicine & Health",
      "Physics",
      "Space",
      "Technology",
    ],
  },
];
