import toast from "react-hot-toast";
import { gameStateDefault, type GameStateType } from "./GameContext";
import type { DialogState } from "./DialogContext";
import { notify } from "./notify";

// --- MOCK DATA PRO VÝVOJ BEZ SERVERU ---
export const mockCardsPool = [
    { name: "Bang!", file: "bang.png" },
    { name: "Vedle!", file: "vedle.png" },
    { name: "Pivo", file: "pivo.png" },
    { name: "Dostavník", file: "dostavnik.png" },
    { name: "Wells Fargo", file: "wellsfargo.png" },
    { name: "Barel", file: "barel.png" },
    { name: "Mustang", file: "mustang.png" },
    { name: "Schofield", file: "schofield.png" },
    { name: "Volcanic", file: "volcanic.png" },
    { name: "Remington", file: "remington.png" },
    { name: "Dynamit", file: "dynamit.png" },
    { name: "Vězení", file: "vezeni.png" },
    { name: "Cat Balou", file: "catBalou.png" },
    { name: "Panika", file: "panika.png" },
    { name: "Hokynářství", file: "hokynarstvi.png" },
    { name: "Salón", file: "salon.png" },
    { name: "Duel", file: "duel.png" },
    { name: "Indiáni", file: "indiani.png" },
    { name: "Kulomet", file: "kulomet.png" }
];

export const getInitialMockGameState = (name: string): GameStateType => {
    let nextCardId = 100;
    const generateCard = (file: string) => ({
        id: nextCardId++,
        image: file.replace(/\.(png|jpg|webp)$/i, ""),
        name: "test",
        isPlayable: true,
        isPutInPlayable: true
    });

    const handCards = [
        generateCard("bang.png"),
        generateCard("vedle.png"),
        generateCard("pivo.png"),
        generateCard("dostavnik.png"),
        generateCard("mustang.png"),
    ];

    const players = [
        {
            id: 1,
            name: name || "Honza (Ty)",
            role: "SERIF",
            health: 4,
            cardsInHand: handCards.length,
            character: "WILLY_THE_KID",
            isCurrentTurn: true,
            inPlayCards: [
                generateCard("barel.png"),
                generateCard("schofield.png"),
            ],
            isAdmin: true
        },
        {
            id: 2,
            name: "Pepa",
            role: "BANDITA",
            health: 3,
            cardsInHand: 3,
            character: "SUZY_LAFAYTTE",
            isCurrentTurn: false,
            inPlayCards: [
                generateCard("mustang.png"),
                generateCard("schofield.png"),
                generateCard("barel.png"),
                generateCard("vezeni.png"),
            ]
        },
        {
            id: 3,
            name: "Alena",
            role: "POMOCNIK",
            health: 4,
            cardsInHand: 4,
            character: "VULTURE_SAM",
            isCurrentTurn: false,
            inPlayCards: []
        },
        {
            id: 4,
            name: "Karel",
            role: "BANDITA",
            health: 1,
            cardsInHand: 2,
            character: "bartCassidy",
            isCurrentTurn: false,
            inPlayCards: [
                generateCard("vezeni.png")
            ]
        }
    ];

    return {
        startedConection: true,
        inGame: true,
        gameStarted: true,
        gameEnded: false,
        gameCode: "MOCK123",
        name: name || "Honza (Ty)",
        role: "SERIF",
        health: 4,
        maxHealth: 5,
        character: "WILLY_THE_KID",
        playerId: 1,
        isAdmin: true,
        handCards: handCards,
        inPlayCards: [
            generateCard("barel.png"),
            generateCard("schofield.png"),
        ],
        players: players,
        turnPlayerId: 1,
        turnOrder: ["1", "2", "3", "4"],
        deckCount: 42,
        discardPile: ["bang", "vedle"],
        allowedUIElements: ["ZIVOTY", "UKONCENI_TAHU", "POSTAVA", "ROLE", "VYLOZENE_KARTY", "ODHAZOVACI_BALICEK", "DOBIRACI_BALICEK"],
        customUIButtons: []
    };
};

export const getMockActions = (
    setGameState: React.Dispatch<React.SetStateAction<GameStateType>>
) => {
    const actions = {
        connectToGame: (gameCode: string, name: string) => {
            setGameState(prev => ({
                ...prev,
                startedConection: true,
                inGame: true,
                gameStarted: false,
                gameEnded: false,
                gameCode: gameCode || "MOCK123",
                name: name || "Honza",
                playerId: 1,
                isAdmin: true,
                handCards: [],
                inPlayCards: [],
                players: [
                    { id: 1, name: name || "Honza", role: "", health: 0, cardsInHand: 0, character: "", isCurrentTurn: false, inPlayCards: [], isAdmin: true },
                    { id: 2, name: "Pepa", role: "", health: 0, cardsInHand: 0, character: "", isCurrentTurn: false, inPlayCards: [] },
                    { id: 3, name: "Alena", role: "", health: 0, cardsInHand: 0, character: "", isCurrentTurn: false, inPlayCards: [] },
                    { id: 4, name: "Karel", role: "", health: 0, cardsInHand: 0, character: "", isCurrentTurn: false, inPlayCards: [] },
                ],
                turnOrder: ["1", "2", "3", "4"],
                deckCount: 0,
                discardPile: [],
                allowedUIElements: ["POSTAVA"],
                customUIButtons: [],
                characters: [
                    { jmeno: "Willy the Kid", obrazek: "WILLY_THE_KID", popis: "Během svého tahu může zahrát libovolný počet karet BANG!." },
                    { jmeno: "Suzy Lafayette", obrazek: "SUZY_LAFAYTTE", popis: "Jakmile nemá v ruce žádné karty, lízne si novou kartu." }
                ]
            }));
            toast.success("Mock: Připojeno do lobby");
        },
        createGame: (_gameTypeId: number, name: string) => {
            actions.connectToGame("MOCK123", name);
        },
        changePlayerName: (newName: string) => {
            setGameState(prev => ({
                ...prev,
                name: newName,
                players: prev.players ? prev.players.map(p => p.id === 1 ? { ...p, name: newName } : p) : null
            }));
            toast.success(`Mock: Jméno změněno na ${newName}`);
        },
        chooseCharacter: (characterName: string) => {
            setGameState(prev => ({
                ...prev,
                character: characterName,
                players: prev.players ? prev.players.map(p => p.id === 1 ? { ...p, character: characterName } : p) : null
            }));
            toast.success(`Mock: Vybrána postava ${characterName}`);
        },
        startGame: () => {
            setGameState(prev => {
                const initial = getInitialMockGameState(prev.name || "Honza");
                return initial;
            });
            toast.success("Mock: Hra odstartována");
        },
        drawCard: () => {
            const randomCardInfo = mockCardsPool[Math.floor(Math.random() * mockCardsPool.length)];
            const newCard = { id: Date.now() + Math.floor(Math.random() * 1000), image: randomCardInfo.file.replace(/\.(png|jpg|webp)$/i, "") , name:"liznutá", isPlayable: true, isPutInPlayable: true };
            setGameState(prev => {
                const nextHand = [...prev.handCards, newCard];
                const nextPlayers = prev.players ? prev.players.map(p => p.id === 1 ? { ...p, cardsInHand: nextHand.length } : p) : null;
                return {
                    ...prev,
                    handCards: nextHand,
                    players: nextPlayers,
                    deckCount: Math.max(0, prev.deckCount - 1)
                };
            });
            toast.success(`Mock: Dobral jsi kartu ${randomCardInfo.name}`);
        },
        playCard: (cardId: number) => {
            setGameState(prev => {
                const card = prev.handCards.find(c => c.id === cardId);
                if (!card) return prev;
                const nextHand = prev.handCards.filter(c => c.id !== cardId);
                const nextPlayers = prev.players ? prev.players.map(p => p.id === 1 ? { ...p, cardsInHand: nextHand.length } : p) : null;
                return {
                    ...prev,
                    handCards: nextHand,
                    players: nextPlayers,
                    discardPile: [card.image, ...prev.discardPile]
                };
            });
            toast.success("Mock: Karta zahozena");
        },
        putCardInPlay: (cardId: number) => {
            setGameState(prev => {
                const card = prev.handCards.find(c => c.id === cardId);
                if (!card) return prev;
                const nextHand = prev.handCards.filter(c => c.id !== cardId);
                const nextInPlay = [...prev.inPlayCards, card];
                const nextPlayers = prev.players ? prev.players.map(p => p.id === 1 ? { ...p, cardsInHand: nextHand.length, inPlayCards: nextInPlay } : p) : null;
                return {
                    ...prev,
                    handCards: nextHand,
                    inPlayCards: nextInPlay,
                    players: nextPlayers
                };
            });
            toast.success("Mock: Karta vyložena");
        },
        putCardInPlayOnPlayer: (cardId: number, playerId: number) => {
            setGameState(prev => {
                const card = prev.handCards.find(c => c.id === cardId);
                if (!card) return prev;
                const nextHand = prev.handCards.filter(c => c.id !== cardId);
                const nextPlayers = prev.players ? prev.players.map(p => {
                    if (p.id === 1) {
                        return { ...p, cardsInHand: nextHand.length };
                    } else if (p.id === playerId) {
                        return { ...p, inPlayCards: [...(p.inPlayCards || []), card] };
                    }
                    return p;
                }) : null;
                return {
                    ...prev,
                    handCards: nextHand,
                    players: nextPlayers
                };
            });
            toast.success("Mock: Karta vyložena na soupeře");
        },
        fireCard: (cardId: number) => {
            actions.playCard(cardId);
        },
        endTurn: () => {
            setGameState(prev => {
                const nextTurnPlayerId = 2; // Pepa's turn
                const nextPlayers = prev.players ? prev.players.map(p => ({
                    ...p,
                    isCurrentTurn: p.id === nextTurnPlayerId
                })) : null;
                return {
                    ...prev,
                    turnPlayerId: nextTurnPlayerId,
                    players: nextPlayers
                };
            });
            toast.success("Mock: Konec tvého tahu. Hraje Pepa...");
            
            // Pepa plays
            setTimeout(() => {
                setGameState(prev => {
                    const nextTurnPlayerId = 3; // Alena's turn
                    const nextPlayers = prev.players ? prev.players.map(p => ({
                        ...p,
                        isCurrentTurn: p.id === nextTurnPlayerId
                    })) : null;
                    return {
                        ...prev,
                        turnPlayerId: nextTurnPlayerId,
                        players: nextPlayers
                    };
                });
                toast.success("Mock: Pepa ukončil tah. Hraje Alena...");
                
                // Alena plays
                setTimeout(() => {
                    setGameState(prev => {
                        const nextTurnPlayerId = 4; // Karel's turn
                        const nextPlayers = prev.players ? prev.players.map(p => ({
                            ...p,
                            isCurrentTurn: p.id === nextTurnPlayerId
                        })) : null;
                        return {
                            ...prev,
                            turnPlayerId: nextTurnPlayerId,
                            players: nextPlayers
                        };
                    });
                    toast.success("Mock: Alena ukončila tah. Hraje Karel...");
                    
                    // Karel plays
                    setTimeout(() => {
                        setGameState(prev => {
                            const nextTurnPlayerId = 1; // User's turn
                            const nextPlayers = prev.players ? prev.players.map(p => ({
                                ...p,
                                isCurrentTurn: p.id === nextTurnPlayerId
                            })) : null;
                            return {
                                ...prev,
                                turnPlayerId: nextTurnPlayerId,
                                players: nextPlayers
                            };
                        });
                        toast.success("Mock: Karel ukončil tah. Jsi na řadě!");
                    }, 1500);
                }, 1500);
            }, 1500);
        },
        returnToGame: () => {
            setGameState(prev => ({ ...prev, inGame: true }));
        },
        clickUIButton: (buttonId: number) => {
            toast.success(`Mock: Kliknuto na tlačítko ${buttonId}`);
        },

        // Simulovat nahrazení hry není třeba, mnohem lepší je využít jako ukončovač hry.
        startNewGameAndDeleteThisOne: () => {

            setGameState((prev) => ({
                ...prev,
                gameEnded: true,
                winningPlaces: [[1], [2, 3], [4]]
            }));
        },
        addBot: (name?: string) => {
            setGameState(prev => {
                const botId = Date.now();
                const botName = name || `Bot ${(prev.players?.filter(p => p.isBot).length || 0) + 1}`;
                const newBot = {
                    id: botId,
                    name: botName,
                    role: "odpadlík",
                    health: 4,
                    cardsInHand: 4,
                    character: "",
                    isCurrentTurn: false,
                    inPlayCards: [],
                    isAdmin: false,
                    isOnline: true,
                    isBot: true
                };
                return {
                    ...prev,
                    players: prev.players ? [...prev.players, newBot] : [newBot]
                };
            });
            toast.success("Mock: Bot přidán");
        }
    };

    return actions;
};

const defaultMockGameTypes = [
    { id: 1, name: "Bang!", description: "Klasická kovbojská střílečka (Mock)", url: "/img/karty/bang.png", supportsBots: false },
    { id: 2, name: "Prší", description: "Klasická česká karetní hra (Mock)", url: "/img/karty/marias/sedma.png", supportsBots: true },
];

const getDefaultMockLobbyState = (): GameStateType => ({
    ...gameStateDefault,
    startedConection: true,
    gameTypesAvailable: defaultMockGameTypes,
});


// tento komentář tu je pro jednoduché najití tohohle místa: ?mock=neco
export const applyMockScenario = (
    mockMode: string | null,
    updateGameState: (next: GameStateType) => void,
    openDialog: (dialog: DialogState) => void,
) => {
    switch (mockMode) {
        case "connecting":
            updateGameState({
                ...gameStateDefault,
                startedConection: false,
            });
            return;

        case "notify":
            updateGameState(getInitialMockGameState("Honza"));
            setTimeout(() => {
                notify("Tvůj tah začal!");
                notify("Hráč Karel vyložil Mustang");
            }, 300);
            return;

        case "dialog-confirm":
            updateGameState(getDefaultMockLobbyState());
            openDialog({
                type: "CONFIRM",
                dialogHeader: "Připojen v jiné záložce",
                data: {
                    title: "Přepnout hru sem?",
                    message: "Hra je momentálně otevřena v jiné záložce nebo okně. Pokud ji přepneš sem, původní záložka se odpojí.",
                    confirmText: "Přepnout hru sem",
                    cancelText: "Odejít",
                },
                callback: () => {},
            });
            return;

        case "dialog-text":
            updateGameState(getDefaultMockLobbyState());
            openDialog({
                type: "TEXT",
                dialogHeader: "Vyzkoušet Prší proti botům",
                data: {
                    title: "Jak se chceš jmenovat?",
                    placeholder: "Tvoje jméno",
                    buttonText: "Začít hru",
                    defaultValue: "",
                },
                callback: () => {},
            });
            return;

        case "dialog-select-player":
            updateGameState(getDefaultMockLobbyState());
            openDialog({
                type: "SELECT_PLAYER",
                dialogHeader: "Vyber cílového hráče",
                data: {
                    min: 1,
                    max: 1,
                    players: [
                        { id: 1, name: "Honza" },
                        { id: 2, name: "Karel" },
                        { id: 3, name: "Alena" },
                    ],
                },
                callback: () => {},
            });
            return;

        case "dialog-select-card":
            updateGameState(getDefaultMockLobbyState());
            openDialog({
                type: "SELECT_CARD",
                dialogHeader: "Vyber kartu k odhození",
                data: {
                    min: 1,
                    max: 2,
                    cards: [
                        { id: 1, name: "Bang!", image: "bang", isPlayable: true, isPutInPlayable: false },
                        { id: 2, name: "Vedle!", image: "vedle", isPlayable: false, isPutInPlayable: false },
                        { id: 3, name: "Pivo", image: "pivo", isPlayable: true, isPutInPlayable: false },
                    ],
                },
                callback: () => {},
            });
            return;

        case "dialog-qr":
            updateGameState({
                ...gameStateDefault,
                startedConection: true,
                inGame: true,
                gameStarted: false,
                isAdmin: true,
                playerId: 1,
                gameCode: "123456",
                players: [
                    { id: 1, name: "Honza", role: "", health: 4, cardsInHand: 0, character: "", isCurrentTurn: false, inPlayCards: [], isAdmin: true, isOnline: true },
                ],
            });
            return;

        case "dialog-wheel":
            updateGameState(getDefaultMockLobbyState());
            openDialog({
                type: "LUCKY_WHEEL",
                dialogHeader: "Kolo štěstí",
                data: {
                    chosedOptionId: 2,
                    options: [
                        { id: 1, name: "Bang!", color: "#8d6e63" },
                        { id: 2, name: "Pivo", color: "#296118" },
                        { id: 3, name: "Vedle!", color: "#764300" },
                        { id: 4, name: "Dynamit", color: "#a83232" },
                    ],
                },
                callback: () => {},
            });
            return;

        case "aftergame-guest":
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

        default:
            updateGameState(getDefaultMockLobbyState());
    }
};

