import { useDndContext, useDroppable } from "@dnd-kit/core";
import Cards from "../Cards";
import type { CardType } from "../../modules/GameContext";

export default function InPlayCards({ vylozeneKarty }: { vylozeneKarty: CardType[] }) {
    const { setNodeRef, isOver } = useDroppable({ id: "InPlayCards" });
    const { active } = useDndContext();
    const isDraggingAny = Boolean(active);
    const isEmpty = !vylozeneKarty || vylozeneKarty.length === 0;
    const showEmptyDragHint = isDraggingAny && isEmpty;

    return (
        <div
            data-testid="in-play-dropzone"
            style={{
                position: "relative",
                border: "none",
                minHeight: "150px",
                minWidth: "200px",
                padding: "8px 16px",
                boxSizing: "border-box",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
            }}
        >
            <Cards dataTestId="my-in-play-cards" isAnimated={false} isRotated={false} cards={vylozeneKarty} />
            <div
                ref={setNodeRef}
                style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    borderRadius: 10,
                    background: isOver
                        ? "rgba(250, 204, 21, 0.28)"
                        : showEmptyDragHint
                            ? "rgba(250, 204, 21, 0.12)"
                            : "transparent",
                    border: isOver
                        ? "3px dashed #facc15"
                        : showEmptyDragHint
                            ? "2px dashed rgba(234, 179, 8, 0.85)"
                            : "1px dashed rgba(0, 0, 0, 0.08)",
                    transition: "background-color 0.15s, border-color 0.15s",
                    pointerEvents: "none",
                    zIndex: 10,
                    height: "100%",
                }}
            />
        </div>
    );
}