import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import GameRating from '../components/GameRating';
import * as GameContextModule from '../modules/GameContext';

const mockCapture = vi.fn();
let mockGetActiveMatchingSurveys: any = vi.fn();
const mockPosthog = {
    capture: mockCapture,
    getActiveMatchingSurveys: (...args: any[]) => mockGetActiveMatchingSurveys(...args),
    onSurveysLoaded: vi.fn(),
};

vi.mock('@posthog/react', () => ({
    usePostHog: () => mockPosthog,
}));

describe('GameRating Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.unstubAllEnvs();
        vi.stubEnv('VITE_POSTHOG_RATING_SURVEY_ID', '');
        vi.stubEnv('VITE_POSTHOG_RATING_SURVEY_SHOW', 'true');
        mockGetActiveMatchingSurveys = vi.fn();

        vi.spyOn(GameContextModule, 'useGame').mockReturnValue({
            gameState: {
                ...GameContextModule.gameStateDefault,
                gameCode: 'ABC1234',
                playerId: 'player-1',
                isAdmin: true,
            },
        } as any);
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('vykreslí 5 hvězdiček a otázku', () => {
        render(<GameRating />);

        expect(screen.getByText('Jak se ti na serveru hrálo?')).toBeInTheDocument();

        for (let i = 1; i <= 5; i++) {
            expect(screen.getByTestId(`star-${i}`)).toBeInTheDocument();
        }

        // Textarea a poděkování by zpočátku neměly být vidět
        expect(screen.queryByTestId('feedback-section')).not.toBeInTheDocument();
        expect(screen.queryByTestId('thank-you-message')).not.toBeInTheDocument();
    });

    it('zvýrazní hvězdičky při najetí myší a vrátí se po opuštění', () => {
        render(<GameRating />);

        const star3 = screen.getByTestId('star-3');
        const radiogroup = screen.getByRole('radiogroup');

        // Najetí na hvězdičku 3
        fireEvent.mouseEnter(star3);

        const svg1 = screen.getByTestId('star-1').querySelector('svg');
        const svg2 = screen.getByTestId('star-2').querySelector('svg');
        const svg3 = screen.getByTestId('star-3').querySelector('svg');
        const svg4 = screen.getByTestId('star-4').querySelector('svg');
        const svg5 = screen.getByTestId('star-5').querySelector('svg');

        // Hvězdičky 1, 2, 3 by měly obsahovat třídu pro světlou barvu
        expect(svg1?.getAttribute('class')).toContain('starBright');
        expect(svg2?.getAttribute('class')).toContain('starBright');
        expect(svg3?.getAttribute('class')).toContain('starBright');
        expect(svg4?.getAttribute('class')).toContain('starDark');
        expect(svg5?.getAttribute('class')).toContain('starDark');

        // Opuštění myší
        fireEvent.mouseLeave(radiogroup);
        expect(svg1?.getAttribute('class')).toContain('starDark');
        expect(svg2?.getAttribute('class')).toContain('starDark');
        expect(svg3?.getAttribute('class')).toContain('starDark');
    });

    it('potvrdí hodnocení kliknutím, odešle event do PostHog a zobrazí doplňující otázku', () => {
        render(<GameRating />);

        const star4 = screen.getByTestId('star-4');
        fireEvent.click(star4);

        // Ověření průběžného odeslání do PostHog ihned po kliknutí na hvězdičku
        expect(mockCapture).toHaveBeenCalledWith(
            'survey sent',
            expect.objectContaining({
                $survey_response: 4,
                $survey_response_0: 4,
                $survey_completed: false,
                $survey_submission_id: expect.any(String),
                $set: expect.objectContaining({
                    '$survey_responded/after_game_feedback': true,
                }),
            })
        );

        expect(mockCapture).toHaveBeenCalledWith(
            'after_game_rating_submitted',
            expect.objectContaining({
                rating: 4,
                game_code: 'ABC1234',
                player_id: 'player-1',
                is_admin: true,
            })
        );

        // Zobrazení textarea pro zpětnou vazbu
        expect(screen.getByTestId('feedback-section')).toBeInTheDocument();
        expect(screen.getByTestId('feedback-textarea')).toBeInTheDocument();
        expect(screen.getByTestId('feedback-submit-btn')).toBeInTheDocument();
        expect(screen.getByTestId('feedback-skip-btn')).toBeInTheDocument();
    });

    it('umožní vyplnit textovou zpětnou vazbu a odeslat ji', () => {
        render(<GameRating />);

        // Zvolit 5 hvězdiček
        fireEvent.click(screen.getByTestId('star-5'));

        const textarea = screen.getByTestId('feedback-textarea');
        fireEvent.change(textarea, { target: { value: 'Super zážitek, vše běželo hladce!' } });

        const submitBtn = screen.getByTestId('feedback-submit-btn');
        fireEvent.click(submitBtn);

        // Ověření odeslání
        expect(mockCapture).toHaveBeenCalledWith(
            'survey sent',
            expect.objectContaining({
                $survey_response: 5,
                $survey_response_0: 5,
                $survey_response_1: 'Super zážitek, vše běželo hladce!',
                $survey_response_rating: '5',
                $survey_response_feedback: 'Super zážitek, vše běželo hladce!',
                $survey_completed: true,
            })
        );

        expect(mockCapture).toHaveBeenCalledWith(
            'after_game_feedback_submitted',
            expect.objectContaining({
                rating: 5,
                feedback: 'Super zážitek, vše běželo hladce!',
                skipped: false,
            })
        );

        // Zobrazení poděkování a skrytí formuláře
        expect(screen.getByTestId('thank-you-message')).toBeInTheDocument();
        expect(screen.queryByTestId('feedback-section')).not.toBeInTheDocument();

        // Hvězdičky jsou disabled
        expect(screen.getByTestId('star-5')).toBeDisabled();
    });

    it('umožní přeskočit doplňující otázku', () => {
        render(<GameRating />);

        // Zvolit 3 hvězdičky
        fireEvent.click(screen.getByTestId('star-3'));

        const skipBtn = screen.getByTestId('feedback-skip-btn');
        fireEvent.click(skipBtn);

        expect(mockCapture).toHaveBeenCalledWith(
            'survey sent',
            expect.objectContaining({
                $survey_response: 3,
                $survey_response_0: 3,
                $survey_response_1: '',
                $survey_completed: true,
            })
        );

        expect(mockCapture).toHaveBeenCalledWith(
            'after_game_feedback_submitted',
            expect.objectContaining({
                rating: 3,
                feedback: '',
                skipped: true,
            })
        );

        expect(screen.getByTestId('thank-you-message')).toBeInTheDocument();
    });

    it('využije existující survey id z getActiveMatchingSurveys', () => {
        mockGetActiveMatchingSurveys.mockImplementation((callback: Function) => {
            callback([
                { id: 'custom-survey-123', name: 'Game Rating Survey' }
            ]);
        });

        render(<GameRating />);

        fireEvent.click(screen.getByTestId('star-4'));

        expect(mockCapture).toHaveBeenCalledWith(
            'survey sent',
            expect.objectContaining({
                $survey_id: 'custom-survey-123',
                $survey_name: 'Game Rating Survey',
                $survey_response: 4,
            })
        );
    });

    it('upřednostní explicitní prop surveyId před automatickým vyhledáváním', () => {
        mockGetActiveMatchingSurveys.mockImplementation((callback: Function) => {
            callback([
                { id: 'auto-survey-id', name: 'Auto Survey' }
            ]);
        });

        render(<GameRating surveyId="explicit-survey-uuid" surveyName="Explicit Survey" />);

        fireEvent.click(screen.getByTestId('star-5'));

        expect(mockCapture).toHaveBeenCalledWith(
            'survey sent',
            expect.objectContaining({
                $survey_id: 'explicit-survey-uuid',
                $survey_name: 'Explicit Survey',
                $survey_response: 5,
            })
        );
    });

    it('nevykreslí komponentu pokud je VITE_POSTHOG_RATING_SURVEY_SHOW rovno false', () => {
        vi.stubEnv('VITE_POSTHOG_RATING_SURVEY_SHOW', 'false');

        const { container } = render(<GameRating />);
        expect(container.firstChild).toBeNull();
        expect(screen.queryByTestId('game-rating-container')).not.toBeInTheDocument();
        expect(mockCapture).not.toHaveBeenCalledWith('survey shown', expect.anything());

        vi.unstubAllEnvs();
    });

    it('odešle událost survey shown a after_game_rating_shown při zobrazení', () => {
        render(<GameRating surveyId="test-survey-uuid" surveyName="Test Survey" />);

        expect(mockCapture).toHaveBeenCalledWith(
            'survey shown',
            expect.objectContaining({
                $survey_id: 'test-survey-uuid',
                $survey_name: 'Test Survey',
            })
        );

        expect(mockCapture).toHaveBeenCalledWith(
            'after_game_rating_shown',
            expect.objectContaining({
                survey_id: 'test-survey-uuid',
                game_code: 'ABC1234',
                player_id: 'player-1',
                is_admin: true,
            })
        );
    });

    it('použije skutečné ID otázek z getActiveMatchingSurveys pro $survey_response_<uuid>', () => {
        mockGetActiveMatchingSurveys.mockImplementation((cb: any) => {
            cb([
                {
                    id: 'ph-survey-123',
                    name: 'After Game Feedback',
                    questions: [
                        { id: 'uuid-q-rating', question: 'Jak se ti na serveru hrálo?' },
                        { id: 'uuid-q-feedback', question: 'Co fungovalo a co ne?' }
                    ]
                }
            ]);
        });

        render(<GameRating />);

        fireEvent.click(screen.getByTestId('star-4'));

        expect(mockCapture).toHaveBeenCalledWith(
            'survey sent',
            expect.objectContaining({
                $survey_id: 'ph-survey-123',
                $survey_response: 4,
                $survey_response_0: 4,
                '$survey_response_uuid-q-rating': 4,
                $survey_completed: false,
            })
        );

        const textarea = screen.getByTestId('feedback-textarea');
        fireEvent.change(textarea, { target: { value: 'Všechno super' } });
        fireEvent.click(screen.getByTestId('feedback-submit-btn'));

        expect(mockCapture).toHaveBeenCalledWith(
            'survey sent',
            expect.objectContaining({
                $survey_id: 'ph-survey-123',
                $survey_response: 4,
                $survey_response_0: 4,
                $survey_response_1: 'Všechno super',
                '$survey_response_uuid-q-rating': 4,
                '$survey_response_uuid-q-feedback': 'Všechno super',
                $survey_completed: true,
            })
        );
    });
});
