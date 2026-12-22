import { useEffect, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { useGame, type CardType } from "../../modules/GameContext";
import Card from "../Card";
import Cards from "../Cards";
import InPlayCards from "./InPlayCards";
import NameTag from "./NameTag";
import { useTranslation } from 'react-i18next';
import { useDialog } from "../../modules/DialogContext";
import { useIsMobile } from "../../modules/useWindowDimentions";
import scrollableCss from "../../styles/scrolable.module.css";

export default function MyThings() {
    const {t} = useTranslation();
    const {gameState,playCard, fireCard,putCardInPlay,putCardInPlayOnPlayer} = useGame();
    const role = gameState.role;
    const jmeno = gameState.name;
    const karty = gameState.handCards || [];
    const postava = gameState.character || "TESTOVACI";
    const vylozeneKarty = gameState.inPlayCards || [];
    const zdravy = gameState.health || 0;
    const isDead = zdravy !== undefined && zdravy <= 0;
    const { openDialog } = useDialog();
    const [isRoleVisible, setIsRoleVisible] = useState(true);

    function CardClick(e: React.MouseEvent<HTMLDivElement>){
        const cardId = parseInt((e.currentTarget as HTMLDivElement).getAttribute("data-id") || "-1");
        const card: CardType | undefined = karty.find(c => c.id === cardId) || vylozeneKarty.find(c => c.id === cardId);

        if (!card) return;

        const actions = [];


        if(card.isPlayable){
            actions.push({name:t("my_things.action_play"), id:0});
        }

        actions.push({name:t("my_things.action_discard"), id:1});

        if(card.isPutInPlayable){
            actions.push({name:t("my_things.action_play_in_front"), id:2});
            actions.push({name:t("my_things.action_play_on_player"), id:3});
        }

        if(cardId !== -1){
            openDialog({type:"CONFIRM_ACTION",
                notClosable:false,
                dialogHeader:t("my_things.card_action_header"),
                data:{
                    actions:actions,
                    hint:t("my_things.drag_drop_hint")
                },
                callback:(actionId:number)=>{
                    switch (actionId) {
                        case 0:
                            playCard(cardId);
                            break;
                        case 1:
                            fireCard(cardId);
                            break;
                        case 2:
                            putCardInPlay(cardId);
                            break;
                        case 3:
                            openDialog({type:"SELECT_PLAYER",
                                notClosable:false,
                                dialogHeader:t("my_things.play_on_player_header"),
                                data:{
                                    max:1,
                                    min:0,
                                    players:gameState.players?.filter(p => p.id !== gameState.playerId).map(p => ({ id: p.id, name: p.name })) ?? []
                                },
                                callback:(playerId:number[])=>{
                                    if(playerId.length > 0){
                                        putCardInPlayOnPlayer(cardId,playerId[0]);
                                    }
                                }
                            });
                            break;
                    }
                }
            });
        }
    }
    const hasVerticalSpace = useMediaQuery("(min-height: 1000px)");
    const isMobile = useIsMobile();
    const canPutInPlay = gameState.allowedUIElements.includes("VYLOZENE_KARTY");

    if (isMobile) {
        const rowScrollStyle: React.CSSProperties = {
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-start",
            width: "100%",
            maxWidth: "100%",
            minWidth: 0,
            overflowX: "auto",
            overflowY: "hidden",
            WebkitOverflowScrolling: "touch",
            touchAction: "pan-x",
            boxSizing: "border-box",
            padding: "2px 6px",
        };

        const isMyTurn = gameState.playerId != null && gameState.playerId === gameState.turnPlayerId;

        return (
            <div
                data-testid="my-things"
                data-is-my-turn={String(isMyTurn)}
                data-health={zdravy}
                data-character={postava}
                style={{ width: "100%", maxWidth: "100%", minWidth: 0, display: "flex", flexDirection: "column", flex: "0 0 auto", zIndex: 3 }}
            >
                <style>{`
                    @keyframes myTurnPulse {
                        0% { transform: scale(1); box-shadow: 0 0 5px rgba(234, 179, 8, 0.5); }
                        50% { transform: scale(1.03); box-shadow: 0 0 15px rgba(234, 179, 8, 0.9); }
                        100% { transform: scale(1); box-shadow: 0 0 5px rgba(234, 179, 8, 0.5); }
                    }
                    .my-turn-active {
                        animation: myTurnPulse 2s infinite ease-in-out;
                        border: 2px solid #eab308 !important;
                        background-color: #fef08a !important;
                    }
                `}</style>
                <MobileInPlayRow canPutInPlay={canPutInPlay} rowScrollStyle={rowScrollStyle}>
                    <NameTag jmeno={jmeno || t("nepojmenovaný hráč")} isDead={isDead} showDeadIndicator={gameState.allowedUIElements.includes("ZIVOTY")} style={{flex: "0 0 auto", ...(isMyTurn ? {} : { backgroundColor: "white" })}} className={isMyTurn ? "my-turn-active" : ""} />
                    {gameState.allowedUIElements.includes("ROLE") ?    <Card onClick={() => setIsRoleVisible(!isRoleVisible)} image={isRoleVisible ? `/img/karty/role/${role}.png` : "/img/karty/role/zezadu.png"} />: null}
                    {gameState.allowedUIElements.includes("POSTAVA") ? <Card image={`/img/karty/postavy/${postava}.png`} />: null}
                    {gameState.allowedUIElements.includes("ZIVOTY") ?  <Card image={`/img/velkeZivoty/${zdravy}zivoty.png`} />: null}
                    <div style={{ width: "30px", flex: "0 0 auto" }} />
                    <Cards dataTestId="my-in-play-cards" isDragable={true} onClickCard={CardClick} cards={vylozeneKarty} isInline={false} />
                </MobileInPlayRow>

                <div className={scrollableCss.scrollable} style={rowScrollStyle}>
                    <Cards dataTestId="my-hand-cards" isDragable={true} onClickCard={CardClick} cards={karty} isInline={false} />
                </div>
            </div>
        )
    }

    const isMyTurn = gameState.playerId != null && gameState.playerId === gameState.turnPlayerId;

    return (
        <div
            data-testid="my-things"
            data-is-my-turn={String(isMyTurn)}
            data-health={zdravy}
            data-character={postava}
            style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", display: "flex", flexDirection: "row", justifyContent: "center", alignItems: "flex-end", flex: "0 0 auto" }}
        >
            <style>{`
                @keyframes myTurnPulse {
                    0% { transform: scale(1); box-shadow: 0 0 5px rgba(234, 179, 8, 0.5); }
                    50% { transform: scale(1.03); box-shadow: 0 0 15px rgba(234, 179, 8, 0.9); }
                    100% { transform: scale(1); box-shadow: 0 0 5px rgba(234, 179, 8, 0.5); }
                }
                .my-turn-active {
                    animation: myTurnPulse 2s infinite ease-in-out;
                    border: 2px solid #eab308 !important;
                    background-color: #fef08a !important;
                }
            `}</style>
            <DesktopProfileDropZone canPutInPlay={canPutInPlay}>
                <NameTag jmeno={jmeno || t("nepojmenovaný hráč")} isDead={isDead} showDeadIndicator={gameState.allowedUIElements.includes("ZIVOTY")} style={{...(isMyTurn ? {} : { backgroundColor: "white" })}} className={isMyTurn ? "my-turn-active" : ""} />
                <div style={{display:"flex",justifyContent:"center"}}>
                    {gameState.allowedUIElements.includes("ROLE") ?    <Card onClick={() => setIsRoleVisible(!isRoleVisible)} image={isRoleVisible ? `/img/karty/role/${role}.png` : "/img/karty/role/zezadu.png"} />: null}
                    {gameState.allowedUIElements.includes("POSTAVA") ? <Card image={`/img/karty/postavy/${postava}.png`} />: null}
                    {gameState.allowedUIElements.includes("ZIVOTY") ?  <Card image={`/img/velkeZivoty/${zdravy}zivoty.png`} />: null}
                </div>
            </DesktopProfileDropZone>
            <div style={{flex: 1, minWidth: 0, display: "flex", justifyContent: "center",flexDirection:(hasVerticalSpace ? "column" : "row"), zIndex:3, alignItems: "center" }}>
                {(gameState.allowedUIElements.includes("VYLOZENE_KARTY")) ?
                    <InPlayCards vylozeneKarty={vylozeneKarty} />
                : null}
                <Cards dataTestId="my-hand-cards" cards={karty}/>
            </div>
        </div>
    );
}

function DesktopProfileDropZone({
    canPutInPlay,
    children,
}: {
    canPutInPlay: boolean;
    children: React.ReactNode;
}) {
    const { setNodeRef, isOver } = useDroppable({
        id: "InPlayCardsProfile",
        disabled: !canPutInPlay,
    });

    return (
        <div
            ref={setNodeRef}
            style={{
                marginRight: "32px",
                width: "fit-content",
                borderRadius: "10px",
                backgroundColor: isOver ? "rgba(250, 204, 21, 0.28)" : "transparent",
                outline: isOver ? "2px dashed #facc15" : "none",
                transition: "background-color 0.15s, outline 0.15s",
            }}
        >
            {children}
        </div>
    );
}

function MobileInPlayRow({
    canPutInPlay,
    rowScrollStyle,
    children,
}: {
    canPutInPlay: boolean;
    rowScrollStyle: React.CSSProperties;
    children: React.ReactNode;
}) {
    const { setNodeRef, isOver } = useDroppable({
        id: "InPlayCards",
        disabled: !canPutInPlay,
    });

    return (
        <div
            ref={setNodeRef}
            className={scrollableCss.scrollable}
            style={{
                ...rowScrollStyle,
                borderRadius: "8px",
                backgroundColor: isOver ? "rgba(255, 255, 0, 0.22)" : "transparent",
                outline: isOver ? "2px dashed #eab308" : "none",
                transition: "background-color 0.15s, outline 0.15s",
            }}
        >
            {children}
        </div>
    );
}

function useMediaQuery(query: string): boolean {
    const [matches, setMatches] = useState(false);

    useEffect(() => {
        const media = window.matchMedia(query);
        setMatches(media.matches);
        const listener = (event: MediaQueryListEvent) => {
            setMatches(event.matches);
        };
        media.addEventListener("change", listener);
        return () => media.removeEventListener("change", listener);
    }, [query]);

    return matches;
}