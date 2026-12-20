import { useDroppable } from "@dnd-kit/core";

export default function Fire() {
    const { setNodeRef, isOver } = useDroppable({ id: "fire" });

    return (
        <div
            ref={setNodeRef}
            data-testid="fire-dropzone"
            style={{
                maxWidth: "clamp(3.5em, 15vw, 10em)",
                maxHeight: "clamp(3.5em, 15vw, 10em)",
                borderRadius: "8px",
                backgroundColor: isOver ? "rgba(255, 255, 0, 0.2)" : "transparent",
                outline: isOver ? "2px solid yellow" : "none",
                transition: "background-color 0.15s, outline 0.15s",
            }}
        >
            <img draggable={false} style={{ width: "100%", mixBlendMode: "multiply" }} src="/img/ui/fire.gif" alt="fire animation" />
        </div>
    );
}