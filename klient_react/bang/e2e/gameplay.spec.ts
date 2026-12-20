import { test, expect, type Page } from '@playwright/test';
import {
  ServerAdminClient,
  assertBrowserMatchesServer,
  createGameViaUI,
  dragCardTo,
  ensureGameConfigExpanded,
  findServerPlayer,
  joinGameViaUI,
  openAppInCzech,
  type ServerGameInfo,
} from './helpers/serverState';

test.describe.serial('Full-Stack Multiplayer E2E (Browser + Java Server)', () => {
  const admin = new ServerAdminClient();

  test.beforeAll(async () => {
    // Jednorázové ověření admin hesla (4s na serveru), další gameInfo dotazy jsou okamžité
    await admin.authenticate();
  });

  test.afterAll(() => {
    admin.close();
  });

  test('Lobby: chybný kód hry vrátí na login bez falešných chyb, živá konfigurace a vyhození hráče', async ({ browser }) => {
    const hostContext = await browser.newContext();
    const guestContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    const guestPage = await guestContext.newPage();

    try {
      await openAppInCzech(hostPage);
      await openAppInCzech(guestPage);

      // 1. Pokus o připojení k neexistující hře nesmí zaseknout klienta v lobby ani vyvolat "Nejsi připojen ke hře"
      await joinGameViaUI(guestPage, '999999', 'BloudiciHrac');
      await expect(guestPage.getByText(/hra neexistuje/i)).toBeVisible();
      await expect(guestPage.getByRole('button', { name: /připojit se ke hře/i }).first()).toBeVisible();
      await expect(guestPage.getByText(/nejsi připojen ke hře/i)).toHaveCount(0);

      // 2. Host založí hru Bang! a upraví pravidla
      const gameCode = await createGameViaUI(hostPage, /^Bang!$/, 'AdminLobby');
      await ensureGameConfigExpanded(hostPage);
      const pivoToggleHost = hostPage.getByTestId('config-input-pivoProDva');
      const pivoLabelHost = hostPage.locator('label', { has: pivoToggleHost });
      await expect(pivoLabelHost).toBeVisible();
      await expect(pivoToggleHost).not.toBeChecked();
      await pivoLabelHost.click();
      await expect(pivoToggleHost).toBeChecked();

      // 3. Guest se připojí a okamžitě vidí aktuální konfiguraci v read-only režimu
      await joinGameViaUI(guestPage, gameCode, 'HostLobby');
      await expect(guestPage.getByText(/čekání na další hráče/i)).toBeVisible();

      await ensureGameConfigExpanded(guestPage);
      const pivoToggleGuest = guestPage.getByTestId('config-input-pivoProDva');
      await expect(pivoToggleGuest).toBeChecked();
      await expect(pivoToggleGuest).toBeDisabled();

      // Živá změna pravidla adminem se promítne i u připojeného hráče
      const limitSelectHost = hostPage.getByTestId('config-input-limitKaret');
      await limitSelectHost.selectOption('BEZ_LIMITU');
      await expect(guestPage.getByTestId('config-input-limitKaret')).toHaveValue('BEZ_LIMITU');

      // 4. Admin vyhodí Guesta z lobby -> Guest se vrátí na login s vymazaným tokenem
      guestPage.on('dialog', (d) => d.accept());
      hostPage.once('dialog', (d) => d.accept());
      await hostPage.getByTitle('Vyhodit hráče').click();

      await expect(guestPage.getByRole('button', { name: /vytvořit novou hru/i })).toBeVisible();
      const guestTokenAfterKick = await guestPage.evaluate(
        () => sessionStorage.getItem('gameToken') || localStorage.getItem('gameToken')
      );
      expect(guestTokenAfterKick).toBeNull();
      await expect(hostPage.getByText('HostLobby')).toHaveCount(0);
    } finally {
      await hostContext.close();
      await guestContext.close();
    }
  });

  test('Celá partie Prší JS se 2 prohlížeči až do AfterGamePage s kontrolou stavu po každém tahu', async ({ browser }) => {
    const hostContext = await browser.newContext();
    const guestContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    const guestPage = await guestContext.newPage();

    try {
      await openAppInCzech(hostPage);
      await openAppInCzech(guestPage);

      // Host založí Prší JS a zkrátí počet počátečních karet na 3 pro rychlou plnou partii
      const gameCode = await createGameViaUI(hostPage, /^Prší JS$/i, 'PrsiHost');
      await ensureGameConfigExpanded(hostPage);
      const cardsSlider = hostPage.getByTestId('config-input-POCET_KARET');
      await expect(cardsSlider).toBeVisible();
      await cardsSlider.fill('3');
      await expect(hostPage.getByTestId('config-value-POCET_KARET')).toContainText('3');

      const redSevenToggle = hostPage.getByTestId('config-input-CERVENA_ZA_CTYRI');
      if (await redSevenToggle.isChecked()) {
        await hostPage.locator('label', { has: redSevenToggle }).click();
        await expect(redSevenToggle).not.toBeChecked();
      }

      await joinGameViaUI(guestPage, gameCode, 'PrsiGuest');
      await expect(guestPage.getByText(/čekání na další hráče/i)).toBeVisible();
      await expect(hostPage.locator('li', { hasText: 'PrsiGuest' })).toBeVisible();

      // Spuštění hry
      await hostPage.getByRole('button', { name: /spustit hru/i }).click();
      await expect(hostPage.getByTestId('discard-pile')).toBeVisible();
      await expect(guestPage.getByTestId('discard-pile')).toBeVisible();

      const pagesByName: Record<string, Page> = {
        PrsiHost: hostPage,
        PrsiGuest: guestPage,
      };

      // Ověření počátečního stavu obou klientů proti serveru
      let serverState = await admin.getGameInfo(gameCode);
      await assertBrowserMatchesServer(hostPage, serverState, 'PrsiHost', { checkDiscardTop: true });
      await assertBrowserMatchesServer(guestPage, serverState, 'PrsiGuest', { checkDiscardTop: true });

      let forcedSuit: string | null = null;
      let gameFinished = false;

      // Hrajeme tah po tahu reálným drag-and-dropem / klikáním, dokud hra neskončí
      for (let turn = 0; turn < 60; turn++) {
        const hostEnded = await hostPage.getByRole('heading', { name: /hra skončila/i }).isVisible().catch(() => false);
        const guestEnded = await guestPage.getByRole('heading', { name: /hra skončila/i }).isVisible().catch(() => false);
        if (hostEnded && guestEnded) {
          gameFinished = true;
          break;
        }

        serverState = await admin.getGameInfo(gameCode);
        if (serverState.pocetHrajiichHracu <= 1) {
          await expect(hostPage.getByRole('heading', { name: /hra skončila/i })).toBeVisible();
          await expect(guestPage.getByRole('heading', { name: /hra skončila/i })).toBeVisible();
          gameFinished = true;
          break;
        }

        const activeServerPlayer = serverState.hraci.find((h) => h.jeNaTahu);
        expect(activeServerPlayer).toBeDefined();
        const activePage = pagesByName[activeServerPlayer!.name];
        const prevHandIds = activeServerPlayer!.karty.map((k) => k.id).sort((a, b) => a - b);
        const prevDiscardCount = serverState.baliceks.odhazovaci.length;

        const topCardImage = serverState.baliceks.odhazovaci[0]?.obrazek ?? '';
        const topMatch = topCardImage.match(/marias\/([^_]+)_(.+)$/);
        const topRank = topMatch?.[1] ?? '';
        const effectiveSuit = forcedSuit ?? (topMatch?.[2] ?? '');

        // Seřadíme kandidátní karty: nejprve běžné karty, pak sedma, svršek až nakonec
        const candidates = activeServerPlayer!.karty
          .filter((card) => {
            const m = card.obrazek.match(/marias\/([^_]+)_(.+)$/);
            if (!m) return false;
            const [, rank, suit] = m;
            return rank === 'svrsek' || rank === topRank || suit === effectiveSuit;
          })
          .sort((a, b) => {
            const score = (img: string) =>
              img.includes('svrsek_') ? 2 : img.includes('sedma_') ? 1 : 0;
            return score(a.obrazek) - score(b.obrazek);
          });

        const suitChoices: Array<{ key: string; label: string }> = [
          { key: 'kule', label: 'Kule' },
          { key: 'zelene', label: 'Zelené' },
          { key: 'cervene', label: 'Červené' },
          { key: 'zalud', label: 'Žaludy' },
        ];

        let playedCard = false;
        for (const candidate of candidates) {
          await dragCardTo(activePage, candidate.id, activePage.getByTestId('discard-pile'));

          // Pokud jsme zahráli svrška, vybereme v serverovém dialogu nejčastější zbývající barvu v ruce
          const isSvrsek = candidate.obrazek.includes('svrsek_');
          if (isSvrsek) {
            const counts: Record<string, number> = { kule: 0, zelene: 0, cervene: 0, zalud: 0 };
            for (const c of activeServerPlayer!.karty) {
              if (c.id === candidate.id) continue;
              const cm = c.obrazek.match(/marias\/[^_]+_(.+)$/);
              if (cm && cm[1] in counts) counts[cm[1]]++;
            }
            const bestSuit = suitChoices.reduce((best, cur) =>
              counts[cur.key] > counts[best.key] ? cur : best
            );
            const colorButton = activePage
              .locator('[class*="dialogBox"]')
              .getByRole('button', { name: bestSuit.label, exact: true });
            const dialogAppeared = await colorButton.waitFor({ state: 'visible', timeout: 1200 }).then(() => true).catch(() => false);
            if (dialogAppeared) {
              await colorButton.click();
              forcedSuit = bestSuit.key;
              playedCard = true;
              break;
            }
          }

          // Ověříme na serveru, zda se karta opravdu odehrála (mohlo platit omezení na sedmu)
          const afterTry = await admin.getGameInfo(gameCode);
          const updatedMe = findServerPlayer(afterTry, activeServerPlayer!.name);
          const newHandIds = updatedMe.karty.map((k) => k.id).sort((a, b) => a - b);
          if (
            afterTry.baliceks.odhazovaci.length !== prevDiscardCount ||
            JSON.stringify(newHandIds) !== JSON.stringify(prevHandIds) ||
            afterTry.pocetHrajiichHracu <= 1
          ) {
            forcedSuit = null;
            playedCard = true;
            break;
          }
        }

        if (!playedCard) {
          // Nelze zahrát žádnou kartu (nebo stojí sedma) -> klikneme na dobírací balíček
          await activePage.locator('[data-id="-2"]').click();
        }

        // Počkáme, až server zpracuje tah (změní se stav nebo skončí hra)
        await expect.poll(async () => {
          const next = await admin.getGameInfo(gameCode);
          if (next.pocetHrajiichHracu <= 1) return true;
          const nextActive = next.hraci.find((h) => h.jeNaTahu);
          const nextMe = findServerPlayer(next, activeServerPlayer!.name);
          return (
            nextActive?.id !== activeServerPlayer!.id ||
            nextMe.pocetKaret !== activeServerPlayer!.pocetKaret ||
            next.baliceks.odhazovaci.length !== prevDiscardCount
          );
        }).toBe(true);

        const afterTurnState = await admin.getGameInfo(gameCode);
        if (afterTurnState.pocetHrajiichHracu <= 1) {
          await expect(hostPage.getByRole('heading', { name: /hra skončila/i })).toBeVisible();
          await expect(guestPage.getByRole('heading', { name: /hra skončila/i })).toBeVisible();
          gameFinished = true;
          break;
        }

        // Po každém tahu zkontrolujeme 100% shodu DOM obou klientů se serverem
        await assertBrowserMatchesServer(hostPage, afterTurnState, 'PrsiHost', { checkDiscardTop: true });
        await assertBrowserMatchesServer(guestPage, afterTurnState, 'PrsiGuest', { checkDiscardTop: true });
      }

      expect(gameFinished).toBe(true);
      await expect(hostPage.getByText(/výsledková tabulka/i)).toBeVisible();
      await expect(hostPage.locator('li', { hasText: 'PrsiHost' })).toBeVisible();
      await expect(hostPage.locator('li', { hasText: 'PrsiGuest' })).toBeVisible();
      await expect(guestPage.getByText(/výsledková tabulka/i)).toBeVisible();
    } finally {
      await hostContext.close();
      await guestContext.close();
    }
  });

  test('Bang!: postavy, líznutí, vyložení, spálení, oba způsoby reconnectu a kontrola stavu', async ({ browser }) => {
    const hostContext = await browser.newContext();
    const guestContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    const guestPage = await guestContext.newPage();

    try {
      await openAppInCzech(hostPage);
      await openAppInCzech(guestPage);

      // 1. Vytvoření hry Bang! + konfigurace BEZ_LIMITU (pro deterministické ukončení tahu)
      const gameCode = await createGameViaUI(hostPage, /^Bang!$/, 'SerifHost');
      await ensureGameConfigExpanded(hostPage);
      await hostPage.getByTestId('config-input-limitKaret').selectOption('BEZ_LIMITU');

      await joinGameViaUI(guestPage, gameCode, 'BanditaGuest');
      await expect(guestPage.getByText(/čekání na další hráče/i)).toBeVisible();

      // 2. Oba hráči si vyberou postavu přes CharacterPicker (klávesa 1)
      await expect(hostPage.getByText(/vyber si jednu z těchto postav/i)).toBeVisible();
      await hostPage.keyboard.press('1');
      await expect(hostPage.getByText(/vyber si jednu z těchto postav/i)).toBeHidden();

      await expect(guestPage.getByText(/vyber si jednu z těchto postav/i)).toBeVisible();
      await guestPage.keyboard.press('1');
      await expect(guestPage.getByText(/vyber si jednu z těchto postav/i)).toBeHidden();

      // 3. Spuštění hry
      await hostPage.getByRole('button', { name: /spustit hru/i }).click();
      await expect(hostPage.getByTestId('my-things')).toBeVisible();
      await expect(guestPage.getByTestId('my-things')).toBeVisible();

      // Pomocná funkce: pokud náhodná postava v Bangu (např. Kit Carlson, Jesse Jones, Pedro Ramirez)
      // otevře na začátku tahu dialog pro výběr karet/akce, test ho korektně vyřeší.
      const resolveTurnStartDialogIfAny = async (page: Page) => {
        for (let attempt = 0; attempt < 3; attempt++) {
          const dialogBox = page.locator('[class*="dialogBox"]').first();
          const isOpen = await dialogBox.isVisible().catch(() => false);
          if (!isOpen) break;

          // SELECT_CARD (např. Kit Carlson) – naklikáme karty a potvrdíme
          const dialogCards = dialogBox.locator('[class*="card"]:not(button)');
          const cardCount = await dialogCards.count();
          const confirmBtn = dialogBox.getByRole('button', { name: /potvrdit|vybrat|ok/i }).first();
          if (cardCount > 0 && (await confirmBtn.isVisible().catch(() => false))) {
            for (let i = 0; i < Math.min(cardCount, 2); i++) {
              await dialogCards.nth(i).click();
            }
            await confirmBtn.click();
          } else {
            // CONFIRM_ACTION / INFO – klikneme na poslední tlačítko (obvykle líznout z balíčku / OK)
            const buttons = dialogBox.locator('button');
            const btnCount = await buttons.count();
            if (btnCount > 0) {
              await buttons.last().click();
            } else {
              break;
            }
          }
          await page.waitForTimeout(300);
        }
      };

      let serverState: ServerGameInfo = await admin.getGameInfo(gameCode);
      const pagesByName: Record<string, Page> = {
        SerifHost: hostPage,
        BanditaGuest: guestPage,
      };
      const normalize = (n: string) => n.replace(/^✪\s*/, '').trim();
      const firstActive = serverState.hraci.find((h) => h.jeNaTahu)!;
      const activeName = normalize(firstActive.name);
      const otherPlayer = serverState.hraci.find((h) => h.id !== firstActive.id)!;
      const otherName = normalize(otherPlayer.name);
      const activePage = pagesByName[activeName];
      const otherPage = pagesByName[otherName];

      // 4. Vyřešení případného dialogu na začátku tahu a ověření počátečního stavu (v Bangu se líže automaticky na začátku tahu)
      await resolveTurnStartDialogIfAny(activePage);
      serverState = await admin.getGameInfo(gameCode);
      expect(findServerPlayer(serverState, activeName).pocetKaret).toBeGreaterThanOrEqual(2);
      await assertBrowserMatchesServer(hostPage, serverState, 'SerifHost', { checkHealth: true });
      await assertBrowserMatchesServer(guestPage, serverState, 'BanditaGuest', { checkHealth: true });

      // 5. Pokud má aktivní hráč vyložitelnou kartu (mimo Vězení, které by mohlo náhodně přeskočit tah soupeře v kroku 9), vyloží ji před sebe
      const activeStateAfterDraw = findServerPlayer(serverState, activeName);
      const putInPlayCard = activeStateAfterDraw.karty.find(
        (k) => k.jeVylozitelna && !k.obrazek.toLowerCase().includes('vezeni')
      );
      if (putInPlayCard) {
        await dragCardTo(activePage, putInPlayCard.id, activePage.getByTestId('in-play-dropzone'));

        // Počkáme, až se karta přesune z ruky na stůl (nebo server vrátí pravidlovou chybu např. duplicitní karta)
        await expect.poll(async () => {
          const s = await admin.getGameInfo(gameCode);
          const meNow = findServerPlayer(s, activeName);
          const moved = !meNow.karty.some((k) => k.id === putInPlayCard.id);
          return moved || (await activePage.locator('[role="status"]').count()) > 0;
        }).toBe(true);

        serverState = await admin.getGameInfo(gameCode);
        await assertBrowserMatchesServer(hostPage, serverState, 'SerifHost', { checkHealth: true });
        await assertBrowserMatchesServer(guestPage, serverState, 'BanditaGuest', { checkHealth: true });
      }

      // 6. Aktivní hráč spálí 1 kartu přetažením na oheň (fire-dropzone); Vězení nejde dle pravidel Bangu spálit
      const activeBeforeFire = findServerPlayer(serverState, activeName);
      const cardToFire = activeBeforeFire.karty.find((k) => !k.obrazek.toLowerCase().includes('vezeni'));
      expect(cardToFire).toBeDefined();
      await dragCardTo(activePage, cardToFire!.id, activePage.getByTestId('fire-dropzone'));

      await expect.poll(async () => {
        const s = await admin.getGameInfo(gameCode);
        return findServerPlayer(s, activeName).karty.some((k) => k.id === cardToFire!.id);
      }).toBe(false);

      serverState = await admin.getGameInfo(gameCode);
      await assertBrowserMatchesServer(hostPage, serverState, 'SerifHost', { checkHealth: true, checkDiscardTop: true });
      await assertBrowserMatchesServer(guestPage, serverState, 'BanditaGuest', { checkHealth: true, checkDiscardTop: true });

      // 7. RECONNECT #1: Automatický reconnect při výpadku WebSocketu bez reloadu stránky
      await otherPage.evaluate(() => {
        const ws = (window as unknown as { ws?: WebSocket }).ws;
        if (!ws) throw new Error('window.ws není v debug módu dostupný');
        ws.close();
      });

      // Druhý hráč krátce vidí odpojeného soupeře (online = false)
      await expect(activePage.getByTestId(`opponent-${otherPlayer.id}`)).toHaveAttribute('data-online', 'false');

      // Automatický reconnect obnoví spojení a zobrazí potvrzovací toast
      await expect(otherPage.getByText(/znovupřipojeno ke hře/i)).toBeVisible({ timeout: 15000 });
      await expect(activePage.getByTestId(`opponent-${otherPlayer.id}`)).toHaveAttribute('data-online', 'true');

      serverState = await admin.getGameInfo(gameCode);
      await assertBrowserMatchesServer(hostPage, serverState, 'SerifHost', { checkHealth: true });
      await assertBrowserMatchesServer(guestPage, serverState, 'BanditaGuest', { checkHealth: true });

      // 8. RECONNECT #2: Plný reload prohlížeče a ruční návrat tlačítkem "vrátit se"
      await activePage.reload();
      const returnBtn = activePage.getByRole('button', { name: 'vrátit se', exact: true });
      await expect(returnBtn).toBeVisible({ timeout: 15000 });
      await returnBtn.click();

      await expect(activePage.getByText(/znovupřipojeno ke hře/i)).toBeVisible({ timeout: 15000 });
      await expect(activePage.getByTestId('my-things')).toBeVisible();

      serverState = await admin.getGameInfo(gameCode);
      await assertBrowserMatchesServer(hostPage, serverState, 'SerifHost', { checkHealth: true });
      await assertBrowserMatchesServer(guestPage, serverState, 'BanditaGuest', { checkHealth: true });

      // 9. Ukončení tahu a ověření přepnutí tahu u obou hráčů
      await activePage.getByTestId('end-turn-button').click();
      await expect.poll(async () => {
        const s = await admin.getGameInfo(gameCode);
        return findServerPlayer(s, otherName).jeNaTahu;
      }).toBe(true);

      await resolveTurnStartDialogIfAny(otherPage);
      serverState = await admin.getGameInfo(gameCode);
      await assertBrowserMatchesServer(hostPage, serverState, 'SerifHost', { checkHealth: true });
      await assertBrowserMatchesServer(guestPage, serverState, 'BanditaGuest', { checkHealth: true });
    } finally {
      await hostContext.close();
      await guestContext.close();
    }
  });

  test('Multi-tab (chyba 22): převzetí hry v 2. záložce, přepnutí zpět, čistý odchod a nová hra bez zbytků stavu', async ({ browser }) => {
    const hostContext = await browser.newContext();
    const guestContext = await browser.newContext();
    const hostTab1 = await hostContext.newPage();
    const guestPage = await guestContext.newPage();

    try {
      await openAppInCzech(hostTab1);
      await openAppInCzech(guestPage);

      const gameCode = await createGameViaUI(hostTab1, /^Bang!$/, 'MultiHost');
      await joinGameViaUI(guestPage, gameCode, 'MultiGuest');
      await expect(hostTab1.locator('li', { hasText: 'MultiGuest' })).toBeVisible();

      // Host si vybere postavu a spustí hru
      await hostTab1.keyboard.press('1');
      await hostTab1.getByRole('button', { name: /spustit hru/i }).click();
      await expect(hostTab1.getByTestId('my-things')).toBeVisible();
      await expect(guestPage.getByTestId('my-things')).toBeVisible();

      // Otevřeme 2. záložku ve stejném kontextu (sdílí localStorage.gameToken)
      const hostTab2 = await hostContext.newPage();
      await openAppInCzech(hostTab2);

      const returnBtnTab2 = hostTab2.getByRole('button', { name: 'vrátit se', exact: true });
      await expect(returnBtnTab2).toBeVisible();
      await returnBtnTab2.click();

      // Tab 2 převezme hru, Tab 1 dostane dialog "Připojen v jiné záložce"
      await expect(hostTab2.getByTestId('my-things')).toBeVisible();
      await expect(hostTab1.getByText(/hra je otevřena v jiné záložce/i)).toBeVisible();

      let serverState = await admin.getGameInfo(gameCode);
      await assertBrowserMatchesServer(hostTab2, serverState, 'MultiHost', { checkHealth: true });

      // V Tab 1 klikneme "Přepnout hru sem" -> Tab 1 převezme hru zpět a Tab 2 dostane dialog
      await hostTab1.getByRole('button', { name: /přepnout hru sem/i }).click();
      await expect(hostTab1.getByText(/znovupřipojeno ke hře/i)).toBeVisible({ timeout: 15000 });
      await expect(hostTab2.getByText(/hra je otevřena v jiné záložce/i)).toBeVisible();

      serverState = await admin.getGameInfo(gameCode);
      await assertBrowserMatchesServer(hostTab1, serverState, 'MultiHost', { checkHealth: true });

      // V Tab 2 klikneme "Odejít" -> vrátí se na LoginPage a bez reloadu založí úplně novou hru bez zbytků starého stavu
      await hostTab2.getByRole('button', { name: /^odejít$/i }).click();
      await expect(hostTab2.getByRole('button', { name: /vytvořit novou hru/i })).toBeVisible();

      const newGameCode = await createGameViaUI(hostTab2, /^Bang!$/, 'NovaHraHost');
      expect(newGameCode).not.toBe(gameCode);

      // Ověříme čistý stav nové hry: výběr postavy je opět dostupný, v lobby není starý soupeř ani staré karty
      await expect(hostTab2.getByText(/vyber si jednu z těchto postav/i)).toBeVisible();
      await expect(hostTab2.getByText('MultiGuest')).toHaveCount(0);
      await expect(hostTab2.getByTestId('my-things')).toHaveCount(0);
    } finally {
      await hostContext.close();
      await guestContext.close();
    }
  });
});
