// Rooms: containers the player puts Autos in. Each room is assigned to one
// category ("general" opens any article; otherwise a topic id from
// topic-catalog.json) and holds up to `roomAutoLimit(room)` Autos: the base
// limit plus the room's own capacity upgrades (`upgrades`, left out while
// none are bought). A bought room
// starts with no category (null) until the player chooses one; it becomes
// Everything if Autos arrive first.
//
// Crawl state still lives per category (session.rooms), so two rooms on the
// same category share one crawl and their Autos add up. A category's `autos`
// is always derived from the rooms assigned to it.

export const EVERYTHING = "general";
export const BASE_ROOM_AUTO_LIMIT = 10;
export const MAX_AUTO_UPGRADES = 20;
// Autos needed before the Rooms tab is revealed and categories unlock.
export const ROOMS_REVEAL_AUTOS = 5;

const ROOM_STARTING_COST = 500;
const ROOM_COST_MULTIPLIER = 1.5;
const MAX_AUTO_STARTING_COST = 2_000;
const MAX_AUTO_COST_MULTIPLIER = 1.6;

export function createAutoRoom(id, autos = 0, category = EVERYTHING) {
  return { id, category, autos };
}

// Rooms holding Autos without a chosen category open Everything, unless the
// player still has categories to pick from for them.
export function claimEmptyCategories(autoRooms) {
  for (const room of autoRooms) {
    if (room.category === null && room.autos > 0 && !room.choices) {
      room.category = EVERYTHING;
    }
  }
  return autoRooms;
}

export function autoRoomName(room) {
  return `Room ${room.id}`;
}

// Knowledge cost of the room that would bring the total to `roomCount + 1`.
export function nextRoomCost(roomCount) {
  return Math.round(
    ROOM_STARTING_COST * ROOM_COST_MULTIPLIER ** Math.max(0, roomCount - 1),
  );
}

export function maxAutoCard(number) {
  return {
    id: `room-max-auto-${number}`,
    title: "+1 Room Capacity",
    category: "room-max-auto",
    cost: Math.round(
      MAX_AUTO_STARTING_COST * MAX_AUTO_COST_MULTIPLIER ** (number - 1),
    ),
    ...(number > 1 ? { prev: `room-max-auto-${number - 1}` } : {}),
  };
}

// Capacity upgrades bought for one room.
export function roomUpgrades(room) {
  return room.upgrades ?? 0;
}

// The next capacity upgrade for a room, or null once all of them are bought.
// Every room's upgrades cost the same, whatever the other rooms hold.
export function nextRoomCapacityCard(room) {
  const bought = roomUpgrades(room);
  return bought < MAX_AUTO_UPGRADES ? maxAutoCard(bought + 1) : null;
}

export function roomAutoLimit(room) {
  return BASE_ROOM_AUTO_LIMIT + roomUpgrades(room);
}

// Room Capacity upgrades bought before they were per room, when each one
// raised every room's limit. Saves from then give each room that many.
export function legacyMaxAutoUpgrades(purchasedItems = {}) {
  let count = 0;
  while (count < MAX_AUTO_UPGRADES && purchasedItems[`room-max-auto-${count + 1}`]) {
    count += 1;
  }
  return count;
}

export function assignedAutos(autoRooms) {
  return autoRooms.reduce((total, room) => total + room.autos, 0);
}

// Autos the rooms can hold in total.
export function autoCapacity(autoRooms) {
  return autoRooms.reduce((total, room) => total + roomAutoLimit(room), 0);
}

// Puts unassigned Autos into rooms with space, first room first.
export function fillAutoRooms(autoRooms, totalAutos) {
  let spare = totalAutos - assignedAutos(autoRooms);
  for (const room of autoRooms) {
    if (spare <= 0) break;
    const added = Math.min(spare, Math.max(0, roomAutoLimit(room) - room.autos));
    room.autos += added;
    spare -= added;
  }
  return autoRooms;
}

// Makes saved rooms valid: known categories, at most their limit of Autos
// each and no more Autos assigned than owned (the last rooms give theirs up
// first). Autos owned beyond those in rooms stay unassigned, except in saves
// from before rooms existed, whose Autos are all put into rooms. Rooms saved
// without upgrades get `legacyUpgrades`, the capacity bought for every room
// before upgrades were per room.
export function normalizeAutoRooms(
  autoRooms,
  { totalAutos, categories, legacyUpgrades = 0 },
) {
  const legacy = !Array.isArray(autoRooms);
  const rooms = Array.isArray(autoRooms) ? autoRooms : [];
  const seen = new Set();
  const normalized = [];
  for (const room of rooms) {
    if (
      room === null ||
      typeof room !== "object" ||
      !Number.isInteger(room.id) ||
      room.id < 1 ||
      seen.has(room.id)
    ) {
      continue;
    }
    seen.add(room.id);
    const choices =
      room.category === null && Array.isArray(room.choices)
        ? room.choices
            .filter(
              (choice) =>
                choice !== null &&
                typeof choice === "object" &&
                typeof choice.category === "string" &&
                typeof choice.title === "string" &&
                !categories.has(choice.category),
            )
            .map(({ category, title }) => ({ category, title }))
        : [];
    const upgrades = Math.min(
      MAX_AUTO_UPGRADES,
      Number.isInteger(room.upgrades) && room.upgrades > 0
        ? room.upgrades
        : room.upgrades === undefined
        ? legacyUpgrades
        : 0,
    );
    const limit = BASE_ROOM_AUTO_LIMIT + upgrades;
    normalized.push({
      ...(choices.length > 0 ? { choices } : {}),
      id: room.id,
      category:
        room.category === null
          ? null
          : typeof room.category === "string" && categories.has(room.category)
          ? room.category
          : EVERYTHING,
      autos:
        Number.isInteger(room.autos) && room.autos > 0
          ? Math.min(room.autos, limit)
          : 0,
      ...(upgrades > 0 ? { upgrades } : {}),
    });
  }
  if (normalized.length === 0) {
    const room = createAutoRoom(1);
    if (legacyUpgrades > 0) room.upgrades = Math.min(MAX_AUTO_UPGRADES, legacyUpgrades);
    normalized.push(room);
  }
  let excess = assignedAutos(normalized) - totalAutos;
  for (let index = normalized.length - 1; index >= 0 && excess > 0; index -= 1) {
    const removed = Math.min(excess, normalized[index].autos);
    normalized[index].autos -= removed;
    excess -= removed;
  }
  // Every Auto must fit in a room: older saves with more Autos than their
  // rooms hold get extra rooms for the rest.
  while (autoCapacity(normalized) < totalAutos) {
    const id = Math.max(...normalized.map((room) => room.id)) + 1;
    normalized.push(createAutoRoom(id));
  }
  if (legacy) fillAutoRooms(normalized, totalAutos);
  return claimEmptyCategories(normalized);
}

// Sets each category's Autos to the sum of the rooms assigned to it.
export function applyCategoryAutos(categoryStates, autoRooms) {
  for (const state of Object.values(categoryStates)) {
    state.autos = 0;
  }
  for (const room of autoRooms) {
    if (room.category === null) continue;
    const state = categoryStates[room.category] ?? categoryStates[EVERYTHING];
    state.autos += room.autos;
  }
}
