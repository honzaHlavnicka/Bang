import React from 'react';
import { useTranslation } from 'react-i18next';
import { usePostHog } from '@posthog/react';
import config from '../config';
import styles from '../styles/fullscreenButton.module.css';

export function getFullscreenUrl(gameCode?: string | null): string {
    const isLocal = typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const baseUrl = config.fullscreenUrl || (isLocal ? `${window.location.origin}/en/` : 'https://bang.honzaa.cz/en/');

    try {
        const url = new URL(baseUrl);

        if (typeof window !== 'undefined' && window.location.search) {
            const currentParams = new URLSearchParams(window.location.search);
            currentParams.forEach((val, key) => {
                if (key !== 'itchio' && key !== 'iframe') {
                    url.searchParams.set(key, val);
                }
            });
        }

        if (gameCode && !url.searchParams.has('code')) {
            url.searchParams.set('code', gameCode);
        }

        return url.toString();
    } catch {
        return baseUrl;
    }
}

interface FullscreenButtonProps {
    gameCode?: string | null;
}

export const FullscreenButton: React.FC<FullscreenButtonProps> = ({ gameCode }) => {
    const { t } = useTranslation();
    const posthog = usePostHog();
    const targetUrl = getFullscreenUrl(gameCode);

    const handleClick = () => {
        posthog?.capture('itchio_fullscreen_clicked', {
            target_url: targetUrl,
            has_game_code: Boolean(gameCode),
        });
    };

    return (
        <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.button}
            onClick={handleClick}
            data-testid="fullscreen-button"
            aria-label={t("Hrát na celé obrazovce")}
        >
            <svg
                className={styles.icon}
                viewBox="0 0 24 24"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
            </svg>
            <span>{t("Hrát na celé obrazovce")}</span>
        </a>
    );
};

export default FullscreenButton;
