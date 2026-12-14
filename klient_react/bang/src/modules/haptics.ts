export const HAPTIC_PICKUP_MS = 12;
export const HAPTIC_DROP_MS = 18;
export const HAPTIC_ERROR_PATTERN: number[] = [45, 55, 45];

function triggerVibrate(pattern: number | number[]): void {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        try {
            navigator.vibrate(pattern);
        } catch {
            // Ignore vibration errors on restricted devices
        }
    }
}

export function vibratePickup(durationMs: number = HAPTIC_PICKUP_MS): void {
    if (durationMs > 0) {
        triggerVibrate(durationMs);
    }
}

export function vibrateDrop(durationMs: number = HAPTIC_DROP_MS): void {
    if (durationMs > 0) {
        triggerVibrate(durationMs);
    }
}

export function vibrateError(): void {
    triggerVibrate(HAPTIC_ERROR_PATTERN);
}
