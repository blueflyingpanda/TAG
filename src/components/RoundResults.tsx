import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useLocale } from "../contexts/LocaleContext";

interface RoundResultsProps {
  results: { word: string; guessed: boolean }[];
  /** lastWordTeam: name of the team that gets the point for the last word, or null */
  onConfirm: (
    results: { word: string; guessed: boolean }[],
    lastWordTeam: string | null,
  ) => void;
  skipPenalty?: boolean;
  teamName?: string;
  teamColor?: string;
  currentScore?: number;
  lastWord?: string;
  /** The last word was already guessed in the overtime (it is preselected) */
  lastWordInitialGuessed?: boolean;
  /** Players of any team may guess the last word: show a team picker */
  lastWordAnyTeam?: boolean;
  teams?: { name: string; color: string }[];
}

export default function RoundResults({
  results,
  onConfirm,
  skipPenalty = true,
  teamName,
  teamColor,
  currentScore = 0,
  lastWord,
  lastWordInitialGuessed = false,
  lastWordAnyTeam = false,
  teams = [],
}: RoundResultsProps) {
  const { t } = useLocale();
  const [finalResults, setFinalResults] = useState(results);
  // Team that gets the point for the last word (null = nobody)
  const [lastWordTeam, setLastWordTeam] = useState<string | null>(
    lastWordInitialGuessed && teamName ? teamName : null,
  );

  useEffect(() => {
    setFinalResults(results);
  }, [results]);

  const toggleWord = (index: number) => {
    const updated = [...finalResults];
    updated[index] = { ...updated[index], guessed: !updated[index].guessed };
    setFinalResults(updated);
  };

  const baseGuessed = finalResults.filter((r) => r.guessed).length;
  const skippedCount = finalResults.length - baseGuessed;
  const lastWordForCurrentTeam = lastWordTeam !== null && lastWordTeam === teamName;
  const lastWordForOtherTeam = lastWordTeam !== null && !lastWordForCurrentTeam;
  const guessedCount = baseGuessed + (lastWordTeam !== null ? 1 : 0);
  const earned =
    (skipPenalty ? baseGuessed - skippedCount : baseGuessed) + (lastWordForCurrentTeam ? 1 : 0);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    const start = setTimeout(() => setPulse(true), 0);
    const end = setTimeout(() => setPulse(false), 300);
    return () => { clearTimeout(start); clearTimeout(end); };
  }, [earned]);

  return (
    <motion.div
      className="fixed inset-0 flex flex-col bg-transparent p-4"
      initial={{ y: "100vh", opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: "100vh", opacity: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
    >
      <div className="flex-1 overflow-y-auto pb-20">
        <div className="mx-auto w-full max-w-2xl rounded-game bg-card p-6 shadow-sm md:p-8">
          {teamName && (
            <div
              className="mb-1 truncate text-center text-lg font-bold"
              style={{ color: teamColor }}
            >
              {teamName}
            </div>
          )}
          <h1 className="mb-2 text-center text-3xl font-bold text-text">{t.rr_title}</h1>
          <p className="mb-6 text-center text-text/60">{t.rr_hint}</p>
          {results.length === 0 && !lastWord && (
            <p className="mb-6 text-center text-text/60">{t.rr_noWords}</p>
          )}

          <div className="mb-6 flex justify-center gap-6">
            <div className="text-center">
              <motion.div
                className="text-2xl font-bold text-success"
                key={guessedCount}
                initial={{ scale: 0.85, opacity: 0.5 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.12, ease: "easeOut" }}
              >
                {guessedCount}
              </motion.div>
              <div className="text-sm text-text/60">{t.rr_guessed}</div>
            </div>
            <div className="text-center">
              <motion.div
                className={`text-2xl font-bold ${earned > 0 ? "text-success" : earned < 0 ? "text-error" : "text-text/80"}`}
                key={earned}
                initial={{ scale: 0.85, opacity: 0.5 }}
                animate={{ scale: pulse ? 1.15 : 1, opacity: 1 }}
                transition={{ duration: 0.12, ease: "easeOut" }}
              >
                ⭐ {earned}
              </motion.div>
              <div className="text-sm text-text/60">{t.rr_earned}</div>
            </div>
            <div className="text-center">
              <motion.div
                className="text-2xl font-bold text-error"
                key={skippedCount}
                initial={{ scale: 0.85, opacity: 0.5 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.12, ease: "easeOut" }}
              >
                {skippedCount}
              </motion.div>
              <div className="text-sm text-text/60">{t.rr_skipped}</div>
            </div>
          </div>

          {teamName && (
            <p className="mb-6 text-center text-sm text-text/70">
              {t.rr_total}: {currentScore} →{" "}
              <span className="font-bold" style={{ color: teamColor }}>
                {currentScore + earned}
              </span>
            </p>
          )}
          {lastWordForOtherTeam && lastWordTeam && (
            <p className="-mt-4 mb-6 text-center text-sm font-semibold text-text/70">
              {t.rr_lastWordPoint(lastWordTeam)}
            </p>
          )}

          <div className="space-y-2">
            {finalResults.map((result, index) => (
              <button
                key={index}
                type="button"
                onClick={() => toggleWord(index)}
                className={`w-full rounded-game p-4 text-left transition hover:opacity-90 ${
                  result.guessed
                    ? "border border-success/30 bg-success/15 text-text"
                    : "border border-error/30 bg-error/10 text-text"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{result.word}</span>
                  <span className="text-2xl">{result.guessed ? "✅" : "❌"}</span>
                </div>
              </button>
            ))}
          </div>

          {lastWord && (
            <div className="mt-6">
              <p className="mb-2 text-sm text-text/50">{t.rr_lastWord}</p>
              {lastWordAnyTeam && teams.length > 0 ? (
                <div
                  className={`rounded-game p-4 ${
                    lastWordTeam !== null
                      ? "border border-success/30 bg-success/15 text-text"
                      : "border border-text/10 bg-text/5 text-text/60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{lastWord}</span>
                    <span className="text-2xl">{lastWordTeam !== null ? "✅" : "❓"}</span>
                  </div>
                  <p className="mb-2 mt-3 text-sm text-text/60">{t.rr_lastWordPick}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setLastWordTeam(null)}
                      className={`rounded-game border px-3 py-2 text-sm font-semibold transition hover:opacity-90 ${
                        lastWordTeam === null
                          ? "border-text/40 bg-text/15 text-text"
                          : "border-text/15 bg-transparent text-text/70"
                      }`}
                    >
                      {t.rr_lastWordNobody}
                    </button>
                    {teams.map((team) => (
                      <button
                        key={team.name}
                        type="button"
                        onClick={() => setLastWordTeam(team.name)}
                        className="max-w-full truncate rounded-game border px-3 py-2 text-sm font-semibold transition hover:opacity-90"
                        style={
                          lastWordTeam === team.name
                            ? { backgroundColor: team.color, borderColor: team.color, color: "#fff" }
                            : { borderColor: team.color, color: team.color }
                        }
                      >
                        {team.name}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setLastWordTeam((prev) => (prev !== null ? null : (teamName ?? null)))
                  }
                  className={`w-full rounded-game p-4 text-left transition hover:opacity-90 ${
                    lastWordTeam !== null
                      ? "border border-success/30 bg-success/15 text-text"
                      : "border border-text/10 bg-text/5 text-text/60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{lastWord}</span>
                    <span className="text-2xl">{lastWordTeam !== null ? "✅" : "❓"}</span>
                  </div>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="pointer-events-none fixed bottom-4 left-0 right-0 flex justify-center">
        <button
          type="button"
          onClick={() => onConfirm(finalResults, lastWordTeam)}
          className="pointer-events-auto rounded-game bg-success px-6 py-3 font-semibold text-white shadow-sm transition hover:opacity-90"
        >
          {t.rr_confirm}
        </button>
      </div>
    </motion.div>
  );
}
