import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import CharacterPicker from "../components/CharacterPicker";
import PlayersWaitingGame from "../components/PlayersWaitingGame";
import GameConfigSettings from "../components/GameConfigSettings";
import { useGame } from "../modules/GameContext";
import WaitingRoom from "./WaitingRoom";
import css from "../styles/waitingPage.module.css";
import { useTranslation } from "react-i18next";
import QRConnectButton from "../components/QRConnectButton";
import { DiscordInlineNotice } from "../components/DiscordLink";

export default function BeforeGameWaiting() {
    const { gameState, addBot, startGame } = useGame();
    const { t } = useTranslation();
    const [copied, setCopied] = useState(false);
    const autoBotsTriggeredRef = useRef(false);

    // 1-klik "Vyzkoušet proti botům": automaticky přidá boty a spustí hru
    useEffect(() => {
        if (autoBotsTriggeredRef.current) return;
        if (sessionStorage.getItem("autoStartWithBots") !== "true") return;
        if (!gameState.isAdmin || !gameState.gameCode) return;

        if (gameState.supportsBots === false) {
            sessionStorage.removeItem("autoStartWithBots");
            return;
        }

        if (gameState.supportsBots) {
            autoBotsTriggeredRef.current = true;
            sessionStorage.removeItem("autoStartWithBots");

            const currentPlayers = gameState.players?.length ?? 1;
            const targetBots = Math.min(3, Math.max(1, gameState.maxBots ?? 3));
            const botsToAdd = Math.max(0, targetBots - Math.max(0, currentPlayers - 1));

            for (let i = 0; i < botsToAdd; i++) {
                setTimeout(() => {
                    addBot();
                }, i * 120);
            }
            setTimeout(() => {
                startGame();
            }, botsToAdd * 120 + 250);
        }
    }, [gameState.isAdmin, gameState.gameCode, gameState.supportsBots, gameState.maxBots, gameState.players?.length, addBot, startGame]);

    const handleCopyInviteLink = async () => {
        if (!gameState.gameCode) return;
        const shareUrl = `${window.location.origin}/?code=${gameState.gameCode}`;
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                await navigator.clipboard.writeText(shareUrl);
            } else {
                const textarea = document.createElement("textarea");
                textarea.value = shareUrl;
                textarea.style.position = "fixed";
                textarea.style.opacity = "0";
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand("copy");
                document.body.removeChild(textarea);
            }
            setCopied(true);
            toast.success(t("Odkaz zkopírován!"));
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error(t("Nepodařilo se zkopírovat odkaz."));
        }
    };

    return (
        <WaitingRoom>
            <h1>{t("Čekání na další hráče")}</h1>
            <div>
                {t("Nasdílej jim kód:")}{" "}
                <span className={css.gameCodeRow}>
                    <a className={css.gameCode} href={"/?code=" + gameState.gameCode} target="_blank" rel="noopener noreferrer">
                        {gameState.gameCode}
                    </a>
                    <button
                        type="button"
                        className={css.gameCodeCopyBtn}
                        onClick={handleCopyInviteLink}
                        aria-label={t("Zkopírovat odkaz na hru")}
                        title={t("Zkopírovat odkaz na hru")}
                    >
                        {copied ? (
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <polyline points="20 6 9 17 4 12" />
                            </svg>
                        ) : (
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                            </svg>
                        )}
                    </button>
                </span>
            </div>
            {gameState.allowedUIElements.includes("POSTAVA") ?
                <CharacterPicker /> : null}
            <QRConnectButton code={gameState.gameCode} />
            <GameConfigSettings />
            <PlayersWaitingGame />
            <DiscordInlineNotice
                location="waiting_room"
                prefixText={t("discord.waiting_prefix")}
                linkText={t("discord.waiting_link")}
            />
        </WaitingRoom>
    );
}