import { useEffect, useMemo, useState } from "react";
import MyThings from "../components/game/MyThings";
import Players from "../components/game/Players";
import CentralPanel from "../components/game/CentralPanel";
import GlobalNotifications from "../components/GlobalNotifications";
import Card from "../components/Card";
import {
    DndContext,
    DragOverlay,
    KeyboardSensor,
    MouseSensor,
    pointerWithin,
    rectIntersection,
    useSensor,
    useSensors,
    type CollisionDetection,
    type DragEndEvent,
    type DragOverEvent,
    type DragStartEvent,
    type UniqueIdentifier,
} from "@dnd-kit/core";
import { useGame } from "../modules/GameContext";
import { DirectionalTouchSensor } from "../modules/DirectionalTouchSensor";
import { useIsMobile } from "../modules/useWindowDimentions";
import { canDropCardOnTarget } from "../modules/cardDropRules";

const pointerFirstCollision: CollisionDetection = (args) => {
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) {
        return pointerCollisions;
    }
    return rectIntersection(args);
};

export default function GamePage() {
    const { gameState, playCard, fireCard, putCardInPlay, putCardInPlayOnPlayer } = useGame();
    const isMobile = useIsMobile();
    const [activeDragMeta, setActiveDragMeta] = useState<{
        id: number;
        width: number | null;
        offsetX: number;
        offsetY: number;
        isRotated: boolean;
        isInLine: boolean;
        isTouch: boolean;
    } | null>(null);
    const [overId, setOverId] = useState<UniqueIdentifier | null>(null);

    const sensors = useSensors(
        useSensor(MouseSensor, {
            activationConstraint: {
                distance: 6,
            },
        }),
        useSensor(DirectionalTouchSensor, {
            deadzone: 8,
            minDragAngleDeg: 40,
        }),
        useSensor(KeyboardSensor)
    );

    const activeCard = useMemo(() => {
        if (!activeDragMeta) return null;
        return (
            gameState.handCards?.find((c) => c.id === activeDragMeta.id) ??
            gameState.inPlayCards?.find((c) => c.id === activeDragMeta.id) ??
            null
        );
    }, [activeDragMeta, gameState.handCards, gameState.inPlayCards]);

    const isInvalidOver = Boolean(
        activeCard && overId != null && !canDropCardOnTarget(activeCard, overId)
    );
    const showMobileInvalidCross = isInvalidOver && (isMobile || Boolean(activeDragMeta?.isTouch));
    const showDesktopNotAllowedCursor = isInvalidOver && !activeDragMeta?.isTouch;

    useEffect(() => {
        if (showDesktopNotAllowedCursor) {
            document.body.classList.add("drag-drop-not-allowed");
        } else {
            document.body.classList.remove("drag-drop-not-allowed");
        }
        return () => {
            document.body.classList.remove("drag-drop-not-allowed");
        };
    }, [showDesktopNotAllowedCursor]);

    function onDragStart(event: DragStartEvent) {
        setOverId(null);
        const cardId = Number(event.active.id);
        if (Number.isNaN(cardId)) {
            setActiveDragMeta(null);
            return;
        }
        const data = event.active.data.current as { isRotated?: boolean; isInLine?: boolean } | undefined;
        const wrapperEl = document.querySelector(`[data-draggable-card-id="${cardId}"]`) as HTMLElement | null;
        const imgEl = wrapperEl?.querySelector("img") as HTMLImageElement | null;
        const width = imgEl && imgEl.offsetWidth > 0 ? imgEl.offsetWidth : null;
        let offsetX = 0;
        let offsetY = 0;
        if (wrapperEl && imgEl) {
            const wrapperRect = wrapperEl.getBoundingClientRect();
            const imgRect = imgEl.getBoundingClientRect();
            offsetX = imgRect.left - wrapperRect.left;
            offsetY = imgRect.top - wrapperRect.top;
        }
        const isTouch = Boolean(event.activatorEvent?.type?.startsWith("touch"));
        setActiveDragMeta({
            id: cardId,
            width,
            offsetX,
            offsetY,
            isRotated: Boolean(data?.isRotated),
            isInLine: Boolean(data?.isInLine),
            isTouch,
        });
    }

    function onDragOver(event: DragOverEvent) {
        setOverId(event.over?.id ?? null);
    }

    function onDragCancel() {
        setActiveDragMeta(null);
        setOverId(null);
    }

    function onDragEnd(event: DragEndEvent) {
        setActiveDragMeta(null);
        setOverId(null);
        if (event.over?.id === "discardPile") {
            const cardId = parseInt(event.active.id as string);
            playCard(cardId);
        } else if (event.over?.id === "fire") {
            const cardId = parseInt(event.active.id as string);
            fireCard(cardId);
        } else if (event.over?.id === "InPlayCards" || event.over?.id === "InPlayCardsProfile") {
            const cardId = parseInt(event.active.id as string);
            putCardInPlay(cardId);
        } else if (event.over?.id?.toString().startsWith("player-")) {
            // Drop na hráče
            const cardId = parseInt(event.active.id as string);
            const playerId = parseInt((event.over.id as string).replace("player-", ""));
            putCardInPlayOnPlayer(cardId, playerId);
        }
    }

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={pointerFirstCollision}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDragEnd={onDragEnd}
            onDragCancel={onDragCancel}
        >
            <div style={{ display: "flex", flexDirection: "column", height: "100dvh", flex: 1, minWidth: 0, width: "100%" }}>
                <GlobalNotifications />
                <Players />
                <CentralPanel />
                <MyThings />
            </div>
            <DragOverlay dropAnimation={null} zIndex={9999}>
                {activeCard && activeDragMeta ? (
                    <div
                        style={{
                            position: "relative",
                            pointerEvents: "none",
                            transform: `translate3d(${activeDragMeta.offsetX}px, ${activeDragMeta.offsetY}px, 0)`,
                            filter: showMobileInvalidCross
                                ? "drop-shadow(0 0 12px rgba(220, 38, 38, 0.75))"
                                : "drop-shadow(0 10px 16px rgba(0, 0, 0, 0.4))",
                        }}
                    >
                        <Card
                            id={activeCard.id}
                            image={"/img/karty/" + activeCard.image + ".png"}
                            name={activeCard.name}
                            animationOnStart={false}
                            isRotated={false}
                            isInLine={false}
                            style={{
                                margin: 0,
                                width: activeDragMeta.width ? `${activeDragMeta.width}px` : undefined,
                                rotate: activeDragMeta.isRotated && activeDragMeta.isInLine ? "4deg" : "0deg",
                            }}
                        />
                        {showMobileInvalidCross ? (
                            <div
                                data-testid="invalid-drop-cross"
                                aria-hidden="true"
                                style={{
                                    position: "absolute",
                                    top: "-12px",
                                    left: "50%",
                                    transform: "translateX(-50%)",
                                    width: "34px",
                                    height: "34px",
                                    borderRadius: "50%",
                                    backgroundColor: "rgba(220, 38, 38, 0.95)",
                                    color: "#ffffff",
                                    border: "2px solid #ffffff",
                                    boxShadow: "0 3px 10px rgba(0, 0, 0, 0.45)",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontSize: "20px",
                                    fontWeight: 800,
                                    lineHeight: 1,
                                    zIndex: 2,
                                }}
                            >
                                ✕
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </DragOverlay>
        </DndContext>
    );
}
