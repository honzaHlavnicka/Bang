import type { CardType } from "./GameContext";

/**
 * Determines whether dropping the given card onto a dropzone makes sense
 * based on the card's `isPlayable` and `isPutInPlayable` flags.
 *
 * - "fire": always valid (any card can be discarded)
 * - "discardPile": valid only when `card.isPlayable` is true
 * - "InPlayCards", "InPlayCardsProfile", "player-*": valid only when `card.isPutInPlayable` is true
 */
export function canDropCardOnTarget(
    card: Pick<CardType, "isPlayable" | "isPutInPlayable"> | null | undefined,
    targetId: string | number | null | undefined
): boolean {
    if (!card || targetId == null) {
        return true;
    }

    const id = String(targetId);

    if (id === "fire") {
        return true;
    }

    if (id === "discardPile") {
        return Boolean(card.isPlayable);
    }

    if (id === "InPlayCards" || id === "InPlayCardsProfile" || id.startsWith("player-")) {
        return Boolean(card.isPutInPlayable);
    }

    return true;
}
