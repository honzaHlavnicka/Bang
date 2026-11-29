import { useTranslation } from "react-i18next";
import { useGame } from "../modules/GameContext";
import { useEffect } from "react";
import { usePostHog } from "@posthog/react";
import  trashIcon  from "../assets/trashIcon.svg"
import profileIcon from "../assets/profileIcon.svg"
import globalCSS from "../styles/global.module.css";


export default function PlayersWaitingGame() {
    const {gameState ,startGame, kickPlayer, addBot} = useGame();
    const isAdmin = gameState.isAdmin ?? false;
    const {t} = useTranslation();
    const posthog = usePostHog();
    
    // Obsluha Enter klávesy pro spuštění hry
    useEffect(() => {
        if (!isAdmin || !gameState.players || gameState.players.length < 2) {
            return;
        }

        const handleKeyDown = (e: KeyboardEvent) => {
            // Ignoruj klávesy pokud je fokus na inputu, textareaě nebo selectu
            if (document.activeElement?.tagName === "INPUT" || 
                document.activeElement?.tagName === "TEXTAREA" ||
                document.activeElement?.tagName === "SELECT") {
                return;
            }

            if (e.key === "Enter") {
                e.preventDefault();
                startGame();
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isAdmin, gameState.players, startGame]);
    
    return (
        <div >
            <h3 style={{marginBottom:"0px"}}>{t("Připojení hráči:")}</h3>
            <ul style={{marginTop:"3px"}}>
            {gameState.players?.map(player => {return(
                <li key={player.id} style={{ display: "flex", alignItems: "center", gap: "8px", opacity: player.isOnline === false ? 0.6 : 1 }}>
                    <span 
                        style={{
                            width: "8px",
                            height: "8px",
                            borderRadius: "50%",
                            backgroundColor: player.isOnline === false ? "#ef4444" : "#22c55e",
                            display: "inline-block",
                            boxShadow: player.isOnline === false ? "none" : "0 0 8px #22c55e"
                        }}
                        title={player.isOnline === false ? t("Odpojen") : t("Připojen")}
                    />
                    {player.name}
                    {player.isOnline === false && <span style={{ fontSize: "0.8em", color: "#ef4444", marginLeft: "4px" }}>({t("Odpojen")})</span>}
                    {player.isBot && (
                        <span
                            style={{
                                fontSize: "0.75em",
                                backgroundColor: "#764300",
                                color: "white",
                                padding: "2px 6px",
                                borderRadius: "6px",
                                marginLeft: "4px",
                                fontWeight: 600
                            }}
                        >
                         {t("Bot")}
                        </span>
                    )}
                    {player.id == gameState.playerId &&
                    <>
                        <img src={profileIcon} alt={t("Vy")} title={t("Vy")} />
                    </>
                    }
                    {isAdmin && player.id !== gameState.playerId && (
                        <button
                            onClick={() => {
                                if (window.confirm(t("Opravdu chcete vyhodit hráče {{name}}?", { name: player.name }))) {
                                    kickPlayer(player.id);
                                }
                            }}
                            style={{
                                background: "none",
                                border: "none",
                                color: "#ef4444",
                                cursor: "pointer",
                                fontSize: "1.2em",
                                padding: "0 4px",
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                marginLeft: "4px",
                                transition: "transform 0.2s"
                            }}
                            title={t("Vyhodit hráče")}
                        >
                            <img src={trashIcon} alt={t("Vyhodit hráče")} />
                        </button>
                    )}
                </li>
            )}) }
            </ul>
            {isAdmin && gameState.supportsBots ? (() => {
                const botCount = gameState.players?.filter(p => p.isBot).length ?? 0;
                const maxBots = gameState.maxBots ?? 5;
                const canAddBot = botCount < maxBots;

                return (
                    <div style={{ marginBottom: "12px", marginTop: "12px" }}>
                        <button
                            className={globalCSS.button}
                            onClick={() => {
                                if (canAddBot) {
                                    addBot();
                                }
                            }}
                            disabled={!canAddBot}
                            aria-label={t("Přidat bota")}
                        >
                            {canAddBot 
                                ? t("Přidat bota") + ` (${botCount}/${maxBots})` 
                                : t("Limit botů dosažen") + ` (${maxBots}/${maxBots})`}
                        </button>
                    </div>
                );
            })() : null}
            {gameState.players && gameState.players.length >= 2 && isAdmin ?
            <button
                style={{
                    width: "100%",
                    backgroundColor: "white",
                    color: "black",
                    cursor: "pointer",
                    borderRadius: "50px",
                    fontSize: "1.3em",
                    border: 0
                }}
                onClick={() => { posthog?.capture('game_started', { player_count: gameState.players?.length }); startGame(); }}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        posthog?.capture('game_started', { player_count: gameState.players?.length });
                        startGame();
                    }
                }}
                tabIndex={0}
                aria-label={t("Spustit hru")}
            >
                {t("Spustit hru")}
            </button>: null}
        </div>
    );
}