import { createContext } from "react";

// What the player holds now, by resource: knowledge, reasoning, wisdom and
// each category currency's id. Cost displays read it to bold the parts of
// a price the player can already pay (see CostPart in ShopCard.jsx).
export const BalancesContext = createContext(null);
