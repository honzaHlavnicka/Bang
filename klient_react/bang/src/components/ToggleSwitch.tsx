import type { KeyboardEvent, MouseEvent } from "react";
import css from "../styles/toggleSwitch.module.css";

export interface ToggleSwitchProps {
    id?: string;
    checked: boolean;
    onChange?: (checked: boolean) => void;
    disabled?: boolean;
    ariaLabel?: string;
    dataTestId?: string;
    className?: string;
}

export default function ToggleSwitch({
    id,
    checked,
    onChange,
    disabled = false,
    ariaLabel,
    dataTestId,
    className = "",
}: ToggleSwitchProps) {
    const handleClick = (e: MouseEvent<HTMLLabelElement>) => {
        // Zabrání probublání do rodičovského rámečku (např. celého konfiguračního itemu)
        e.stopPropagation();
    };

    const handleChange = () => {
        if (!disabled && onChange) {
            onChange(!checked);
        }
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLLabelElement>) => {
        if (disabled) return;
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            if (onChange) {
                onChange(!checked);
            }
        }
    };

    return (
        <label
            htmlFor={id}
            className={`${css.switchLabel} ${disabled ? css.switchLabelDisabled : ""} ${className}`}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
        >
            <input
                type="checkbox"
                id={id}
                role="switch"
                className={css.hiddenInput}
                checked={checked}
                disabled={disabled}
                onChange={handleChange}
                aria-label={ariaLabel}
                aria-checked={checked}
                data-testid={dataTestId}
            />
            <span
                className={`${css.switchTrack} ${checked ? css.switchTrackChecked : ""}`}
                aria-hidden="true"
            >
                <span
                    className={`${css.switchThumb} ${checked ? css.switchThumbChecked : ""}`}
                />
            </span>
        </label>
    );
}
