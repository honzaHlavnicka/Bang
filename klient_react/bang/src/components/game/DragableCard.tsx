import { useDraggable } from "@dnd-kit/core";
import Card, { type CardSizeType } from "../Card";

type CardProps = {
    image: string;
    name?: string;
    isRotated?: boolean;
    style?: React.CSSProperties;
    biggerOnHover?: boolean;
    animationOnStart?: boolean;
    isInLine?: boolean;
    id:number;
    onClick?: React.MouseEventHandler<HTMLDivElement>;
    size?:CardSizeType
};
export default function DragableCard({
    image,
    name = (image.match(/([^/\\]+)\.[^/\\]+$/)?.[1]) ?? image, //vrátí pouze jméno souboru. Pokud se soubor jmenuje nejak necekane, tak se vrátí celá cesta.
    isRotated = false,
    style,
    animationOnStart = false,
    biggerOnHover = false,
    isInLine = false,
    id,
    onClick,
}: CardProps) {
    const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
        id,
        data: { isRotated, isInLine },
    });

    return (
        <div
            ref={setNodeRef}
            data-draggable-card-id={id}
            {...attributes}
            {...listeners}
            style={{
                flexShrink: 0,
                opacity: isDragging ? 0.25 : 1,
                touchAction: "pan-x",
                userSelect: "none",
                WebkitUserSelect: "none",
                WebkitTouchCallout: "none",
            }}
        >
            <Card
                id={id}
                image={image}
                name={name}
                isRotated={isRotated}
                style={style}
                animationOnStart={animationOnStart}
                biggerOnHover={biggerOnHover}
                isInLine={isInLine}
                onClick={onClick}
            />
        </div>
    );
}