import type { SensorInstance, SensorProps } from "@dnd-kit/core";
import type { Coordinates } from "@dnd-kit/utilities";
import type { TouchEvent as ReactTouchEvent } from "react";
import { HAPTIC_DROP_MS, HAPTIC_PICKUP_MS, vibrateDrop, vibratePickup } from "./haptics";

export type TouchGestureIntent = "pending" | "drag" | "scroll";

export interface DirectionalTouchSensorOptions {
    /**
     * Minimum finger travel distance in pixels before deciding between scroll and drag.
     * Movements below this threshold stay "pending" so taps/clicks work cleanly.
     * Default: 8px.
     */
    deadzone?: number;
    /**
     * Minimum angle (in degrees) above the horizontal axis required to lock into drag.
     * 0° = pure horizontal swipe, 90° = straight up.
     * Default: 40° (creates a 100° upward drag cone and 80° left/right horizontal scroll cones).
     */
    minDragAngleDeg?: number;
    /**
     * Optional haptic vibration duration in ms when drag activates. Set to 0 to disable.
     * Default: 12ms.
     */
    hapticMs?: number;
    /**
     * Optional haptic vibration duration in ms when a dragged card is dropped. Set to 0 to disable.
     * Default: 18ms.
     */
    dropHapticMs?: number;
    onActivation?: (event: { event: TouchEvent }) => void;
}

export const DEFAULT_DEADZONE_PX = 8;
export const DEFAULT_MIN_DRAG_ANGLE_DEG = 40;
export const DEFAULT_HAPTIC_MS = HAPTIC_PICKUP_MS;
export const DEFAULT_DROP_HAPTIC_MS = HAPTIC_DROP_MS;

/**
 * Classifies a touch gesture based on displacement vector and angle from horizontal.
 *
 * - Below `deadzone` px -> "pending" (allows taps & filters finger tremor)
 * - If `allowHorizontalDrag` is true (certainty that no ancestor scrolls horizontally) -> "drag"
 * - Upward motion (`dy < 0`) with angle >= `minDragAngleDeg` -> "drag"
 * - Horizontal motion (`angle < minDragAngleDeg`) or downward motion (`dy >= 0`) -> "scroll"
 */
export function classifyTouchGesture(
    start: Coordinates,
    current: Coordinates,
    options?: Pick<DirectionalTouchSensorOptions, "deadzone" | "minDragAngleDeg"> & {
        allowHorizontalDrag?: boolean;
    }
): TouchGestureIntent {
    const deadzone = options?.deadzone ?? DEFAULT_DEADZONE_PX;
    const minDragAngleDeg = options?.minDragAngleDeg ?? DEFAULT_MIN_DRAG_ANGLE_DEG;

    const dx = current.x - start.x;
    const dy = current.y - start.y;
    const distance = Math.hypot(dx, dy);

    if (distance < deadzone) {
        return "pending";
    }

    if (options?.allowHorizontalDrag) {
        return "drag";
    }

    // Angle from horizontal axis: 0° = pure horizontal, 90° = pure vertical
    const angleFromHorizontalDeg = (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI;

    // Only upward gestures within the drag cone lift the card;
    // horizontal left/right swipes and downward motions yield to native scrolling.
    if (dy < 0 && angleFromHorizontalDeg >= minDragAngleDeg) {
        return "drag";
    }

    return "scroll";
}

const HORIZONTAL_SCROLL_SAFETY_PX = 2;

/**
 * Returns `true` unless we have high certainty that NO horizontally scrollable
 * ancestor of `target` needs to scroll right now.
 *
 * Conservative by design (fail-safe toward scroll):
 * - Missing/non-Element target -> `true`
 * - No `overflow-x: auto|scroll` ancestor found -> `true`
 * - Unmeasured container (`clientWidth <= 0`) -> `true`
 * - `scrollWidth > clientWidth` -> `true`
 * - Any direct child visually touches or exceeds the container's left/right edges
 *   (within `HORIZONTAL_SCROLL_SAFETY_PX`) -> `true`
 */
export function canScrollHorizontally(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) {
        return true;
    }

    let current: Element | null = target;
    let foundOverflowXContainer = false;

    while (current && current !== document.body && current !== document.documentElement) {
        const style = window.getComputedStyle(current);
        const overflowX = style.overflowX;

        if (overflowX === "auto" || overflowX === "scroll") {
            foundOverflowXContainer = true;

            if (current.clientWidth <= 0) {
                return true;
            }

            if (current.scrollWidth > current.clientWidth) {
                return true;
            }

            const containerRect = current.getBoundingClientRect();
            const firstChild = current.firstElementChild;
            const lastChild = current.lastElementChild;

            if (containerRect.width > 0) {
                if (firstChild && firstChild.getBoundingClientRect().left < containerRect.left - HORIZONTAL_SCROLL_SAFETY_PX) {
                    return true;
                }
                if (lastChild && lastChild.getBoundingClientRect().right > containerRect.right - HORIZONTAL_SCROLL_SAFETY_PX) {
                    return true;
                }
            }
        }

        current = current.parentElement;
    }

    return !foundOverflowXContainer;
}

function findTouchById(touchList: TouchList, identifier: number): Touch | null {
    for (let i = 0; i < touchList.length; i++) {
        const touch = touchList[i];
        if (touch.identifier === identifier) {
            return touch;
        }
    }
    return null;
}

function getTouchCoordinates(touch: Touch): Coordinates {
    return {
        x: touch.clientX,
        y: touch.clientY,
    };
}

/**
 * Custom @dnd-kit Touch Sensor with directional angle-based intent locking.
 *
 * Designed for horizontally scrollable card hands on mobile:
 * - Touching anywhere on a card starts in "pending" state without blocking native scroll or taps.
 * - Swiping horizontally (< 40° from horizontal) immediately aborts drag so native `pan-x`
 *   scrolling runs with full momentum and zero interference.
 * - Dragging upward (>= 40° from horizontal, >= 8px) locks into drag, calls `preventDefault()`
 *   so the hand won't scroll while aiming left/right, and lets the player drop the card anywhere.
 * - Tapping (< 8px) aborts drag on `touchend` so normal `onClick` (card menu / zoom) works.
 */
export class DirectionalTouchSensor implements SensorInstance {
    public autoScrollEnabled = false;

    private props: SensorProps<DirectionalTouchSensorOptions>;
    private initialCoordinates: Coordinates;
    private touchId: number;
    private state: TouchGestureIntent = "pending";
    private allowHorizontalDrag = false;
    private attached = false;

    constructor(props: SensorProps<DirectionalTouchSensorOptions>) {
        this.props = props;

        const touchEvent = props.event as TouchEvent;
        const primaryTouch = touchEvent.touches?.[0] ?? touchEvent.changedTouches?.[0];

        if (!primaryTouch) {
            this.initialCoordinates = { x: 0, y: 0 };
            this.touchId = -1;
            this.abort();
            return;
        }

        this.touchId = primaryTouch.identifier;
        this.initialCoordinates = getTouchCoordinates(primaryTouch);
        this.allowHorizontalDrag = !canScrollHorizontally(touchEvent.target);
        this.attach();
    }

    private attach() {
        if (this.attached) return;
        this.attached = true;

        window.addEventListener("touchmove", this.handleTouchMove, { passive: false });
        window.addEventListener("touchend", this.handleTouchEnd);
        window.addEventListener("touchcancel", this.handleTouchCancel);
        window.addEventListener("contextmenu", this.handleContextMenu);
    }

    private detach() {
        if (!this.attached) return;
        this.attached = false;

        window.removeEventListener("touchmove", this.handleTouchMove);
        window.removeEventListener("touchend", this.handleTouchEnd);
        window.removeEventListener("touchcancel", this.handleTouchCancel);
        window.removeEventListener("contextmenu", this.handleContextMenu);
    }

    /**
     * Aborts a pending (non-activated) gesture and notifies DndContext to clear activeSensorRef.
     * In @dnd-kit/core, onAbort alone does not clear activeSensorRef — onCancel must also be called
     * (matching AbstractPointerSensor.handleCancel).
     */
    private abort() {
        this.detach();
        this.props.onAbort(this.props.active);
        this.props.onCancel();
    }

    private handleContextMenu = (event: Event) => {
        if (this.state === "drag") {
            event.preventDefault();
        }
    };

    private handleTouchMove = (event: TouchEvent) => {
        const touch = findTouchById(event.touches, this.touchId);
        if (!touch) return;

        const currentCoords = getTouchCoordinates(touch);

        if (this.state === "pending") {
            // If browser already claimed the gesture for native scrolling, yield cleanly.
            if (!event.cancelable) {
                this.state = "scroll";
                this.abort();
                return;
            }

            const intent = classifyTouchGesture(
                this.initialCoordinates,
                currentCoords,
                {
                    ...this.props.options,
                    allowHorizontalDrag: this.allowHorizontalDrag,
                }
            );

            if (intent === "pending") {
                return;
            }

            if (intent === "scroll") {
                this.state = "scroll";
                this.abort();
                return;
            }

            // Lock into drag
            this.state = "drag";
            event.preventDefault();

            const hapticMs = this.props.options?.hapticMs ?? DEFAULT_HAPTIC_MS;
            vibratePickup(hapticMs);

            try {
                window.getSelection()?.removeAllRanges();
            } catch {
                // Ignore selection clearing errors
            }

            this.props.onStart(this.initialCoordinates);
            this.props.onMove(currentCoords);
            return;
        }

        if (this.state === "drag") {
            if (event.cancelable) {
                event.preventDefault();
            }
            this.props.onMove(currentCoords);
        }
    };

    private handleTouchEnd = (event: TouchEvent) => {
        const endedTouch = findTouchById(event.changedTouches, this.touchId);
        if (!endedTouch) return;

        if (this.state === "drag") {
            this.detach();
            const dropHapticMs = this.props.options?.dropHapticMs ?? DEFAULT_DROP_HAPTIC_MS;
            vibrateDrop(dropHapticMs);
            this.props.onEnd();
        } else {
            this.abort();
        }
    };

    private handleTouchCancel = () => {
        if (this.state === "drag") {
            this.detach();
            this.props.onCancel();
        } else {
            this.abort();
        }
    };

    static activators = [
        {
            eventName: "onTouchStart" as const,
            handler: (
                { nativeEvent: event }: ReactTouchEvent,
                { onActivation }: DirectionalTouchSensorOptions
            ) => {
                if (event.touches.length > 1) {
                    return false;
                }

                onActivation?.({ event });
                return true;
            },
        },
    ];

    static setup() {
        // Required for iOS Safari so dynamically attached non-passive touchmove listeners
        // can call event.preventDefault() reliably.
        const noop = () => {};
        window.addEventListener("touchmove", noop, {
            capture: false,
            passive: false,
        });

        return () => {
            window.removeEventListener("touchmove", noop);
        };
    }
}
