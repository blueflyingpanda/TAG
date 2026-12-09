import { useEffect, useState } from "react";
import { useLocale } from "../contexts/LocaleContext";
import type { GameDetailsResponse, GameListItem, GameState } from "../types";
import { friendlyError } from "../utils/errors";
import { EmptyState } from "../ui/EmptyState";
import { getGame, getGames } from "../utils/games";
import { getTheme } from "../utils/themes";

interface GameHistoryProps {
  onBack: () => void;
  onResumeGame: (gameState: GameState, gameId: number) => void;
  onViewGameDetails?: (gameId: number) => void;
}

export default function GameHistory({
  onBack,
  onResumeGame,
  onViewGameDetails,
}: GameHistoryProps) {
  const { t } = useLocale();
  const [games, setGames] = useState<GameListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedGame, setSelectedGame] = useState<GameDetailsResponse | null>(
    null,
  );

  useEffect(() => {
    const fetchGames = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await getGames(
          1,
          50,
          undefined,
          undefined,
          undefined,
          "id",
          true,
        );
        setGames(response.items);
      } catch (err) {
        setError(friendlyError(err, t));
      } finally {
        setIsLoading(false);
      }
    };
    fetchGames();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleString();

  const handleViewDetails = async (game: GameListItem) => {
    if (onViewGameDetails) {
      onViewGameDetails(game.id);
    } else {
      try {
        const gameDetails = await getGame(game.id);
        setSelectedGame(gameDetails);
      } catch (err) {
        setError(friendlyError(err, t));
      }
    }
  };

  const handleResumeGame = async (game: GameDetailsResponse) => {
    if (!game.info?.teams || game.info.teams.length === 0) {
      setError(t.err_generic);
      return;
    }
    try {
      const fullTheme = await getTheme(game.theme_id);
      const gameState: GameState = {
        settings: {
          theme: fullTheme,
          selectedTeams: game.info.teams.map((team) => team.name),
          difficulty: game.difficulty ?? 5,
          pointsRequired: game.points,
          roundTimer: game.round,
          skipPenalty: game.skip_penalty,
          lastWordUnlimited: game.last_word_unlimited ?? false,
          lastWordAnyTeam: game.last_word_any_team ?? false,
        },
        currentTeamIndex: game.info.current_team_index || 0,
        currentRound: game.info.current_round || game.round,
        teamScores: Object.fromEntries(
          game.info.teams.map((team) => [team.name, team.score]),
        ),
        wordsUsed: [...game.words_guessed, ...game.words_skipped],
        currentWordIndex: game.words_guessed.length + game.words_skipped.length,
        roundStartTime: null,
        roundEndTime: null,
        isRoundActive: false,
        isPaused: false,
        roundResults: [
          ...game.words_guessed.map((word) => ({ word, guessed: true })),
          ...game.words_skipped.map((word) => ({ word, guessed: false })),
        ],
      };
      onResumeGame(gameState, game.id);
    } catch (err) {
      setError(friendlyError(err, t));
    }
  };

  if (selectedGame) {
    return (
      <div className="mx-auto w-full max-w-4xl rounded-game bg-card p-6 shadow-sm md:p-8">
        <div className="mb-6 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSelectedGame(null)}
            className="rounded-game border border-text/15 bg-text/[0.06] px-4 py-2 font-semibold text-text transition hover:bg-text/10"
          >
            {t.gh_backToGames}
          </button>
        </div>

        <div className="space-y-6">
          <div>
            <h1 className="mb-2 text-3xl font-bold text-text">
              {t.gh_gameDetails}
            </h1>
            <div className="flex flex-wrap items-center gap-4 text-text/80">
              <span>{t.gh_theme(selectedGame.theme.name)}</span>
              <span>
                {t.gh_language(selectedGame.theme.language.toUpperCase())}
              </span>
              <span>{t.gh_pointsRequired(selectedGame.points)}</span>
              <span>{t.gh_skipPenalty(selectedGame.skip_penalty)}</span>
            </div>
            <div className="mt-2 text-text/60">
              {t.gh_started(formatDate(selectedGame.started_at))}
              {selectedGame.ended_at && (
                <span className="ml-4">
                  {t.gh_ended(formatDate(selectedGame.ended_at))}
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <h2 className="mb-4 text-xl font-semibold text-text">
                {t.gh_teams}
              </h2>
              <div className="rounded-game border border-text/10 bg-text/[0.04] p-4">
                {selectedGame.info?.teams &&
                selectedGame.info.teams.length > 0 ? (
                  selectedGame.info.teams.map((team, index) => (
                    <div key={index} className="mb-2 text-text/80">
                      {t.gh_teamScore(team.name, team.score)}
                    </div>
                  ))
                ) : (
                  <div className="text-text/60">{t.gh_noTeams}</div>
                )}
              </div>
            </div>

            <div>
              <h2 className="mb-4 text-xl font-semibold text-text">
                {t.gh_gameStatus}
              </h2>
              <div className="rounded-game border border-text/10 bg-text/[0.04] p-4">
                <div className="mb-2 text-text/80">
                  {t.gh_currentRound(
                    selectedGame.info?.current_round || selectedGame.round,
                  )}
                </div>
                <div className="mb-2 text-text/80">
                  {t.gh_currentTeam(
                    selectedGame.info?.teams &&
                      selectedGame.info.current_team_index !== undefined
                      ? selectedGame.info.teams[
                          selectedGame.info.current_team_index
                        ]?.name || "Unknown"
                      : "Unknown",
                  )}
                </div>
                <div className="mb-2 text-text/80">
                  {selectedGame.ended_at ? t.gh_completed : t.gh_inProgress}
                </div>
              </div>
            </div>
          </div>

          {!selectedGame.ended_at && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => handleResumeGame(selectedGame)}
                className="rounded-game bg-success px-6 py-2 font-semibold text-white transition hover:opacity-90"
              >
                {t.gh_resumeGame}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-4xl rounded-game bg-card p-8 shadow-sm">
        <div className="space-y-4" aria-label={t.gh_loading}>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="animate-pulse rounded-game border border-text/10 bg-text/[0.04] p-4">
              <div className="h-4 w-1/2 rounded bg-text/[0.1]" />
              <div className="mt-3 h-3 w-1/3 rounded bg-text/[0.08]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-4xl rounded-game bg-card p-8 shadow-sm">
        <div className="mb-4 text-center text-error">{error}</div>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-game border border-text/15 bg-text/[0.06] px-6 py-2 font-semibold text-text transition hover:bg-text/10"
          >
            {t.gh_back}
          </button>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="rounded-game bg-success px-6 py-2 font-semibold text-white transition hover:opacity-90"
          >
            {t.err_retry}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl rounded-game bg-card p-6 shadow-sm md:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-text">{t.gh_title}</h1>
        <button
          type="button"
          onClick={onBack}
          className="rounded-game border border-text/15 bg-text/[0.06] px-4 py-2 font-semibold text-text transition hover:bg-text/10"
        >
          {t.gh_back}
        </button>
      </div>

      {games.length === 0 ? (
        <EmptyState icon="🕹️" message={t.gh_noGames} actionLabel={t.gh_emptyAction} onAction={onBack} />
      ) : (
        <div className="space-y-4">
          {games.map((game) => (
            <div
              key={game.id}
              role="button"
              tabIndex={0}
              className="cursor-pointer rounded-game border border-text/10 bg-text/[0.04] p-4 transition hover:border-success/40 hover:bg-text/[0.07]"
              onClick={() => handleViewDetails(game)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleViewDetails(game);
                }
              }}
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <h3 className="mb-2 font-semibold text-text">
                    {game.theme.name}
                  </h3>
                  <div className="mb-2 text-sm text-text/60">
                    {t.gh_language(game.theme.language.toUpperCase())}
                  </div>
                  <div className="text-sm text-text/60">
                    {t.gh_started(formatDate(game.started_at))}
                    {game.ended_at && (
                      <span className="ml-4">
                        {t.gh_ended(formatDate(game.ended_at))}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-sm text-text/80">
                    {t.gh_pointsRequired(game.points)}
                  </div>
                  <div className="text-sm text-text/80">
                    {t.gh_roundTime(game.round)}
                  </div>
                  <div className="text-sm text-text/80">
                    {t.gh_skipPenalty(game.skip_penalty)}
                  </div>
                  <div
                    className={`text-sm ${game.ended_at ? "text-success" : "text-error"}`}
                  >
                    {game.ended_at ? t.gh_completed : t.gh_inProgress}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
