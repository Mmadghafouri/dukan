/** The product card that was just pressed: its picture moves to the product page. */
type OpenedCard = { slug: string; image: string; transitionName: string };

let opened: OpenedCard | undefined;

export function setOpenedCard(card: OpenedCard | undefined) {
  opened = card;
}

/** Without a slug: whatever was pressed last, for the skeleton shown before the URL is read. */
export function openedCard(slug?: string) {
  return slug === undefined || opened?.slug === slug ? opened : undefined;
}
