import { expect, type Locator, type Page } from '@playwright/test';
import WebSocket from 'ws';

export interface ServerCardInfo {
  id: number;
  nazev: string;
  obrazek: string;
  zadniObrazek?: string;
  jeHratelna: boolean;
  jeVylozitelna: boolean;
  jeEfekt: boolean;
}

export interface ServerPlayerInfo {
  id: number;
  name: string;
  role: string;
  zivoty: number;
  maxZivoty: number;
  zijePodleZivotu: boolean;
  hrajiciHraciIndex: number;
  postava: string;
  jeNaTahu: boolean;
  jeAdmin: boolean;
  pocetKaret: number;
  karty: ServerCardInfo[];
  vylozeneKarty: ServerCardInfo[];
  efekty: string[];
}

export interface ServerGameInfo {
  kodHry: number;
  typPravidel: string;
  jeZahajena: string;
  pocetHracuRealne: number;
  pocetHracuPodleKomunikatoru: number;
  pocetHrajiichHracu: number;
  hraci: ServerPlayerInfo[];
  spravceTahu?: {
    naTahu: string;
    poradiHrajicichHracu: string[];
  };
  baliceks: {
    lizaci: ServerCardInfo[];
    odhazovaci: ServerCardInfo[];
  };
  shrnutiKaret: {
    vRuce: number;
    vylozene: number;
    vBalicku: number;
    vOdhazovacimBalicku: number;
    celkem: number;
  };
  cekajiciOdpovedi: unknown[];
}

/**
 * Admin WebSocket klient pro čtení autoritativního stavu hry přímo ze serveru (`gameInfo:<kod>:<heslo>`).
 * První ověření hesla trvá na serveru 4s, všechny další dotazy nad stejným spojením jsou okamžité.
 */
const DEFAULT_E2E_SERVER_PORT = process.env.E2E_SERVER_PORT || '22208';

export class ServerAdminClient {
  private ws: WebSocket | null = null;
  private readonly url: string;
  private readonly password: string;
  private isAuthenticated = false;

  constructor(
    port = DEFAULT_E2E_SERVER_PORT,
    password = process.env.ADMIN_PASSWORD || 'heslo123'
  ) {
    this.url = `ws://127.0.0.1:${port}/ws`;
    this.password = password;
  }

  async connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(this.url);
      this.ws = ws;
      this.isAuthenticated = false;

      const timer = setTimeout(() => {
        ws.close();
        reject(new Error(`Timeout při připojování admin klienta na ${this.url}`));
      }, 10000);

      ws.once('open', () => {
        ws.send('posthogId:ignore');
        clearTimeout(timer);
        resolve();
      });
      ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  async authenticate(): Promise<void> {
    await this.connect();
    if (this.isAuthenticated) return;

    await new Promise<void>((resolve, reject) => {
      const ws = this.ws!;
      const timer = setTimeout(() => {
        ws.off('message', onMsg);
        reject(new Error('Timeout při ověřování admin hesla (serverInfo)'));
      }, 12000);

      const onMsg = (raw: WebSocket.RawData) => {
        const text = raw.toString();
        if (text.startsWith('serverDataHTML:')) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          this.isAuthenticated = true;
          resolve();
        } else if (text.startsWith('error:')) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          reject(new Error(`Admin autentizace selhala: ${text}`));
        }
      };

      ws.on('message', onMsg);
      ws.send(`serverInfo:${this.password}`);
    });
  }

  async getGameInfo(gameCode: string): Promise<ServerGameInfo> {
    await this.authenticate();

    return new Promise<ServerGameInfo>((resolve, reject) => {
      const ws = this.ws!;
      const timer = setTimeout(() => {
        ws.off('message', onMsg);
        reject(new Error(`Timeout při načítání gameInfo pro hru ${gameCode}`));
      }, 10000);

      const onMsg = (raw: WebSocket.RawData) => {
        const text = raw.toString();
        if (text.startsWith('gameInfoJSON:')) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          try {
            const parsed = JSON.parse(text.slice('gameInfoJSON:'.length)) as ServerGameInfo;
            resolve(parsed);
          } catch (err) {
            reject(err);
          }
        } else if (text.startsWith('error:')) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          reject(new Error(`Server vrátil chybu na gameInfo(${gameCode}): ${text}`));
        }
      };

      ws.on('message', onMsg);
      ws.send(`gameInfo:${gameCode}:${this.password}`);
    });
  }

  close(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
      this.isAuthenticated = false;
    }
  }
}

export async function openAppInCzech(page: Page): Promise<void> {
  // Pojistka: v E2E testech nesmí z prohlížeče odejít žádné analytické požadavky na PostHog
  await page.route(/szn\.bang\.honzaa\.cz|posthog\.com/i, (route) => route.abort());

  // Obrázky karet (/img/karty/*.png, /img/velkeZivoty/*.png) nejsou v git repozitáři.
  // V E2E testech vrátíme lehký SVG placeholder s reálným poměrem stran karty, aby měly karty
  // stabilní rozměry a Deck canvas spouštěl img.onload stejně jako v produkci.
  await page.route('**/img/**/*.png', async (route) => {
    const response = await route.fetch();
    const contentType = response.headers()['content-type'] ?? '';
    if (response.ok() && contentType.startsWith('image/')) {
      await route.fulfill({ response });
      return;
    }
    const label = decodeURIComponent(route.request().url().split('/').pop() ?? 'card')
      .replace(/\.png$/i, '')
      .replace(/[<>&"']/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="180" viewBox="0 0 120 180"><rect width="120" height="180" rx="10" fill="#f5ecd7" stroke="#5c4033" stroke-width="4"/><text x="60" y="95" font-family="sans-serif" font-size="14" text-anchor="middle" fill="#2c1d13">${label}</text></svg>`;
    await route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: svg,
    });
  });

  await page.addInitScript(() => {
    if (!localStorage.getItem('i18nextLng')) {
      localStorage.setItem('i18nextLng', 'cs');
    }
    if (localStorage.getItem('souhlas') === null) {
      localStorage.setItem('souhlas', 'false');
    }
  });
  await page.goto(`/?adress=${encodeURIComponent(`ws://127.0.0.1:${DEFAULT_E2E_SERVER_PORT}/ws`)}`);
  await expect(page.getByRole('button', { name: /vytvořit novou hru/i })).toBeVisible({ timeout: 15000 });
}

export async function createGameViaUI(
  page: Page,
  gameNameMatcher: RegExp,
  playerName: string
): Promise<string> {
  await page.locator('button:not([type="submit"])', { hasText: /vytvořit novou hru/i }).first().click();

  const select = page.locator('select');
  await expect(select).toBeVisible();

  const options = await select.locator('option').evaluateAll((els) =>
    els.map((el) => ({
      value: (el as HTMLOptionElement).value,
      text: el.textContent?.trim() ?? '',
    }))
  );
  const matched = options.find((o) => gameNameMatcher.test(o.text));
  if (!matched) {
    throw new Error(`Nepodařilo se najít typ hry odpovídající ${gameNameMatcher}. Dostupné: ${JSON.stringify(options)}`);
  }
  await select.selectOption(matched.value);

  const nameInput = page.locator('form input').last();
  await nameInput.fill(playerName);
  await page.locator('form button[type="submit"]').click();

  await expect(page.getByText(/čekání na další hráče/i)).toBeVisible();
  const codeElement = page.locator('a[class*="gameCode"]');
  await expect(codeElement).toBeVisible();
  const gameCode = (await codeElement.textContent())?.trim() ?? '';
  expect(gameCode).toMatch(/^[0-9]{6}$/);
  return gameCode;
}

export async function joinGameViaUI(
  page: Page,
  gameCode: string,
  playerName: string
): Promise<void> {
  await page.locator('button:not([type="submit"])', { hasText: /připojit se ke hře/i }).first().click();
  const inputs = page.locator('form input');
  await inputs.nth(0).fill(gameCode);
  await inputs.nth(1).fill(playerName);
  await page.locator('form button[type="submit"]').click();
}

/**
 * Zajistí, aby sekce nastavení pravidel (GameConfigSettings) byla rozbalená,
 * bez ohledu na výchozí hodnotu isCollapsed.
 */
export async function ensureGameConfigExpanded(page: Page): Promise<void> {
  const toggle = page.getByTestId('config-collapse-toggle');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
}

/**
 * Reálný drag-and-drop karty myší (kompatibilní s @dnd-kit MouseSensor distance: 6).
 */
export async function dragCardTo(
  page: Page,
  cardId: number,
  target: Locator
): Promise<void> {
  const card = page.locator(`[data-draggable-card-id="${cardId}"]`).first();
  const cardImg = card.locator('img').first();
  await expect(cardImg).toBeVisible();
  await expect(target).toBeVisible();

  // Počkáme na doběhnutí příletové animace karty (prijetiKarty 1.3s), aby boundingBox nesnímal kartu za letu
  await cardImg.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined)))
  );

  const imgBox = await cardImg.boundingBox();
  const targetBox = await target.boundingBox();
  if (!imgBox || !targetBox) {
    throw new Error(`Nelze zjistit boundingBox pro kartu ${cardId} nebo cíl`);
  }

  // Karty v ruce se zprava překrývají (margin-left: -3.5em), takže střed wrapperu bývá
  // pod následující kartou. Levý okraj <img> je naopak vždy navrchu nad předchozí kartou.
  const startX = imgBox.x + Math.min(24, imgBox.width * 0.25);
  const startY = imgBox.y + imgBox.height / 2;
  const endX = targetBox.x + targetBox.width / 2;
  const endY = targetBox.y + targetBox.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  // Překročení aktivačního prahu 6px pro MouseSensor
  await page.mouse.move(startX + 10, startY - 10, { steps: 2 });
  await page.mouse.move(endX, endY, { steps: 5 });
  await page.mouse.up();
}

function normalizeName(name: string): string {
  return name.replace(/^✪\s*/, '').trim();
}

export function findServerPlayer(serverState: ServerGameInfo, playerName: string): ServerPlayerInfo {
  const found = serverState.hraci.find((h) => normalizeName(h.name) === normalizeName(playerName));
  if (!found) {
    throw new Error(`Hráč "${playerName}" nenalezen na serveru. Hráči: ${serverState.hraci.map((h) => h.name).join(', ')}`);
  }
  return found;
}

/**
 * Ověří, že stav vykreslený v DOMu prohlížeče 1:1 odpovídá autoritativnímu stavu ze serveru (`gameInfo`).
 * Kontroluje:
 * - přesná ID karet v ruce (včetně absence duplicit)
 * - přesná ID vyložených karet u mě i u soupeřů
 * - zda je hráč na tahu (`data-is-my-turn` i `data-is-turn` u soupeřů)
 * - počty karet soupeřů (`data-cards-count`)
 * - životy u mě i soupeřů (pokud je `checkHealth: true`)
 * - vrchní kartu odhazovacího balíčku (pokud je `checkDiscardTop: true`)
 */
export async function assertBrowserMatchesServer(
  page: Page,
  serverState: ServerGameInfo,
  playerName: string,
  options: { checkHealth?: boolean; checkDiscardTop?: boolean } = {}
): Promise<void> {
  const me = findServerPlayer(serverState, playerName);
  const expectedHandIds = me.karty.map((k) => k.id).sort((a, b) => a - b);
  const expectedInPlayIds = me.vylozeneKarty.map((k) => k.id).sort((a, b) => a - b);

  await expect.poll(
    async () => {
      const domHandIds = await page
        .locator('[data-testid="my-hand-cards"] [data-draggable-card-id]')
        .evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-draggable-card-id'))));

      const uniqueHandIds = new Set(domHandIds);
      const hasDuplicateHandCards = uniqueHandIds.size !== domHandIds.length;

      const domInPlayIds = await page
        .locator('[data-testid="my-in-play-cards"] [data-id]')
        .evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-id'))));

      const myThings = page.getByTestId('my-things');
      const isMyTurn = await myThings.getAttribute('data-is-my-turn');
      const myHealth = await myThings.getAttribute('data-health');

      const opponents: Record<number, { cardsCount: number; health: number; isTurn: boolean; inPlayIds: number[] }> = {};
      for (const opp of serverState.hraci) {
        if (opp.id === me.id) continue;
        const oppEl = page.getByTestId(`opponent-${opp.id}`);
        if ((await oppEl.count()) === 0) continue;
        const oppInPlayIds = await page
          .locator(`[data-testid="opponent-${opp.id}-in-play"] [data-id]`)
          .evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-id'))));
        opponents[opp.id] = {
          cardsCount: Number(await oppEl.getAttribute('data-cards-count')),
          health: Number(await oppEl.getAttribute('data-health')),
          isTurn: (await oppEl.getAttribute('data-is-turn')) === 'true',
          inPlayIds: oppInPlayIds.sort((a, b) => a - b),
        };
      }

      const discardTop = options.checkDiscardTop
        ? await page.getByTestId('discard-pile').getAttribute('data-top-card')
        : undefined;

      return {
        hasDuplicateHandCards,
        handIds: [...domHandIds].sort((a, b) => a - b),
        inPlayIds: [...domInPlayIds].sort((a, b) => a - b),
        isMyTurn: isMyTurn === 'true',
        myHealth: options.checkHealth ? Number(myHealth) : undefined,
        opponents,
        discardTop,
      };
    },
    {
      message: `DOM hráče "${playerName}" neodpovídá stavu serveru`,
      timeout: 12000,
    }
  ).toEqual({
    hasDuplicateHandCards: false,
    handIds: expectedHandIds,
    inPlayIds: expectedInPlayIds,
    isMyTurn: me.jeNaTahu,
    myHealth: options.checkHealth ? me.zivoty : undefined,
    opponents: Object.fromEntries(
      serverState.hraci
        .filter((opp) => opp.id !== me.id)
        .map((opp) => [
          opp.id,
          {
            cardsCount: opp.pocetKaret,
            health: opp.zivoty,
            isTurn: opp.jeNaTahu,
            inPlayIds: opp.vylozeneKarty.map((k) => k.id).sort((a, b) => a - b),
          },
        ])
    ),
    discardTop: options.checkDiscardTop
      ? (serverState.baliceks.odhazovaci[0]?.obrazek ?? '')
      : undefined,
  });
}
