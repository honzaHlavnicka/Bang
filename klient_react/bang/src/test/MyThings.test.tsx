import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DndContext, useDndContext } from "@dnd-kit/core";
import MyThings from "../components/game/MyThings";
import { GameContext, gameStateDefault, type GameStateType } from "../modules/GameContext";
import { DialogContext } from "../modules/DialogContext";
import { ZoomProvider } from "../modules/ZoomContext";

function setViewport(width: number, height: number) {
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: width });
    Object.defineProperty(window, "innerHeight", { writable: true, configurable: true, value: height });
    window.dispatchEvent(new Event("resize"));
}

type DroppableInfo = {
    inPlay: { exists: boolean; disabled: boolean; hasNode: boolean };
    profile: { exists: boolean; disabled: boolean; hasNode: boolean };
};

function DroppableInspector({
    onInspect,
}: {
    onInspect: (info: DroppableInfo) => void;
}) {
    const { droppableContainers } = useDndContext();
    const inPlay = droppableContainers.get("InPlayCards");
    const profile = droppableContainers.get("InPlayCardsProfile");
    onInspect({
        inPlay: {
            exists: Boolean(inPlay),
            disabled: Boolean(inPlay?.disabled),
            hasNode: Boolean(inPlay?.node.current),
        },
        profile: {
            exists: Boolean(profile),
            disabled: Boolean(profile?.disabled),
            hasNode: Boolean(profile?.node.current),
        },
    });
    return null;
}

function renderMyThings(
    overrides: Partial<GameStateType> = {},
    onInspect: (info: DroppableInfo) => void = () => {},
    openDialog = vi.fn()
) {
    const gameState: GameStateType = {
        ...gameStateDefault,
        inGame: true,
        gameStarted: true,
        playerId: 1,
        turnPlayerId: 1,
        name: "Sheriff",
        role: "SERIF",
        character: "BART_CASSIDY",
        health: 4,
        handCards: [{ id: 10, image: "catBalou", name: "Cat Balou", isPlayable: true, isPutInPlayable: false }],
        inPlayCards: [],
        ...overrides,
    };

    const noop = vi.fn();

    return {
        openDialog,
        ...render(
            <GameContext.Provider
                value={{
                    gameState,
                    isConnected: true,
                    connectToGame: noop,
                    changePlayerName: noop,
                    startGame: noop,
                    endTurn: noop,
                    chooseCharacter: noop,
                    createGame: noop,
                    drawCard: noop,
                    playCard: noop,
                    returnToGame: noop,
                    fireCard: noop,
                    putCardInPlay: noop,
                    putCardInPlayOnPlayer: noop,
                    clickUIButton: noop,
                    startNewGameAndDeleteThisOne: noop,
                    kickPlayer: noop,
                    setGameConfigValue: noop,
                    addBot: noop,
                }}
            >
                <DialogContext.Provider value={{ dialog: null, openDialog, closeDialog: noop }}>
                    <ZoomProvider>
                        <DndContext>
                            <MyThings />
                            <DroppableInspector onInspect={onInspect} />
                        </DndContext>
                    </ZoomProvider>
                </DialogContext.Provider>
            </GameContext.Provider>
        ),
    };
}

describe("MyThings InPlayCards dropzone a chování PC vs mobil", () => {
    beforeEach(() => {
        Object.defineProperty(window, "matchMedia", {
            writable: true,
            configurable: true,
            value: vi.fn().mockImplementation((query: string) => ({
                matches: false,
                media: query,
                onchange: null,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
                addListener: vi.fn(),
                removeListener: vi.fn(),
                dispatchEvent: vi.fn(),
            })),
        });
    });

    it("na desktopu registruje aktivní dropzóny InPlayCards i InPlayCardsProfile a neotevírá klikací menu", async () => {
        setViewport(1280, 900);
        let latest: DroppableInfo = {
            inPlay: { exists: false, disabled: true, hasNode: false },
            profile: { exists: false, disabled: true, hasNode: false },
        };

        const { openDialog } = renderMyThings({}, (info) => {
            latest = info;
        });

        await waitFor(() => {
            expect(latest.inPlay).toEqual({ exists: true, disabled: false, hasNode: true });
            expect(latest.profile).toEqual({ exists: true, disabled: false, hasNode: true });
        });

        fireEvent.click(screen.getByAltText("catBalou"));
        expect(openDialog).not.toHaveBeenCalled();
    });

    it("na mobilu registruje aktivní dropzónu InPlayCards a po klepnutí na Cat Balou nabídne i odehrání", async () => {
        setViewport(390, 844);
        let latest: DroppableInfo = {
            inPlay: { exists: false, disabled: true, hasNode: false },
            profile: { exists: false, disabled: true, hasNode: false },
        };

        const { openDialog } = renderMyThings({}, (info) => {
            latest = info;
        });

        await waitFor(() => {
            expect(latest.inPlay).toEqual({ exists: true, disabled: false, hasNode: true });
            expect(latest.profile.exists).toBe(false);
        });

        fireEvent.click(screen.getByAltText("catBalou"));
        expect(openDialog).toHaveBeenCalledTimes(1);
        const dialogArg = openDialog.mock.calls[0][0];
        expect(dialogArg.data.actions.map((a: { id: number }) => a.id)).toContain(0);
        expect(dialogArg.data.actions.map((a: { id: number }) => a.id)).toContain(1);
    });

    it("neoznačí hráče jako na tahu, když jsou playerId i turnPlayerId null", () => {
        setViewport(1280, 900);
        const { container } = renderMyThings({ playerId: null, turnPlayerId: null });
        expect(container.querySelector(".my-turn-active")).toBeNull();
    });
});
