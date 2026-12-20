import toast from "react-hot-toast";
import { type CardType, type GameStateType, gameStateDefault, type GameConfigSchema, type ConfigValue } from "./GameContext";
import { type DialogState } from "./DialogContext";
import type { RefObject } from "react";
import i18n, { t } from "i18next";
import posthog from "./posthog";

export function translateServerText(text: string): string {
    if (!text || typeof text !== "string") {
        return text;
    }
    if (!text.startsWith("$")) {
        type I18nTranslateFn = (k: string, opt?: Record<string, unknown>) => string;
        const tFn = i18n.t as unknown as I18nTranslateFn;
        return tFn(text, { defaultValue: text });
    }
    const raw = text.substring(1);
    const colonIndex = raw.indexOf(":");
    let key = raw;
    const processedParams: Record<string, unknown> = {};

    if (colonIndex !== -1) {
        key = raw.substring(0, colonIndex);
        const jsonStr = raw.substring(colonIndex + 1);
        try {
            const params = JSON.parse(jsonStr) as Record<string, unknown>;
            for (const [k, v] of Object.entries(params)) {
                if (typeof v === "string" && v.startsWith("$")) {
                    processedParams[k] = translateServerText(v);
                } else {
                    processedParams[k] = v;
                }
            }
        } catch {
            // invalid JSON params
        }
    }

    type I18nTranslateFn = (k: string, opt?: Record<string, unknown>) => string;
    const existsFn = i18n.exists as unknown as (k: string, opt?: Record<string, unknown>) => boolean;
    const tFn = i18n.t as unknown as I18nTranslateFn;

    if (existsFn(key, { ns: 'plugin' })) {
        return tFn(key, { ns: 'plugin', ...processedParams });
    }
    return tFn(key, { ...processedParams, defaultValue: key });
}


const WS_OPEN = typeof WebSocket !== "undefined" ? WebSocket.OPEN : 1;

function isSocketOpen(ws: WebSocket | null | undefined): ws is WebSocket {
    return ws != null && ws.readyState === WS_OPEN;
}

function parseSafeInt(value: string | undefined): number | null {
    if (value == null) return null;
    const trimmed = value.trim();
    if (trimmed === "") return null;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isNaN(parsed) ? null : parsed;
}

export function resetGameState(
    prev: GameStateType,
    overrides: Partial<GameStateType> = {}
): GameStateType {
    return {
        ...gameStateDefault,
        startedConection: prev.startedConection,
        gameTypesAvailable: prev.gameTypesAvailable,
        isTokenValid: prev.isTokenValid,
        ...overrides,
    };
}

const pendingJoinNames = new WeakMap<WebSocket, string>();
const pendingRejoinSockets = new WeakSet<WebSocket>();

export function markPendingRejoin(ws: WebSocket | null) {
    if (ws) {
        pendingRejoinSockets.add(ws);
    }
}

// Helper types for server payloads
type ServerPlayer = {
    jmeno: string;
    zivoty: number;
    maximumZivotu: number;
    role: string;
    id: number;
    pocetKaret?: number;
    postava?: string;
    isAdmin?: boolean;
    isOnline?: boolean;
    isBot?: boolean;
    vylozeneKarty?: ServerCard[];
};

type ServerCard = { obrazek: string; id: number; jmeno: string; hratelna: boolean; vylozitelna: boolean };

type Player = NonNullable<GameStateType["players"]>[number];

export function handleGameMessage(
    event: MessageEvent,
    setGameState: (updater: (prev: GameStateType) => GameStateType) => void,
    stateRef: RefObject<GameStateType>,
    openDialog: (dialog: DialogState) => void,
    socket: WebSocket | null,
    notify: (text: string) => void,
    onOtherTabConnected?: () => void,
    socketRef?: RefObject<WebSocket | null>
) {
    console.log("%c" + event.data, "color: green");

    let type = "";
    let payload = "";
    if (event.data.includes(":")) {
        const i = event.data.indexOf(":");
        type = event.data.slice(0, i);
        payload = event.data.slice(i + 1);
    } else {
        type = event.data;
    }

    switch (type) {
        case "preklady": {
            try {
                const json = JSON.parse(payload);
                const currentLang = (i18n.resolvedLanguage || i18n.language || "cs").split("-")[0];
                i18n.addResourceBundle(currentLang, 'plugin', json, true, true);
                if (i18n.language && i18n.language !== currentLang) {
                    i18n.addResourceBundle(i18n.language, 'plugin', json, true, true);
                }
                i18n.emit('loaded');
                console.log("Překlady pluginu načteny pro jazyk:", currentLang, json);
                setGameState(prev => ({
                    ...prev,
                    pluginTranslationsVersion: (prev.pluginTranslationsVersion ?? 0) + 1
                }));
            } catch (error) {
                console.error("Chyba při zpracování překladů ze serveru:", error, payload);
            }
            break;
        }
        case "konfiguraceSchema": {
            try {
                const schema = JSON.parse(payload) as GameConfigSchema;
                const initialValues: Record<string, ConfigValue> = {};
                if (schema.sekce) {
                    for (const sec of schema.sekce) {
                        for (const item of sec.polozky || []) {
                            const val = item.hodnota !== undefined
                                ? item.hodnota
                                : (item.aktualniHodnota !== undefined
                                    ? item.aktualniHodnota
                                    : (item.vychozi !== undefined
                                        ? item.vychozi
                                        : item.vychoziHodnota));
                            if (val !== undefined) {
                                initialValues[item.id] = val;
                            }
                        }
                    }
                }
                setGameState(prev => ({
                    ...prev,
                    gameConfigSchema: schema,
                    gameConfigValues: initialValues
                }));
            } catch (error) {
                console.error("Chyba při zpracování konfiguraceSchema ze serveru:", error, payload);
            }
            break;
        }
        case "zmenaKonfigurace": {
            try {
                const update = JSON.parse(payload) as { klic: string; hodnota: ConfigValue };
                if (update.klic) {
                    setGameState(prev => ({
                        ...prev,
                        gameConfigValues: {
                            ...(prev.gameConfigValues || {}),
                            [update.klic]: update.hodnota
                        }
                    }));
                }
            } catch (error) {
                console.error("Chyba při zpracování zmenaKonfigurace ze serveru:", error, payload);
            }
            break;
        }
        case "popoup": {
            alert(payload);
            break;
        }
        case "error": {
            console.error("Chyba ze serveru: " + payload);
            try {
                const json = JSON.parse(payload) as { error: string, kod?: number };
                const rawError = typeof json.error === "string" ? json.error : "";
                const translatedError = translateServerText(rawError);
                posthog.capture('server_error_received', { error_message: translatedError, error_code: json.kod, raw_error: rawError });

                if (json.kod === 22 || rawError === "$error.pripojen_v_jine_zalozce") {
                    if (onOtherTabConnected) {
                        onOtherTabConnected();
                    } else if (openDialog) {
                        openDialog({
                            type: "CONFIRM",
                            notClosable: true,
                            dialogHeader: t("Připojen v jiné záložce"),
                            data: {
                                title: t("Připojen v jiné záložce"),
                                message: t("Hra je otevřena v jiné záložce nebo okně. Chceš přepnout hru sem?"),
                                confirmText: t("Přepnout hru sem"),
                                cancelText: t("Odejít"),
                            }
                        });
                    }
                    break;
                }

                toast.error(translatedError);

                const isInvalidTokenError =
                    json.kod === 19 ||
                    rawError.includes("hráč v této hře nenalezen") ||
                    rawError.includes("neplatný token") ||
                    rawError.includes("Hra do které se snažíš připojit neexistuje");

                if (isInvalidTokenError) {
                    sessionStorage.removeItem("gameToken");
                    localStorage.removeItem("gameToken");
                }

                const shouldAlwaysLeaveGame =
                    json.kod === 5 ||
                    json.kod === 19 ||
                    rawError.includes("Hra neexistuje") ||
                    rawError.includes("Hra do které se snažíš připojit neexistuje") ||
                    rawError.includes("$error.hra_neexistuje") ||
                    rawError.includes("hráč v této hře nenalezen") ||
                    rawError.includes("neplatný token");

                const shouldLeaveIfNotJoined =
                    json.kod === 18 ||
                    json.kod === 20 ||
                    rawError.includes("hra už byla zahájena") ||
                    rawError.includes("$error.hra_uz_zahajena") ||
                    rawError.includes("server je plný") ||
                    rawError.includes("$error.plny_server");

                if (shouldAlwaysLeaveGame || shouldLeaveIfNotJoined) {
                    if (socket) {
                        pendingJoinNames.delete(socket);
                        pendingRejoinSockets.delete(socket);
                    }
                    setGameState(prev => {
                        if (!shouldAlwaysLeaveGame && (prev.gameStarted || prev.playerId != null)) {
                            return prev;
                        }
                        return resetGameState(prev, {
                            inGame: false,
                            gameCode: null,
                            isTokenValid: isInvalidTokenError ? false : prev.isTokenValid,
                        });
                    });
                }

            } catch {
                const translatedError = translateServerText(payload);
                toast.error("Chyba ze serveru: " + translatedError);
                posthog.capture('server_error_received', { error_message: payload });
            }
            break;
        }
        case "novaHra": {
            posthog.capture('game_created_success', { game_code: payload });
            setGameState(prev => ({ ...prev, inGame: true, gameCode: payload }));
            if (isSocketOpen(socket)) {
                socket.send("nactiPreklady:" + (i18n.language || "cs"));
            }
            break;
        }
        case "setIdHry": {
            setGameState(prev => ({ ...prev, gameCode: payload }));
            break;
        }
        case "typHry": {
            setGameState(prev => ({ ...prev, gameTypeName: payload }));
            break;
        }
        case "podporujeBoty": {
            const isSupported = payload.trim().toLowerCase() === "true" || payload.startsWith("true");
            setGameState(prev => ({ ...prev, supportsBots: isSupported }));
            break;
        }
        case "maxBotu": {
            const max = parseSafeInt(payload);
            if (max !== null) {
                setGameState(prev => ({ ...prev, maxBots: max }));
            }
            break;
        }
        case "pripojenKeHre": {
            posthog.capture('game_joined_success');
            setGameState(prev => ({ ...prev, inGame: true }));
            if (socket && pendingRejoinSockets.has(socket)) {
                pendingRejoinSockets.delete(socket);
                toast.success(t("Znovupřipojeno ke hře"));
            }
            if (isSocketOpen(socket)) {
                const pendingName = pendingJoinNames.get(socket);
                if (pendingName !== undefined) {
                    pendingJoinNames.delete(socket);
                    socket.send("noveJmeno:" + pendingName);
                }
                socket.send("nactiPreklady:" + (i18n.language || "cs"));
            }
            break;
        }
        case "vyberPostavu": {
            posthog.capture('character_selection_started');
            try {
                const json = JSON.parse(payload) as GameStateType["characters"];
                setGameState(prev => ({ ...prev, characters: json }));
                console.log(json);
            } catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }

        case "hraci": {
            try {
                const json = JSON.parse(payload) as ServerPlayer[];
                setGameState(prev => {
                    const mappedPlayers: Player[] = json.map((player) => {
                        const existingPlayer = prev.players?.find(p => p.id === player.id);

                        let inPlayCards: CardType[] = [];
                        if (player.vylozeneKarty && Array.isArray(player.vylozeneKarty)) {
                            inPlayCards = player.vylozeneKarty.map(k => ({
                                id: k.id,
                                image: k.obrazek,
                                name: k.jmeno,
                                isPlayable: k.hratelna,
                                isPutInPlayable: k.vylozitelna
                            }));
                        } else if (existingPlayer?.inPlayCards) {
                            inPlayCards = existingPlayer.inPlayCards;
                        }

                        return {
                            id: player.id,
                            name: player.jmeno,
                            role: player.role ?? existingPlayer?.role,
                            health: player.zivoty,
                            cardsInHand: player.pocetKaret ?? 0,
                            character: player.postava || existingPlayer?.character || "",
                            isCurrentTurn: prev.turnPlayerId != null
                                ? prev.turnPlayerId === player.id
                                : (existingPlayer?.isCurrentTurn ?? false),
                            inPlayCards: inPlayCards,
                            isAdmin: player.isAdmin ?? false,
                            isOnline: player.isOnline ?? true,
                            isBot: player.isBot ?? existingPlayer?.isBot ?? false,
                        };
                    });

                    const myInfo = mappedPlayers.find(p => p.id === prev.playerId);
                    return {
                        ...prev,
                        players: mappedPlayers,
                        isAdmin: myInfo ? (myInfo.isAdmin ?? false) : prev.isAdmin,
                        character: myInfo ? (myInfo.character || prev.character) : prev.character,
                        name: myInfo ? (myInfo.name || prev.name) : prev.name,
                        health: myInfo ? (myInfo.health ?? prev.health) : prev.health,
                        inPlayCards: (myInfo?.inPlayCards ?? prev.inPlayCards) ?? []
                    };
                });
                console.log(json);
            } catch (error) {
                console.error("Chyba při parsování.", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "novyHrac": {
            try {
                const json = JSON.parse(payload) as ServerPlayer;
                setGameState(prev => {
                    const existingPlayer = prev.players?.find(p => p.id === json.id);
                    let inPlayCards: CardType[] = [];
                    if (json.vylozeneKarty && Array.isArray(json.vylozeneKarty)) {
                        inPlayCards = json.vylozeneKarty.map(k => ({
                            id: k.id,
                            image: k.obrazek,
                            name: k.jmeno,
                            isPlayable: k.hratelna,
                            isPutInPlayable: k.vylozitelna
                        }));
                    } else if (existingPlayer?.inPlayCards) {
                        inPlayCards = existingPlayer.inPlayCards;
                    }

                    const newPlayer: Player = {
                        id: json.id,
                        name: json.jmeno,
                        role: json.role ?? existingPlayer?.role,
                        health: json.zivoty,
                        cardsInHand: json.pocetKaret ?? 0,
                        character: json.postava || existingPlayer?.character || "",
                        isCurrentTurn: prev.turnPlayerId != null
                            ? prev.turnPlayerId === json.id
                            : (existingPlayer?.isCurrentTurn ?? false),
                        inPlayCards: inPlayCards,
                        isAdmin: json.isAdmin ?? false,
                        isOnline: json.isOnline ?? true,
                        isBot: json.isBot ?? existingPlayer?.isBot ?? false,
                    };

                    const isMe = prev.playerId === json.id;
                    const updatedPlayers = prev.players
                        ? (existingPlayer ? prev.players.map(p => p.id === json.id ? newPlayer : p) : [...prev.players, newPlayer])
                        : [newPlayer];

                    return {
                        ...prev,
                        players: updatedPlayers,
                        isAdmin: isMe ? (json.isAdmin ?? false) : prev.isAdmin,
                        character: isMe ? (newPlayer.character || prev.character) : prev.character,
                        name: isMe ? (json.jmeno || prev.name) : prev.name,
                        health: isMe ? (json.zivoty ?? prev.health) : prev.health,
                        inPlayCards: isMe && Array.isArray(json.vylozeneKarty) ? inPlayCards : prev.inPlayCards
                    };
                });
                console.log("nový hráč", json);
            } catch (error) {
                console.error(t("Chybná odpověď serveru."), error, payload);
            }
            break;
        }
        case "pripojeniHrace": {
            const playerId = parseSafeInt(payload);
            if (playerId === null) break;
            setGameState(prev => ({
                ...prev,
                players: prev.players
                    ? prev.players.map(p => p.id === playerId ? { ...p, isOnline: true } : p)
                    : prev.players
            }));
            break;
        }
        case "odpojeniHrace": {
            const playerId = parseSafeInt(payload);
            if (playerId === null) break;
            setGameState(prev => ({
                ...prev,
                players: prev.players
                    ? prev.players.map(p => p.id === playerId ? { ...p, isOnline: false } : p)
                    : prev.players
            }));
            break;
        }
        case "hraSpustena": {
            setGameState(prev => ({ ...prev, gameStarted: true }));
            break;
        }
        case "noveJmeno": {
            const commaIdx = payload.indexOf(",");
            if (commaIdx === -1) break;
            const playerId = payload.slice(0, commaIdx);
            const newName = payload.slice(commaIdx + 1);
            console.log("zpracovávám noveJmeno", payload, playerId, newName);

            const isUnnamed = (name: string) =>
                name === t("nepojmenovaný hráč") ||
                name === "nepojmenovaný hráč" ||
                name.trim() === "";

            const currentState = stateRef.current;
            const isMeNow = String(currentState?.playerId ?? "") === playerId;
            const existingPlayerNow = currentState?.players?.find(p => String(p.id) === playerId);

            // Ukážeme toast, pokud se přejmenovává jiný hráč z nepojmenovaného na reálné jméno
            if (!isMeNow && existingPlayerNow && isUnnamed(existingPlayerNow.name) && !isUnnamed(newName)) {
                toast.success(t(`Připojil se hráč {{name}}!`, { name: newName }));
            }

            setGameState(prev => {
                const isMe = String(prev.playerId ?? "") === playerId;
                const base = isMe ? { ...prev, name: newName } : { ...prev };
                return {
                    ...base,
                    players: base.players
                        ? base.players.map((p) => (String(p.id) === playerId ? { ...p, name: newName } : p))
                        : base.players,
                };
            });
            break;
        }
        case "setPostava": {
            const commaIdx = payload.indexOf(",");
            if (commaIdx === -1) break;
            const playerId = payload.slice(0, commaIdx);
            const character = payload.slice(commaIdx + 1);
            setGameState(prev => {
                const isMe = String(prev.playerId ?? "") === playerId;
                return {
                    ...prev,
                    character: isMe ? character : prev.character,
                    players: prev.players
                        ? prev.players.map(p => String(p.id) === playerId ? { ...p, character } : p)
                        : prev.players,
                };
            });
            break;
        }
        case "noveIdHrace": {
            const myId = parseSafeInt(payload);
            if (myId === null) break;
            setGameState(prev => {
                // Najdi si svoje info v seznamu hráčů a synchronizuj dostupná pole
                const myInfo = prev.players?.find(p => p.id === myId);

                return {
                    ...prev,
                    playerId: myId,
                    isAdmin: myInfo ? (myInfo.isAdmin ?? false) : (prev.isAdmin ?? false),
                    name: myInfo ? (myInfo.name || prev.name) : prev.name,
                    character: myInfo ? (myInfo.character || prev.character) : prev.character,
                    health: myInfo ? (myInfo.health ?? prev.health) : prev.health,
                    inPlayCards: myInfo?.inPlayCards ? myInfo.inPlayCards : prev.inPlayCards,
                };
            });
            break;
        }
        case "novaKarta": {
            try {
                const json = JSON.parse(payload) as ServerCard;
                const card: CardType = { image: json.obrazek, id: json.id, name: json.jmeno, isPlayable: json.hratelna, isPutInPlayable: json.vylozitelna };
                setGameState(prev => {
                    const existing = prev.handCards ?? [];
                    const idx = existing.findIndex(c => c.id === card.id);
                    if (idx >= 0) {
                        const updated = [...existing];
                        updated[idx] = card;
                        return { ...prev, handCards: updated };
                    }
                    return {
                        ...prev,
                        handCards: [...existing, card]
                    };
                });
            } catch (error) {
                console.error(t("Chybná odpověď serveru."), error, payload);
            }
            break;
        }
        case "role": {
            setGameState(prev => ({ ...prev, role: payload }));
            break;
        }
        case "zmenaPoctuKaret": {
            const parts = payload.split(",");
            const playerId = parts[0] ?? "";
            const newCardCount = parseSafeInt(parts[1]);
            if (playerId === "" || newCardCount === null) break;
            updatePlayerProperty(setGameState, playerId, "cardsInHand", newCardCount);
            break;
        }
        case "hraZacala": {
            const gameCode = stateRef.current?.gameCode;
            const startedKey = gameCode ? `game_started_all_${gameCode}` : null;
            const alreadySent = Boolean(
                (startedKey && typeof sessionStorage !== 'undefined' && sessionStorage.getItem(startedKey)) ||
                stateRef.current?.gameStarted
            );

            if (!alreadySent) {
                if (startedKey && typeof sessionStorage !== 'undefined') {
                    sessionStorage.setItem(startedKey, 'true');
                }
                const gameTypeName = stateRef.current?.gameTypeName || stateRef.current?.gameTypesAvailable?.[0]?.name || "Bang";
                posthog.capture('game_started_all', {
                    game_code: gameCode,
                    player_count: stateRef.current?.players?.length ?? 0,
                    game_type_name: gameTypeName,
                    is_admin: stateRef.current?.isAdmin ?? false
                });
            }
            setGameState(prev => ({ ...prev, gameStarted: true }));
            toast.success(t('Hra zahájena!'));
            break;
        }
        case "hraObnovena": {
            setGameState(prev => ({ ...prev, gameStarted: true }));
            break;
        }
        case "novyPocetKaret": {
            const parts = payload.split(",");
            const playerId = parts[0] ?? "";
            const newCardCount = parseSafeInt(parts[1]);
            if (playerId === "" || newCardCount === null) break;
            updatePlayerProperty(setGameState, playerId, "cardsInHand", newCardCount);
            break;
        }
        case "odehrat":
            zbaveniSeKarty("discard", payload, stateRef, setGameState);
            break;
        case "spalit":
            zbaveniSeKarty("fire", payload, stateRef, setGameState);
            break;
        case "spalenaVylozena":
            //payload: cardId,playerId
            setGameState(prev => {
                const parts = payload.split(",");
                const cardId = parseSafeInt(parts[0]);
                const playerId = parts[1] ?? "";
                if (cardId === null || playerId === "") return prev;
                const isMe = String(prev.playerId ?? "") === playerId;

                let cardImage: string | undefined;
                if (isMe) {
                    cardImage = prev.inPlayCards?.find(c => c.id === cardId)?.image;
                }
                if (!cardImage) {
                    const targetPlayer = prev.players?.find(p => String(p.id) === playerId);
                    cardImage = targetPlayer?.inPlayCards?.find(c => c.id === cardId)?.image;
                }
                const nextDiscard = cardImage ? [...prev.discardPile, cardImage] : prev.discardPile;

                const updatedPlayers = prev.players
                    ? prev.players.map(p => {
                        if (String(p.id) === playerId) {
                            return { ...p, inPlayCards: (p.inPlayCards ?? []).filter(c => c.id !== cardId) };
                        }
                        return p;
                    })
                    : prev.players;

                return {
                    ...prev,
                    inPlayCards: isMe ? (prev.inPlayCards?.filter(c => c.id !== cardId) ?? []) : prev.inPlayCards,
                    players: updatedPlayers,
                    discardPile: nextDiscard
                };
            });

            break;
        case "stavHry": {
            // Payload obsahuje text (nebo $klíč), který se přeloží při vykreslení v CentralPanel
            setGameState(prev => ({ ...prev, gameStateMessege: payload }));
            break;
        }
        case "tvujTahZacal": {
            setGameState(prev => ({
                ...prev,
                turnPlayerId: prev.playerId ?? null,
                players: prev.players
                    ? prev.players.map((p) => ({
                        ...p,
                        isCurrentTurn: prev.playerId != null && p.id === prev.playerId,
                    }))
                    : prev.players,
            }));
            toast.success(t('Tvůj tah začal!'));
            notify(t('Tvůj tah začal!'));
            break;
        }
        case "tahZacal": {
            const parsedPlayerId = parseSafeInt(payload);
            if (parsedPlayerId === null) break;
            setGameState(prev => ({
                ...prev,
                turnPlayerId: parsedPlayerId,
                players: prev.players
                    ? prev.players.map((p) => ({
                        ...p,
                        isCurrentTurn: p.id === parsedPlayerId,
                    }))
                    : prev.players,
            }));
            break;
        }
        case "hracSkoncil": {
            const finishedPlayerId = parseSafeInt(payload);
            if (finishedPlayerId === null) break;
            setGameState(prev => ({
                ...prev,
                players: prev.players
                    ? prev.players.map((p) =>
                        p.id === finishedPlayerId ? { ...p, isCurrentTurn: false } : p
                    )
                    : prev.players,
            }));
            break;
        }
        case "Echo": {
            break;
        }
        case "token": {
            localStorage.setItem("gameToken", payload);
            sessionStorage.setItem("gameToken", payload);
            console.log("uložen token", payload);
            break;
        }
        case "vyberAkci": {
            try {
                const json = JSON.parse(payload) as { id: number, akce: { id: number; nazev: string }[], nadpis?: string, notClosable?: boolean };
                const actions = json.akce.map(a => ({ id: a.id, name: translateServerText(a.nazev) }));
                const notClosable = json.notClosable ?? true;
                const heading = json.nadpis ? translateServerText(json.nadpis) : t("Vyber akci kterou chceš provést.");
                openDialog({
                    type: "CONFIRM_ACTION", data: { actions }, dialogHeader: heading, notClosable, callback: (selectedAction: number) => {
                        console.log(t("vybraná akce"), selectedAction);
                        if (stateRef.current?.playerId == null) {
                            toast.error(t("Nelze provést akci, protože není znám tvůj hráčský ID"));
                            return;
                        }
                        const activeSocket = socketRef?.current ?? socket;
                        if (!isSocketOpen(activeSocket)) {
                            toast.error(t("Nelze provést akci, protože není navázáno spojení se serverem"));
                            return;
                        }
                        activeSocket.send(`dialog:${json.id},${selectedAction}`);
                    }
                });
            } catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "vyberHrace": {
            try {
                const json = JSON.parse(payload) as { id: number, hraci: number[], nadpis?: string, min?: number, max?: number, notClosable?: boolean };
                const heading = json.nadpis ? translateServerText(json.nadpis) : t("Vyber hráče");
                const min = json.min ?? 1;
                const max = json.max ?? 1;
                const notClosable = json.notClosable ?? true;
                const players = (stateRef.current?.players ?? []).filter(p => json.hraci.includes(p.id)).map(p => ({ id: p.id, name: p.name }));
                openDialog({
                    type: "SELECT_PLAYER", data: { players, min, max }, dialogHeader: heading, notClosable, callback: (selectedPlayers: number[]) => {
                        console.log("vybraní hráči:", selectedPlayers);
                        if (stateRef.current?.playerId == null) {
                            toast.error(t("Nelze provést akci, protože není znám tvůj hráčský ID"));
                            return;
                        }
                        const activeSocket = socketRef?.current ?? socket;
                        if (!isSocketOpen(activeSocket)) {
                            toast.error(t("Nelze provést akci, protože není navázáno spojení se serverem"));
                            return;
                        }
                        activeSocket.send(`dialog:${json.id},${selectedPlayers.join(",")}`);
                    }
                });
            } catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "vyberKartu": {
            try {
                const json = JSON.parse(payload) as { id: (string | number), karty: ServerCard[], nadpis?: string, min?: number, max?: number, notClosable?: boolean };
                const heading = json.nadpis ? translateServerText(json.nadpis) : t("Vyber kartu");
                const min = json.min ?? 1;
                const max = json.max ?? 1;
                const notClosable = json.notClosable ?? true;
                const cards = json.karty.map(k => ({ image: k.obrazek, id: k.id, name: translateServerText(k.jmeno), isPlayable: k.hratelna, isPutInPlayable: k.vylozitelna }));
                openDialog({
                    type: "SELECT_CARD", data: { cards, min, max }, dialogHeader: heading, notClosable, callback: (selectedCards: number[]) => {
                        console.log("vybrané karty:", selectedCards);
                        if (stateRef.current?.playerId == null) {
                            toast.error(t("Nelze provést akci, protože není znám tvůj hráčský ID"));
                            return;
                        }
                        const activeSocket = socketRef?.current ?? socket;
                        if (!isSocketOpen(activeSocket)) {
                            toast.error(t("Nelze provést akci, protože není navázáno spojení se serverem"));
                            return;
                        }
                        activeSocket.send(`dialog:${json.id},${selectedCards.join(",")}`);
                    }
                });
            } catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "vyhral": {  // Jeden ze 2 způsobů jak to oznámit
            const winnerId = payload;
            posthog.capture('game_won', { winner_id: winnerId });
            const state = stateRef.current;
            if (state == null) {
                toast.error(t("Někdo vyhrál, neví se kdo."));
                return;
            }
            const winner = state.players?.find((p) => String(p.id) === String(winnerId));
            if (winner == null) {
                toast.error(t("Někdo vyhrál, neví se kdo."));
                return;
            }
            openDialog({ type: "INFO", data: { header: t("Konec hry"), message: t(`Hru vyhrál hráč . Gratuluji!`, { winner: winner.name }) }, dialogHeader: t("Konec hry"), notClosable: false });
            break;
        }
        case "welcome": {
            //toto by měl přijít jako první po připojení
            setGameState(prev => ({ ...prev, startedConection: true }));
            if (isSocketOpen(socket)) {
                socket.send("infoHer");
            }
            break;
        }
        case "infoHer": {
            try {
                const json = JSON.parse(payload) as { verze: string, hry: { jmeno: string, id: number, popis: string, url: string, podporujeBoty?: boolean }[] };
                setGameState(prev => ({ ...prev, gameTypesAvailable: json.hry.map(h => ({ id: h.id, name: h.jmeno, description: h.popis, url: h.url, supportsBots: Boolean(h.podporujeBoty) })) }));
            } catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "pocetZivotu": {
            const parts = payload.split(",");
            const parsedPlayerId = parseSafeInt(parts[0]);
            const newHealth = parseSafeInt(parts[1]);
            if (parsedPlayerId === null || newHealth === null) {
                break;
            }
            const isMeNow = stateRef.current?.playerId === parsedPlayerId;
            setGameState(prev => {
                const isMe = prev.playerId === parsedPlayerId;
                const updatedPlayers = prev.players
                    ? prev.players.map(p => p.id === parsedPlayerId ? { ...p, health: newHealth } : p)
                    : prev.players;
                return {
                    ...prev,
                    health: isMe ? newHealth : prev.health,
                    players: updatedPlayers,
                };
            });
            if (isMeNow) {
                toast(t(`Máš nyní životů`, { count: newHealth }), { icon: "❤️" });
            }
            break;
        }
        case "vylozeni": {
            // payload ze serveru je: "kym,predKoho,{json}"
            const firstComma = payload.indexOf(",");
            const secondComma = payload.indexOf(",", firstComma + 1);

            if (firstComma === -1 || secondComma === -1) {
                console.error("vylozeni: neplatný formát payloadu", payload);
                toast.error(t("Chybná odpověď serveru."));
                break;
            }

            const kym = parseSafeInt(payload.slice(0, firstComma));
            const predKoho = parseSafeInt(payload.slice(firstComma + 1, secondComma));
            const jsonStr = payload.slice(secondComma + 1).trim();

            if (kym === null || predKoho === null) {
                console.error("vylozeni: neplatná ID hráčů", payload);
                toast.error(t("Chybná odpověď serveru."));
                break;
            }

            let co: ServerCard;
            try {
                co = JSON.parse(jsonStr);
            } catch (e) {
                console.error("vylozeni: nelze parsovat JSON části", jsonStr, e);
                toast.error(t("Chybná odpověď serveru."));
                break;
            }

            console.log("zpracovávám vylozeni", payload, { kym, predKoho, co });
            const card: CardType = { id: co.id, image: co.obrazek, name: co.jmeno, isPlayable: co.hratelna, isPutInPlayable: co.vylozitelna };

            setGameState((prev) => {
                const nextState = { ...prev };
                const statePlayerId = nextState.playerId ?? null;

                // Odebrání karty z ruky hráči, který ji zahrál (kym)
                if (statePlayerId !== null && kym === statePlayerId) {
                    nextState.handCards = (nextState.handCards ?? []).filter((c) => c.id !== card.id);
                }

                // Přidání karty na stůl před hráče, který je cíl (predKoho), a odstranění případné duplicity u ostatních
                nextState.players = (nextState.players ?? []).map((p) => {
                    const existing = p.inPlayCards ?? [];
                    if (p.id === predKoho) {
                        if (!existing.some(c => c.id === card.id)) {
                            return { ...p, inPlayCards: [...existing, card] };
                        }
                        return p;
                    }
                    if (existing.some(c => c.id === card.id)) {
                        return { ...p, inPlayCards: existing.filter(c => c.id !== card.id) };
                    }
                    return p;
                });

                if (statePlayerId !== null) {
                    const existing = nextState.inPlayCards ?? [];
                    if (predKoho === statePlayerId) {
                        if (!existing.some(c => c.id === card.id)) {
                            nextState.inPlayCards = [...existing, card];
                        }
                    } else if (existing.some(c => c.id === card.id)) {
                        nextState.inPlayCards = existing.filter(c => c.id !== card.id);
                    }
                }

                return nextState;
            });

            break;
        }
        case "povoleneUI": {
            try {
                const json = JSON.parse(payload) as string[];
                setGameState(prev => ({ ...prev, allowedUIElements: json }));
            } catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "overeniTokenu": {
            const isValid = payload === "true";
            setGameState(prev => ({ ...prev, isTokenValid: isValid }));
            break;
        }
        case "rychleOznameni": {
            notify(translateServerText(payload));
            break;
        }
        case "vysledkyHry": {
            try {
                const json = JSON.parse(payload) as number[][];
                setGameState(prev => ({ ...prev, winningPlaces: json }));
            } catch (error) {
                console.error("Chyba při parsování vysledkyHry", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "konecHry": {
            if (!stateRef.current?.gameEnded) {
                posthog.capture('game_ended');
                if (stateRef.current?.isAdmin) {
                    const gameTypeName = stateRef.current?.gameTypeName || stateRef.current?.gameTypesAvailable?.[0]?.name || "Bang";
                    posthog.capture('game_ended_admin', {
                        game_code: stateRef.current?.gameCode,
                        player_count: stateRef.current?.players?.length ?? 0,
                        game_type_name: gameTypeName
                    });
                }
            }
            setGameState(prev => ({ ...prev, gameEnded: true }));
            ['cs', 'en', i18n.language].filter(Boolean).forEach(lng => {
                i18n.removeResourceBundle(lng, 'plugin');
            });
            break;
        }
        case "noveUI": {
            try {
                const json = JSON.parse(payload) as { id: number, text: string, disabled: boolean };
                // Ukládáme původní text (včetně případného $klíče), překlad probíhá při vykreslení v CentralPanel
                setGameState(prev => {
                    const existingIndex = prev.customUIButtons.findIndex(btn => btn.id === json.id);
                    if (existingIndex >= 0) {
                        // Aktualizace existujícího tlačítka
                        const updated = [...prev.customUIButtons];
                        updated[existingIndex] = { id: json.id, text: json.text, disabled: json.disabled };
                        return { ...prev, customUIButtons: updated };
                    } else {
                        // Přidání nového tlačítka
                        return { ...prev, customUIButtons: [...prev.customUIButtons, { id: json.id, text: json.text, disabled: json.disabled }] };
                    }
                });
            } catch (error) {
                console.error("chyba při parsování noveUI", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "odebratUI": {
            const uiId = parseSafeInt(payload);
            if (uiId === null) {
                console.error("chyba při parsování odebratUI", payload);
                toast.error(t('Chybná odpověď serveru.'));
                break;
            }
            setGameState(prev => ({
                ...prev,
                customUIButtons: prev.customUIButtons.filter(btn => btn.id !== uiId)
            }));
            break;
        }
        case "vyberText": {
            try {
                const json = JSON.parse(payload) as { id: number, title?: string, placeholder?: string, buttonText?: string, notClosable?: boolean };
                const notClosable = json.notClosable ?? false;
                const title = json.title ? translateServerText(json.title) : t("Zadej text");
                const placeholder = json.placeholder ? translateServerText(json.placeholder) : undefined;
                const buttonText = json.buttonText ? translateServerText(json.buttonText) : undefined;
                openDialog({
                    type: "TEXT", data: { title, placeholder, buttonText }, dialogHeader: title, notClosable, callback: (text: string) => {
                        console.log("zadaný text:", text);
                        if (stateRef.current?.playerId == null) {
                            toast.error(t("Nelze provést akci, protože není znám tvůj hráčský ID"));
                            return;
                        }
                        const activeSocket = socketRef?.current ?? socket;
                        if (!isSocketOpen(activeSocket)) {
                            toast.error(t("Nelze provést akci, protože není navázáno spojení se serverem"));
                            return;
                        }
                        activeSocket.send(`dialog:${json.id},${text}`);
                    }
                });
            } catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "koloStesti": {  // Poznámka: náhoda probíhá na serveru, není třeba posílat oddpověď
            try {
                const json = JSON.parse(payload) as { moznosti: { name: string, barva: string, id: number, velikost: number }[], vybranaMoznost: number, nadpis: string };
                const heading = json.nadpis ? translateServerText(json.nadpis) : "";
                openDialog({ type: "LUCKY_WHEEL", data: { options: json.moznosti.map(o => ({ name: translateServerText(o.name), color: o.barva, id: o.id, size: o.velikost })), chosedOptionId: json.vybranaMoznost }, dialogHeader: heading, notClosable: false });

            } catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }

        case "obrazekDobiracihoBalicku": {
            setGameState(prev => ({ ...prev, talonTopCard: payload }));
            break;
        }
        case "nahradHru": {
            posthog.capture('game_replacement_offered');
            openDialog({
                type: "CONFIRM", data: { title: t("Byl jsi pozván do jiné hry. Chceš se tam připojit?") }, dialogHeader: t("Potvrzení"), notClosable: false, callback: (confirmed) => {
                    if (confirmed) {
                        posthog.capture('game_replacement_accepted');
                        sessionStorage.setItem("autoconnect", payload);
                        window.location.reload();
                    } else {
                        posthog.capture('game_replacement_declined');
                    }
                }
            });
            break;
        }
        case "nahradHruBezPtani": {
            posthog.capture('game_replacement_forced');
            sessionStorage.setItem("autoconnect", payload);
            window.location.reload();
            break;
        }

        default: {
            console.log("=> klient nezná");
            break;
        }
    }
}

export function updatePlayerProperty(
    setGameState: (updater: (prev: GameStateType) => GameStateType) => void,
    playerId: string,
    property: keyof Player,
    value: Player[keyof Player]
) {
    setGameState((prevState) => ({
        ...prevState,
        players: prevState.players
            ? prevState.players.map((player) =>
                String(player.id) == String(playerId)
                    ? { ...player, [property]: value } as Player
                    : player
            )
            : prevState.players
    }));
}


export function connectToGame(
    ws: WebSocket | null,
    setGameState: (updater: (prev: GameStateType) => GameStateType) => void,
    gameCode: string,
    name: string
) {
    if (isSocketOpen(ws)) {
        setGameState(prevState => resetGameState(prevState, { gameCode, inGame: true }));
        pendingJoinNames.set(ws, name);
        ws.send("pripojeniKeHre:" + gameCode);
    }
}

export function createGame(
    ws: WebSocket | null,
    gameTypeId: number,
    name: string,
    setGameState?: (updater: (prev: GameStateType) => GameStateType) => void
) {
    if (isSocketOpen(ws)) {
        if (setGameState) {
            setGameState(prevState => resetGameState(prevState));
        }
        pendingJoinNames.set(ws, name);
        ws.send("novaHra:" + gameTypeId);
    }
}

export function changePlayerName(ws: WebSocket | null, newName: string) {
    if (isSocketOpen(ws)) {
        ws.send("noveJmeno:" + newName);
    }
}

export function chooseCharacter(
    ws: WebSocket | null,
    changeGameState: (updater: (prev: GameStateType) => GameStateType) => void,
    character: string
) {
    if (!isSocketOpen(ws)) {
        return;
    }
    posthog.capture('character_selected', { character: character });
    changeGameState((prev) => ({
        ...prev,
        character: character,
        characters: [],
        players: prev.players
            ? prev.players.map((p) => (p.id === prev.playerId ? { ...p, character } : p))
            : prev.players,
    }));
    ws.send("setPostava:" + character);
}
export function startGame(ws: WebSocket | null) {
    if (isSocketOpen(ws)) {
        posthog.capture('game_start_attempt');
        ws.send("zahajeniHry");
    }
}
export function addBot(ws: WebSocket | null, botName?: string) {
    if (isSocketOpen(ws)) {
        posthog.capture('bot_added', { bot_name: botName });
        if (botName) {
            ws.send("pridejBota:" + botName);
        } else {
            ws.send("pridejBota");
        }
    }
}
export function playCard(ws: WebSocket | null, cardId: number) {
    if (isSocketOpen(ws)) {
        posthog.capture('card_played', { card_id: cardId });
        ws.send("odehrani:" + cardId);
    }
}

export function drawCard(ws: WebSocket | null) {
    if (isSocketOpen(ws)) {
        posthog.capture('card_drawn');
        ws.send("linuti");
    }
}

export function returnToGame(
    ws: WebSocket | null,
    setGameState?: (updater: (prev: GameStateType) => GameStateType) => void
) {
    console.log("pokouším se vrátit do hry");
    if (isSocketOpen(ws)) {
        const token = sessionStorage.getItem("gameToken") || localStorage.getItem("gameToken");
        if (!token) {
            console.error(t("Nelze se vrátit do hry, protože není uložen token"));
            toast.error(t("Nelze se vrátit do hry, protože není uložen token"));
            return;
        }

        // Promazání stavu pro zamezení duplicity/nekonzistence dat před načtením nového stavu ze serveru
        if (setGameState) {
            setGameState(prev => resetGameState(prev, {
                name: prev.name,
                gameCode: prev.gameCode,
                inGame: true,
                startedConection: true
            }));
        }

        console.log("posílám vraceniSe s tokenem", token);
        markPendingRejoin(ws);
        ws.send("vraceniSe:" + token);
    }
}

export function endTurn(ws: WebSocket | null) {
    if (isSocketOpen(ws)) {
        posthog.capture('turn_ended');
        ws.send("konecTahu");
    }
}

export function fireCard(ws: WebSocket | null, cardId: number) {
    if (isSocketOpen(ws)) {
        posthog.capture('card_fired', { card_id: cardId });
        ws.send("spaleni:" + cardId);
    }
}

function zbaveniSeKarty(
    how: "fire" | "discard",
    payload: string,
    stateRef: RefObject<GameStateType>,
    setGameState: (updater: (prev: GameStateType) => GameStateType) => void
) {
    const pipeIdx = payload.indexOf("|");
    if (pipeIdx === -1) {
        console.error(`Chyba při parsování ${how}: chybí oddělovač '|'.`, payload);
        toast.error(t('Chybná odpověď serveru.'));
        return;
    }

    const playerId = payload.slice(0, pipeIdx);
    const jsonPart = payload.slice(pipeIdx + 1);

    try {
        const parsed = JSON.parse(jsonPart) as Partial<ServerCard> | null;
        if (!parsed || typeof parsed !== "object" || typeof parsed.id !== "number") {
            console.error(`Chyba při parsování ${how}: neplatná data karty.`, payload);
            toast.error(t('Chybná odpověď serveru.'));
            return;
        }
        const card = { image: parsed.obrazek, id: parsed.id };
        console.log("zpracovávám " + how, parsed, card);
        console.log("playerId", playerId, "currentPlayerId", stateRef.current?.playerId, stateRef.current);

        // Speciální případ: playerId === "-1" znamená otočení vrchní karty (bez hráče)
        if (playerId === "-1") {
            if (typeof card.image === "string" && card.image.length > 0) {
                setGameState(prev => ({
                    ...prev,
                    discardPile: [...prev.discardPile, card.image as string]
                }));
            }
            return;
        }

        setGameState(prev => {
            const isCurrent = String(prev.playerId ?? "") === String(playerId);
            const nextDiscard = typeof card.image === "string" && card.image.length > 0
                ? [...prev.discardPile, card.image]
                : prev.discardPile;

            const updatedPlayers = (prev.players ?? []).map(p =>
                String(p.id) === String(playerId)
                    ? { ...p, inPlayCards: (p.inPlayCards ?? []).filter(c => c.id !== card.id) }
                    : p
            );

            if (isCurrent) {
                // Nejprve se pokusíme odstranit z ruky, pokud tam není, odstraníme z vyložených karet
                const wasInHand = (prev.handCards ?? []).some(c => c.id === card.id);
                const nextHand = wasInHand
                    ? (prev.handCards ?? []).filter(c => c.id !== card.id)
                    : (prev.handCards ?? []);

                const nextInPlay = wasInHand
                    ? prev.inPlayCards // karta byla v ruce, inPlayCards zůstává
                    : (prev.inPlayCards ?? []).filter(c => c.id !== card.id); // karta byla ve hře

                return {
                    ...prev,
                    handCards: nextHand,
                    inPlayCards: nextInPlay,
                    players: updatedPlayers,
                    discardPile: nextDiscard
                };
            } else {
                // Jiný hráč: přidej do discardu a odeber z jeho vyložených karet v players
                return {
                    ...prev,
                    players: updatedPlayers,
                    discardPile: nextDiscard
                };
            }
        });
    } catch (error) {
        console.error("Chyba při parsování.", error, payload);
        toast.error(t('Chybná odpověď serveru.'));
    }
}

export function putCardInPlay(ws: WebSocket | null, cardId: number) {
    if (isSocketOpen(ws)) {
        posthog.capture('card_put_in_play', { card_id: cardId });
        console.log("putCardInPlay - vykládám kartu do hry:", cardId);
        ws.send("vylozeni:" + cardId);
    }
}

export function putCardInPlayOnPlayer(ws: WebSocket | null, cardId: number, playerId: number) {
    if (isSocketOpen(ws)) {
        posthog.capture('card_put_in_play_on_player', { card_id: cardId, target_player_id: playerId });
        console.log("putCardInPlayOnPlayer - vykládám kartu na hráče:", cardId, "na hráče:", playerId);
        ws.send("vylozeni:" + cardId + "," + playerId);
    }
}

export function clickUIButton(ws: WebSocket | null, buttonId: number) {
    if (isSocketOpen(ws)) {
        posthog.capture('ui_button_clicked', { button_id: buttonId });
        ws.send(`uiClick:${buttonId}`);
    }
}

export function startNewGameAndDeleteThisOne(
    ws: WebSocket | null,
    openDialog: (dialog: DialogState) => void,
    gameState: GameStateType,
    socketRef?: RefObject<WebSocket | null>
) {
    let games: { id: number; name: string }[] = [];
    if (gameState.gameTypesAvailable) {
        games = gameState.gameTypesAvailable.map(g => ({ id: g.id + 1, name: translateServerText(g.name) }));
    }

    const dialog: DialogState = {
        type: "CONFIRM_ACTION",
        data: { actions: [{ id: 0, name: t("Zrušit") }, ...games] },
        dialogHeader: t("Jakou hru začít? Ostatní hráči budou pozváni."),
        notClosable: false,
        callback: (confirmed) => {
            const activeSocket = socketRef?.current ?? ws;
            if (confirmed && isSocketOpen(activeSocket)) {
                posthog.capture('game_replace_confirmed', { game_type_id: confirmed - 1 });
                activeSocket.send(`nahradHru:${confirmed - 1}`);
            } else {
                posthog.capture('game_replace_cancelled');
            }
        }
    };

    openDialog(dialog);
}

export function kickPlayer(ws: WebSocket | null, playerId: number) {
    if (isSocketOpen(ws)) {
        posthog.capture('player_kicked', { kicked_player_id: playerId });
        ws.send("vyhodHrace:" + playerId);
    }
}

export function sendGameConfigChange(ws: WebSocket | null, key: string, value: ConfigValue) {
    if (isSocketOpen(ws)) {
        posthog.capture('game_config_changed', { config_key: key, config_value: value });
        ws.send("zmenaKonfigurace:" + JSON.stringify({ klic: key, hodnota: value }));
    }
}