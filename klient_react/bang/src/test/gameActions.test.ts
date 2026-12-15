import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleGameMessage, translateServerText, sendGameConfigChange, addBot } from '../modules/gameActions';
import { gameStateDefault, type GameStateType } from '../modules/GameContext';
import type { DialogState } from '../modules/DialogContext';
import type { RefObject } from 'react';
import posthog from '../modules/posthog';

describe('gameActions - translateServerText', () => {
  it('vrací běžný text beze změny', () => {
    expect(translateServerText('Ahoj')).toBe('Ahoj');
    expect(translateServerText('')).toBe('');
    expect(translateServerText(null as unknown as string)).toBe(null);
  });

  it('zpracovává text začínající na $ jako překladový klíč', () => {
    const result = translateServerText('$common.unknown_key_xyz');
    expect(result).toBe('common.unknown_key_xyz');
  });

  it('zpracovává parametry v JSON formátu za dvojtečkou', () => {
    const result = translateServerText('$nonexistent.key:{"name":"Karel"}');
    expect(result).toBe('nonexistent.key');
  });

  it('překládá text bez $ pokud existuje překladový klíč v i18n nebo vrací výchozí text', () => {
    expect(translateServerText('Kvarteto')).toBe('Kvarteto');
    expect(translateServerText('Neznamy text')).toBe('Neznamy text');
  });
});

describe('gameActions - handleGameMessage', () => {
  let state: GameStateType;
  let stateRef: RefObject<GameStateType>;
  let setGameState: (updater: (prev: GameStateType) => GameStateType) => void;
  let openDialog: (dialog: DialogState) => void;
  let notify: (message: string) => void;
  let socket: WebSocket;

  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(posthog, 'capture').mockImplementation(() => undefined as any);
    state = { ...gameStateDefault };
    stateRef = { current: state };
    setGameState = vi.fn((updater) => {
      state = updater(state);
      stateRef.current = state;
    });
    openDialog = vi.fn();
    notify = vi.fn();
    socket = { send: vi.fn(), readyState: 1 } as unknown as WebSocket;
  });

  const dispatch = (data: string) => {
    handleGameMessage(
      { data } as MessageEvent,
      setGameState,
      stateRef,
      openDialog,
      socket,
      notify
    );
  };

  it('zpracuje zprávu welcome, nastaví startedConection a pošle infoHer', () => {
    dispatch('welcome');

    expect(stateRef.current?.startedConection).toBe(true);
    expect(socket.send).toHaveBeenCalledWith('infoHer');
  });

  it('zpracuje zprávu infoHer a naplní gameTypesAvailable', () => {
    const infoPayload = JSON.stringify({
      verze: '1.0',
      hry: [{ id: 0, jmeno: 'Bang', popis: 'Divoký západ', url: 'bang.png' }],
    });

    dispatch(`infoHer:${infoPayload}`);

    expect(state.gameTypesAvailable?.length).toBe(1);
    expect(state.gameTypesAvailable?.[0].name).toBe('Bang');
  });

  it('zpracuje zprávu novaHra a nastaví kód hry a stav inGame', () => {
    dispatch('novaHra:4567');

    expect(setGameState).toHaveBeenCalled();
    expect(state.gameCode).toBe('4567');
    expect(state.inGame).toBe(true);
    expect(socket.send).toHaveBeenCalledWith(expect.stringContaining('nactiPreklady'));
  });

  it('zpracuje zprávu preklady, načte překlady do i18n a aktualizuje pluginTranslationsVersion pro překreslení', () => {
    const translations = JSON.stringify({
      testgame: {
        config: {
          my_rule: 'Moje testovací pravidlo'
        }
      }
    });

    dispatch(`preklady:${translations}`);

    expect(setGameState).toHaveBeenCalled();
    expect(state.pluginTranslationsVersion).toBe(1);
    expect(translateServerText('$testgame.config.my_rule')).toBe('Moje testovací pravidlo');
  });

  it('zpracuje zprávu pripojenKeHre pro hráče připojujícího se do hry', () => {
    dispatch('pripojenKeHre');

    expect(setGameState).toHaveBeenCalled();
    expect(state.inGame).toBe(true);
    expect(socket.send).toHaveBeenCalledWith(expect.stringContaining('nactiPreklady'));
  });

  it('zpracuje zprávu noveIdHrace a nastaví playerId', () => {
    dispatch('noveIdHrace:42');

    expect(state.playerId).toBe(42);
  });

  it('zpracuje zprávu tahZacal a aktualizuje turnPlayerId', () => {
    dispatch('tahZacal:3');

    expect(state.turnPlayerId).toBe(3);
  });

  it('zpracuje zprávu tvujTahZacal a nastaví tah pro aktuálního hráče', () => {
    state.playerId = 5;
    stateRef.current = state;

    dispatch('tvujTahZacal');

    expect(state.turnPlayerId).toBe(5);
  });

  it('zpracuje zprávu typHry a nastaví gameTypeName', () => {
    dispatch('typHry:Bang');

    expect(state.gameTypeName).toBe('Bang');
  });

  it('zpracuje zprávu hraZacala a odešle událost game_started_all', () => {
    state.gameCode = '123456';
    state.gameTypeName = 'Bang';
    state.isAdmin = false;
    state.players = [
      { id: 1, name: 'Hrac 1', health: 4, role: 'SERIF', cardsInHand: 4, inPlayCards: [], character: '', isCurrentTurn: false },
      { id: 2, name: 'Hrac 2', health: 3, role: 'BANDITA', cardsInHand: 3, inPlayCards: [], character: '', isCurrentTurn: false },
    ];
    stateRef.current = state;

    dispatch('hraZacala');

    expect(state.gameStarted).toBe(true);
    expect(posthog.capture).toHaveBeenCalledWith('game_started_all', {
      game_code: '123456',
      player_count: 2,
      game_type_name: 'Bang',
      is_admin: false,
    });

    // Druhé volání již nesmí znovu odeslat game_started_all
    vi.mocked(posthog.capture).mockClear();
    dispatch('hraZacala');
    expect(posthog.capture).not.toHaveBeenCalledWith('game_started_all', expect.anything());
  });

  it('zpracuje zprávu hraObnovena a nastaví gameStarted bez odeslání game_started_all', () => {
    state.gameCode = '123456';
    state.gameTypeName = 'Bang';
    stateRef.current = state;

    dispatch('hraObnovena');

    expect(state.gameStarted).toBe(true);
    expect(posthog.capture).not.toHaveBeenCalledWith('game_started_all', expect.anything());
  });

  it('zpracuje zprávu novaKarta a přidá kartu do ruky handCards', () => {
    const cardJson = JSON.stringify({
      id: 10,
      jmeno: 'Bang!',
      obrazek: 'bang',
      hratelna: true,
      vylozitelna: false,
    });

    dispatch(`novaKarta:${cardJson}`);

    expect(state.handCards?.length).toBe(1);
    expect(state.handCards?.[0].id).toBe(10);
    expect(state.handCards?.[0].name).toBe('Bang!');
    expect(state.handCards?.[0].isPlayable).toBe(true);
  });

  it('zpracuje zprávu pocetZivotu a aktualizuje životy daného hráče', () => {
    state.players = [
      { id: 1, name: 'Hrac 1', health: 4, role: 'SERIF', cardsInHand: 4, inPlayCards: [], character: '', isCurrentTurn: false },
      { id: 2, name: 'Hrac 2', health: 3, role: 'BANDITA', cardsInHand: 3, inPlayCards: [], character: '', isCurrentTurn: false },
    ];
    stateRef.current = state;

    dispatch('pocetZivotu:1,2'); // Hráč 1 klesne na 2 životy

    const p1 = state.players?.find((p) => p.id === 1);
    expect(p1?.health).toBe(2);
  });

  it('zpracuje zprávu konecHry - ne-admin odešle pouze game_ended', () => {
    state.gameCode = '123456';
    state.gameTypeName = 'Bang';
    state.isAdmin = false;
    state.players = [
      { id: 1, name: 'Hrac 1', health: 4, role: 'SERIF', cardsInHand: 4, inPlayCards: [], character: '', isCurrentTurn: false },
    ];
    stateRef.current = state;

    dispatch('konecHry');

    expect(state.gameEnded).toBe(true);
    expect(posthog.capture).toHaveBeenCalledWith('game_ended');
    expect(posthog.capture).not.toHaveBeenCalledWith('game_ended_admin', expect.anything());
  });

  it('zpracuje zprávu konecHry - admin odešle game_ended i game_ended_admin', () => {
    state.gameCode = '123456';
    state.gameTypeName = 'Bang';
    state.isAdmin = true;
    state.players = [
      { id: 1, name: 'Hrac 1', health: 4, role: 'SERIF', cardsInHand: 4, inPlayCards: [], character: '', isCurrentTurn: false },
      { id: 2, name: 'Hrac 2', health: 3, role: 'BANDITA', cardsInHand: 3, inPlayCards: [], character: '', isCurrentTurn: false },
    ];
    stateRef.current = state;

    dispatch('konecHry');

    expect(state.gameEnded).toBe(true);
    expect(posthog.capture).toHaveBeenCalledWith('game_ended');
    expect(posthog.capture).toHaveBeenCalledWith('game_ended_admin', {
      game_code: '123456',
      player_count: 2,
      game_type_name: 'Bang',
    });
  });

  it('zpracuje zprávu koloStesti a otevře dialog kola štěstí', () => {
    const rouletteData = JSON.stringify({
      moznosti: [{ text: 'Zásah' }, { text: 'Minutí' }],
      vybranaMoznost: 0,
    });

    dispatch(`koloStesti:${rouletteData}`);

    expect(openDialog).toHaveBeenCalled();
  });

  it('odolnost: nevalidní zpráva nebo neplatný JSON nezpůsobí pád aplikace', () => {
    expect(() => {
      dispatch('novaKarta:INVALID_JSON_CORRUPTED');
      dispatch('pocetZivotu:NEPLATNE');
      dispatch('neznamaZprava:1234');
      dispatch('');
    }).not.toThrow();
  });

  it('zpracuje chybu 22 (PRIPOJEN_V_JINE_ZALOZCE) a zavolá onOtherTabConnected callback', () => {
    const onOtherTabConnected = vi.fn();
    state.inGame = true;
    stateRef.current = state;

    handleGameMessage(
      { data: 'error:{"error":"$error.pripojen_v_jine_zalozce","kod":22,"skupina":2}' } as MessageEvent,
      setGameState,
      stateRef,
      openDialog,
      socket,
      notify,
      onOtherTabConnected
    );

    expect(onOtherTabConnected).toHaveBeenCalled();
    // inGame stav nesmí být shozen na false
    expect(state.inGame).toBe(true);
  });

  it('zpracuje chybu 22 bez onOtherTabConnected a otevře dialog pro přepnutí hry sem', () => {
    state.inGame = true;
    stateRef.current = state;

    handleGameMessage(
      { data: 'error:{"error":"$error.pripojen_v_jine_zalozce","kod":22,"skupina":2}' } as MessageEvent,
      setGameState,
      stateRef,
      openDialog,
      socket,
      notify
    );

    expect(openDialog).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'CONFIRM',
        notClosable: true,
        data: expect.objectContaining({
          confirmText: expect.stringContaining('Přepnout hru sem'),
        }),
      })
    );
    expect(state.inGame).toBe(true);
  });

  it('zpracuje zprávu konfiguraceSchema a uloží schéma i výchozí hodnoty', () => {
    const schemaPayload = JSON.stringify({
      sekce: [
        {
          id: 'pravidla',
          nazev: 'Pravidla hry',
          polozky: [
            {
              id: 'pivoProDva',
              typ: 'BOOLEAN',
              nazev: 'Pivo pro 2',
              vychoziHodnota: false,
            },
            {
              id: 'limitKaret',
              typ: 'SELECT',
              nazev: 'Limit karet',
              vychoziHodnota: 'AKTUALNI_ZIVOTY',
              moznosti: [
                { hodnota: 'AKTUALNI_ZIVOTY', nazev: 'Podle životů' },
                { hodnota: 'BEZ_LIMITU', nazev: 'Bez limitu' },
              ],
            },
          ],
        },
      ],
    });

    dispatch(`konfiguraceSchema:${schemaPayload}`);

    expect(state.gameConfigSchema).not.toBeNull();
    expect(state.gameConfigSchema?.sekce.length).toBe(1);
    expect(state.gameConfigValues?.pivoProDva).toBe(false);
    expect(state.gameConfigValues?.limitKaret).toBe('AKTUALNI_ZIVOTY');
  });

  it('zpracuje zprávu konfiguraceSchema s klíči vychozi a hodnota (jak posílá server pro Prší)', () => {
    const schemaPayload = JSON.stringify({
      sekce: [
        {
          id: 'pravidla',
          nazev: '$prsi.config.section_rules',
          polozky: [
            {
              id: 'CERVENA_ZA_CTYRY',
              typ: 'BOOLEAN',
              nazev: '$prsi.config.cervena_za_ctyri_nazev',
              vychozi: true,
              hodnota: true,
            },
            {
              id: 'POCET_KARET',
              typ: 'NUMBER',
              nazev: '$prsi.config.pocet_karet_nazev',
              vychozi: 4,
              hodnota: 4,
              min: 4,
              max: 10,
              krok: 1,
            },
          ],
        },
      ],
    });

    dispatch(`konfiguraceSchema:${schemaPayload}`);

    expect(state.gameConfigSchema).not.toBeNull();
    expect(state.gameConfigValues?.CERVENA_ZA_CTYRY).toBe(true);
    expect(state.gameConfigValues?.POCET_KARET).toBe(4);
  });

  it('zpracuje zprávu zmenaKonfigurace a aktualizuje konkrétní položku', () => {
    state.gameConfigValues = { pivoProDva: false, limitKaret: 'AKTUALNI_ZIVOTY' };
    stateRef.current = state;

    dispatch('zmenaKonfigurace:{"klic":"pivoProDva","hodnota":true}');

    expect(state.gameConfigValues?.pivoProDva).toBe(true);
    expect(state.gameConfigValues?.limitKaret).toBe('AKTUALNI_ZIVOTY');
  });

  it('sendGameConfigChange odešle zprávu zmenaKonfigurace s JSONem', () => {
    sendGameConfigChange(socket, 'limitKaret', 'MAX_ZIVOTY');

    expect(socket.send).toHaveBeenCalledWith('zmenaKonfigurace:{"klic":"limitKaret","hodnota":"MAX_ZIVOTY"}');
  });

  it('zpracuje zprávu vylozeni a přidá kartu do inPlayCards i players pro cílového hráče', () => {
    state.playerId = 1;
    state.inPlayCards = [];
    state.players = [
      { id: 1, name: 'Já', role: '', health: 4, inPlayCards: [], cardsInHand: 2, character: '', isCurrentTurn: true },
      { id: 2, name: 'Protihráč', role: '', health: 4, inPlayCards: [], cardsInHand: 2, character: '', isCurrentTurn: false }
    ];
    stateRef.current = state;

    // Hráč 2 vyložil vězení (id: 20) před hráče 1
    dispatch('vylozeni:2,1,{"id":20,"jmeno":"vezeni","obrazek":"vezeni","vylozitelna":true,"hratelna":false}');

    expect(state.inPlayCards).toHaveLength(1);
    expect(state.inPlayCards[0].id).toBe(20);
    const p1 = state.players?.find(p => p.id === 1);
    expect(p1?.inPlayCards).toHaveLength(1);
    expect(p1?.inPlayCards?.[0].id).toBe(20);
  });

  it('při přesunu dynamitu zprávou vylozeni odstraní případnou duplicitu u předchozího hráče', () => {
    const dynamit = { id: 33, name: 'dynamit', image: 'dynamit', isPlayable: false, isPutInPlayable: true };
    state.playerId = 1;
    state.inPlayCards = [dynamit];
    state.players = [
      { id: 1, name: 'Já', role: '', health: 4, inPlayCards: [dynamit], cardsInHand: 2, character: '', isCurrentTurn: true },
      { id: 2, name: 'Protihráč', role: '', health: 4, inPlayCards: [], cardsInHand: 2, character: '', isCurrentTurn: false }
    ];
    stateRef.current = state;

    dispatch('vylozeni:1,2,{"id":33,"jmeno":"dynamit","obrazek":"dynamit","vylozitelna":true,"hratelna":false}');

    expect(state.inPlayCards).toHaveLength(0);
    expect(state.players?.find(p => p.id === 1)?.inPlayCards).toHaveLength(0);
    expect(state.players?.find(p => p.id === 2)?.inPlayCards).toHaveLength(1);
    expect(state.players?.find(p => p.id === 2)?.inPlayCards?.[0].id).toBe(33);
  });

  it('zpracuje zprávu spalenaVylozena a odebere kartu z inPlayCards i players pro vlastního hráče', () => {
    state.playerId = 1;
    state.inPlayCards = [{ id: 20, name: 'vezeni', image: 'vezeni', isPlayable: false, isPutInPlayable: true }];
    state.players = [
      { id: 1, name: 'Já', role: '', health: 4, inPlayCards: [{ id: 20, name: 'vezeni', image: 'vezeni', isPlayable: false, isPutInPlayable: true }], cardsInHand: 2, character: '', isCurrentTurn: true }
    ];
    state.discardPile = [];
    stateRef.current = state;

    dispatch('spalenaVylozena:20,1');

    expect(state.inPlayCards).toHaveLength(0);
    const p1 = state.players?.find(p => p.id === 1);
    expect(p1?.inPlayCards).toHaveLength(0);
    expect(state.discardPile).toContain('vezeni');
  });

  it('zpracuje zprávu hraci a správně vyprázdní inPlayCards, pokud hráč nemá žádné vyložené karty', () => {
    state.playerId = 1;
    state.inPlayCards = [{ id: 20, name: 'vezeni', image: 'vezeni', isPlayable: false, isPutInPlayable: true }];
    stateRef.current = state;

    const playersPayload = JSON.stringify([
      { id: 1, jmeno: 'Já', zivoty: 4, pocetKaret: 2, vylozeneKarty: [] }
    ]);
    dispatch(`hraci:${playersPayload}`);

    expect(state.inPlayCards).toHaveLength(0);
  });

  it('zpracuje zprávu podporujeBoty a nastaví supportsBots', () => {
    dispatch('podporujeBoty:true');
    expect(state.supportsBots).toBe(true);

    dispatch('podporujeBoty:false');
    expect(state.supportsBots).toBe(false);
  });

  it('zpracuje zprávu maxBotu a nastaví maxBots', () => {
    dispatch('maxBotu:4');
    expect(state.maxBots).toBe(4);
  });

  it('zpracuje zprávu hraci a novyHrac se zachováním isBot', () => {
    const playersPayload = JSON.stringify([
      { id: 1, jmeno: 'Admin', zivoty: 4, pocetKaret: 2, isAdmin: true, isBot: false },
      { id: 2, jmeno: 'Bot 1', zivoty: 4, pocetKaret: 2, isAdmin: false, isBot: true }
    ]);
    dispatch(`hraci:${playersPayload}`);

    expect(state.players).toHaveLength(2);
    expect(state.players?.[0].isBot).toBe(false);
    expect(state.players?.[1].isBot).toBe(true);

    const newBotPayload = JSON.stringify({
      id: 3,
      jmeno: 'Bot 2',
      zivoty: 4,
      pocetKaret: 2,
      isAdmin: false,
      isBot: true
    });
    dispatch(`novyHrac:${newBotPayload}`);

    expect(state.players).toHaveLength(3);
    expect(state.players?.[2].isBot).toBe(true);
  });

  it('addBot odešle pridejBota přes WebSocket s názvem i bez', () => {
    addBot(socket);
    expect(socket.send).toHaveBeenCalledWith('pridejBota');
    expect(posthog.capture).toHaveBeenCalledWith('bot_added', { bot_name: undefined });

    addBot(socket, 'Robot 1');
    expect(socket.send).toHaveBeenCalledWith('pridejBota:Robot 1');
    expect(posthog.capture).toHaveBeenCalledWith('bot_added', { bot_name: 'Robot 1' });
  });
});

