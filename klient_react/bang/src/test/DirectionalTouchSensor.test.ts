import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SensorProps } from "@dnd-kit/core";
import {
    canScrollHorizontally,
    classifyTouchGesture,
    DirectionalTouchSensor,
    type DirectionalTouchSensorOptions,
} from "../modules/DirectionalTouchSensor";

function createFakeTouch(identifier: number, clientX: number, clientY: number): Touch {
    return {
        identifier,
        clientX,
        clientY,
        screenX: clientX,
        screenY: clientY,
        pageX: clientX,
        pageY: clientY,
        radiusX: 0,
        radiusY: 0,
        rotationAngle: 0,
        force: 1,
        target: document.body,
    } as Touch;
}

function createFakeTouchEvent(
    type: string,
    touches: Touch[],
    changedTouches: Touch[] = touches,
    cancelable = true
): TouchEvent {
    const event = new Event(type, { bubbles: true, cancelable }) as TouchEvent;
    Object.defineProperty(event, "touches", { value: touches });
    Object.defineProperty(event, "changedTouches", { value: changedTouches });
    Object.defineProperty(event, "targetTouches", { value: touches });
    return event;
}

function createSensorProps(
    startTouch: Touch,
    options: DirectionalTouchSensorOptions = {}
): {
    props: SensorProps<DirectionalTouchSensorOptions>;
    spies: {
        onStart: ReturnType<typeof vi.fn>;
        onMove: ReturnType<typeof vi.fn>;
        onEnd: ReturnType<typeof vi.fn>;
        onCancel: ReturnType<typeof vi.fn>;
        onAbort: ReturnType<typeof vi.fn>;
    };
} {
    const spies = {
        onStart: vi.fn(),
        onMove: vi.fn(),
        onEnd: vi.fn(),
        onCancel: vi.fn(),
        onAbort: vi.fn(),
    };

    const props = {
        active: 101,
        activeNode: {} as SensorProps<DirectionalTouchSensorOptions>["activeNode"],
        event: createFakeTouchEvent("touchstart", [startTouch]),
        context: { current: {} } as SensorProps<DirectionalTouchSensorOptions>["context"],
        options,
        onStart: spies.onStart,
        onMove: spies.onMove,
        onEnd: spies.onEnd,
        onCancel: spies.onCancel,
        onAbort: spies.onAbort,
        onPending: vi.fn(),
    };

    return { props, spies };
}

describe("classifyTouchGesture", () => {
    const start = { x: 200, y: 500 };

    it("zůstává ve stavu pending pod prahem deadzone (klepnutí / drobný pohyb prstu)", () => {
        expect(classifyTouchGesture(start, { x: 200, y: 500 })).toBe("pending");
        expect(classifyTouchGesture(start, { x: 204, y: 495 })).toBe("pending"); // ~6.4px
        expect(classifyTouchGesture(start, { x: 207, y: 500 })).toBe("pending"); // 7px
    });

    it("rozpozná tah přímo nahoru jako drag", () => {
        expect(classifyTouchGesture(start, { x: 200, y: 485 })).toBe("drag");
    });

    it("rozpozná šikmý tah nahoru v rámci kužele (>= 40°) jako drag", () => {
        // 45° nahoru doprava
        expect(classifyTouchGesture(start, { x: 215, y: 485 })).toBe("drag");
        // 45° nahoru doleva
        expect(classifyTouchGesture(start, { x: 185, y: 485 })).toBe("drag");
        // ~60° nahoru doprava
        expect(classifyTouchGesture(start, { x: 210, y: 482 })).toBe("drag");
        // Přesně 40° hranice (dy = -10 * sin(40°), dx = 10 * cos(40°))
        expect(
            classifyTouchGesture(start, {
                x: start.x + 15 * Math.cos((40 * Math.PI) / 180),
                y: start.y - 15 * Math.sin((40 * Math.PI) / 180),
            })
        ).toBe("drag");
    });

    it("rozpozná horizontální swipe doleva i doprava jako scroll", () => {
        expect(classifyTouchGesture(start, { x: 180, y: 500 })).toBe("scroll");
        expect(classifyTouchGesture(start, { x: 220, y: 500 })).toBe("scroll");
        // Mírně šikmý swipe (~20° nahoru) je stále horizontální scroll
        expect(classifyTouchGesture(start, { x: 230, y: 489 })).toBe("scroll");
        // ~35° (pod výchozím limitem 40°) -> scroll
        expect(
            classifyTouchGesture(start, {
                x: start.x + 20 * Math.cos((35 * Math.PI) / 180),
                y: start.y - 20 * Math.sin((35 * Math.PI) / 180),
            })
        ).toBe("scroll");
    });

    it("rozpozná tah dolů jako scroll (nikdy neaktivuje drag)", () => {
        expect(classifyTouchGesture(start, { x: 200, y: 520 })).toBe("scroll");
        expect(classifyTouchGesture(start, { x: 215, y: 520 })).toBe("scroll");
        expect(classifyTouchGesture(start, { x: 185, y: 520 })).toBe("scroll");
    });

    it("respektuje vlastní konfiguraci deadzone a minDragAngleDeg", () => {
        expect(
            classifyTouchGesture(start, { x: 200, y: 488 }, { deadzone: 20 })
        ).toBe("pending");
        expect(
            classifyTouchGesture(start, { x: 220, y: 488 }, { minDragAngleDeg: 25 })
        ).toBe("drag"); // ~31° >= 25°
    });
});

describe("DirectionalTouchSensor", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it("při horizontálním swipu okamžitě ukončí drag (onAbort) a neblokuje nativní scroll", () => {
        const startTouch = createFakeTouch(1, 200, 500);
        const { props, spies } = createSensorProps(startTouch);

        new DirectionalTouchSensor(props);

        const moveEvent = createFakeTouchEvent("touchmove", [createFakeTouch(1, 175, 498)]);
        const preventDefaultSpy = vi.spyOn(moveEvent, "preventDefault");
        window.dispatchEvent(moveEvent);

        expect(spies.onAbort).toHaveBeenCalledWith(101);
        expect(spies.onCancel).toHaveBeenCalledTimes(1);
        expect(spies.onStart).not.toHaveBeenCalled();
        expect(preventDefaultSpy).not.toHaveBeenCalled();

        // Následný pohyb nahoru v téže sekvenci už nesmí přepnout na drag
        const upEvent = createFakeTouchEvent("touchmove", [createFakeTouch(1, 175, 400)]);
        window.dispatchEvent(upEvent);
        expect(spies.onStart).not.toHaveBeenCalled();
    });

    it("při tahu nahoru aktivuje drag, zablokuje scroll a dovolí volný pohyb do stran až po drop", () => {
        const startTouch = createFakeTouch(1, 200, 500);
        const { props, spies } = createSensorProps(startTouch, { hapticMs: 0 });

        new DirectionalTouchSensor(props);

        // 1. Tah nahoru -> aktivace dragu
        const upMove = createFakeTouchEvent("touchmove", [createFakeTouch(1, 202, 480)]);
        const preventUpSpy = vi.spyOn(upMove, "preventDefault");
        window.dispatchEvent(upMove);

        expect(preventUpSpy).toHaveBeenCalledTimes(1);
        expect(spies.onStart).toHaveBeenCalledWith({ x: 200, y: 500 });
        expect(spies.onMove).toHaveBeenCalledWith({ x: 202, y: 480 });
        expect(spies.onAbort).not.toHaveBeenCalled();

        // 2. Následné míření doleva na jiného hráče (horizontální pohyb už při aktivním dragu)
        const aimLeft = createFakeTouchEvent("touchmove", [createFakeTouch(1, 80, 300)]);
        const preventAimSpy = vi.spyOn(aimLeft, "preventDefault");
        window.dispatchEvent(aimLeft);

        expect(preventAimSpy).toHaveBeenCalledTimes(1);
        expect(spies.onMove).toHaveBeenLastCalledWith({ x: 80, y: 300 });

        // 3. Puštění prstu -> onEnd
        const endEvent = createFakeTouchEvent("touchend", [], [createFakeTouch(1, 80, 300)]);
        window.dispatchEvent(endEvent);
        expect(spies.onEnd).toHaveBeenCalledTimes(1);
    });

    it("při rychlém klepnutí (tap) bez pohybu zavolá onAbort i onCancel (uvolní DndContext) a nechá projít onClick", () => {
        const startTouch = createFakeTouch(1, 200, 500);
        const { props, spies } = createSensorProps(startTouch);

        new DirectionalTouchSensor(props);

        const tinyMove = createFakeTouchEvent("touchmove", [createFakeTouch(1, 202, 498)]);
        const preventSpy = vi.spyOn(tinyMove, "preventDefault");
        window.dispatchEvent(tinyMove);
        expect(preventSpy).not.toHaveBeenCalled();

        const endEvent = createFakeTouchEvent("touchend", [], [createFakeTouch(1, 202, 498)]);
        window.dispatchEvent(endEvent);

        expect(spies.onAbort).toHaveBeenCalledWith(101);
        expect(spies.onCancel).toHaveBeenCalledTimes(1);
        expect(spies.onStart).not.toHaveBeenCalled();
        expect(spies.onEnd).not.toHaveBeenCalled();
    });

    it("pokud prohlížeč už převzal scroll (cancelable=false), čistě se vzdá a uvolní DndContext", () => {
        const startTouch = createFakeTouch(1, 200, 500);
        const { props, spies } = createSensorProps(startTouch);

        new DirectionalTouchSensor(props);

        const nonCancelableMove = createFakeTouchEvent(
            "touchmove",
            [createFakeTouch(1, 200, 470)],
            undefined,
            false
        );
        const preventSpy = vi.spyOn(nonCancelableMove, "preventDefault");
        window.dispatchEvent(nonCancelableMove);

        expect(spies.onAbort).toHaveBeenCalledWith(101);
        expect(spies.onCancel).toHaveBeenCalledTimes(1);
        expect(spies.onStart).not.toHaveBeenCalled();
        expect(preventSpy).not.toHaveBeenCalled();
    });

    it("ignoruje multidotykové gesto v aktivátoru", () => {
        const activator = DirectionalTouchSensor.activators[0];
        const twoFingerEvent = createFakeTouchEvent("touchstart", [
            createFakeTouch(1, 100, 500),
            createFakeTouch(2, 200, 500),
        ]);

        const activated = activator.handler(
            { nativeEvent: twoFingerEvent } as unknown as React.TouchEvent,
            {}
        );
        expect(activated).toBe(false);
    });

    it("při touchcancel během aktivního dragu zavolá onCancel", () => {
        const startTouch = createFakeTouch(1, 200, 500);
        const { props, spies } = createSensorProps(startTouch, { hapticMs: 0 });

        new DirectionalTouchSensor(props);

        window.dispatchEvent(createFakeTouchEvent("touchmove", [createFakeTouch(1, 200, 470)]));
        expect(spies.onStart).toHaveBeenCalledTimes(1);

        window.dispatchEvent(createFakeTouchEvent("touchcancel", []));
        expect(spies.onCancel).toHaveBeenCalledTimes(1);
    });

    it("spustí haptickou odezvu při chytnutí i při upuštění karty", async () => {
        const vibrateMock = vi.fn().mockReturnValue(true);
        Object.defineProperty(navigator, "vibrate", {
            value: vibrateMock,
            configurable: true,
        });

        const startTouch = createFakeTouch(1, 200, 500);
        const { props } = createSensorProps(startTouch);
        new DirectionalTouchSensor(props);

        // Chytnutí karty
        window.dispatchEvent(createFakeTouchEvent("touchmove", [createFakeTouch(1, 200, 470)]));
        expect(vibrateMock).toHaveBeenCalledWith(12);

        // Upuštění karty
        window.dispatchEvent(createFakeTouchEvent("touchend", [], [createFakeTouch(1, 200, 300)]));
        expect(vibrateMock).toHaveBeenLastCalledWith(18);

        // Dvojitá chybová vibrace ("ne-ne")
        const { vibrateError, HAPTIC_ERROR_PATTERN } = await import("../modules/haptics");
        vibrateError();
        expect(vibrateMock).toHaveBeenLastCalledWith(HAPTIC_ERROR_PATTERN);
    });
});

describe("canScrollHorizontally & allowHorizontalDrag", () => {
    function createScrollContainer(opts: {
        overflowX: string;
        clientWidth: number;
        scrollWidth: number;
        childRight?: number;
        containerRight?: number;
    }) {
        const container = document.createElement("div");
        container.style.overflowX = opts.overflowX;
        Object.defineProperty(container, "clientWidth", { value: opts.clientWidth, configurable: true });
        Object.defineProperty(container, "scrollWidth", { value: opts.scrollWidth, configurable: true });
        container.getBoundingClientRect = () => ({
            left: 0,
            right: opts.containerRight ?? opts.clientWidth,
            top: 0,
            bottom: 120,
            width: opts.containerRight ?? opts.clientWidth,
            height: 120,
            x: 0,
            y: 0,
            toJSON: () => {},
        });

        const child = document.createElement("div");
        child.getBoundingClientRect = () => ({
            left: 0,
            right: opts.childRight ?? 150,
            top: 0,
            bottom: 120,
            width: opts.childRight ?? 150,
            height: 120,
            x: 0,
            y: 0,
            toJSON: () => {},
        });
        container.appendChild(child);
        document.body.appendChild(container);
        return { container, child };
    }

    it("classifyTouchGesture povolí vodorovný drag pouze s allowHorizontalDrag a nad deadzone", () => {
        expect(
            classifyTouchGesture({ x: 100, y: 100 }, { x: 104, y: 100 }, { allowHorizontalDrag: true })
        ).toBe("pending");
        expect(
            classifyTouchGesture({ x: 100, y: 100 }, { x: 130, y: 100 }, { allowHorizontalDrag: true })
        ).toBe("drag");
        expect(
            classifyTouchGesture({ x: 100, y: 100 }, { x: 70, y: 100 }, { allowHorizontalDrag: true })
        ).toBe("drag");
        expect(
            classifyTouchGesture({ x: 100, y: 100 }, { x: 130, y: 100 }, { allowHorizontalDrag: false })
        ).toBe("scroll");
    });

    it("canScrollHorizontally je konzervativní a vrátí true při jakékoli nejistotě", () => {
        expect(canScrollHorizontally(null)).toBe(true);

        const plainDiv = document.createElement("div");
        document.body.appendChild(plainDiv);
        expect(canScrollHorizontally(plainDiv)).toBe(true);
        plainDiv.remove();

        const unmeasured = createScrollContainer({ overflowX: "auto", clientWidth: 0, scrollWidth: 0 });
        expect(canScrollHorizontally(unmeasured.child)).toBe(true);
        unmeasured.container.remove();

        const overflowing = createScrollContainer({ overflowX: "auto", clientWidth: 360, scrollWidth: 500, childRight: 500 });
        expect(canScrollHorizontally(overflowing.child)).toBe(true);
        overflowing.container.remove();

        const touchingEdge = createScrollContainer({ overflowX: "auto", clientWidth: 360, scrollWidth: 360, childRight: 359 });
        expect(canScrollHorizontally(touchingEdge.child)).toBe(true);
        touchingEdge.container.remove();
    });

    it("canScrollHorizontally vrátí false jen když se obsah prokazatelně vejde s rezervou", () => {
        const fitting = createScrollContainer({ overflowX: "auto", clientWidth: 360, scrollWidth: 360, childRight: 200 });
        expect(canScrollHorizontally(fitting.child)).toBe(false);
        fitting.container.remove();
    });

    it("DirectionalTouchSensor povolí drag do boku, když se ruka nemusí scrolovat", () => {
        const fitting = createScrollContainer({ overflowX: "auto", clientWidth: 360, scrollWidth: 360, childRight: 200 });
        const startTouch = createFakeTouch(1, 100, 500);
        const { props, spies } = createSensorProps(startTouch, { hapticMs: 0 });
        Object.defineProperty(props.event, "target", { value: fitting.child, configurable: true });

        new DirectionalTouchSensor(props);

        const moveEvent = createFakeTouchEvent("touchmove", [createFakeTouch(1, 130, 500)]);
        const preventSpy = vi.spyOn(moveEvent, "preventDefault");
        window.dispatchEvent(moveEvent);

        expect(spies.onStart).toHaveBeenCalledTimes(1);
        expect(preventSpy).toHaveBeenCalled();
        fitting.container.remove();
    });

    it("DirectionalTouchSensor při přetečení zachová scroll na tah do boku", () => {
        const overflowing = createScrollContainer({ overflowX: "auto", clientWidth: 360, scrollWidth: 500, childRight: 500 });
        const startTouch = createFakeTouch(1, 100, 500);
        const { props, spies } = createSensorProps(startTouch, { hapticMs: 0 });
        Object.defineProperty(props.event, "target", { value: overflowing.child, configurable: true });

        new DirectionalTouchSensor(props);

        window.dispatchEvent(createFakeTouchEvent("touchmove", [createFakeTouch(1, 130, 500)]));

        expect(spies.onStart).not.toHaveBeenCalled();
        expect(spies.onAbort).toHaveBeenCalledTimes(1);
        overflowing.container.remove();
    });
});
