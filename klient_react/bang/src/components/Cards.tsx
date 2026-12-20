import type { CardType } from "../modules/GameContext";
import Card, { type CardSizeType } from "./Card";
import DragableCard from "./game/DragableCard";


export default function Cards({
    isInline = true,
    isRotated = true,
    isDragable = true,
    cards,
    onClickCard,
    isAnimated = true,
    size = "NORMAL",
    dataTestId,
}: {
    isRotated?: boolean,
    isAnimated?: boolean,
    isDragable?: boolean,
    cards: Array<CardType>,
    size?: CardSizeType,
    isInline?: boolean,
    onClickCard?: { (e: React.MouseEvent<HTMLDivElement>): void },
    dataTestId?: string,
},

) {
    if (cards === undefined || cards.length === 0 || cards === null) {
        return;
    }
    return (
        <div
            data-testid={dataTestId}
            style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                flexShrink: 0,
                marginLeft: isInline ? "5em" : "0"
            }}
        >
            {isDragable ? (
                <>
                    {cards.map(card => (
                        <DragableCard
                            {...(onClickCard ? { onClick: onClickCard } : {})}
                            image={"/img/karty/" + card.image + ".png"}
                            key={card.id}
                            id={card.id}
                            animationOnStart={isAnimated}
                            biggerOnHover={false}
                            isInLine={isInline}
                            isRotated={isRotated}
                            size={size}
                        />
                    ))}
                </>
            ) : (
                <>
                    {cards.map(card => (
                        <Card
                            {...(onClickCard ? { onClick: onClickCard } : {})}
                            image={"/img/karty/" + card.image + ".png"}
                            key={card.id}
                            id={card.id}
                            animationOnStart={isAnimated}
                            biggerOnHover={false}
                            isInLine={isInline}
                            isRotated={isRotated}
                            size={size}
                        />
                    ))}
                </>
            )}

        </div>
    );
}