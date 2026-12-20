import { useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { useGame, type GameConfigItem } from "../modules/GameContext";
import { translateServerText } from "../modules/gameActions";
import ToggleSwitch from "./ToggleSwitch";
import css from "../styles/gameConfigSettings.module.css";

export default function GameConfigSettings() {
    const { gameState, setGameConfigValue } = useGame();
    const { t } = useTranslation();
    const [isCollapsed, setIsCollapsed] = useState(false);

    const schema = gameState.gameConfigSchema;
    if (!schema || !schema.sekce || schema.sekce.length === 0) {
        return null;
    }

    const isAdmin = gameState.isAdmin ?? false;
    const configValues = gameState.gameConfigValues || {};

    const getItemValue = (item: GameConfigItem) => {
        if (configValues[item.id] !== undefined) {
            return configValues[item.id];
        }
        if (item.hodnota !== undefined) return item.hodnota;
        if (item.aktualniHodnota !== undefined) return item.aktualniHodnota;
        if (item.vychozi !== undefined) return item.vychozi;
        if (item.vychoziHodnota !== undefined) return item.vychoziHodnota;
        return undefined;
    };

    const renderItemControl = (item: GameConfigItem, checked?: boolean) => {
        const val = getItemValue(item);

        switch (item.typ) {
            case "BOOLEAN": {
                const isChecked = checked ?? Boolean(val);
                return (
                    <ToggleSwitch
                        id={`config-${item.id}`}
                        dataTestId={`config-input-${item.id}`}
                        checked={isChecked}
                        disabled={!isAdmin}
                        onChange={(nextChecked) => setGameConfigValue(item.id, nextChecked)}
                        ariaLabel={translateServerText(item.nazev)}
                    />
                );
            }
            case "SELECT": {
                const selectedVal = String(val ?? "");
                return (
                    <select
                        id={`config-${item.id}`}
                        data-testid={`config-input-${item.id}`}
                        className={css.selectInput}
                        value={selectedVal}
                        disabled={!isAdmin}
                        onChange={(e) => setGameConfigValue(item.id, e.target.value)}
                    >
                        {item.moznosti?.map((opt) => (
                            <option key={opt.hodnota} value={opt.hodnota}>
                                {translateServerText(opt.nazev)}
                            </option>
                        ))}
                    </select>
                );
            }
            case "NUMBER": {
                const numVal = Number(val ?? item.min ?? 0);
                return (
                    <div className={css.numberContainer}>
                        <input
                            type="range"
                            id={`config-${item.id}`}
                            data-testid={`config-input-${item.id}`}
                            className={css.rangeInput}
                            min={item.min ?? 0}
                            max={item.max ?? 100}
                            step={item.krok ?? 1}
                            value={numVal}
                            disabled={!isAdmin}
                            onChange={(e) => setGameConfigValue(item.id, Number(e.target.value))}
                        />
                        <span className={css.numberBadge} data-testid={`config-value-${item.id}`}>
                            {numVal} {item.jednotka ? translateServerText(item.jednotka) : ""}
                        </span>
                    </div>
                );
            }
            case "MULTI_SELECT": {
                const selectedValues = Array.isArray(val) ? val.map(String) : [];
                return (
                    <div className={css.multiSelectContainer} data-testid={`config-input-${item.id}`}>
                        {item.moznosti?.map((opt) => {
                            const isSelected = selectedValues.includes(opt.hodnota);
                            return (
                                <label key={opt.hodnota} className={`${css.multiSelectOption} ${!isAdmin ? css.labelDisabled : ""}`}>
                                    <input
                                        type="checkbox"
                                        data-testid={`config-input-${item.id}-${opt.hodnota}`}
                                        checked={isSelected}
                                        disabled={!isAdmin}
                                        onChange={(e) => {
                                            const nextValues = e.target.checked
                                                ? [...selectedValues, opt.hodnota]
                                                : selectedValues.filter((v) => v !== opt.hodnota);
                                            setGameConfigValue(item.id, nextValues);
                                        }}
                                    />
                                    <span>{translateServerText(opt.nazev)}</span>
                                </label>
                            );
                        })}
                    </div>
                );
            }
            case "TEXT": {
                return (
                    <input
                        type="text"
                        id={`config-${item.id}`}
                        data-testid={`config-input-${item.id}`}
                        className={css.textInput}
                        value={String(val ?? "")}
                        disabled={!isAdmin}
                        onChange={(e) => setGameConfigValue(item.id, e.target.value)}
                    >
                    </input>
                );
            }
            default:
                return null;
        }
    };

    return (
        <div className={css.configContainer} data-testid="game-config-settings">
            <div className={`${css.header} ${isCollapsed ? css.headerCollapsed : ""}`}>
                <button
                    type="button"
                    className={css.collapseButton}
                    onClick={() => setIsCollapsed(!isCollapsed)}
                    aria-expanded={!isCollapsed}
                    aria-label={isCollapsed ? t("Rozbalit nastavení pravidel") : t("Sbalit nastavení pravidel")}
                    title={isCollapsed ? t("Rozbalit nastavení pravidel") : t("Sbalit nastavení pravidel")}
                    data-testid="config-collapse-toggle"
                >
                    <span className={`${css.chevron} ${isCollapsed ? css.chevronCollapsed : ""}`} aria-hidden="true">
                        ▼
                    </span>
                    <h3 className={css.title}>
                        {t("Nastavení pravidel")}
                    </h3>
                </button>
                <span
                    className={`${css.badge} ${isAdmin ? css.badgeAdmin : ""}`}
                    data-testid="config-admin-badge"
                >
                    {isAdmin ? t("Správce hry") : t("Pouze pro čtení")}
                </span>
            </div>

            {!isCollapsed && (
                <div className={css.bodyContent} data-testid="config-body-content">
                    {schema.sekce.map((sec) => (
                        <div key={sec.id} className={css.section} data-testid={`config-section-${sec.id}`}>
                            <h4 className={css.sectionTitle}>{translateServerText(sec.nazev)}</h4>
                            <div className={css.itemGroup}>
                                {sec.polozky.map((item) => {
                                    const isBool = item.typ === "BOOLEAN";
                                    const val = getItemValue(item);
                                    const checked = Boolean(val);

                                    const handleItemClick = () => {
                                        if (isBool && isAdmin) {
                                            setGameConfigValue(item.id, !checked);
                                        }
                                    };

                                    const handleItemKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
                                        if (isBool && isAdmin && (e.key === "Enter" || e.key === " ")) {
                                            e.preventDefault();
                                            setGameConfigValue(item.id, !checked);
                                        }
                                    };

                                    return (
                                        <div
                                            key={item.id}
                                            className={`${css.item} ${isBool && isAdmin ? css.itemClickable : ""}`}
                                            data-testid={`config-item-${item.id}`}
                                            onClick={handleItemClick}
                                            onKeyDown={handleItemKeyDown}
                                            role={isBool && isAdmin ? "button" : undefined}
                                            tabIndex={isBool && isAdmin ? 0 : undefined}
                                            aria-pressed={isBool && isAdmin ? checked : undefined}
                                        >
                                            <div className={css.itemHeader}>
                                                <label
                                                    htmlFor={`config-${item.id}`}
                                                    className={`${css.label} ${!isAdmin ? css.labelDisabled : ""}`}
                                                    onClick={(e) => {
                                                        // Zabráníme duplicitnímu kliknutí v případě, že label aktivuje kliknutí
                                                        if (isBool) {
                                                            e.preventDefault();
                                                        }
                                                    }}
                                                >
                                                    {translateServerText(item.nazev)}
                                                </label>
                                                {isBool && renderItemControl(item, checked)}
                                            </div>
                                            {item.popis && (
                                                <p className={css.description}>
                                                    {translateServerText(item.popis)}
                                                </p>
                                            )}
                                            {!isBool && renderItemControl(item)}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}

                    {!isAdmin && (
                        <div className={css.notice} data-testid="config-readonly-notice">
                            {t("Pravidla může měnit pouze správce hry.")}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
