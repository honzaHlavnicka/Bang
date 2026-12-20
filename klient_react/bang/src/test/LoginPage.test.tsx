import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import LoginPage from '../pages/LoginPage';
import * as GameContextModule from '../modules/GameContext';

const mockOpenDialog = vi.fn();

vi.mock('@posthog/react', () => ({
  usePostHog: () => ({ capture: vi.fn() }),
}));

vi.mock('../modules/DialogContext', () => ({
  useDialog: () => ({ dialog: null, openDialog: mockOpenDialog, closeDialog: vi.fn() }),
}));

describe('LoginPage Component', () => {
  let mockConnectToGame: any;
  let mockCreateGame: any;

  beforeEach(() => {
    mockConnectToGame = vi.fn();
    mockCreateGame = vi.fn();
    mockOpenDialog.mockReset();

    vi.spyOn(GameContextModule, 'useGame').mockReturnValue({
      gameState: {
        ...GameContextModule.gameStateDefault,
        startedConection: true,
        gameTypesAvailable: [
          { id: 0, name: 'Bang!', description: 'Střílečka', url: 'bang.png', supportsBots: false },
          { id: 1, name: 'Prší', description: 'Karetní hra', url: 'sedma.png', supportsBots: true },
        ],
      },
      connectToGame: mockConnectToGame,
      createGame: mockCreateGame,
      returnToGame: vi.fn(),
      isConnected: true,
    } as any);

    localStorage.clear();
    sessionStorage.clear();
  });

  it('vykreslí hlavní přepínače pro připojení a vytvoření hry', () => {
    render(<LoginPage />);

    expect(screen.getByRole('button', { name: /připojit se ke hře/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /vytvořit novou hru/i })).toBeInTheDocument();
  });

  it('přepne na formulář vytvoření hry, zadá jméno a založí novou hru', () => {
    render(<LoginPage />);

    // Klik na záložku Vytvořit novou hru
    const openCreateTab = screen.getByRole('button', { name: /vytvořit novou hru/i });
    fireEvent.click(openCreateTab);

    // Zkontrolujeme nabídku her v selectu
    expect(screen.getByRole('combobox')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Bang!' })).toBeInTheDocument();

    // Zadáme validní jméno (3-15 znaků)
    const inputs = screen.getAllByRole('textbox');
    // Jméno je v textboxu
    const nameInput = inputs[inputs.length - 1];
    fireEvent.change(nameInput, { target: { value: 'Kovboj' } });

    // Odeslání formuláře tlačítkem "Vytvořit hru"
    const submitBtn = screen.getByRole('button', { name: /^vytvořit hru$/i });
    fireEvent.click(submitBtn);

    expect(mockCreateGame).toHaveBeenCalledWith(0, 'Kovboj');
  });

  it('přepne na formulář připojení přes kód a připojí se se 6místným kódem', () => {
    render(<LoginPage />);

    // Klik na záložku Připojit se ke hře
    const openJoinTab = screen.getByRole('button', { name: /připojit se ke hře/i });
    fireEvent.click(openJoinTab);

    const inputs = screen.getAllByRole('textbox');
    expect(inputs.length).toBeGreaterThanOrEqual(2);

    const codeInput = inputs[0];
    const nameInput = inputs[1];

    fireEvent.change(codeInput, { target: { value: '123456' } });
    fireEvent.change(nameInput, { target: { value: 'Bandita' } });

    // Odeslání formuláře
    const submitBtn = screen.getByRole('button', { name: /^připojit se ke hře$/i });
    fireEvent.click(submitBtn);

    expect(mockConnectToGame).toHaveBeenCalledWith('123456', 'Bandita');
  });

  it('zobrazí přeložený název a popis typu hry', () => {
    render(<LoginPage />);

    const openCreateTab = screen.getByRole('button', { name: /vytvořit novou hru/i });
    fireEvent.click(openCreateTab);

    // Výchozí vybraná hra je id 0 (Bang!)
    expect(screen.getByRole('option', { name: 'Bang!' })).toBeInTheDocument();
    expect(screen.getByText('Střílečka')).toBeInTheDocument();

    // Přepnutí na druhou hru (Prší)
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: '1' } });

    expect(screen.getByText('Karetní hra')).toBeInTheDocument();
  });

  it('při kliknutí na Vyzkoušet Prší proti botům bez uloženého jména otevře dialog pro zadání jména', () => {
    render(<LoginPage />);

    const botsBtn = screen.getByRole('button', { name: /vyzkoušet prší proti botům/i });
    fireEvent.click(botsBtn);

    expect(mockOpenDialog).toHaveBeenCalledTimes(1);
    const dialogArg = mockOpenDialog.mock.calls[0][0];
    expect(dialogArg.type).toBe('TEXT');

    dialogArg.callback('Honza');
    expect(mockCreateGame).toHaveBeenCalledWith(1, 'Honza');
    expect(sessionStorage.getItem('autoStartWithBots')).toBe('true');
  });

  it('při kliknutí na Vyzkoušet Prší proti botům s uloženým jménem rovnou založí Prší', () => {
    localStorage.setItem('savedName', 'Honza');
    render(<LoginPage />);

    const botsBtn = screen.getByRole('button', { name: /vyzkoušet prší proti botům/i });
    fireEvent.click(botsBtn);

    expect(mockOpenDialog).not.toHaveBeenCalled();
    expect(mockCreateGame).toHaveBeenCalledWith(1, 'Honza');
    expect(sessionStorage.getItem('autoStartWithBots')).toBe('true');
  });

  it('nezobrazí tlačítko proti botům, pokud žádná dostupná hra boty nepodporuje', () => {
    vi.spyOn(GameContextModule, 'useGame').mockReturnValue({
      gameState: {
        ...GameContextModule.gameStateDefault,
        startedConection: true,
        gameTypesAvailable: [
          { id: 0, name: 'Bang!', description: 'Střílečka', url: 'bang.png', supportsBots: false },
        ],
      },
      connectToGame: mockConnectToGame,
      createGame: mockCreateGame,
      returnToGame: vi.fn(),
      isConnected: true,
    } as any);

    render(<LoginPage />);
    expect(screen.queryByRole('button', { name: /proti botům/i })).not.toBeInTheDocument();
  });
});
