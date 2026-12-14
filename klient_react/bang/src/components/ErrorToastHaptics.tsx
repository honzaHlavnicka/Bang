import { useEffect, useRef } from "react";
import { useToasterStore } from "react-hot-toast";
import { vibrateError } from "../modules/haptics";

export default function ErrorToastHaptics() {
    const { toasts } = useToasterStore();
    const vibratedIdsRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        for (const item of toasts) {
            if (item.type === "error" && item.visible && !vibratedIdsRef.current.has(item.id)) {
                vibratedIdsRef.current.add(item.id);
                vibrateError();
            }
        }
        const activeIds = new Set(toasts.map((t) => t.id));
        for (const id of vibratedIdsRef.current) {
            if (!activeIds.has(id)) {
                vibratedIdsRef.current.delete(id);
            }
        }
    }, [toasts]);

    return null;
}
