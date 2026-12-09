import { useState } from "react";
import { useLocale } from "../contexts/LocaleContext";
import type { GameSettings, Theme } from "../types";

interface GameSetupProps {
  theme: Theme;
  initialDifficulty?: number;
  onStart: (settings: GameSettings) => void;
}

export default function GameSetup({
  theme,
  initialDifficulty = 3,
  onStart,
}: GameSetupProps) {
  const { t } = useLocale();
  const [selectedTeams, setSelectedTeams] = useState<string[]>([
    theme.description.teams[0],
    theme.description.teams[1] || theme.description.teams[0],
  ]);
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [pointsRequired, setPointsRequired] = useState(50);
  const [roundTimer, setRoundTimer] = useState(60);
  const [skipPenalty, setSkipPenalty] = useState(true);
  const [lastWordUnlimited, setLastWordUnlimited] = useState(false);
  const [lastWordAnyTeam, setLastWordAnyTeam] = useState(false);

  const toggleTeam = (team: string) => {
    if (selectedTeams.includes(team)) {
      if (selectedTeams.length > 2) {
        setSelectedTeams(selectedTeams.filter((t) => t !== team));
      }
    } else {
      if (selectedTeams.length < 10) {
        setSelectedTeams([...selectedTeams, team]);
      }
    }
  };

  const handleStart = () => {
    if (selectedTeams.length < 2) return;
    onStart({
      theme,
      selectedTeams,
      difficulty,
      pointsRequired,
      roundTimer,
      skipPenalty,
      lastWordUnlimited,
      lastWordAnyTeam,
    });
  };

  return (
    <div>
      <div className="space-y-6">
        <div>
          <label className="mb-3 block font-semibold text-text">{t.gs_selectTeams}</label>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {theme.description.teams.map((team) => (
              <button
                key={team}
                type="button"
                onClick={() => toggleTeam(team)}
                className={`rounded-game p-3 font-semibold transition ${
                  selectedTeams.includes(team)
                    ? "bg-success text-white"
                    : "border border-text/15 bg-text/[0.06] text-text hover:bg-text/10"
                }`}
              >
                {team}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-text/60">
            {t.gs_selectedTeams(selectedTeams.length, theme.description.teams.length)}
          </p>
        </div>

        <div>
          <label className="mb-2 block font-semibold text-text">{t.gs_difficulty}</label>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setDifficulty(value)}
                className={`rounded-full px-3 py-2 text-2xl transition focus:outline-none ${
                  value <= difficulty ? "text-success" : "text-text/40 hover:text-success"
                }`}
                aria-label={t.gs_setDifficulty(value)}
              >
                ★
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-text/60">{t.gs_difficultyHint(difficulty)}</p>
        </div>

        <div>
          <label className="mb-2 block font-semibold text-text">
            {t.gs_pointsRequired(pointsRequired)}
          </label>
          <input
            type="range"
            min="10"
            max="100"
            step="10"
            value={pointsRequired}
            onChange={(e) => setPointsRequired(Number(e.target.value))}
            className="w-full accent-success"
          />
          <div className="mt-1 flex justify-between text-sm text-text/60">
            <span>10</span>
            <span>100</span>
          </div>
        </div>

        <div>
          <label className="mb-2 block font-semibold text-text">
            {t.gs_roundTimer(roundTimer)}
          </label>
          <input
            type="range"
            min="15"
            max="120"
            step="15"
            value={roundTimer}
            onChange={(e) => setRoundTimer(Number(e.target.value))}
            className="w-full accent-success"
          />
          <div className="mt-1 flex justify-between text-sm text-text/60">
            <span>15s</span>
            <span>120s</span>
          </div>
        </div>

        <div>
          <label className="flex items-center gap-3 font-semibold text-text">
            <input
              type="checkbox"
              checked={skipPenalty}
              onChange={(e) => setSkipPenalty(e.target.checked)}
              className="h-5 w-5 accent-success"
            />
            {t.gs_skipPenalty}
          </label>
        </div>

        <div>
          <label className="flex items-center gap-3 font-semibold text-text">
            <input
              type="checkbox"
              checked={lastWordUnlimited}
              onChange={(e) => setLastWordUnlimited(e.target.checked)}
              className="h-5 w-5 accent-success"
            />
            {t.gs_lastWordUnlimited}
          </label>
          <p className="mt-1 pl-8 text-sm text-text/60">{t.gs_lastWordUnlimitedDesc}</p>
        </div>

        <div>
          <label className="flex items-center gap-3 font-semibold text-text">
            <input
              type="checkbox"
              checked={lastWordAnyTeam}
              onChange={(e) => setLastWordAnyTeam(e.target.checked)}
              className="h-5 w-5 accent-success"
            />
            {t.gs_lastWordAnyTeam}
          </label>
          <p className="mt-1 pl-8 text-sm text-text/60">{t.gs_lastWordAnyTeamDesc}</p>
        </div>

        <div className="pt-4">
          <button
            type="button"
            onClick={handleStart}
            disabled={selectedTeams.length < 2}
            className="w-full rounded-game bg-success px-6 py-3 font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t.gs_startGame}
          </button>
        </div>
      </div>
    </div>
  );
}
