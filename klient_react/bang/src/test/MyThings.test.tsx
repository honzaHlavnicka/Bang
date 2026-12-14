import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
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

function DroppableInspector({
    onInspect,
}: {
    onInspect: (info: { exists: boolean; disabled: boolean; hasNode: boolean }) => void;
}) {
    const { droppableContainers } = useDndContext();
    const container = droppableContainers.get("InPlayCards");
    onInspect({
        exists: Boolean(container),
        disabled: Boolean(container?.disabled),
        hasNode: Boolean(container?.node.current),
    });
    return null;
}

function renderMyThings(
    overrides: Partial<GameStateType> = {},
    onInspect: (info: { exists: boolean; disabled: boolean; hasNode: boolean }) => void = () => {}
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
        handCards: [{ id: 10, image: "bang", name: "Bang!", isPlayable: true, isPutInPlayable: true }],
        inPlayCards: [],
        ...overrides,
    };

    const noop = vi.fn();

    return render(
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
            <DialogContext.Provider value={{ dialog: null, openDialog: noop, closeDialog: noop }}>
                <ZoomProvider>
                    <DndContext>
                        <MyThings />
                        <DroppableInspector onInspect={onInspect} />
                    </DndContext>
                </ZoomProvider>
            </DialogContext.Provider>
        </GameContext.Provider>
    );
}

describe("MyThings InPlayCards dropzone", () => {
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

    it("na desktopu registruje aktivní dropzónu InPlayCards s připojeným DOM elementem", async () => {
        setViewport(1280, 900);
        let latest = { exists: false, disabled: true, hasNode: false };

        renderMyThings({}, (info) => {
            latest = info;
        });

        await waitFor(() => {
            expect(latest.exists).toBe(true);
            expect(latest.disabled).toBe(false);
            expect(latest.hasNode).toBe(true);
        });
    });

    it("na mobilu registruje aktivní dropzónu InPlayCards s připojeným DOM elementem", async () => {
        setViewport(390, 844);
        let latest = { exists: false, disabled: true, hasNode: false };

        renderMyThings({}, (info) => {
            latest = info;
        });

        await waitFor(() => {
            expect(latest.exists).toBe(true);
            expect(latest.disabled).toBe(false);
            expect(latest.hasNode).toBe(true);
        });
    });
});
