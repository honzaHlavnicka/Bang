import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FullscreenButton, { getFullscreenUrl } from '../components/FullscreenButton';
import i18n from '../../i18n';
import config from '../config';

const mockCapture = vi.fn();
vi.mock('@posthog/react', () => ({
    usePostHog: () => ({
        capture: mockCapture,
    }),
}));

describe('FullscreenButton Component', () => {
    const originalLocation = window.location;

    beforeEach(() => {
        vi.clearAllMocks();
        delete config.fullscreenUrl;
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe('getFullscreenUrl', () => {
        it('vrací výchozí produkční URL s /en/ pokud neběží na localhostu', () => {
            vi.stubGlobal('location', {
                ...originalLocation,
                hostname: 'bang.honzaa.cz',
                origin: 'https://bang.honzaa.cz',
                search: '',
            } as unknown as Location);

            const url = getFullscreenUrl();
            expect(url).toBe('https://bang.honzaa.cz/en/');
        });

        it('přidá kód hry do parametrů, pokud je předán', () => {
            vi.stubGlobal('location', {
                ...originalLocation,
                hostname: 'bang.honzaa.cz',
                origin: 'https://bang.honzaa.cz',
                search: '',
            } as unknown as Location);

            const url = getFullscreenUrl('987654');
            expect(url).toBe('https://bang.honzaa.cz/en/?code=987654');
        });

        it('zachová existující parametry z URL a odstraní itchio/iframe dev parametry', () => {
            vi.stubGlobal('location', {
                ...originalLocation,
                hostname: 'bang.honzaa.cz',
                origin: 'https://bang.honzaa.cz',
                search: '?utm_source=itchio&itchio=true&iframe=true&foo=bar',
            } as unknown as Location);

            const url = getFullscreenUrl('112233');
            const parsed = new URL(url);
            expect(parsed.searchParams.get('utm_source')).toBe('itchio');
            expect(parsed.searchParams.get('foo')).toBe('bar');
            expect(parsed.searchParams.get('code')).toBe('112233');
            expect(parsed.searchParams.has('itchio')).toBe(false);
            expect(parsed.searchParams.has('iframe')).toBe(false);
        });

        it('respektuje explicitní config.fullscreenUrl', () => {
            config.fullscreenUrl = 'https://custom.bang.domain/play/';
            const url = getFullscreenUrl('555666');
            expect(url).toBe('https://custom.bang.domain/play/?code=555666');
        });
    });

    describe('Vykreslení a chování', () => {
        it('vykreslí odkaz s target="_blank", rel="noopener noreferrer" a správným textem v češtině', () => {
            i18n.changeLanguage('cs');
            render(<FullscreenButton gameCode="123456" />);

            const button = screen.getByTestId('fullscreen-button');
            expect(button).toBeInTheDocument();
            expect(button).toHaveAttribute('target', '_blank');
            expect(button).toHaveAttribute('rel', 'noopener noreferrer');
            expect(button).toHaveTextContent('Hrát na celé obrazovce');
        });

        it('vykreslí správný text v angličtině', () => {
            i18n.changeLanguage('en');
            render(<FullscreenButton gameCode="123456" />);

            const button = screen.getByTestId('fullscreen-button');
            expect(button).toHaveTextContent('Play Fullscreen');
        });

        it('při kliknutí odešle PostHog událost itchio_fullscreen_clicked', () => {
            render(<FullscreenButton gameCode="123456" />);

            const button = screen.getByTestId('fullscreen-button');
            fireEvent.click(button);

            expect(mockCapture).toHaveBeenCalledTimes(1);
            expect(mockCapture).toHaveBeenCalledWith(
                'itchio_fullscreen_clicked',
                expect.objectContaining({
                    has_game_code: true,
                })
            );
        });
    });
});
