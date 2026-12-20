import React, { useEffect, useState, useRef, useCallback } from "react";
import { GameContext, gameStateDefault } from "./GameContext";
import type { GameStateType } from "./GameContext";
import { handleGameMessage, resetGameState, markPendingRejoin, connectToGame, changePlayerName, chooseCharacter, createGame, startGame, playCard, drawCard, returnToGame, endTurn, fireCard, putCardInPlay, putCardInPlayOnPlayer, clickUIButton, startNewGameAndDeleteThisOne, kickPlayer, sendGameConfigChange, addBot } from "./gameActions";
import toast from "react-hot-toast";
import { useDialog } from "./DialogContext";
import { notify } from "./notify";
import { useTranslation } from "react-i18next";
import i18n from "i18next";
import posthog from "./posthog";
import { getMockActions } from "./mockData";

const DISCONNECT_DIALOG_ID = "disconnect-dialog";

export function GameProvider({ children }: { children: React.ReactNode }) {
    const [gameState, setGameState] = useState<GameStateType>(gameStateDefault);
    const [ws, setWs] = useState<WebSocket | null>(null);
    const { openDialog, closeDialogById } = useDialog();
    const { t } = useTranslation();

    const isMock = import.meta.env.DEV && new URLSearchParams(window.location.search).has("mock");

    // Drž aktuální stav synchronně ve ref, aby onmessage četl čerstvá data i během rychlé dávky zpráv
    const stateRef = useRef<GameStateType>(gameState);
    const wsRef = useRef<WebSocket | null>(null);

    const updateGameState = useCallback(
        (updater: React.SetStateAction<GameStateType>) => {
            const next = typeof updater === "function"
                ? (updater as (prev: GameStateType) => GameStateType)(stateRef.current)
                : updater;
            stateRef.current = next;
            setGameState(next);
        },
        []
    );

    const isOtherTabConnectedRef = useRef(false);

    useEffect(() => {
        let isUnmounted = false;
        let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
        let resetAttemptTimeout: ReturnType<typeof setTimeout> | null = null;
        let reconnectAttempt = 0;
        const maxConnectAttempts = 3;

        if (isMock) {
            console.log("Mock Mode is ACTIVE! No server connection will be made.");
            const mockMode = new URLSearchParams(window.location.search).get("mock");
            if (mockMode === "aftergame-guest") {
                updateGameState({
                    ...gameStateDefault,
                    startedConection: true,
                    inGame: true,
                    gameStarted: true,
                    gameEnded: true,
                    isAdmin: false,
                    playerId: 2,
                    gameCode: "123456",
                    players: [
                        { id: 1, name: "Honza", role: "šerif", health: 4, cardsInHand: 2, character: "BART_CASSIDY", isCurrentTurn: false, inPlayCards: [], isAdmin: true, isOnline: true },
                        { id: 2, name: "Karel", role: "pomocník", health: 3, cardsInHand: 1, character: "CALAMITY_JANET", isCurrentTurn: false, inPlayCards: [], isAdmin: false, isOnline: true },
                        { id: 3, name: "Alena", role: "bandita", health: 0, cardsInHand: 0, character: "EL_GRINGO", isCurrentTurn: false, inPlayCards: [], isAdmin: false, isOnline: true },
                    ],
                    winningPlaces: [[1, 2], [3]],
                });
                return;
            }
            updateGameState({
                ...gameStateDefault,
                startedConection: true,
                gameTypesAvailable: [
                    { id: 1, name: "Bang!", description: "Klasická kovbojská střílečka (Mock)", url: "/img/karty/bang.png", supportsBots: false },
                    { id: 2, name: "Prší", description: "Klasická česká karetní hra (Mock)", url: "/img/karty/marias/sedma.png", supportsBots: true }
                ]
            });
            return;
        }

        let activeSocket: WebSocket | null = null;

        const connectSocket = () => {
            if (isUnmounted) return;

            // Zrušíme předchozí běžící časovač reconnectu, aby nevznikaly paralelní pokusy
            if (reconnectTimeout) {
                clearTimeout(reconnectTimeout);
                reconnectTimeout = null;
            }

            // Pokud existuje předchozí socket, zavřeme ho před vytvořením nového
            const previousSocket = activeSocket;

            const socketAddress = `${import.meta.env.VITE_SERVER_PROTOCOL || "ws"}://${import.meta.env.VITE_SERVER_HOST || "localhost"}:${import.meta.env.VITE_SERVER_PORT || "22207"}/ws`;
            const params = new URLSearchParams(window.location.search);
            const addrParam = params.get("adress");
            let socketUrl = socketAddress;
            if (addrParam && addrParam.trim().length > 0) {
                socketUrl = addrParam.trim();
                if (!/^wss?:\/\//i.test(socketUrl)) {
                    socketUrl = `ws://${socketUrl}`;
                }
                console.log("Using socket address from ?adress param: " + socketUrl);
            }

            console.log(`Connecting to WebSocket (attempt ${reconnectAttempt + 1}/${maxConnectAttempts})...`);
            const socket = new WebSocket(socketUrl);
            activeSocket = socket;

            if (previousSocket && (previousSocket.readyState === WebSocket.CONNECTING || previousSocket.readyState === WebSocket.OPEN)) {
                previousSocket.close();
            }

            socket.onopen = () => {
                if (isUnmounted || activeSocket !== socket) {
                    socket.close();
                    return;
                }
                wsRef.current = socket;
                setWs(socket);

                if (resetAttemptTimeout) {
                    clearTimeout(resetAttemptTimeout);
                }
                resetAttemptTimeout = setTimeout(() => {
                    if (!isUnmounted && activeSocket === socket && socket.readyState === WebSocket.OPEN) {
                        reconnectAttempt = 0;
                    }
                }, 5000);

                try {
                    const isDebug = String(import.meta.env.VITE_DEBUG).trim().toLowerCase() === 'true';
                    const isHonza = localStorage.getItem("jsemhonzaa") === "ano";
                    const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

                    if (isDebug || isHonza || isLocalhost) {
                        socket.send("posthogId:ignore");
                    } else {
                        const distinctId = posthog.get_distinct_id();
                        if (distinctId) {
                            socket.send("posthogId:" + distinctId);
                        }
                    }
                } catch (e) {
                    console.error("Error sending posthogId", e);
                }

                toast.dismiss("reconnect-toast");
                toast.success(t("Připojeno k serveru"));
                posthog.capture('socket_connected', { url: socketUrl });

                // Pokud máme uložený token, ověříme jeho platnost na serveru
                const token = sessionStorage.getItem("gameToken") || localStorage.getItem("gameToken");
                if (token) {
                    socket.send("overeniTokenu:" + token);
                }

                // Zavřeme pouze chybový dialog odpojení podle jeho ID, pokud je stále otevřený
                closeDialogById?.(DISCONNECT_DIALOG_ID);

                if (import.meta.env.VITE_DEBUG) {
                    console.log("Debug mode is ON. Socket address: " + socketUrl);
                    (window as unknown as { ws: WebSocket }).ws = socket;
                }

                // Pokud jsme už byli ve hře, automaticky se znovupřipojíme pomocí tokenu
                const current = stateRef.current;
                if (current.inGame && token) {
                    console.log(`Auto-rejoining game using token: ${token}`);
                    updateGameState(prev => resetGameState(prev, {
                        name: prev.name,
                        gameCode: prev.gameCode,
                        inGame: true,
                        startedConection: true
                    }));
                    markPendingRejoin(socket);
                    socket.send("vraceniSe:" + token);
                }
            };

            const handleOtherTabConnected = () => {
                isOtherTabConnectedRef.current = true;
                wsRef.current = null;
                setWs(null);
                if (reconnectTimeout) {
                    clearTimeout(reconnectTimeout);
                    reconnectTimeout = null;
                }
                if (resetAttemptTimeout) {
                    clearTimeout(resetAttemptTimeout);
                    resetAttemptTimeout = null;
                }
                toast.dismiss("reconnect-toast");

                openDialog({
                    type: "CONFIRM",
                    notClosable: true,
                    dialogHeader: t("Připojen v jiné záložce"),
                    data: {
                        title: t("Připojen v jiné záložce"),
                        message: t("Hra je otevřena v jiné záložce nebo okně. Chceš přepnout hru sem?"),
                        confirmText: t("Přepnout hru sem"),
                        cancelText: t("Odejít"),
                    },
                    callback: (confirmed) => {
                        if (confirmed) {
                            isOtherTabConnectedRef.current = false;
                            reconnectAttempt = 0;
                            updateGameState(prev => resetGameState(prev, {
                                name: prev.name,
                                gameCode: prev.gameCode,
                                inGame: true,
                                startedConection: true
                            }));
                            connectSocket();
                        } else {
                            isOtherTabConnectedRef.current = false;
                            updateGameState(prev => resetGameState(prev, {
                                inGame: false,
                                gameCode: null
                            }));
                            reconnectAttempt = 0;
                            connectSocket();
                        }
                    }
                });
            };

            socket.onmessage = (event) => {
                if (isUnmounted || activeSocket !== socket) return;
                handleGameMessage(event, updateGameState, stateRef, openDialog, socket, notify, handleOtherTabConnected, wsRef);
            };

            socket.onclose = () => {
                if (isUnmounted || activeSocket !== socket) return;
                wsRef.current = null;
                setWs(null);
                console.log("WebSocket disconnected");

                if (resetAttemptTimeout) {
                    clearTimeout(resetAttemptTimeout);
                    resetAttemptTimeout = null;
                }

                if (isOtherTabConnectedRef.current) {
                    console.log("WebSocket closed because connected in another tab. Skipping auto-reconnect.");
                    return;
                }

                // Pokus o automatické znovupřipojení
                if (reconnectAttempt < maxConnectAttempts) {
                    reconnectAttempt += 1;
                    const delay = 1500;
                    toast.loading(
                        `${t("Připojení ztraceno. Pokouším se o znovupřipojení...")} (${reconnectAttempt}/${maxConnectAttempts})`,
                        { id: "reconnect-toast" }
                    );

                    reconnectTimeout = setTimeout(() => {
                        connectSocket();
                    }, delay);
                } else {
                    // Automatické připojení selhalo, ukážeme chybový dialog
                    posthog.capture('socket_disconnected');
                    toast.dismiss("reconnect-toast");
                    toast.error(t("Byl jsi odpojen od serveru"));

                    const current = stateRef.current;
                    const token = sessionStorage.getItem("gameToken") || localStorage.getItem("gameToken");
                    if (current.inGame && token) {
                        openDialog({
                            dialogId: DISCONNECT_DIALOG_ID,
                            type: "CONFIRM",
                            data: {
                                title: t("Odpojení"),
                                message: t("Byl jsi odpojen od serveru. Chceš se zkusit znovu připojit?")
                            },
                            dialogHeader: t("Odpojení"),
                            callback: (confirmed) => {
                                if (confirmed) {
                                    sessionStorage.setItem("autoreturn", "true");
                                    window.location.reload();
                                }
                            }
                        });
                    } else {
                        openDialog({
                            dialogId: DISCONNECT_DIALOG_ID,
                            type: "INFO",
                            data: {
                                header: t("Odpojení"),
                                message: t("Zkus znovu načíst stránku a kliknout na znovu se připojit ke hře.")
                            },
                            dialogHeader: t("Odpojení")
                        });
                    }
                }
            };
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                console.log("Tab became visible. Checking connection status...");
                if (isOtherTabConnectedRef.current) {
                    console.log("Tab was disconnected due to another tab. Skipping auto-reconnect on visibility change.");
                    return;
                }
                // Pokud nejsme připojeni k serveru, vynutíme okamžitý pokus o připojení
                if (!activeSocket || activeSocket.readyState === WebSocket.CLOSED || activeSocket.readyState === WebSocket.CLOSING) {
                    console.log("Active socket is closed. Auto-reconnecting immediately...");
                    reconnectAttempt = 0;
                    connectSocket();
                }
            }
        };

        const handleLanguageChange = (lng: string) => {
            if (activeSocket && activeSocket.readyState === WebSocket.OPEN && stateRef.current?.inGame) {
                activeSocket.send("nactiPreklady:" + lng);
            }
        };

        i18n.on('languageChanged', handleLanguageChange);

        connectSocket();
        document.addEventListener("visibilitychange", handleVisibilityChange);

        return () => {
            isUnmounted = true;
            i18n.off('languageChanged', handleLanguageChange);
            ['cs', 'en', i18n.language].filter(Boolean).forEach(lng => {
                i18n.removeResourceBundle(lng, 'plugin');
            });
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            wsRef.current = null;
            if (activeSocket) {
                activeSocket.close();
            }
            if (reconnectTimeout) {
                clearTimeout(reconnectTimeout);
            }
            if (resetAttemptTimeout) {
                clearTimeout(resetAttemptTimeout);
            }
            toast.dismiss("reconnect-toast");
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Mockovací akce
    const mockActions = getMockActions(updateGameState);

    return (
        <GameContext.Provider value={{
            gameState,
            isConnected: ws !== null,
            connectToGame: (gameCode, name) => isMock ? mockActions.connectToGame(gameCode, name) : connectToGame(ws, updateGameState, gameCode, name),
            changePlayerName: (newName) => isMock ? mockActions.changePlayerName(newName) : changePlayerName(ws, newName),
            chooseCharacter: (characterName) => isMock ? mockActions.chooseCharacter(characterName) : chooseCharacter(ws, updateGameState, characterName),
            startGame: () => { if (isMock) mockActions.startGame(); else startGame(ws); },
            endTurn: () => { if (isMock) mockActions.endTurn(); else endTurn(ws); },
            createGame: (gameTypeId, name) => isMock ? mockActions.createGame(gameTypeId, name) : createGame(ws, gameTypeId, name, updateGameState),
            drawCard: () => isMock ? mockActions.drawCard() : drawCard(ws),
            playCard: (cardId) => isMock ? mockActions.playCard(cardId) : playCard(ws, cardId),
            returnToGame: () => { if (isMock) mockActions.returnToGame(); else returnToGame(ws, updateGameState); },
            fireCard: (cardId) => isMock ? mockActions.fireCard(cardId) : fireCard(ws, cardId),
            putCardInPlay: (cardId) => isMock ? mockActions.putCardInPlay(cardId) : putCardInPlay(ws, cardId),
            putCardInPlayOnPlayer: (cardId, playerId) => isMock ? mockActions.putCardInPlayOnPlayer(cardId, playerId) : putCardInPlayOnPlayer(ws, cardId, playerId),
            clickUIButton: (buttonId) => isMock ? mockActions.clickUIButton(buttonId) : clickUIButton(ws, buttonId),
            startNewGameAndDeleteThisOne: () => isMock ? mockActions.startNewGameAndDeleteThisOne() : startNewGameAndDeleteThisOne(ws, openDialog, gameState, wsRef),
            kickPlayer: (playerId) => { if (!isMock) kickPlayer(ws, playerId); },
            setGameConfigValue: (key, value) => {
                updateGameState(prev => ({
                    ...prev,
                    gameConfigValues: {
                        ...(prev.gameConfigValues || {}),
                        [key]: value
                    }
                }));
                if (!isMock) {
                    sendGameConfigChange(ws, key, value);
                }
            },
            addBot: (name) => {
                if (isMock) mockActions.addBot(name);
                else addBot(ws, name);
            }
        }}>
            {children}
        </GameContext.Provider>
    );
}