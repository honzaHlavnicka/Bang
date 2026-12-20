import { createContext, useContext } from "react";


export type GameValueType = "PLAYER_ACTION" | "DRAW_CARD" | "CONNECT" | "CHANGE_NAME" | "START_GAME" | "END_TURN";

export type CardType = {
    image:string;
    id:number;
    name:string;
    isPlayable:boolean;
    isPutInPlayable:boolean;
}

export type CustomUIButton = {
    id: number;
    text: string;
    disabled: boolean;
}

export type ConfigValue = string | number | boolean | string[];

export type ConfigOption = {
    hodnota: string;
    nazev: string;
};

export type GameConfigItem = {
    id: string;
    typ: "BOOLEAN" | "SELECT" | "NUMBER" | "MULTI_SELECT" | "TEXT";
    nazev: string;
    popis?: string;
    vychozi?: ConfigValue;
    hodnota?: ConfigValue;
    vychoziHodnota?: ConfigValue;
    aktualniHodnota?: ConfigValue;
    moznosti?: ConfigOption[];
    min?: number;
    max?: number;
    krok?: number;
    jednotka?: string;
};

export type GameConfigSection = {
    id: string;
    nazev: string;
    polozky: GameConfigItem[];
};

export type GameConfigSchema = {
    sekce: GameConfigSection[];
};

export type Player = {
    id: number;
    name: string;
    role: string;
    health: number;
    cardsInHand: number;
    character: string;
    isCurrentTurn: boolean;
    inPlayCards: Array<CardType> | null;
    isAdmin?: boolean;
    isOnline?: boolean;
    isBot?: boolean;
}

export type GameStateType = {
    startedConection: boolean;
    inGame: boolean;
    gameStarted: boolean;
    gameEnded: boolean;
    gameTypesAvailable?: Array<{ id: number; name: string; description: string; url: string; supportsBots?: boolean }>;
    gameTypeName?: string;
    supportsBots?: boolean;
    maxBots?: number;

    gameCode: string | null;

    name?:string;
    role?:string;
    health?:number;
    maxHealth?:number;
    character?:string;
    handCards: Array<CardType>;
    inPlayCards: Array<CardType>;
    playerId: number| null;
    isAdmin?: boolean;

    gameConfigSchema?: GameConfigSchema | null;
    gameConfigValues?: Record<string, ConfigValue>;
    pluginTranslationsVersion?: number;



    turnPlayerId?: number | null;
    characters?: Array<{jmeno:string,obrazek:string,popis:string}> | null;
    players: Array<Player> | null;
    turnOrder: string[];
    deckCount: number;
    discardPile: Array<string>;
    talonTopCard?: string;

    allowedUIElements: string[];
    customUIButtons: Array<CustomUIButton>;

    gameStateMessege?:string;
    gameStateMessegeFull?:string;

    winningPlaces?:number[][]; // [[<id 1. místa>], [<id 2. místa>,<2. id 2. místa>], ...]]
    isTokenValid?: boolean;
};
export const gameStateDefault: GameStateType = {
    startedConection:false,
    gameStarted: false,
    inGame: false,
    gameEnded: false,
    supportsBots: false,
    maxBots: 5,

    gameCode: "",
    handCards:[],
    inPlayCards:[],
    players: [],
    playerId: null,
    turnOrder: [],
    deckCount: 0,
    discardPile: [],

    allowedUIElements: ["ZIVOTY","UKONCENI_TAHU","POSTAVA","ROLE","VYLOZENE_KARTY","ODHAZOVACI_BALICEK","DOBIRACI_BALICEK"],
    customUIButtons: [],
    isTokenValid: false,
    gameConfigSchema: null,
    gameConfigValues: {},
    pluginTranslationsVersion: 0,
};

export const GameContext = createContext<{
    gameState: GameStateType;
    isConnected: boolean;
    connectToGame: (gameCode: string, name: string) => void;
    changePlayerName: (newName: string) => void;
    startGame: () => void;
    endTurn: () => void;
    chooseCharacter: (characterName: string) => void;
    createGame: (gameTypeId:number,name: string) => void;
    drawCard: () => void;
    playCard: (cardId:number) => void;
    returnToGame (): void;
    fireCard: (cardId:number) => void;
    putCardInPlay: (cardId:number) => void;
    putCardInPlayOnPlayer: (cardId:number, playerId:number) => void;
    clickUIButton: (buttonId:number) => void;
    startNewGameAndDeleteThisOne: () => void;
    kickPlayer: (playerId: number) => void;
    setGameConfigValue: (key: string, value: ConfigValue) => void;
    addBot: (name?: string) => void;

} | null>(null);


export const useGame = () => {
    const ctx = useContext(GameContext);
    if (!ctx) throw new Error("useGame musí být použito uvnitř GameProvider");
    return ctx;
};