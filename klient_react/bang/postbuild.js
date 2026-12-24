import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const BUILD_DIR = './dist'; 
const JAZYKY = ['cs', 'en'];
const VYCHOZI_JAZYK = 'en'; // Sem dej jazyk, který chceš mít na hlavní adrese jako fallback

console.log("----");
console.log("| Probíhá dogenerování html pro jazyky, SEO a konfiguraci");

const indexHtmlPath = path.join(BUILD_DIR, 'index.html');

if (!fs.existsSync(indexHtmlPath)) {
    console.error("| Chyba: index.html nebyl nalezen!");
    console.log("----");
    process.exit(1);
}

const htmlSablona = fs.readFileSync(indexHtmlPath, 'utf8');

// Konfigurace pro různé verze webu
const CONFIG_STANDARD = '<script>window.__APP_CONFIG__ = { isIframe: false, showCookies: true, enableChat: true };</script>';
const CONFIG_IFRAME = '<script>window.__APP_CONFIG__ = { isIframe: true, showCookies: false, enableChat: false, lang: "en" };</script>';
const CONFIG_ITCHIO = '<script>window.__APP_CONFIG__ = { isIframe: true, isItchio: true, showCookies: false, enableChat: false, showFullscreenButton: true, lang: "en" };</script>';

/**
 * Funkce pro vložení konfigurace do <head>
 */
function injectConfig(html, configScript) {
    return html.replace('</head>', `    ${configScript}\n  </head>`);
}

console.log("| Zpracování jednotlivých jazyků:");

// 1. Zpracování podsložek pro všechny jazyky (/cs/, /en/)
JAZYKY.forEach(jazyk => {
    const jsonCesta = path.join('./locales', `${jazyk}.json`);
    const preklady = JSON.parse(fs.readFileSync(jsonCesta, 'utf8'));

    let prelozeneHtml = htmlSablona
        .replace(/__LANG__/g, jazyk)
        .replace(/__TITLE__/g, preklady.seo.title)
        .replace(/__DESC__/g, preklady.seo.description);

    // Vložíme standardní konfiguraci
    prelozeneHtml = injectConfig(prelozeneHtml, CONFIG_STANDARD);

    const slozkaJazyka = path.join(BUILD_DIR, jazyk);
    if (!fs.existsSync(slozkaJazyka)){
        fs.mkdirSync(slozkaJazyka, { recursive: true });
    }

    fs.writeFileSync(path.join(slozkaJazyka, 'index.html'), prelozeneHtml);
    console.log(`| | Vygenerováno SEO HTML pro: /${jazyk}/`);
});

// 2. Zpracování kořenového index.html (standardní web)
const vychoziPreklady = JSON.parse(fs.readFileSync(path.join('./locales', `${VYCHOZI_JAZYK}.json`), 'utf8'));
let vychoziHtml = htmlSablona
    .replace(/__LANG__/g, VYCHOZI_JAZYK)
    .replace(/__TITLE__/g, vychoziPreklady.seo.title)
    .replace(/__DESC__/g, vychoziPreklady.seo.description);

vychoziHtml = injectConfig(vychoziHtml, CONFIG_STANDARD);

fs.writeFileSync(indexHtmlPath, vychoziHtml);
console.log(`| Kořenový index.html byl nastaven do výchozího jazyka (${VYCHOZI_JAZYK}) s běžnou konfigurací.`);

// 3. Vytvoření iframe verze (v dist/iframe/index.html)
let iframeHtml = htmlSablona
    .replace(/__LANG__/g, VYCHOZI_JAZYK)
    .replace(/__TITLE__/g, vychoziPreklady.seo.title)
    .replace(/__DESC__/g, vychoziPreklady.seo.description);

iframeHtml = injectConfig(iframeHtml, CONFIG_IFRAME);

const iframeDir = path.join(BUILD_DIR, 'iframe');
if (!fs.existsSync(iframeDir)) {
    fs.mkdirSync(iframeDir, { recursive: true });
}

fs.writeFileSync(path.join(iframeDir, 'index.html'), iframeHtml);
console.log(`| Vygenerována iframe verze v: /iframe/index.html`);

// 3b. Vytvoření itchio-iframe verze (v dist/itchio-iframe/index.html)
let itchioHtml = htmlSablona
    .replace(/__LANG__/g, VYCHOZI_JAZYK)
    .replace(/__TITLE__/g, vychoziPreklady.seo.title)
    .replace(/__DESC__/g, vychoziPreklady.seo.description);

itchioHtml = injectConfig(itchioHtml, CONFIG_ITCHIO);

const itchioDir = path.join(BUILD_DIR, 'itchio-iframe');
if (!fs.existsSync(itchioDir)) {
    fs.mkdirSync(itchioDir, { recursive: true });
}

fs.writeFileSync(path.join(itchioDir, 'index.html'), itchioHtml);
console.log(`| Vygenerována itchio-iframe verze v: /itchio-iframe/index.html`);

// 4. Aktualizace překladů v js/utils.js pro statické stránky
const prekladyPoJazycich = {};
JAZYKY.forEach(lang => {
    const jsonCesta = path.join('./locales', `${lang}.json`);
    if (fs.existsSync(jsonCesta)) {
        const preklady = JSON.parse(fs.readFileSync(jsonCesta, 'utf8'));
        prekladyPoJazycich[lang] = {
            title: preklady.cookie_bar?.title || '',
            text: preklady.cookie_bar?.text || '',
            show_details: preklady.cookie_bar?.show_details || '',
            hide_details: preklady.cookie_bar?.hide_details || '',
            details_html: preklady.cookie_bar?.details_html || '',
            privacy_link: preklady.cookie_bar?.privacy_link || '',
            privacy_label: preklady['Podmínky a soukromí'] || '',
            privacy_href: lang === 'cs' ? '/privacy' : '/en/privacy',
            agree: preklady.Souhlasím || preklady['Souhlasím'] || '',
            decline: preklady.Nesouhlasím || preklady['Nesouhlasím'] || '',
            settings: preklady['Nastavení soukromí'] || ''
        };
    }
});

const utilsPaths = [
    path.join('./public/js/utils.js'),
    path.join(BUILD_DIR, 'js/utils.js')
];

utilsPaths.forEach(cesta => {
    if (fs.existsSync(cesta)) {
        let content = fs.readFileSync(cesta, 'utf8');
        const replacement = `/* TRANSLATIONS_START */ ${JSON.stringify(prekladyPoJazycich, null, 8)} /* TRANSLATIONS_END */`;
        content = content.replace(/\/\* TRANSLATIONS_START \*\/[\s\S]*?\/\* TRANSLATIONS_END \*\//, replacement);
        fs.writeFileSync(cesta, content);
        console.log(`| | Aktualizovány i18n překlady v: ${cesta}`);
    }
});

// 5. Kontrola stáří knihoven PostHog
checkPosthogAge();

console.log("----");

/**
 * Zkontroluje, zda PostHog nebyl aktualizován déle než stanovený počet dní (výchozí: 60 dní).
 * Pokud ano, vypíše do konzole varování a doporučí spustit `npm run posthog:update`.
 */
function checkPosthogAge(maxDays = 60) {
    let ageDays = null;
    let lastUpdateDate = null;

    // 1. Kontrola nezacommitovaných změn v package.json (pokud se právě aktualizovalo)
    try {
        const diff = execFileSync('git', ['diff', 'HEAD', '--', 'package.json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
        if (/posthog/i.test(diff)) {
            ageDays = 0;
            lastUpdateDate = new Date().toISOString().split('T')[0];
        }
    } catch {
        // Git nemusí být dostupný
    }

    // 2. Kontrola git historie pro posthog balíčky
    if (ageDays === null) {
        try {
            let latestTimestamp = 0;
            let latestDateStr = '';
            for (const pkg of ['posthog-js', '@posthog/react']) {
                const gitOut = execFileSync('git', ['log', '-1', '--format=%ct|%cs', '-S', pkg, 'package.json'], {
                    encoding: 'utf8',
                    stdio: ['ignore', 'pipe', 'ignore']
                }).trim();

                if (gitOut) {
                    const [unixSec, dateStr] = gitOut.split('|');
                    const ts = parseInt(unixSec, 10) * 1000;
                    if (ts > latestTimestamp) {
                        latestTimestamp = ts;
                        latestDateStr = dateStr;
                    }
                }
            }

            if (latestTimestamp > 0) {
                ageDays = Math.floor((Date.now() - latestTimestamp) / (1000 * 60 * 60 * 24));
                lastUpdateDate = latestDateStr;
            }
        } catch {
            // Git log selhal nebo repozitář nemá historii
        }
    }

    // 3. Fallback: čas modifikace node_modules/posthog-js/package.json
    if (ageDays === null) {
        try {
            const phPackageJson = path.join('node_modules', 'posthog-js', 'package.json');
            if (fs.existsSync(phPackageJson)) {
                const stat = fs.statSync(phPackageJson);
                ageDays = Math.floor((Date.now() - stat.mtimeMs) / (1000 * 60 * 60 * 24));
                lastUpdateDate = new Date(stat.mtimeMs).toISOString().split('T')[0];
            }
        } catch {
            // Ignorovat chyby při čtení souboru
        }
    }

    if (ageDays === null) {
        return;
    }

    const threshold = process.env.POSTHOG_MAX_AGE_DAYS ? parseInt(process.env.POSTHOG_MAX_AGE_DAYS, 10) : maxDays;

    if (ageDays > threshold) {
        const YELLOW = '\x1b[33m';
        const BOLD = '\x1b[1m';
        const RESET = '\x1b[0m';
        const CYAN = '\x1b[36m';
        console.warn('');
        console.warn(`${YELLOW}${BOLD}⚠️  UPOZORNĚNÍ: Knihovny PostHog nebyly aktualizovány již ${ageDays} dní (poslední změna: ${lastUpdateDate}).${RESET}`);
        console.warn(`${YELLOW}   Doporučená frekvence aktualizace je 1× za 1-2 měsíce (limit: ${threshold} dní).${RESET}`);
        console.warn(`${YELLOW}   Aktualizaci a testy můžete spustit příkazem: ${CYAN}npm run posthog:update${RESET}`);
        console.warn('');
    }
}
