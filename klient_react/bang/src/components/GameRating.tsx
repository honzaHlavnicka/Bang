import { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { usePostHog } from "@posthog/react";
import posthogFallback from "../modules/posthog";
import { useGame } from "../modules/GameContext";
import globalCSS from "../styles/global.module.css";
import css from "../styles/gameRating.module.css";

export interface SurveyQuestion {
    id?: string;
    question: string;
    type?: string;
}

export interface SurveyMatch {
    id: string;
    name: string;
    questions?: SurveyQuestion[];
}

export function SheriffStarIcon({ className }: { className?: string }) {
    return (
        <svg
            className={className}
            viewBox="0 0 100 100"
            fill="currentColor"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
        >
            <path d="M82.066,62.012c-0.861,0-1.663,0.222-2.385,0.583l-6.813-11.801l6.755-11.701c0.438,0.115,0.89,0.196,1.364,0.196 c2.971-0.002,5.382-2.415,5.382-5.388c-0.004-2.969-2.411-5.377-5.382-5.374c-1.851-0.002-3.48,0.93-4.449,2.349H61.368 l-7.042-12.197c0.547-0.842,0.872-1.841,0.873-2.92c0-2.974-2.415-5.385-5.389-5.385c-2.973,0.002-5.382,2.414-5.382,5.387 c0.002,1.049,0.315,2.021,0.835,2.848l-7.083,12.267H22.65c-0.909-1.686-2.668-2.845-4.716-2.842 c-2.979-0.004-5.386,2.404-5.389,5.376c0,2.974,2.413,5.386,5.389,5.386c0.861,0,1.663-0.223,2.385-0.583l6.814,11.802 l-6.756,11.702c-0.438-0.115-0.89-0.196-1.364-0.196c-2.973,0-5.382,2.414-5.382,5.387c0.004,2.968,2.41,5.377,5.382,5.375 c1.851,0.001,3.481-0.931,4.451-2.35h15.169l6.815,11.805c-0.399,0.751-0.646,1.595-0.647,2.505c0,2.975,2.413,5.386,5.389,5.386 c2.971-0.002,5.382-2.415,5.382-5.388c-0.002-0.88-0.234-1.698-0.61-2.432l6.857-11.876h15.532 c0.909,1.685,2.668,2.844,4.717,2.844c2.977,0.001,5.386-2.406,5.389-5.378C87.455,64.424,85.04,62.012,82.066,62.012z" />
        </svg>
    );
}

export interface GameRatingProps {
    surveyId?: string;
    surveyName?: string;
}

export default function GameRating({
    surveyId: propSurveyId,
    surveyName: propSurveyName
}: GameRatingProps = {}) {
    const { t } = useTranslation();
    const { gameState } = useGame();
    const posthogContext = usePostHog();
    const ph = posthogContext || posthogFallback;

    const [rating, setRating] = useState<number | null>(null);
    const [hoverRating, setHoverRating] = useState<number | null>(null);
    const [step, setStep] = useState<"initial" | "feedback" | "completed">("initial");
    const [feedback, setFeedback] = useState("");

    const initialSurveyId = propSurveyId
        || (typeof import.meta !== "undefined" && import.meta.env?.VITE_POSTHOG_RATING_SURVEY_ID)
        || "after_game_feedback";

    const [surveyId, setSurveyId] = useState<string>(initialSurveyId);
    const [surveyName, setSurveyName] = useState<string>(propSurveyName || "After Game Feedback");
    const [submissionId] = useState<string>(() =>
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `sub_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
    );

    const [questions, setQuestions] = useState<SurveyQuestion[]>([]);
    const surveysLoadedRef = useRef(false);

    useEffect(() => {
        if (surveysLoadedRef.current) return;

        const targetId = propSurveyId
            || (typeof import.meta !== "undefined" && import.meta.env?.VITE_POSTHOG_RATING_SURVEY_ID)
            || null;

        const updateSurveyFromMatch = (surveys: SurveyMatch[]) => {
            if (!Array.isArray(surveys) || surveys.length === 0) return;

            const match = targetId
                ? surveys.find(s => s.id === targetId)
                : surveys.find(s => {
                    const n = s.name?.toLowerCase() || "";
                    return n.includes("game") || n.includes("rating") || n.includes("feedback") || n.includes("hvězd");
                }) || surveys[0];

            if (match) {
                surveysLoadedRef.current = true;
                if (!targetId && match.id) setSurveyId(match.id);
                if (match.name) setSurveyName(match.name);
                if (Array.isArray(match.questions) && match.questions.length > 0) {
                    setQuestions(match.questions);
                }
            }
        };

        try {
            ph?.getActiveMatchingSurveys?.((surveys: SurveyMatch[]) => {
                updateSurveyFromMatch(surveys);
            });
            ph?.onSurveysLoaded?.((surveys: SurveyMatch[]) => {
                updateSurveyFromMatch(surveys);
            });
        } catch {
            // Bezpečné ignorování, pokud getActiveMatchingSurveys není dostupné
        }
    }, [ph, propSurveyId]);

    const trackedShownIds = useRef<Set<string>>(new Set());

    useEffect(() => {
        if (typeof import.meta !== "undefined" && import.meta.env?.VITE_POSTHOG_RATING_SURVEY_SHOW === "false") {
            return;
        }
        if (!surveyId || trackedShownIds.current.has(surveyId)) {
            return;
        }

        trackedShownIds.current.add(surveyId);

        try {
            ph?.capture?.("survey shown", {
                $survey_id: surveyId,
                $survey_name: surveyName,
            });

            ph?.capture?.("after_game_rating_shown", {
                survey_id: surveyId,
                game_code: gameState.gameCode,
                player_id: gameState.playerId,
                is_admin: gameState.isAdmin,
            });
        } catch (e) {
            console.error("Chyba při odesílání survey shown do PostHog:", e);
        }
    }, [ph, surveyId, surveyName, gameState]);

    const q0Id = questions[0]?.id || "rating";
    const q1Id = questions[1]?.id || "feedback";
    const q0Text = questions[0]?.question || t("Jak se ti na serveru hrálo?");
    const q1Text = questions[1]?.question || t("Co fungovalo a co ne? (dobrovolné)");

    const surveyQuestionsPayload = [
        { id: q0Id, question: q0Text },
        { id: q1Id, question: q1Text }
    ];

    const handleSelectRating = (selected: number) => {
        if (step === "completed") return;

        setRating(selected);
        setStep("feedback");

        try {
            const payload: Record<string, any> = {
                $survey_id: surveyId,
                $survey_name: surveyName,
                $survey_submission_id: submissionId,
                $survey_completed: false,
                $survey_response: selected,
                $survey_response_0: selected,
                $survey_response_rating: String(selected),
                $survey_questions: surveyQuestionsPayload,
                $set: {
                    [`$survey_responded/${surveyId}`]: true
                }
            };

            if (q0Id && q0Id !== "rating") {
                payload[`$survey_response_${q0Id}`] = selected;
            }

            // Průběžné odeslání ihned po kliknutí na hvězdičky
            ph?.capture("survey sent", payload);

            ph?.capture("after_game_rating_submitted", {
                rating: selected,
                submission_id: submissionId,
                game_code: gameState.gameCode,
                player_id: gameState.playerId,
                is_admin: gameState.isAdmin
            });
        } catch (e) {
            console.error("Chyba při odesílání hodnocení do PostHog:", e);
        }
    };

    const handleFinishFeedback = (skipped = false) => {
        const textAnswer = skipped ? "" : feedback.trim();
        setStep("completed");

        try {
            const finalRating = rating !== null ? rating : 0;
            const payload: Record<string, any> = {
                $survey_id: surveyId,
                $survey_name: surveyName,
                $survey_submission_id: submissionId,
                $survey_response: finalRating, // VŽDY hodnocení z 1. otázky, NIKDY textová odpověď!
                $survey_response_0: finalRating,
                $survey_response_1: textAnswer,
                $survey_response_rating: finalRating ? String(finalRating) : "",
                $survey_response_feedback: textAnswer,
                $survey_completed: true,
                $survey_questions: surveyQuestionsPayload,
                $set: {
                    [`$survey_responded/${surveyId}`]: true
                }
            };

            if (q0Id && q0Id !== "rating") {
                payload[`$survey_response_${q0Id}`] = finalRating;
            }
            if (q1Id && q1Id !== "feedback") {
                payload[`$survey_response_${q1Id}`] = textAnswer;
            }

            // Finální odeslání s kompletními odpověďmi a stejným submissionId
            ph?.capture("survey sent", payload);

            ph?.capture("after_game_feedback_submitted", {
                rating: finalRating,
                feedback: textAnswer,
                skipped,
                submission_id: submissionId,
                game_code: gameState.gameCode,
                player_id: gameState.playerId,
                is_admin: gameState.isAdmin
            });
        } catch (e) {
            console.error("Chyba při odesílání zpětné vazby do PostHog:", e);
        }
    };

    if (typeof import.meta !== "undefined" && import.meta.env?.VITE_POSTHOG_RATING_SURVEY_SHOW === "false") {
        return null;
    }

    const activeStarThreshold = hoverRating ?? rating ?? 0;

    return (
        <div className={css.ratingContainer} data-testid="game-rating-container">
            <h3 className={css.title}>
                {t("Jak se ti na serveru hrálo?")}
            </h3>

            <div
                className={css.starsRow}
                role="radiogroup"
                aria-label={t("Jak se ti na serveru hrálo?")}
                onMouseLeave={() => setHoverRating(null)}
            >
                {[1, 2, 3, 4, 5].map((starNum) => {
                    const isHighlighted = starNum <= activeStarThreshold;
                    return (
                        <button
                            key={starNum}
                            type="button"
                            className={css.starBtn}
                            onClick={() => handleSelectRating(starNum)}
                            onMouseEnter={() => step !== "completed" && setHoverRating(starNum)}
                            onFocus={() => step !== "completed" && setHoverRating(starNum)}
                            onBlur={() => setHoverRating(null)}
                            disabled={step === "completed"}
                            aria-label={t("Hodnocení: {{rating}} z 5 hvězdiček", { rating: starNum })}
                            data-testid={`star-${starNum}`}
                        >
                            <SheriffStarIcon
                                className={`${css.starSvg} ${isHighlighted ? css.starBright : css.starDark}`}
                            />
                        </button>
                    );
                })}
            </div>

            {step === "feedback" && (
                <div className={css.feedbackSection} data-testid="feedback-section">
                    <label htmlFor="after-game-feedback-textarea" className={css.feedbackLabel}>
                        {t("Co fungovalo a co ne? (dobrovolné)")}
                    </label>
                    <textarea
                        id="after-game-feedback-textarea"
                        data-testid="feedback-textarea"
                        className={css.textarea}
                        rows={3}
                        placeholder={t("Napiš nám své postřehy nebo problémy, na které jsi narazil...")}
                        value={feedback}
                        onChange={(e) => setFeedback(e.target.value)}
                    />
                    <div className={css.feedbackActions}>
                        <button
                            type="button"
                            className={`${globalCSS.button} ${css.submitBtn}`}
                            onClick={() => handleFinishFeedback(false)}
                            data-testid="feedback-submit-btn"
                        >
                            {t("Odeslat zpětnou vazbu")}
                        </button>
                        <button
                            type="button"
                            className={css.skipBtn}
                            onClick={() => handleFinishFeedback(true)}
                            data-testid="feedback-skip-btn"
                        >
                            {t("Přeskočit")}
                        </button>
                    </div>
                </div>
            )}

            {step === "completed" && (
                <div className={css.thankYouMessage} data-testid="thank-you-message">
                    {t("Děkujeme za zpětnou vazbu!")}
                </div>
            )}
        </div>
    );
}
