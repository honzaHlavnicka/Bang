import { useEffect, useRef } from 'react';
import css from '../styles/card.module.css';
import { useZoom } from "../modules/ZoomContext";
import { vibratePickup } from "../modules/haptics";

export type CardSizeType = "NORMAL"|"SMALL"|"BIG"

const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_TOLERANCE_PX = 8;

type CardProps = {
    image: string;
    name?: string;
    isRotated?: boolean;
    style?: React.CSSProperties;
    biggerOnHover?: boolean;
    animationOnStart?: boolean;
    isInLine?: boolean;
    id?:number;
    onClick?: React.MouseEventHandler<HTMLDivElement>;
    size?:CardSizeType
};

export default function Card({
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
    const key = typeof id === 'number' ? id : -1;

    const { isZoomMode, zoomedCard, setZoomedCard } = useZoom();
    const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
    const longPressTriggeredRef = useRef(false);

    const clearLongPressTimer = () => {
        if (longPressTimerRef.current !== null) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
    };

    useEffect(() => {
        return clearLongPressTimer;
    }, []);

    function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
        if (e.touches.length !== 1) {
            clearLongPressTimer();
            return;
        }
        const touch = e.touches[0];
        touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
        longPressTriggeredRef.current = false;
        clearLongPressTimer();
        longPressTimerRef.current = setTimeout(() => {
            longPressTimerRef.current = null;
            longPressTriggeredRef.current = true;
            vibratePickup(15);
            setZoomedCard(image);
        }, LONG_PRESS_MS);
    }

    function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
        if (!longPressTimerRef.current || !touchStartPosRef.current || e.touches.length !== 1) {
            return;
        }
        const touch = e.touches[0];
        const dist = Math.hypot(
            touch.clientX - touchStartPosRef.current.x,
            touch.clientY - touchStartPosRef.current.y
        );
        if (dist >= LONG_PRESS_MOVE_TOLERANCE_PX) {
            clearLongPressTimer();
        }
    }

    function handleTouchEndOrCancel() {
        clearLongPressTimer();
        touchStartPosRef.current = null;
    }

    function handleContextMenu(e: React.MouseEvent<HTMLDivElement>) {
        e.preventDefault();
    }

    function handleClick(e: React.MouseEvent<HTMLDivElement>) {
        if (longPressTriggeredRef.current) {
            longPressTriggeredRef.current = false;
            return;
        }
        if (isZoomMode) {
            if(zoomedCard == image){
                setZoomedCard(null);
            }else{
                setZoomedCard(image);
            }
        }else if (onClick) {
            onClick(e);
        }
    }

    return (
        <div
            data-id={key}
            onClick={handleClick}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEndOrCancel}
            onTouchCancel={handleTouchEndOrCancel}
            onContextMenu={handleContextMenu}
            className={` ${animationOnStart ? css.animacePrijeti : ""} ${isInLine ? css.jeDole : ""}`}
            style={{
                cursor: isZoomMode ? "zoom-in" : "auto",
                WebkitTouchCallout: "none",
                WebkitUserSelect: "none",
                userSelect: "none",
            }}
        >
            <img draggable={false} className={`${css.karta} ${(biggerOnHover ? css.zvetsitelna : null)} ${(isRotated ? css.pootocena : null)} `} style={style} src={image} alt={name ?? undefined} title={name ?? undefined} />
        </div>
    );
}