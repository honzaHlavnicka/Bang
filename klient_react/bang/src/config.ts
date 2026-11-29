/**
 * Globální konfigurace aplikace.
 * Načítá se z window.__APP_CONFIG__, který je injektován v postbuild fázi.
 */

export interface AppConfig {
    isIframe: boolean;
    isItchio?: boolean;
    showCookies: boolean;
    enableChat: boolean;
    showFullscreenButton?: boolean;
    lang?: string;
    fullscreenUrl?: string;
}

// Výchozí konfigurace (pro lokální vývoj nebo pokud chybí window.__APP_CONFIG__)
const defaultConfig: AppConfig = {
    isIframe: false,
    isItchio: false,
    showCookies: true,
    enableChat: true,
    showFullscreenButton: false,
};

// @ts-expect-error - window.__APP_CONFIG__ není v TS definován
const windowConfig = window.__APP_CONFIG__;

let config: AppConfig = { ...defaultConfig, ...windowConfig };

// Dev hack pro lokální testování iframe / itchio módu
if (import.meta.env.DEV) {
    const params = new URLSearchParams(window.location.search);
    const isItchio = params.get('itchio') === 'true' || window.location.pathname.includes('itchio-iframe');
    const isIframe = params.get('iframe') === 'true' || window.location.pathname.includes('/iframe');

    if (isItchio) {
        config = {
            ...config,
            isIframe: true,
            isItchio: true,
            showCookies: false,
            enableChat: false,
            showFullscreenButton: true,
            lang: 'en',
        };
        console.log('🛠️ Dev Hack: Aplikace běží v simulovaném itchio-iframe módu.');
    } else if (isIframe) {
        config = {
            ...config,
            isIframe: true,
            showCookies: false,
            enableChat: false,
            lang: 'en',
        };
        console.log('🛠️ Dev Hack: Aplikace běží v simulovaném iframe módu.');
    }
}

export default config;
