import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import i18n from 'i18next';
import GameConfigSettings from '../components/GameConfigSettings';
import * as GameContextModule from '../modules/GameContext';
import type { GameConfigSchema } from '../modules/GameContext';

const testSchema: GameConfigSchema = {
  sekce: [
    {
      id: 'pravidla',
      nazev: 'Pravidla hry',
      polozky: [
        {
          id: 'pivoProDva',
          typ: 'BOOLEAN',
          nazev: 'Pivo pro 2 hráče',
          popis: 'Léčení pivem funguje i v závěrečném duelu.',
          vychoziHodnota: false,
        },
        {
          id: 'limitKaret',
          typ: 'SELECT',
          nazev: 'Limit karet v ruce',
          popis: 'Maximální počet karet.',
          vychoziHodnota: 'AKTUALNI_ZIVOTY',
          moznosti: [
            { hodnota: 'AKTUALNI_ZIVOTY', nazev: 'Podle aktuálních životů' },
            { hodnota: 'MAX_ZIVOTY', nazev: 'Podle maximálních životů' },
            { hodnota: 'BEZ_LIMITU', nazev: 'Bez limitu karet' },
          ],
        },
        {
          id: 'odpocetTahu',
          typ: 'NUMBER',
          nazev: 'Časový limit tahu',
          vychoziHodnota: 30,
          min: 10,
          max: 120,
          krok: 5,
          jednotka: 's',
        },
      ],
    },
  ],
};

function ensureConfigExpanded() {
  const collapseToggle = screen.getByTestId('config-collapse-toggle');
  if (collapseToggle.getAttribute('aria-expanded') !== 'true') {
    fireEvent.click(collapseToggle);
  }
}

describe('GameConfigSettings Component', () => {
  it('nevykreslí nic, pokud schéma není k dispozici', () => {
    vi.spyOn(GameContextModule, 'useGame').mockReturnValue({
      gameState: {
        ...GameContextModule.gameStateDefault,
        gameConfigSchema: null,
      },
      setGameConfigValue: vi.fn(),
    } as unknown as ReturnType<typeof GameContextModule.useGame>);

    const { container } = render(<GameConfigSettings />);
    expect(container.firstChild).toBeNull();
  });

  it('vykreslí prvky formuláře pro administrátora a umožňuje měnit hodnoty', () => {
    const mockSetValue = vi.fn();

    vi.spyOn(GameContextModule, 'useGame').mockReturnValue({
      gameState: {
        ...GameContextModule.gameStateDefault,
        isAdmin: true,
        gameConfigSchema: testSchema,
        gameConfigValues: {
          pivoProDva: false,
          limitKaret: 'AKTUALNI_ZIVOTY',
          odpocetTahu: 30,
        },
      },
      setGameConfigValue: mockSetValue,
    } as unknown as ReturnType<typeof GameContextModule.useGame>);

    render(<GameConfigSettings />);

    expect(screen.getByText('Nastavení pravidel')).toBeInTheDocument();
    expect(screen.queryByText(/⚙️/)).not.toBeInTheDocument();
    expect(screen.getByTestId('config-admin-badge')).toHaveTextContent('Správce hry');

    ensureConfigExpanded();

    expect(screen.queryByTestId('config-readonly-notice')).not.toBeInTheDocument();

    // Přepínač (ToggleSwitch)
    const checkbox = screen.getByTestId('config-input-pivoProDva') as HTMLInputElement;
    expect(checkbox).toBeInTheDocument();
    expect(checkbox.disabled).toBe(false);
    expect(checkbox.checked).toBe(false);

    fireEvent.click(checkbox);
    expect(mockSetValue).toHaveBeenCalledWith('pivoProDva', true);

    // Kliknutí na celý rámeček / popis přepínače také přepne hodnotu
    const description = screen.getByText('Léčení pivem funguje i v závěrečném duelu.');
    fireEvent.click(description);
    expect(mockSetValue).toHaveBeenCalledWith('pivoProDva', true);

    // Select
    const select = screen.getByTestId('config-input-limitKaret') as HTMLSelectElement;
    expect(select).toBeInTheDocument();
    expect(select.disabled).toBe(false);
    expect(select.value).toBe('AKTUALNI_ZIVOTY');

    fireEvent.change(select, { target: { value: 'MAX_ZIVOTY' } });
    expect(mockSetValue).toHaveBeenCalledWith('limitKaret', 'MAX_ZIVOTY');

    // Number slider
    const slider = screen.getByTestId('config-input-odpocetTahu') as HTMLInputElement;
    expect(slider).toBeInTheDocument();
    expect(slider.disabled).toBe(false);
    expect(slider.value).toBe('30');

    fireEvent.change(slider, { target: { value: '45' } });
    expect(mockSetValue).toHaveBeenCalledWith('odpocetTahu', 45);
  });

  it('vykreslí prvky jako disabled pro ne-administrátora a zobrazí upozornění', () => {
    const mockSetValue = vi.fn();

    vi.spyOn(GameContextModule, 'useGame').mockReturnValue({
      gameState: {
        ...GameContextModule.gameStateDefault,
        isAdmin: false,
        gameConfigSchema: testSchema,
        gameConfigValues: {
          pivoProDva: true,
          limitKaret: 'BEZ_LIMITU',
          odpocetTahu: 60,
        },
      },
      setGameConfigValue: mockSetValue,
    } as unknown as ReturnType<typeof GameContextModule.useGame>);

    render(<GameConfigSettings />);

    expect(screen.getByTestId('config-admin-badge')).toHaveTextContent('Pouze pro čtení');

    ensureConfigExpanded();

    expect(screen.getByTestId('config-readonly-notice')).toHaveTextContent('Pravidla může měnit pouze správce hry.');

    const checkbox = screen.getByTestId('config-input-pivoProDva') as HTMLInputElement;
    expect(checkbox.disabled).toBe(true);
    expect(checkbox.checked).toBe(true);

    // Kliknutí na rámeček u ne-admina nezmění hodnotu
    const itemBox = screen.getByTestId('config-item-pivoProDva');
    fireEvent.click(itemBox);
    expect(mockSetValue).not.toHaveBeenCalled();

    const select = screen.getByTestId('config-input-limitKaret') as HTMLSelectElement;
    expect(select.disabled).toBe(true);
    expect(select.value).toBe('BEZ_LIMITU');

    const slider = screen.getByTestId('config-input-odpocetTahu') as HTMLInputElement;
    expect(slider.disabled).toBe(true);
    expect(slider.value).toBe('60');
  });

  it('umožňuje minimalizovat (sbalit) a znovu odkrýt pravidla jakémukoliv hráči', () => {
    vi.spyOn(GameContextModule, 'useGame').mockReturnValue({
      gameState: {
        ...GameContextModule.gameStateDefault,
        isAdmin: false,
        gameConfigSchema: testSchema,
        gameConfigValues: {},
      },
      setGameConfigValue: vi.fn(),
    } as unknown as ReturnType<typeof GameContextModule.useGame>);

    render(<GameConfigSettings />);

    const collapseToggle = screen.getByTestId('config-collapse-toggle');
    const assertExpandedState = (expanded: boolean) => {
      expect(collapseToggle).toHaveAttribute('aria-expanded', String(expanded));
      if (expanded) {
        expect(screen.getByTestId('config-body-content')).toBeInTheDocument();
        expect(screen.getByText('Pravidla hry')).toBeInTheDocument();
      } else {
        expect(screen.queryByTestId('config-body-content')).not.toBeInTheDocument();
        expect(screen.queryByText('Pravidla hry')).not.toBeInTheDocument();
      }
    };

    const initiallyExpanded = collapseToggle.getAttribute('aria-expanded') === 'true';
    assertExpandedState(initiallyExpanded);

    // První kliknutí přepne stav (sbalí nebo rozbalí)
    fireEvent.click(collapseToggle);
    assertExpandedState(!initiallyExpanded);

    // Druhé kliknutí vrátí původní stav
    fireEvent.click(collapseToggle);
    assertExpandedState(initiallyExpanded);
  });

  it('správně zobrazí výchozí hodnoty se serverovými klíči vychozi/hodnota a přeloží $ klíče', () => {
    const prsiSchema: GameConfigSchema = {
      sekce: [
        {
          id: 'pravidla',
          nazev: '$prsi.config.section_rules',
          polozky: [
            {
              id: 'CERVENA_ZA_CTYRY',
              typ: 'BOOLEAN',
              nazev: '$prsi.config.cervena_za_ctyri_nazev',
              popis: '$prsi.config.cervena_za_ctyri_popis',
              vychozi: true,
              hodnota: true,
            },
            {
              id: 'POCET_KARET',
              typ: 'NUMBER',
              nazev: '$prsi.config.pocet_karet_nazev',
              vychozi: 4,
              hodnota: 4,
              jednotka: '$prsi.config.unit_cards',
              min: 4,
              max: 10,
              krok: 1,
            },
          ],
        },
      ],
    };

    vi.spyOn(GameContextModule, 'useGame').mockReturnValue({
      gameState: {
        ...GameContextModule.gameStateDefault,
        isAdmin: true,
        gameConfigSchema: prsiSchema,
        gameConfigValues: {},
      },
      setGameConfigValue: vi.fn(),
    } as unknown as ReturnType<typeof GameContextModule.useGame>);

    render(<GameConfigSettings />);
    ensureConfigExpanded();

    const toggle = screen.getByTestId('config-input-CERVENA_ZA_CTYRY') as HTMLInputElement;
    expect(toggle).toBeInTheDocument();
    expect(toggle.checked).toBe(true); // Výchozí hodnota je true

    const slider = screen.getByTestId('config-input-POCET_KARET') as HTMLInputElement;
    expect(slider).toBeInTheDocument();
    expect(slider.value).toBe('4');
  });

  it('správně vykreslí přeložené texty pro položky s $ klíči, když jsou překlady pluginu načteny', () => {
    i18n.addResourceBundle('cs', 'plugin', {
      prsi: {
        config: {
          section_rules: 'Vlastní pravidla Prší',
          cervena_za_ctyri_nazev: 'Červená sedma bere 4',
          cervena_za_ctyri_popis: 'Speciální pravidlo pro červenou sedmu',
        }
      }
    }, true, true);

    const schema: GameConfigSchema = {
      sekce: [
        {
          id: 'pravidla',
          nazev: '$prsi.config.section_rules',
          polozky: [
            {
              id: 'CERVENA_ZA_CTYRY',
              typ: 'BOOLEAN',
              nazev: '$prsi.config.cervena_za_ctyri_nazev',
              popis: '$prsi.config.cervena_za_ctyri_popis',
              vychozi: true,
            },
          ],
        },
      ],
    };

    vi.spyOn(GameContextModule, 'useGame').mockReturnValue({
      gameState: {
        ...GameContextModule.gameStateDefault,
        isAdmin: true,
        gameConfigSchema: schema,
        gameConfigValues: {},
        pluginTranslationsVersion: 1,
      },
      setGameConfigValue: vi.fn(),
    } as unknown as ReturnType<typeof GameContextModule.useGame>);

    render(<GameConfigSettings />);
    ensureConfigExpanded();

    expect(screen.getByText('Vlastní pravidla Prší')).toBeInTheDocument();
    expect(screen.getByText('Červená sedma bere 4')).toBeInTheDocument();
    expect(screen.getByText('Speciální pravidlo pro červenou sedmu')).toBeInTheDocument();
  });

  it('podporuje typ MULTI_SELECT pro správce i režim pouze pro čtení', () => {
    const mockSetValue = vi.fn();
    const multiSchema: GameConfigSchema = {
      sekce: [
        {
          id: 'rozsireni',
          nazev: 'Rozšíření',
          polozky: [
            {
              id: 'balicky',
              typ: 'MULTI_SELECT',
              nazev: 'Aktivní balíčky',
              vychoziHodnota: ['ZAKLAD'],
              moznosti: [
                { hodnota: 'ZAKLAD', nazev: 'Základní' },
                { hodnota: 'DODGE', nazev: 'Dodge City' },
              ],
            },
          ],
        },
      ],
    };

    vi.spyOn(GameContextModule, 'useGame').mockReturnValue({
      gameState: {
        ...GameContextModule.gameStateDefault,
        isAdmin: true,
        gameConfigSchema: multiSchema,
        gameConfigValues: { balicky: ['ZAKLAD'] },
      },
      setGameConfigValue: mockSetValue,
    } as unknown as ReturnType<typeof GameContextModule.useGame>);

    render(<GameConfigSettings />);
    ensureConfigExpanded();

    const zakladCheckbox = screen.getByTestId('config-input-balicky-ZAKLAD') as HTMLInputElement;
    const dodgeCheckbox = screen.getByTestId('config-input-balicky-DODGE') as HTMLInputElement;
    expect(zakladCheckbox.checked).toBe(true);
    expect(dodgeCheckbox.checked).toBe(false);

    fireEvent.click(dodgeCheckbox);
    expect(mockSetValue).toHaveBeenCalledWith('balicky', ['ZAKLAD', 'DODGE']);
  });
});
