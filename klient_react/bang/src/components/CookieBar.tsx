import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePostHog } from '@posthog/react';
import config from '../config';
import styles from '../styles/cookieBar.module.css';

interface CookieBarProps {
    open: boolean;
    onClose: () => void;
    onOpen: () => void;
}

function clearPostHogPersistence() {
    try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key && key.startsWith('ph_')) {
                localStorage.removeItem(key);
            }
        }
    } catch {
        // Ignorovat chyby přístupu k localStorage
    }
    try {
        const cookies = document.cookie ? document.cookie.split(';') : [];
        for (const raw of cookies) {
            const name = raw.split('=')[0]?.trim();
            if (name && name.startsWith('ph_')) {
                document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
                document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${window.location.hostname}`;
            }
        }
    } catch {
        // Ignorovat chyby přístupu ke cookies
    }
}

export default function CookieBar({ open, onClose, onOpen }: CookieBarProps) {
    const { t, i18n } = useTranslation();
    const posthog = usePostHog();
    const [showDetails, setShowDetails] = useState(false);
    const privacyHref = i18n.language?.startsWith("cs") ? "/privacy" : "/en/privacy";

    useEffect(() => {
        if (open) {
            document.body.dataset.cookieBannerOpen = "true";
        } else {
            delete document.body.dataset.cookieBannerOpen;
        }
        return () => {
            delete document.body.dataset.cookieBannerOpen;
        };
    }, [open]);

    return (
        <>
            {/* Gorgeous floating cookie consent banner */}
            {open && (
                <div className={styles.cookieBanner}>
                    <h3 className={styles.title}>
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'orange' }}>
                            <path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5" />
                            <path d="M8.5 8.5v.01" />
                            <path d="M16 15.5v.01" />
                            <path d="M12 12v.01" />
                            <path d="M11 17v.01" />
                            <path d="M7 14v.01" />
                        </svg>
                        {t("cookie_bar.title")}
                    </h3>
                    
                    <p className={styles.text}>
                        {t("cookie_bar.text")}
                    </p>

                    <div>
                        <div className={styles.linksRow}>
                            <button 
                                type="button" 
                                className={styles.detailsToggle} 
                                onClick={() => {
                                    const nextShow = !showDetails;
                                    setShowDetails(nextShow);
                                    posthog?.capture('cookie_bar_details_toggled', { show_details: nextShow });
                                }}
                            >
                                {showDetails ? t("cookie_bar.hide_details") : t("cookie_bar.show_details")}
                            </button>
                            <span className={styles.linkSeparator} aria-hidden="true">·</span>
                            <a
                                href={privacyHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={styles.privacyLink}
                            >
                                {t("Podmínky a soukromí")}
                            </a>
                        </div>
                        
                        {showDetails && (
                            <div className={styles.detailsContent}>
                                <div dangerouslySetInnerHTML={{ __html: t("cookie_bar.details_html") }} />
                            </div>
                        )}
                    </div>
 
                    <div className={styles.buttonContainer}>
                        <button 
                            onClick={() => { 
                                onClose(); 
                                localStorage.setItem("souhlas", "false"); 
                                posthog?.stopSessionRecording();
                                posthog?.reset();
                                clearPostHogPersistence();
                                posthog?.set_config({ 
                                    persistence: 'memory', 
                                    disable_persistence: true,
                                    disable_session_recording: true,
                                    autocapture: false,
                                    capture_performance: false
                                });
                                posthog?.capture('consent_declined'); 
                            }} 
                            className={styles.btnDecline}
                        >
                            {t("Nesouhlasím")}
                        </button>
                        
                        <button 
                            onClick={() => { 
                                localStorage.setItem("souhlas", "true"); 
                                posthog?.set_config({ 
                                    persistence: 'localStorage+cookie', 
                                    disable_persistence: false,
                                    disable_session_recording: false,
                                    autocapture: true,
                                    capture_performance: true
                                });
                                posthog?.startSessionRecording();
                                posthog?.capture('consent_accepted'); 
                                onClose();
                            }} 
                            className={styles.btnAccept}
                        >
                            {t("Souhlasím")}
                        </button>
                    </div>
                </div>
            )}

            {/* Small floating privacy settings icon button */}
            {config.showCookies && !open && (
                <button 
                    onClick={() => {
                        posthog?.capture('cookie_bar_reopened');
                        onOpen();
                    }}
                    title={t("Nastavení soukromí")}
                    style={{
                        position: "fixed",
                        bottom: "15px",
                        left: "15px",
                        zIndex: 1000,
                        width: "40px",
                        height: "40px",
                        borderRadius: "50%",
                        background: "rgba(0, 0, 0, 0.5)",
                        border: "1px solid rgba(255, 255, 255, 0.2)",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "0",
                        transition: "transform 0.2s, background 0.2s",
                        boxShadow: "0 2px 10px rgba(0,0,0,0.3)"
                    }}
                    onMouseEnter={(e) => {
                        e.currentTarget.style.background = "rgba(0, 0, 0, 0.7)";
                        e.currentTarget.style.transform = "scale(1.1)";
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.background = "rgba(0, 0, 0, 0.5)";
                        e.currentTarget.style.transform = "scale(1)";
                    }}
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color: "#fff"}}>
                        <path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/>
                        <path d="M8.5 8.5v.01"/>
                        <path d="M16 15.5v.01"/>
                        <path d="M12 12v.01"/>
                        <path d="M11 17v.01"/>
                        <path d="M7 14v.01"/>
                    </svg>
                </button>
            )}
        </>
    );
}
