export function cardForRoom(card, roomId, roomLabel) {
  if (card.category !== "auto") {
    return card;
  }
  const autoNumber = card.id.split("-").at(-1);
  const category = roomId === "general" ? "" : `${roomLabel} `;
  return {
    ...card,
    title: `${category}Auto ${autoNumber}`,
    desc: `Opens 1 new ${category}article every 5 seconds.`,
  };
}
