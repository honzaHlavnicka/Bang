import { describe, it, expect } from "vitest";
import { canDropCardOnTarget } from "../modules/cardDropRules";

describe("canDropCardOnTarget", () => {
    const playableOnly = { isPlayable: true, isPutInPlayable: false };
    const putInPlayOnly = { isPlayable: false, isPutInPlayable: true };
    const neither = { isPlayable: false, isPutInPlayable: false };
    const both = { isPlayable: true, isPutInPlayable: true };

    it("oheň (fire) přijímá každou kartu", () => {
        expect(canDropCardOnTarget(playableOnly, "fire")).toBe(true);
        expect(canDropCardOnTarget(putInPlayOnly, "fire")).toBe(true);
        expect(canDropCardOnTarget(neither, "fire")).toBe(true);
        expect(canDropCardOnTarget(both, "fire")).toBe(true);
    });

    it("odhazovací balíček (discardPile) vyžaduje isPlayable", () => {
        expect(canDropCardOnTarget(playableOnly, "discardPile")).toBe(true);
        expect(canDropCardOnTarget(both, "discardPile")).toBe(true);
        expect(canDropCardOnTarget(putInPlayOnly, "discardPile")).toBe(false);
        expect(canDropCardOnTarget(neither, "discardPile")).toBe(false);
    });

    it("vyložené karty (InPlayCards, InPlayCardsProfile) a protihráči (player-*) vyžadují isPutInPlayable", () => {
        for (const target of ["InPlayCards", "InPlayCardsProfile", "player-1", "player-42"]) {
            expect(canDropCardOnTarget(putInPlayOnly, target)).toBe(true);
            expect(canDropCardOnTarget(both, target)).toBe(true);
            expect(canDropCardOnTarget(playableOnly, target)).toBe(false);
            expect(canDropCardOnTarget(neither, target)).toBe(false);
        }
    });

    it("mimo dropzónu (null / undefined) vrací true (neutrální stav)", () => {
        expect(canDropCardOnTarget(neither, null)).toBe(true);
        expect(canDropCardOnTarget(neither, undefined)).toBe(true);
        expect(canDropCardOnTarget(null, "discardPile")).toBe(true);
    });
});
