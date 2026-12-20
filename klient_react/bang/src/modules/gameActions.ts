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
    socket:WebSocket | null,
    notify: (text: string) => void,
    onOtherTabConnected?: () => void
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
                    gameConfigValues: {
                        ...initialValues,
                        ...(prev.gameConfigValues || {})
                    }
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
                const translatedError = translateServerText(json.error);
                posthog.capture('server_error_received', { error_message: translatedError, error_code: json.kod, raw_error: json.error });

                if (json.kod === 22 || json.error === "$error.pripojen_v_jine_zalozce") {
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

                if (json.kod === 19) {
                    sessionStorage.removeItem("gameToken");
                    localStorage.removeItem("gameToken");
                }

                if(json.kod === 5 || json.kod === 19 || json.error.includes("Hra neexistuje") || json.error.includes("hra už byla zahájena")){ // opraveno
                    //Hra neexistuje nebo byl hráč vyhozen
                    setGameState(prev => ({ ...prev, inGame: false, gameCode: null }) );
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
            if (socket && socket.readyState === WebSocket.OPEN) {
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
            const max = parseInt(payload.trim(), 10);
            if (!isNaN(max)) {
                setGameState(prev => ({ ...prev, maxBots: max }));
            }
            break;
        }
        case "pripojenKeHre": {
            posthog.capture('game_joined_success');
            setGameState(prev => ({ ...prev, inGame: true }));
            if (socket && socket.readyState === WebSocket.OPEN) {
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
                            character: player.postava ?? existingPlayer?.character ?? "",
                            isCurrentTurn: existingPlayer ? existingPlayer.isCurrentTurn : (prev.turnPlayerId === player.id),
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
                        character: myInfo ? (myInfo.character ?? prev.character) : prev.character,
                        name: myInfo ? (myInfo.name ?? prev.name) : prev.name,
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
                        character: json.postava ?? existingPlayer?.character ?? "",
                        isCurrentTurn: existingPlayer ? existingPlayer.isCurrentTurn : (prev.turnPlayerId === json.id),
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
                        character: isMe ? (json.postava ?? prev.character) : prev.character,
                        name: isMe ? (json.jmeno ?? prev.name) : prev.name,
                        health: isMe ? (json.zivoty ?? prev.health) : prev.health
                    };
                });
                console.log("nový hráč", json);
            } catch (error) {
                console.error(t("Chybná odpověď serveru."), error, payload);
            }
            break;
        }
        case "pripojeniHrace": {
            const playerId = Number(payload);
            setGameState(prev => ({
                ...prev,
                players: prev.players
                    ? prev.players.map(p => p.id === playerId ? { ...p, isOnline: true } : p)
                    : prev.players
            }));
            break;
        }
        case "odpojeniHrace": {
            const playerId = Number(payload);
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
            const parts = payload.split(",");
            const playerId = parts[0] ?? "";
            const newName = parts[1] ?? "";
            console.log("zpracovávám noveJmeno", payload, playerId, newName);

            setGameState(prev => {
                const isMe = String(prev.playerId ?? "") === playerId;
                const existingPlayer = prev.players?.find(p => String(p.id) === playerId);

                // Ukážeme toast, pokud se přejmenovává jiný hráč z nepojmenovaného na reálné jméno
                if (!isMe && existingPlayer && (
                    existingPlayer.name === t("nepojmenovaný hráč") || 
                    existingPlayer.name === "nepojmenovaný hráč" || 
                    existingPlayer.name === ""
                )) {
                    toast.success(t(`Připojil se hráč {{name}}!`, {name: newName}));
                }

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
            const parts = payload.split(",");
            const playerId = parts[0] ?? "";
            const character = parts[1] ?? "";
            updatePlayerProperty(setGameState, playerId, "character", character);
            setGameState(prev => {
                if (String(prev.playerId ?? "") === playerId) {
                    return { ...prev, character: character };
                }
                return prev;
            });
            break;
        }
        case "noveIdHrace": {
            const myId = parseInt(payload);
            setGameState(prev => {
                // Najdi si svoje info v seznamu hráčů a zjisti isAdmin
                const myInfo = prev.players?.find(p => p.id === myId);
                
                return { 
                    ...prev, 
                    playerId: myId,
                    isAdmin: myInfo?.isAdmin ?? false
                };
            });
            break;
        }
        case "novaKarta": {
            try {
                const json = JSON.parse(payload) as ServerCard;
                const card = { image: json.obrazek, id: json.id, name: json.jmeno, isPlayable: json.hratelna, isPutInPlayable: json.vylozitelna };
                setGameState(prev => ({
                    ...prev,
                    handCards: prev.handCards ? [...prev.handCards, card] : [card]
                }));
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
            const newCardCount = parseInt(parts[1] ?? "0");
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
            const newCardCount = parseInt(parts[1] ?? "0");
            updatePlayerProperty(setGameState, playerId, "cardsInHand", newCardCount);
            break;
        }
        case "odehrat": 
            zbaveniSeKarty("discard", payload,stateRef,setGameState);
           break;
        case "spalit":
            zbaveniSeKarty("fire", payload,stateRef,setGameState);
            break;        
        case "spalenaVylozena":
            //payload: cardId,playerId
            setGameState(prev => {
                const parts = payload.split(",");
                const cardId = parseInt(parts[0] ?? "");
                const playerId = parts[1] ?? "";
                const isMe = String(prev.playerId ?? "") === playerId;

                let cardImage: string | undefined;
                if (isMe) {
                    cardImage = prev.inPlayCards?.find(c => c.id === cardId)?.image;
                } else {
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
            // Payload obsahuje text, který se má zobrazit v centru obrazovky
            setGameState(prev => ({ ...prev, gameStateMessege: translateServerText(payload) }));
            break;
        }
        case "tvujTahZacal": {
            setGameState(prev => ({ ...prev, turnPlayerId: prev.playerId ?? null }));
            toast.success(t('Tvůj tah začal!'));
            notify(t('Tvůj tah začal!'));
            break;
        }
        case "tahZacal": {
            const playerId = payload;
            setGameState(prev => ({
                ...prev,
                turnPlayerId: parseInt(playerId),
                players: prev.players
                    ? prev.players.map((p) => ({
                        ...p,
                        isCurrentTurn: String(p.id) === String(playerId),
                    }))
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
                const json = JSON.parse(payload) as {id:number,akce:{ id: number; nazev: string }[], nadpis?: string, notClosable?: boolean}; 
                const actions = json.akce.map(a=>({id:a.id,name:translateServerText(a.nazev)}));
                const notClosable = json.notClosable ?? true;
                const heading = json.nadpis ? translateServerText(json.nadpis) : t("Vyber akci kterou chceš provést.");
                openDialog({type:"CONFIRM_ACTION", data:{actions},dialogHeader:heading,notClosable,callback:(selectedAction:number)=>{
                    console.log(t("vybraná akce"),selectedAction);
                    if(stateRef.current?.playerId == null){
                        toast.error(t("Nelze provést akci, protože není znám tvůj hráčský ID"));
                        return;
                    }
                    if(socket == null){
                        toast.error(t("Nelze provést akci, protože není navázáno spojení se serverem"));
                        return;
                    }
                    socket.send(`dialog:${json.id},${selectedAction}`);
                    
                }});
            }catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "vyberHrace": {
            try {
                const json = JSON.parse(payload) as {id:number,hraci:number[], nadpis?:string, min?:number, max?:number, notClosable?: boolean}; 
                const heading = json.nadpis ? translateServerText(json.nadpis) : t("Vyber hráče");
                const min = json.min ?? 1;
                const max = json.max ?? 1;
                const notClosable = json.notClosable ?? true;
                const players = (stateRef.current?.players ?? []).filter(p=>json.hraci.includes(p.id)).map(p=>({id:p.id,name:p.name}));
                openDialog({type:"SELECT_PLAYER", data:{players,min,max},dialogHeader:heading,notClosable,callback:(selectedPlayers:number[])=>{
                    console.log("vybraní hráči:",selectedPlayers);
                    if(stateRef.current?.playerId == null){
                        toast.error(t("Nelze provést akci, protože není znám tvůj hráčský ID"));
                        return;
                    }
                    if(socket == null){
                        toast.error(t("Nelze provést akci, protože není navázáno spojení se serverem"));
                        return;
                    }
                    socket.send(`dialog:${json.id},${selectedPlayers.join(",")}`);
                    
                }});
            }catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "vyberKartu": {
            try {
                const json = JSON.parse(payload) as {id:(string | number),karty:ServerCard[], nadpis?:string, min?:number, max?:number, notClosable?: boolean}; 
                const heading = json.nadpis ? translateServerText(json.nadpis) : t("Vyber kartu");
                const min = json.min ?? 1;
                const max = json.max ?? 1;
                const notClosable = json.notClosable ?? true;
                const cards = json.karty.map(k=>({image:k.obrazek,id:k.id,name:translateServerText(k.jmeno),isPlayable:k.hratelna,isPutInPlayable:k.vylozitelna}));
                openDialog({type:"SELECT_CARD", data:{cards,min,max},dialogHeader:heading,notClosable,callback:(selectedCards:number[])=>{ 
                    console.log("vybrané karty:",selectedCards);
                    if(stateRef.current?.playerId == null){
                        toast.error(t("Nelze provést akci, protože není znám tvůj hráčský ID"));
                        return;
                    }
                    if(socket == null){
                        toast.error(t("Nelze provést akci, protože není navázáno spojení se serverem"));
                        return;
                    }
                    socket.send(`dialog:${json.id},${selectedCards.join(",")}`);
                }});
            }catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "vyhral":{  // Jeden ze 2 způsobů jak to oznámit
            const winnerId = payload;
            posthog.capture('game_won', { winner_id: winnerId });
            const state = stateRef.current;
            if(state == null){
                toast.error(t("Někdo vyhrál, neví se kdo."));
                return;
            }
            const winner = state.players?.find((p)=>String(p.id) === String(winnerId));
            if(winner == null){
                toast.error(t("Někdo vyhrál, neví se kdo."));
                return;
            }
            openDialog({type:"INFO", data:{header:t("Konec hry"),message:t(`Hru vyhrál hráč . Gratuluji!`, {winner:winner.name})}, dialogHeader:t("Konec hry"),notClosable:false });
            break;
        }
        case "welcome": {
            //toto by měl přijít jako první po připojení
            if(socket != null){
                stateRef.current.startedConection = true;
                socket.send("infoHer");
            }
            break;
        }
        case "infoHer": {
            try {
                const json = JSON.parse(payload) as {verze:string,hry:{jmeno:string,id:number,popis:string,url:string,podporujeBoty?:boolean}[]};
                setGameState(prev=>({...prev, gameTypesAvailable: json.hry.map(h=>({id:h.id,name:h.jmeno,description:h.popis,url:h.url,supportsBots:Boolean(h.podporujeBoty)}))}));
            }catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "pocetZivotu": {
            const parts = payload.split(",");
            const playerId = parts[0] ?? "";
            const newHealth = parseInt(parts[1] ?? "0");
            if(parseInt(playerId) === stateRef.current?.playerId){
                setGameState(prev=>({...prev, health:newHealth}));
                toast(t(`Máš nyní životů`, {count:newHealth}),{icon:"❤️"});
            }else{
                updatePlayerProperty(setGameState, playerId, "health", newHealth);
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

            const kym = Number(payload.slice(0, firstComma));
            const predKoho = Number(payload.slice(firstComma + 1, secondComma));
            const jsonStr = payload.slice(secondComma + 1).trim();

            let co: ServerCard;
            try {
                co = JSON.parse(jsonStr);
            } catch (e) {
                console.error("vylozeni: nelze parsovat JSON části", jsonStr, e);
                toast.error(t("Chybná odpověď serveru."));
                break;
            }

            console.log("zpracovávám vylozeni", payload, { kym, predKoho, co });
            const card: CardType = { id: co.id, image: co.obrazek , name:co.jmeno, isPlayable: co.hratelna, isPutInPlayable: co.vylozitelna };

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
        case "povoleneUI":{
            try {
                const json = JSON.parse(payload) as string[];
                setGameState(prev=>({...prev, allowedUIElements: json}));
            }catch (error) {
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
        case "rychleOznameni":{
            notify(translateServerText(payload));
            break;
        }
        case "vysledkyHry":{
            try{
                const json = JSON.parse(payload) as number[][];
                setGameState(prev=>({...prev, winningPlaces: json}));
            }catch(error){
                console.error("Chyba při parsování vysledkyHry", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "konecHry":{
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
            setGameState(prev=>({...prev, gameEnded:true}));
            ['cs', 'en', i18n.language].filter(Boolean).forEach(lng => {
                i18n.removeResourceBundle(lng, 'plugin');
            });
            break;
        }
        case "noveUI": {
            try {
                const json = JSON.parse(payload) as {id: number, text: string, disabled: boolean};
                const translatedText = translateServerText(json.text);
                setGameState(prev => {
                    const existingIndex = prev.customUIButtons.findIndex(btn => btn.id === json.id);
                    if (existingIndex >= 0) {
                        // Aktualizace existujícího tlačítka
                        const updated = [...prev.customUIButtons];
                        updated[existingIndex] = { id: json.id, text: translatedText, disabled: json.disabled };
                        return { ...prev, customUIButtons: updated };
                    } else {
                        // Přidání nového tlačítka
                        return { ...prev, customUIButtons: [...prev.customUIButtons, { id: json.id, text: translatedText, disabled: json.disabled }] };
                    }
                });
            } catch (error) {
                console.error("chyba při parsování noveUI", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "odebratUI": {
            try {
                const uiId = parseInt(payload);
                setGameState(prev => ({
                    ...prev,
                    customUIButtons: prev.customUIButtons.filter(btn => btn.id !== uiId)
                }));
            } catch (error) {
                console.error("chyba při parsování odebratUI", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "vyberText": {
            try {
                const json = JSON.parse(payload) as {id:number, title?:string, placeholder?:string, buttonText?:string, notClosable?: boolean};
                const notClosable = json.notClosable ?? false;
                const title = json.title ? translateServerText(json.title) : t("Zadej text");
                const placeholder = json.placeholder ? translateServerText(json.placeholder) : undefined;
                const buttonText = json.buttonText ? translateServerText(json.buttonText) : undefined;
                openDialog({type:"TEXT", data:{title, placeholder, buttonText},dialogHeader:title,notClosable,callback:(text:string)=>{
                    console.log("zadaný text:",text);
                    if(stateRef.current?.playerId == null){
                        toast.error(t("Nelze provést akci, protože není znám tvůj hráčský ID"));
                        return;
                    }
                    if(socket == null){
                        toast.error(t("Nelze provést akci, protože není navázáno spojení se serverem"));
                        return;
                    }
                    socket.send(`dialog:${json.id},${text}`);
                }});
            }catch (error) {
                console.error("chyba při parsování", error, payload);
                toast.error(t('Chybná odpověď serveru.'));
            }
            break;
        }
        case "koloStesti": {  // Poznámka: náhoda probíhá na serveru, není třeba posílat oddpověď
            try {
                const json = JSON.parse(payload) as {moznosti:{name:string,barva:string,id:number,velikost:number}[], vybranaMoznost:number, nadpis:string};
                const heading = json.nadpis ? translateServerText(json.nadpis) : "";
                openDialog({type:"LUCKY_WHEEL", data:{options:json.moznosti.map(o => ({name:translateServerText(o.name),color:o.barva,id:o.id,size:o.velikost})), chosedOptionId:json.vybranaMoznost},dialogHeader:heading,notClosable:false});
               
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
            openDialog({type:"CONFIRM", data:{title:t("Byl jsi pozván do jiné hry. Chceš se tam připojit?")}, dialogHeader:t("Potvrzení"), notClosable:false, callback:(confirmed)=>{
                if(confirmed){
                    posthog.capture('game_replacement_accepted');
                    sessionStorage.setItem("autoconnect", payload);
                    window.location.reload();
                } else {
                    posthog.capture('game_replacement_declined');
                }
            }});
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
    if (ws !== null) {
        setGameState(prevState => ({ ...prevState, gameCode: gameCode, inGame: true }));
        ws.send("pripojeniKeHre:" + gameCode);
        ws.send("noveJmeno:" + name);
        ws.send("nactiPreklady:" + (i18n.language || "cs"));
    }
}

export function createGame(ws: WebSocket | null,gameTypeId:number, name: string) {
    if (ws !== null) {
        ws.send("novaHra:"+gameTypeId);
        ws.send("noveJmeno:" + name);
        ws.send("nactiPreklady:" + (i18n.language || "cs"));
    }
}

export function changePlayerName(ws: WebSocket | null, newName: string) {
    if (ws !== null) {
        ws.send("noveJmeno:" + newName);
    }
}

export function chooseCharacter(
    ws: WebSocket | null,
    changeGameState: (updater: (prev: GameStateType) => GameStateType) => void,
    character: string
) {
    posthog.capture('character_selected', { character: character });
    changeGameState((prev) => ({ ...prev, character: character, characters: [] }));
    if (ws !== null) {
        ws.send("setPostava:" + character);
    }
}
export function startGame(ws: WebSocket | null) {
    if (ws !== null) {
        posthog.capture('game_start_attempt');
        ws.send("zahajeniHry");
    }
}
export function addBot(ws: WebSocket | null, botName?: string) {
    if (ws !== null) {
        posthog.capture('bot_added', { bot_name: botName });
        if (botName) {
            ws.send("pridejBota:" + botName);
        } else {
            ws.send("pridejBota");
        }
    }
}
export function playCard(ws: WebSocket | null, cardId: number) {
    if (ws !== null) {
        posthog.capture('card_played', { card_id: cardId });
        ws.send("odehrani:" + cardId);
    }
}

export function drawCard(ws: WebSocket | null) {
    if (ws !== null) {
        posthog.capture('card_drawn');
        ws.send("linuti");
    }
}

export function returnToGame(
    ws: WebSocket | null,
    setGameState?: (updater: (prev: GameStateType) => GameStateType) => void
) {
    console.log("pokouším se vrátit do hry");
    if (ws !== null) {
        const token = sessionStorage.getItem("gameToken") || localStorage.getItem("gameToken");
        if (!token) {
            console.error(t("Nelze se vrátit do hry, protože není uložen token"));
            toast.error(t("Nelze se vrátit do hry, protože není uložen token"));
            return;
        }

        // Promazání stavu pro zamezení duplicity/nekonzistence dat před načtením nového stavu ze serveru
        if (setGameState) {
            setGameState(prev => ({
                ...gameStateDefault,
                name: prev.name,
                gameCode: prev.gameCode,
                gameTypesAvailable: prev.gameTypesAvailable,
                inGame: true,
                startedConection: true
            }));
        }
        
        console.log("posílám vraceniSe s tokenem", token);
        ws.send("vraceniSe:" + token);
        ws.send("nactiPreklady:" + (i18n.language || "cs"));
    }
}

export function endTurn(ws: WebSocket | null) {
    if (ws !== null) {
        posthog.capture('turn_ended');
        ws.send("konecTahu");
    }
}

export function fireCard(ws: WebSocket | null, cardId: number) {
    if (ws !== null) {
        posthog.capture('card_fired', { card_id: cardId });
        ws.send("spaleni:" + cardId);
    }
}

function zbaveniSeKarty(
    how:"fire"|"discard",
    payload: string,
    stateRef: RefObject<GameStateType>,
    setGameState: (updater: (prev: GameStateType) => GameStateType) => void
) {
    const parts = payload.split("|");
    const playerId = parts[0] ?? "";
    try {
        const json = JSON.parse(parts[1] ?? "0") as ServerCard;
        const card = { image: json.obrazek, id: json.id };
        console.log("zpracovávám "+how, json, card);
        console.log("playerId", playerId, "currentPlayerId", stateRef.current?.playerId, stateRef.current);

        // Speciální případ: playerId === "-1" znamená otočení vrchní karty (bez hráče)
        if (playerId === "-1") {
            setGameState(prev => ({
                ...prev,
                discardPile: [...prev.discardPile, card.image]
            }));
            return;
        }

        setGameState(prev => {
            const isCurrent = String(prev.playerId ?? "") === String(playerId);
            const nextDiscard = [...prev.discardPile, card.image];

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
    if (ws !== null) {
        posthog.capture('card_put_in_play', { card_id: cardId });
        console.log("putCardInPlay - vykládám kartu do hry:", cardId);
        ws.send("vylozeni:" + cardId);
    }
}

export function putCardInPlayOnPlayer(ws: WebSocket | null, cardId: number, playerId: number) {
    if (ws !== null) {
        posthog.capture('card_put_in_play_on_player', { card_id: cardId, target_player_id: playerId });
        console.log("putCardInPlayOnPlayer - vykládám kartu na hráče:", cardId, "na hráče:", playerId);
        ws.send("vylozeni:" + cardId + "," + playerId);
    }
}

export function clickUIButton(ws: WebSocket | null, buttonId: number) {
    if (ws !== null) {
        posthog.capture('ui_button_clicked', { button_id: buttonId });
        ws.send(`uiClick:${buttonId}`);
    }
}

export function startNewGameAndDeleteThisOne(ws: WebSocket | null, openDialog: (dialog: DialogState) => void, gameState: GameStateType) {
    let games: { id: number; name: string }[] = [];
    if(gameState.gameTypesAvailable){
        games = gameState.gameTypesAvailable!.map(g => ({ id: g.id + 1, name: translateServerText(g.name) }));
    }

    const dialog: DialogState = {
        type: "CONFIRM_ACTION",
        data: {actions: [{id:0,name:t("Zrušit")},...games]},
        dialogHeader: t("Jakou hru začít? Ostatní hráči budou pozváni."),
        notClosable: false,
        callback: (confirmed) => {
            if (confirmed && ws !== null) {
                posthog.capture('game_replace_confirmed', { game_type_id: confirmed - 1 });
                ws.send(`nahradHru:${confirmed - 1}`);
            } else {
                posthog.capture('game_replace_cancelled');
            }
        }
    };

    openDialog(dialog);
}

export function kickPlayer(ws: WebSocket | null, playerId: number) {
    if (ws !== null) {
        posthog.capture('player_kicked', { kicked_player_id: playerId });
        ws.send("vyhodHrace:" + playerId);
    }
}

export function sendGameConfigChange(ws: WebSocket | null, key: string, value: ConfigValue) {
    if (ws !== null && ws.readyState === WebSocket.OPEN) {
        posthog.capture('game_config_changed', { config_key: key, config_value: value });
        ws.send("zmenaKonfigurace:" + JSON.stringify({ klic: key, hodnota: value }));
    }
}