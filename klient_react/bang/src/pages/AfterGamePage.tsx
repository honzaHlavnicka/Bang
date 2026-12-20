import { useState } from "react";
import css from "../styles/waitingPage.module.css";
import DarkModeSwitch from "../components/DarkModeSwitch";
import globalCSS from "../styles/global.module.css";
import Card from "../components/Card";
import { useGame } from "../modules/GameContext";
import { useTranslation } from "react-i18next";
import i18n from "../../i18n";

import { usePostHog } from "@posthog/react";
import DonateModal from "../components/DonateModal";
import GameRating from "../components/GameRating";

export default function AfterGamePage(){
    const {gameState, startNewGameAndDeleteThisOne} = useGame();
    const {t} = useTranslation();
    const posthog = usePostHog();
    const [donateOpen, setDonateOpen] = useState(false);

    const language = i18n.language;

    return (
        <div style={{ overflowY: "auto", maxHeight: "100dvh", touchAction: "pan-y", WebkitOverflowScrolling: "touch" }}>
                <div className={css.container}>
                    <Card image="/img/karty/zezadu.png"  />

                    <div className={css.content}>
                        <h1>{t("Hra skončila")}</h1>
                        <h2>{t("Výsledková tabulka")}</h2>
                        <ol>
                            {gameState.winningPlaces?.map((place, index) => 
                                place ? (
                                    <li key={index}>
                                        {place
                                            .map((playerId) => gameState.players?.find(player => player.id === playerId)?.name)
                                            .filter(Boolean)
                                            .join(", ")}{" "}
                                        {t("na {{index}}. místě", { index: index + 1 })}
                                    </li>
                                ) : null
                            )}
                        </ol>
                        {!gameState.isAdmin && (
                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    gap: "10px",
                                    padding: "10px 14px",
                                    margin: "12px 0",
                                    borderRadius: "10px",
                                    backgroundColor: "rgba(234, 179, 8, 0.16)",
                                    border: "1px solid rgba(234, 179, 8, 0.55)",
                                    fontSize: "0.85rem",
                                    lineHeight: 1.4,
                                    textAlign: "left",
                                }}
                            >
                                <span
                                    aria-hidden="true"
                                    style={{
                                        width: "10px",
                                        height: "10px",
                                        borderRadius: "50%",
                                        backgroundColor: "#eab308",
                                        flexShrink: 0,
                                        boxShadow: "0 0 8px rgba(234, 179, 8, 0.85)",
                                    }}
                                />
                                <span>{t("after_game.waiting_for_rematch")}</span>
                            </div>
                        )}
                        {import.meta.env.VITE_POSTHOG_RATING_SURVEY_SHOW !== 'false' && (
                            <GameRating />
                        )}
                        <div style={{textAlign:"center", display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap"}} >
                            <a 
                                className={globalCSS.button} 
                                href="/"
                                onClick={() => posthog?.capture('back_to_home_clicked', { location: 'after_game_page' })}
                            >
                                {t("Zpět na úvodní stránku")}
                            </a>
                            {gameState.isAdmin && (
                                <button 
                                    className={globalCSS.button} 
                                    onClick={() => startNewGameAndDeleteThisOne()}
                                >
                                    {t("Smazat hru a začít jinou")}
                                </button>
                            )}
                            {import.meta.env.VITE_DONATE_ACTIVE !== 'false' && (
                                <button 
                                    className={globalCSS.button} 
                                    onClick={() => setDonateOpen(true)}
                                >
                                    ❤️ {t("Podpořit hru")}
                                </button>
                            )}
                        </div>
                    </div>
                    {import.meta.env.VITE_WORLDQUIZ_AD_ACTIVE !== 'false' && (
                    <div className={css.content}>
                        <h2><img src="https://world-quiz.com/newlogo.webp" alt="World quiz!" width={50} height={50} style={{ verticalAlign: "middle", marginRight: "8px" }} /> World quiz</h2>
                        <a 
                            href={"https://world-quiz.com/" + language + "/game/flags/europe" + "?utm_source=bang.honzaa.cz&utm_medium=referral&utm_campaign=bang&utm_campaign=po_dohrani_bangu_obrazek"} 
                            target="_blank"
                            onClick={() => posthog?.capture('external_link_clicked', { destination: 'world-quiz', location: 'after_game_page', type: 'image' })}
                        >
                            <img src="/img/world-quiz-obrazovka.png" alt="World quiz screenshot" style={{width:"100%",borderRadius:"8px"}} />
                        </a>
                        <p>{t("Pokud už ostatní nechtějí hrát a stále se nudíš, tak si protrénuj své zeměpisné znalosti na webu")} <a 
                            target="_blank" 
                            href={"https://world-quiz.com/" + language + "?utm_source=bang.honzaa.cz&utm_medium=referral&utm_campaign=bang&utm_campaign=po_dohrani_bangu"}
                            onClick={() => posthog?.capture('external_link_clicked', { destination: 'world-quiz', location: 'after_game_page', type: 'link' })}
                        >world-quiz.com</a>.</p>
                        {/*<p>{t("Největší online databáze vlajek:")} <a 
                            target="_blank" 
                            href={"https://jef.world-quiz.com/" + language + "?utm_source=bang.honzaa.cz&utm_medium=referral&utm_campaign=bang&utm_campaign=po_dohrani_bangu"}
                            onClick={() => posthog?.capture('external_link_clicked', { destination: 'just-enough-flags', location: 'after_game_page', type: 'link' })}
                        >jef.world-quiz.com</a>.</p>*/}
                    </div>
                    )}
                    <DarkModeSwitch style={{position:"fixed",top:10,left:10,zIndex:1005,fontSize:"2em"}}/>
                    <DonateModal isOpen={donateOpen} onClose={() => setDonateOpen(false)} />
                </div>

        </div>
    );
}