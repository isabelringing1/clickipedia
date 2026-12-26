// The ten Level 1 vital articles behind the Epiphanies: each one's name,
// color and icon, shown on the diagram and in its understand sequence.
import HumanIcon from "./assets/vital-human.png";
import LifeIcon from "./assets/vital-life.png";
import HumanHistoryIcon from "./assets/vital-human-history.png";
import MathematicsIcon from "./assets/vital-mathematics.png";
import SocietyIcon from "./assets/vital-society.png";
import EarthIcon from "./assets/vital-earth.png";
import TechnologyIcon from "./assets/vital-technology.png";
import PhilosophyIcon from "./assets/vital-philosophy.png";
import CultureIcon from "./assets/vital-culture.png";
import ScienceIcon from "./assets/vital-science.png";

export const VITAL_ARTICLES = [
  { label: "Human", color: "#ff4f5c", icon: HumanIcon, iconFillsNode: true },
  {
    label: "Human History",
    color: "#ff6900",
    icon: HumanHistoryIcon,
    iconFillsNode: true,
  },
  {
    label: "Philosophy",
    color: "#aaa500",
    icon: PhilosophyIcon,
    iconFillsNode: true,
  },
  { label: "Life", color: "#00b800", icon: LifeIcon, iconFillsNode: true },
  {
    label: "Science",
    color: "#09aa96",
    icon: ScienceIcon,
    iconFillsNode: true,
  },
  { label: "Earth", color: "#129bea", icon: EarthIcon, iconFillsNode: true },
  {
    label: "Technology",
    color: "#7385f2",
    icon: TechnologyIcon,
    iconFillsNode: true,
  },
  {
    label: "Culture",
    color: "#ea5fea",
    icon: CultureIcon,
    iconFillsNode: true,
  },
  {
    label: "Society",
    color: "#ae6aeb",
    icon: SocietyIcon,
    iconFillsNode: true,
  },
  {
    label: "Mathematics",
    color: "#fc388c",
    icon: MathematicsIcon,
    iconFillsNode: true,
  },
];
