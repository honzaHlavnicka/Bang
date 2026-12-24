(function() {
    // Translations placeholder - will be populated by postbuild.js
    const translations = /* TRANSLATIONS_START */ {
        "cs": {
                "title": "Nastavení soukromí a cookies",
                "text": "Pro chod hry ukládáme nezbytná technická data (znovupřipojení, jazyk, motiv, přezdívku a tuto volbu). Základní anonymní analytika bez cookies probíhá i bez souhlasu. Kliknutím na „Souhlasím“ povolíte podrobnější analytiku (cookies) a nahrávání relací pro hledání chyb (PostHog v EU).",
                "show_details": "Zobrazit podrobnosti",
                "hide_details": "Skrýt podrobnosti",
                "details_html": "<strong>Technická úložiště (vždy aktivní):</strong> nezbytné položky v LocalStorage/SessionStorage pro fungování hry (kód znovupřipojení, zvolený jazyk, tmavý režim, uložená přezdívka a uložení této volby).<br><br><strong>Anonymní analytika (i při nesouhlasu):</strong> základní měření stability a používání bez cookies a bez ukládání do prohlížeče (režim pouze v paměti, PostHog EU).<br><br><strong>Podrobnější analytika a nahrávání relací (pouze se souhlasem):</strong> analytické cookies/LocalStorage a nahrávání obrazovky hry pro odhalování chyb. Souhlas můžete kdykoliv odvolat ikonou vlevo dole.",
                "privacy_link": "Zobrazit kompletní zásady a tabulku cookies →",
                "privacy_label": "Podmínky a soukromí",
                "privacy_href": "/privacy",
                "agree": "Souhlasím",
                "decline": "Nesouhlasím",
                "settings": "Nastavení soukromí"
        },
        "en": {
                "title": "Privacy & Cookie Settings",
                "text": "We store essential technical data for the game to work (reconnection, language, theme, saved nickname, and this preference). Basic anonymous, cookieless analytics runs even if you decline. Clicking \"Agree\" enables detailed analytics (cookies) and session recording to help fix bugs (PostHog EU).",
                "show_details": "Show details",
                "hide_details": "Hide details",
                "details_html": "<strong>Technical storage (always active):</strong> essential LocalStorage/SessionStorage keys needed for gameplay (reconnection token, language, dark mode, saved nickname, and this consent choice).<br><br><strong>Anonymous analytics (even if declined):</strong> basic stability and usage metrics without cookies or browser storage (in-memory only, PostHog EU).<br><br><strong>Detailed analytics &amp; session recording (only with consent):</strong> analytical cookies/LocalStorage and gameplay session recordings for debugging. You can withdraw consent anytime via the bottom-left icon.",
                "privacy_link": "View full Privacy Policy & Cookie Table →",
                "privacy_label": "Terms and Privacy",
                "privacy_href": "/en/privacy",
                "agree": "I agree",
                "decline": "I disagree",
                "settings": "Privacy settings"
        }
} /* TRANSLATIONS_END */;

    // Injected CSS to match React implementation 1:1
    const css = `
        .cookie-banner-wrapper {
            position: fixed;
            bottom: 24px;
            right: 24px;
            z-index: 10000;
            max-width: 420px;
            width: calc(100% - 48px);
            background: var(--panel-bg, #ffffff);
            border: 1px solid var(--border, rgba(139, 90, 43, 0.2));
            border-radius: 16px;
            box-shadow: 0 10px 30px rgba(0, 0, 0, 0.15);
            padding: 24px;
            display: flex;
            flex-direction: column;
            gap: 14px;
            font-size: 14px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            color: var(--text-color, #2c2c2c);
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            animation: slideUpCookieBanner 0.4s ease-out;
            box-sizing: border-box;
        }

        .cookie-banner-wrapper * {
            box-sizing: border-box;
        }

        @keyframes slideUpCookieBanner {
            from {
                transform: translateY(30px);
                opacity: 0;
            }
            to {
                transform: translateY(0);
                opacity: 1;
            }
        }

        @media (max-width: 600px) {
            .cookie-banner-wrapper {
                bottom: 16px;
                right: 16px;
                left: 16px;
                width: calc(100% - 32px);
                padding: 18px;
                max-width: none;
            }
        }

        .cookie-banner-title {
            font-weight: 700;
            font-size: 16px;
            margin: 0;
            display: flex;
            align-items: center;
            gap: 8px;
            color: var(--text-color, #2c2c2c);
        }

        .cookie-banner-text {
            line-height: 1.5;
            color: var(--text-color, #64748b);
            opacity: 0.9;
            margin: 0;
        }

        .cookie-banner-links-row {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
        }

        .cookie-banner-link-separator {
            color: var(--text-color, #64748b);
            font-size: 13px;
            user-select: none;
        }

        .cookie-banner-details-toggle,
        .cookie-banner-privacy-link {
            background: none;
            border: none;
            color: var(--link-color, #b06a20);
            cursor: pointer;
            padding: 0;
            font-size: 13px;
            text-align: left;
            text-decoration: underline;
            font-weight: 500;
        }

        .cookie-banner-details-toggle:hover,
        .cookie-banner-privacy-link:hover {
            color: var(--link-color, #8b5a2b);
        }

        .cookie-banner-details-content {
            max-height: 140px;
            overflow-y: auto;
            font-size: 11px;
            border-top: 1px dashed var(--border, rgba(0,0,0,0.1));
            padding-top: 10px;
            margin-top: 4px;
            color: var(--text-color, #64748b);
            opacity: 0.85;
            line-height: 1.4;
        }

        .cookie-banner-details-content::-webkit-scrollbar {
            width: 6px;
        }
        .cookie-banner-details-content::-webkit-scrollbar-track {
            background: transparent;
        }
        .cookie-banner-details-content::-webkit-scrollbar-thumb {
            background: var(--border, rgba(0,0,0,0.1));
            border-radius: 3px;
        }

        .cookie-banner-buttons {
            display: flex;
            gap: 12px;
            margin-top: 8px;
        }

        @media (max-width: 400px) {
            .cookie-banner-buttons {
                flex-direction: column;
                gap: 8px;
            }
        }

        .cookie-banner-btn-accept {
            flex: 1.3;
            background-color: #764300;
            border: none;
            color: white;
            padding: 12px 20px;
            font-weight: 700;
            font-size: 14px;
            cursor: pointer;
            border-radius: 10px;
            text-align: center;
            transition: background-color 0.2s, transform 0.1s, box-shadow 0.2s;
            box-shadow: 0 4px 10px rgba(118, 67, 0, 0.2);
        }

        .cookie-banner-btn-accept:hover {
            background-color: #9c5900;
            transform: translateY(-1.5px);
            box-shadow: 0 6px 14px rgba(118, 67, 0, 0.3);
        }

        .cookie-banner-btn-accept:active {
            transform: translateY(0);
        }

        .darkMode .cookie-banner-btn-accept,
        html.darkMode .cookie-banner-btn-accept,
        body.darkMode .cookie-banner-btn-accept {
            background-color: #037da5;
            box-shadow: 0 4px 10px rgba(3, 125, 165, 0.2);
        }

        .darkMode .cookie-banner-btn-accept:hover,
        html.darkMode .cookie-banner-btn-accept:hover,
        body.darkMode .cookie-banner-btn-accept:hover {
            background-color: #0497c7;
            box-shadow: 0 6px 14px rgba(3, 125, 165, 0.3);
        }

        @media (prefers-color-scheme: dark) {
            /* Fallback dark theme styles if darkMode class is missing but prefers-color-scheme is active */
            html:not(.lightMode) .cookie-banner-btn-accept {
                background-color: #037da5;
                box-shadow: 0 4px 10px rgba(3, 125, 165, 0.2);
            }
            html:not(.lightMode) .cookie-banner-btn-accept:hover {
                background-color: #0497c7;
                box-shadow: 0 6px 14px rgba(3, 125, 165, 0.3);
            }
        }

        .cookie-banner-btn-decline {
            flex: 1;
            background-color: transparent;
            border: 1px solid var(--border, rgba(139, 90, 43, 0.2));
            color: var(--text-color, #64748b);
            opacity: 0.9;
            padding: 12px 20px;
            font-weight: 500;
            font-size: 14px;
            cursor: pointer;
            border-radius: 10px;
            text-align: center;
            transition: background-color 0.2s, color 0.2s, border-color 0.2s;
        }

        .cookie-banner-btn-decline:hover {
            background-color: rgba(100, 100, 100, 0.08);
            color: var(--text-color, #2c2c2c);
            border-color: var(--border, rgba(139, 90, 43, 0.4));
        }

        .cookie-settings-trigger {
            position: fixed;
            bottom: 15px;
            left: 15px;
            z-index: 1000;
            width: 40px;
            height: 40px;
            border-radius: 50%;
            background: rgba(0, 0, 0, 0.5);
            border: 1px solid rgba(255, 255, 255, 0.2);
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 0;
            transition: transform 0.2s, background 0.2s;
            box-shadow: 0 2px 10px rgba(0,0,0,0.3);
        }

        .cookie-settings-trigger:hover {
            background: rgba(0, 0, 0, 0.7);
            transform: scale(1.1);
        }
    `;

    // PostHog config for static pages (single controller)
    const POSTHOG_TOKEN = "phc_AcGQ8b8Kg6GpuhFauLiqKpN3wjD8msdjiHKbMQ6YDpmu";
    const POSTHOG_HOST = "https://szn.bang.honzaa.cz";

    function isHonzaUser() {
        try {
            return localStorage.getItem("jsemhonzaa") === "ano";
        } catch {
            return false;
        }
    }

    function clearPostHogPersistence() {
        try {
            for (let i = localStorage.length - 1; i >= 0; i--) {
                const key = localStorage.key(i);
                if (key && key.startsWith("ph_")) {
                    localStorage.removeItem(key);
                }
            }
        } catch {
            // Ignore storage errors
        }
        try {
            const cookies = document.cookie ? document.cookie.split(";") : [];
            for (let i = 0; i < cookies.length; i++) {
                const name = cookies[i].split("=")[0].trim();
                if (name && name.startsWith("ph_")) {
                    document.cookie = name + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
                    document.cookie = name + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=" + window.location.hostname;
                }
            }
        } catch {
            // Ignore cookie errors
        }
    }

    function initPostHogForStaticPage() {
        if (isHonzaUser() || !POSTHOG_TOKEN) return;

        let consent = false;
        try {
            consent = localStorage.getItem("souhlas") === "true";
        } catch {
            consent = false;
        }

        if (!window.posthog || !window.posthog.__SV) {
            !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}p=t.createElement("script"),p.type="text/javascript",p.async=!0,p.src=s.api_host+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="capture identify alias people.set people.set_once set_config register register_once unregister opt_out_capturing has_opted_out_capturing opt_in_capturing reset isFeatureEnabled onFeatureFlags getFeatureFlag getFeatureFlagPayload reloadFeatureFlags group updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures getActiveMatchingSurveys getSurveys onSessionId startSessionRecording stopSessionRecording".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
        }

        window.posthog.init(POSTHOG_TOKEN, {
            api_host: POSTHOG_HOST,
            ui_host: "https://eu.posthog.com",
            capture_pageview: false,
            persistence: consent ? "localStorage+cookie" : "memory",
            disable_persistence: !consent,
            disable_session_recording: !consent,
            autocapture: consent,
            capture_performance: consent
        });

        window.posthog.opt_in_capturing();
        if (consent && typeof window.posthog.startSessionRecording === "function") {
            window.posthog.startSessionRecording();
        } else if (!consent && typeof window.posthog.stopSessionRecording === "function") {
            window.posthog.stopSessionRecording();
        }

        const currentPath = window.location.pathname;
        let language = getLang();
        let unifiedPath = currentPath;

        if (currentPath.includes("/cs/clanky/")) {
            language = "cs";
            unifiedPath = currentPath.replace("/cs/clanky/", "/articles/");
        } else if (currentPath.includes("/en/articles/")) {
            language = "en";
            unifiedPath = currentPath;
        }

        window.posthog.capture("$pageview", {
            $pathname: unifiedPath,
            $current_url: window.location.origin + unifiedPath,
            app_language: language,
            is_static_page: true
        });
    }

    // Detect language
    function getLang() {
        let lang = document.documentElement.lang || 'en';
        if (window.location.pathname.includes('/cs/')) {
            lang = 'cs';
        } else if (window.location.pathname.includes('/en/')) {
            lang = 'en';
        }
        return translations[lang] ? lang : 'en';
    }

    function init() {
        // Inject styles
        const styleSheet = document.createElement("style");
        styleSheet.innerText = css;
        document.head.appendChild(styleSheet);

        const currentConsent = localStorage.getItem("souhlas");

        if (currentConsent === null) {
            showBanner();
        } else {
            showSettingsButton();
        }
    }

    function applyConsentToPostHog(consent) {
        if (!window.posthog || isHonzaUser()) return;

        if (consent) {
            window.posthog.set_config({
                persistence: 'localStorage+cookie',
                disable_persistence: false,
                disable_session_recording: false,
                autocapture: true,
                capture_performance: true
            });
            if (typeof window.posthog.startSessionRecording === 'function') {
                window.posthog.startSessionRecording();
            }
        } else {
            if (typeof window.posthog.stopSessionRecording === 'function') {
                window.posthog.stopSessionRecording();
            }
            if (typeof window.posthog.reset === 'function') {
                window.posthog.reset();
            }
            clearPostHogPersistence();
            window.posthog.set_config({
                persistence: 'memory',
                disable_persistence: true,
                disable_session_recording: true,
                autocapture: false,
                capture_performance: false
            });
        }
    }

    function showBanner() {
        // Remove existing banner or settings button if present
        const oldBanner = document.getElementById("cookie-consent-banner");
        if (oldBanner) oldBanner.remove();
        const oldTrigger = document.getElementById("cookie-settings-btn");
        if (oldTrigger) oldTrigger.remove();

        const lang = getLang();
        const t = translations[lang];
        const privacyHref = t.privacy_href || (lang === "cs" ? "/privacy" : "/en/privacy");

        const banner = document.createElement("div");
        banner.id = "cookie-consent-banner";
        banner.className = "cookie-banner-wrapper";
        banner.innerHTML = `
            <h3 class="cookie-banner-title">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: orange;">
                    <path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5" />
                    <path d="M8.5 8.5v.01" />
                    <path d="M16 15.5v.01" />
                    <path d="M12 12v.01" />
                    <path d="M11 17v.01" />
                    <path d="M7 14v.01" />
                </svg>
                ${t.title}
            </h3>
            <p class="cookie-banner-text">${t.text}</p>
            <div>
                <div class="cookie-banner-links-row">
                    <button type="button" id="cookie-details-toggle" class="cookie-banner-details-toggle">${t.show_details}</button>
                    <span class="cookie-banner-link-separator" aria-hidden="true">·</span>
                    <a href="${privacyHref}" target="_blank" rel="noopener noreferrer" class="cookie-banner-privacy-link">${t.privacy_label || t.privacy_link || privacyHref}</a>
                </div>
                <div id="cookie-details-content" class="cookie-banner-details-content" style="display: none;">
                    <div>${t.details_html || ""}</div>
                </div>
            </div>
            <div class="cookie-banner-buttons">
                <button id="cookie-decline-btn" class="cookie-banner-btn-decline">${t.decline}</button>
                <button id="cookie-accept-btn" class="cookie-banner-btn-accept">${t.agree}</button>
            </div>
        `;

        document.body.appendChild(banner);

        // Details toggle listener
        const toggleBtn = document.getElementById("cookie-details-toggle");
        const detailsDiv = document.getElementById("cookie-details-content");
        toggleBtn.addEventListener("click", () => {
            const isHidden = detailsDiv.style.display === "none";
            detailsDiv.style.display = isHidden ? "block" : "none";
            toggleBtn.innerText = isHidden ? t.hide_details : t.show_details;
            if (!isHonzaUser() && window.posthog && typeof window.posthog.capture === 'function') {
                window.posthog.capture('cookie_bar_details_toggled', { show_details: isHidden });
            }
        });

        // Accept listener
        document.getElementById("cookie-accept-btn").addEventListener("click", () => {
            localStorage.setItem("souhlas", "true");
            applyConsentToPostHog(true);
            if (!isHonzaUser() && window.posthog && typeof window.posthog.capture === 'function') {
                window.posthog.capture('consent_accepted');
            }
            banner.remove();
            showSettingsButton();
        });

        // Decline listener
        document.getElementById("cookie-decline-btn").addEventListener("click", () => {
            localStorage.setItem("souhlas", "false");
            applyConsentToPostHog(false);
            if (!isHonzaUser() && window.posthog && typeof window.posthog.capture === 'function') {
                window.posthog.capture('consent_declined');
            }
            banner.remove();
            showSettingsButton();
        });
    }

    function showSettingsButton() {
        const oldTrigger = document.getElementById("cookie-settings-btn");
        if (oldTrigger) return; // Already exists

        const lang = getLang();
        const t = translations[lang];

        const btn = document.createElement("button");
        btn.id = "cookie-settings-btn";
        btn.className = "cookie-settings-trigger";
        btn.title = t.settings;
        btn.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color: #fff;">
                <path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/>
                <path d="M8.5 8.5v.01"/>
                <path d="M16 15.5v.01"/>
                <path d="M12 12v.01"/>
                <path d="M11 17v.01"/>
                <path d="M7 14v.01"/>
            </svg>
        `;

        document.body.appendChild(btn);

        btn.addEventListener("click", () => {
            if (!isHonzaUser() && window.posthog && typeof window.posthog.capture === 'function') {
                window.posthog.capture('cookie_bar_reopened');
            }
            showBanner();
            btn.remove();
        });
    }

    initPostHogForStaticPage();

    // Auto-run UI on DOM ready
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
