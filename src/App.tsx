import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "./contexts/LocaleContext";
import { useTheme } from "./hooks/useTheme";
import CreateTheme from "./components/CreateTheme";
import EditTheme from "./components/EditTheme";
import GameHistory from "./components/GameHistory";
import GamePlay from "./components/GamePlay";
import Login from "./components/Login";
import RoundResults from "./components/RoundResults";
import Rules from "./components/Rules";
import ThemeDetails from "./components/ThemeDetails";
import ThemeSelection from "./components/ThemeSelection";
import type { GameSettings, GameState, User } from "./types";
import { checkWinCondition, initializeGameState } from "./utils/game";
import { createGame, updateGame } from "./utils/games";
import {
  createLocalGame,
  isLocalGameId,
  syncLocalGames,
  updateLocalGame,
} from "./utils/localGames";
import {
  clearOAuthCallback,
  clearStoredToken,
  deleteAccount,
  exchangeOAuthCode,
  exchangeTelegramInitData,
  getCurrentUser,
  setUnauthorizedHandler,
} from "./utils/oauth";
import { storage } from "./utils/storage";
import { teamColor } from "./utils/teamColors";

const screenTransition = { ease: "easeInOut" as const, duration: 0.2 };

function getDeepLinkThemeId(): number | null {
  // GitHub Pages 404 hack: direct URL gets redirected to /?redirect=%2FTAG%2Ftheme%2F29%2F
  const redirect = new URLSearchParams(window.location.search).get('redirect');
  const pathToCheck = redirect ?? window.location.pathname;
  const match = pathToCheck.match(/\/theme\/(\d+)\/?$/);
  return match ? parseInt(match[1], 10) : null;
}

const PENDING_THEME_KEY = 'tag_pending_theme_id';

function consumePendingThemeId(): number | null {
  const stored = sessionStorage.getItem(PENDING_THEME_KEY);
  if (stored) {
    sessionStorage.removeItem(PENDING_THEME_KEY);
    const id = parseInt(stored, 10);
    return isNaN(id) ? null : id;
  }
  return null;
}

type AppScreen =
  | "login"
  | "theme-selection"
  | "theme-details"
  | "edit-theme"
  | "game-play"
  | "round-results"
  | "game-history"
  | "create-theme"
  | "rules";

const GAME_SCREENS: AppScreen[] = ["game-play", "round-results"];

interface HistoryState {
  screen: AppScreen;
  themeId?: number | null;
  idx: number;
}

function readHistoryState(): HistoryState | null {
  const state = window.history.state as HistoryState | null;
  return state && typeof state.screen === "string" ? state : null;
}

function App() {
  const { theme, toggle: toggleTheme } = useTheme();
  const { t, locale, setLocale } = useLocale();
  const initialUser = storage.getUser();
  const [screen, setScreen] = useState<AppScreen>(() => {
    const savedState = storage.getGameState();
    if (savedState) return "game-play";
    if (getDeepLinkThemeId()) return "theme-details";
    return "theme-selection";
  });
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const [loginReturnScreen, setLoginReturnScreen] =
    useState<AppScreen>("theme-selection");
  const [user, setUser] = useState<User | null>(initialUser);
  const [selectedThemeId, setSelectedThemeId] = useState<number | null>(
    getDeepLinkThemeId(),
  );
  const selectedThemeIdRef = useRef(selectedThemeId);
  selectedThemeIdRef.current = selectedThemeId;

  // Every screen change goes through history so the browser back/forward buttons work.
  // Game screens never add entries on top of each other.
  const go = (
    next: AppScreen,
    opts: { themeId?: number | null; url?: string; replace?: boolean } = {},
  ) => {
    const current = readHistoryState();
    const hasTheme = next === "theme-details" || next === "edit-theme";
    const themeId = hasTheme
      ? (opts.themeId ?? selectedThemeIdRef.current)
      : null;
    const replace =
      opts.replace ||
      (GAME_SCREENS.includes(next) && GAME_SCREENS.includes(screenRef.current));
    const idx = current?.idx ?? 0;
    const state: HistoryState = {
      screen: next,
      themeId,
      idx: replace ? idx : idx + 1,
    };
    const url = opts.url ?? (hasTheme && themeId ? `/TAG/theme/${themeId}/` : "/TAG/");
    window.history[replace ? "replaceState" : "pushState"](state, "", url);
    setScreen(next);
  };

  const goBack = (fallback: () => void) => {
    if ((readHistoryState()?.idx ?? 0) > 0) window.history.back();
    else fallback();
  };
  const [gameState, setGameState] = useState<GameState | null>(() =>
    storage.getGameState(),
  );
  const [roundLastWord, setRoundLastWord] = useState<string | null>(null);
  // The last word was already guessed during the unlimited overtime
  const [roundLastWordGuessed, setRoundLastWordGuessed] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [, setGameId] = useState<string | null>(() => {
    // Generate or restore game ID
    const saved = localStorage.getItem("tag_current_game_id");
    return saved || null;
  });

  // Hide header buttons during round results confirmation and active rounds, but show before rounds start
  const hideHeaderButtons =
    screen === "round-results" ||
    (screen === "game-play" && gameState?.isRoundActive);

  // Helper function to update game via API
  const updateGameViaAPI = async (gameState: GameState) => {
    try {
      const gameId = localStorage.getItem("tag_current_game_id");
      if (!gameId) return;

      // Convert round results to words_guessed and words_skipped arrays
      const wordsGuessed: string[] = [];
      const wordsSkipped: string[] = [];

      gameState.roundResults.forEach((result) => {
        if (result.guessed) {
          wordsGuessed.push(result.word);
        } else {
          wordsSkipped.push(result.word);
        }
      });

      const updateData = {
        info: {
          teams: Object.entries(gameState.teamScores).map(([name, score]) => ({
            name,
            score,
          })),
          current_team_index: gameState.currentTeamIndex,
          current_round: gameState.currentRound,
        },
        words_guessed: wordsGuessed,
        words_skipped: wordsSkipped,
      };

      if (isLocalGameId(gameId)) {
        updateLocalGame(gameId, updateData);
        return;
      }
      await updateGame(parseInt(gameId), updateData);
    } catch (error) {
      console.error("Failed to update game via API:", error);
      // Don't block gameplay if API update fails
    }
  };

  useEffect(() => {
    if (!readHistoryState()) {
      window.history.replaceState(
        { screen: screenRef.current, themeId: selectedThemeIdRef.current, idx: 0 },
        "",
        window.location.href,
      );
    }

    const onPopState = (e: PopStateEvent) => {
      const state = e.state as HistoryState | null;
      if (GAME_SCREENS.includes(screenRef.current)) {
        // Leaving a game with the back button would strand it; stay on the game screen
        window.history.pushState(
          { screen: screenRef.current, themeId: null, idx: (state?.idx ?? 0) + 1 },
          "",
          "/TAG/",
        );
        return;
      }
      const deepId = state ? null : getDeepLinkThemeId();
      let next: AppScreen = state?.screen ?? (deepId ? "theme-details" : "theme-selection");
      if (GAME_SCREENS.includes(next) || (next === "edit-theme" && !state?.themeId)) {
        next = "theme-selection";
      }
      const themeId = state?.themeId ?? deepId;
      if (themeId) setSelectedThemeId(themeId);
      setScreen(next);
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Replace ?redirect=/TAG/theme/29/ with the clean canonical URL on first load.
  useEffect(() => {
    const redirect = new URLSearchParams(window.location.search).get('redirect');
    if (redirect) {
      const match = redirect.match(/\/theme\/(\d+)\/?$/);
      if (match) {
        window.history.replaceState(window.history.state, '', `/TAG/theme/${match[1]}/`);
      }
    }
  }, []);

  useEffect(() => {
    const handleAuthStartup = async () => {
      const telegram = (window as any).Telegram?.WebApp;
      const initData = telegram?.initData;

      if (initData) {
        try {
          telegram.ready();
          telegram.expand();

          await exchangeTelegramInitData(initData);
          const userData = getCurrentUser();
          if (userData) {
            storage.saveUser(userData);
            setUser(userData);
            const pendingId = consumePendingThemeId() ?? getDeepLinkThemeId();
            if (pendingId) {
              setSelectedThemeId(pendingId);
              go("theme-details", { themeId: pendingId, replace: true });
            } else go("theme-selection", { replace: true });
          }
          return;
        } catch (err) {
          console.error("Telegram auth failed:", err);
          return;
        }
      }

      // Handle OAuth callback from backend redirect
      const urlParams = new URLSearchParams(window.location.search);
      const code = urlParams.get("code");

      if (!code) {
        // No code, check if we have a stored token
        const userData = getCurrentUser();
        if (userData) {
          storage.saveUser(userData);
          setUser(userData);
        }
        return;
      }

      try {
        await exchangeOAuthCode(code);
        clearOAuthCallback();
        const userData = getCurrentUser();
        if (userData) {
          storage.saveUser(userData);
          setUser(userData);
          const pendingId = consumePendingThemeId() ?? getDeepLinkThemeId();
          if (pendingId) {
            setSelectedThemeId(pendingId);
            go("theme-details", { themeId: pendingId, replace: true });
          } else go("theme-selection", { replace: true });
        }
      } catch (err) {
        console.error("OAuth exchange failed:", err);
        go("login", { replace: true });
      }
    };

    handleAuthStartup();
  }, []);

  useEffect(() => {
    // Lock body scrolling when a game is in progress to prevent iOS bouncing/scroll
    if (hideHeaderButtons) {
      const scrollY = window.scrollY || window.pageYOffset;
      // Fix body to prevent scrolling/bounce on iOS
      document.body.style.position = "fixed";
      document.body.style.top = `-${scrollY}px`;
      document.body.style.left = "0";
      document.body.style.right = "0";
      document.body.style.width = "100%";
      document.body.style.overflow = "hidden";
      return () => {
        // restore
        document.body.style.position = "";
        document.body.style.top = "";
        document.body.style.left = "";
        document.body.style.right = "";
        document.body.style.width = "";
        document.body.style.overflow = "";
        window.scrollTo(0, scrollY);
      };
    }
    return;
  }, [hideHeaderButtons]);

  useEffect(() => {
    // Upload games played as guest or offline once signed in, and retry when back online
    if (!user) return;
    const sync = () => {
      void syncLocalGames();
    };
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, [user]);

  useEffect(() => {
    if (gameState) {
      storage.saveGameState(gameState);
      // TODO: Save to backend via API when backend is ready
    }
  }, [gameState]);

  const handleLogout = () => {
    clearStoredToken();
    storage.clearUser();
    storage.clearGameState();
    localStorage.removeItem("tag_current_game_id");
    sessionStorage.removeItem(PENDING_THEME_KEY);
    setUser(null);
    setGameState(null);
    go("theme-selection", { replace: true });
  };

  const requestLogin = () => {
    if (screen === "theme-details" && selectedThemeId) {
      sessionStorage.setItem(PENDING_THEME_KEY, String(selectedThemeId));
    }
    if (screen !== "login") setLoginReturnScreen(screen);
    go("login");
  };

  const handleLoginBack = () => {
    if (readHistoryState()?.screen === "login" && (readHistoryState()?.idx ?? 0) > 0) {
      window.history.back();
    } else {
      go(loginReturnScreen, { replace: true });
    }
  };

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount();
      setShowDeleteDialog(false);
      handleLogout();
    } catch {
      setDeleteError(t.nav_deleteAccountFailed);
    } finally {
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    setUnauthorizedHandler(handleLogout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGameStart = async (settings: GameSettings) => {
    const gameData = {
      theme_id: settings.theme.id,
      difficulty: settings.difficulty,
      started_at: new Date().toISOString(),
      ended_at: null,
      points: settings.pointsRequired,
      round: settings.roundTimer,
      skip_penalty: settings.skipPenalty,
      last_word_unlimited: !!settings.lastWordUnlimited,
      last_word_any_team: !!settings.lastWordAnyTeam,
      info: {
        teams: settings.selectedTeams.map((team) => ({
          name: team,
          score: 0,
        })),
        current_team_index: 0,
        current_round: 0,
      },
    };

    // Guests and offline players keep the game locally until they sign in
    let gameId: string;
    try {
      if (!user) throw new Error("Guest game");
      gameId = (await createGame(gameData)).id.toString();
    } catch (error) {
      if (user) console.error("Failed to create game:", error);
      gameId = createLocalGame(gameData);
    }
    setGameId(gameId);
    localStorage.setItem("tag_current_game_id", gameId);

    // Ensure round timer respects minimum (15s), clamp difficulty, and coerce skipPenalty to boolean
    const safeSettings = {
      ...settings,
      roundTimer: Math.max(settings.roundTimer, 15),
      difficulty: Math.max(1, Math.min(settings.difficulty, 5)),
      skipPenalty: !!settings.skipPenalty,
      lastWordUnlimited: !!settings.lastWordUnlimited,
      lastWordAnyTeam: !!settings.lastWordAnyTeam,
    };
    setGameState(initializeGameState(safeSettings));
    go("game-play");
  };

  const handleRoundEnd = (
    results: { word: string; guessed: boolean }[],
    lastWord?: string,
    lastWordGuessed = false,
  ) => {
    if (!gameState) return;
    // Ignore late or duplicate end signals if the game already has a winner
    // (for example a pending timeout firing after the round was already
    // confirmed) — in that case the game should have stopped.
    const existingWinners = checkWinCondition(gameState);
    if (existingWinners.length > 0) return;

    // (previous duplicate-guard removed) process incoming results

    // If no words were processed and there's no last word to credit,
    // advance to the next team immediately so the same team does not keep playing.
    if (results.length === 0 && !lastWord) {
      const updatedState = { ...gameState };
      // advance team
      updatedState.currentTeamIndex =
        (updatedState.currentTeamIndex + 1) %
        updatedState.settings.selectedTeams.length;
      if (updatedState.currentTeamIndex === 0) {
        updatedState.currentRound += 1;
      }
      updatedState.roundResults = [];
      updatedState.isRoundActive = false;
      updatedState.roundStartTime = null;
      updatedState.currentWordIndex = 0;

      setGameState(updatedState);
      updateGameViaAPI(updatedState);
      go("game-play");
      return;
    }

    // Otherwise, show round results for the team to confirm their answers.
    // The winner check must run only after the team confirms in
    // `handleRoundResultsConfirm`.
    setRoundLastWord(lastWord ?? null);
    setRoundLastWordGuessed(lastWord ? lastWordGuessed : false);
    setGameState({ ...gameState, roundResults: results });
    go("round-results");
  };

  const handleRoundResultsConfirm = (
    finalResults: { word: string; guessed: boolean }[],
    lastWordTeam: string | null,
  ) => {
    if (!gameState) return;

    const updatedState = { ...gameState };
    const currentTeam =
      gameState.settings.selectedTeams[gameState.currentTeamIndex];
    let scoreChange = 0;

    finalResults.forEach((result) => {
      if (result.guessed) {
        scoreChange += 1;
      } else if (gameState.settings.skipPenalty) {
        // coerce to boolean in case settings were stored with non-boolean values
        scoreChange -= 1;
      }
    });

    // Last word: +1 for the chosen team if guessed, no penalty and not tracked if not guessed.
    // Without the "any team" option only the playing team can get the point.
    const resultsForAPI = [...finalResults];
    const lastWordScorer =
      lastWordTeam !== null &&
      lastWordTeam in updatedState.teamScores &&
      (gameState.settings.lastWordAnyTeam || lastWordTeam === currentTeam)
        ? lastWordTeam
        : null;
    if (lastWordScorer && roundLastWord) {
      updatedState.wordsUsed.push(roundLastWord);
      resultsForAPI.push({ word: roundLastWord, guessed: true });
    }
    setRoundLastWord(null);
    setRoundLastWordGuessed(false);

    updatedState.teamScores[currentTeam] += scoreChange;
    if (lastWordScorer && roundLastWord) {
      updatedState.teamScores[lastWordScorer] += 1;
    }
    updatedState.wordsUsed.push(...finalResults.map((r) => r.word));

    // Check if win condition is reached after updating score
    const winners = checkWinCondition(updatedState);

    if (winners.length > 0) {
      // Game ends - show winner screen immediately
      // Update API with final state before clearing
      const tempStateForAPI = { ...updatedState, roundResults: resultsForAPI };
      updateGameViaAPI(tempStateForAPI);

      storage.clearGameState();
      setGameState(updatedState);
      go("game-play"); // Will show winner screen
      return;
    }

    // Move to next team BEFORE updating API
    updatedState.currentTeamIndex =
      (updatedState.currentTeamIndex + 1) %
      updatedState.settings.selectedTeams.length;

    // Only increment round when all teams have had their turn (back to first team)
    if (updatedState.currentTeamIndex === 0) {
      updatedState.currentRound += 1;
    }

    updatedState.roundResults = [];
    updatedState.isRoundActive = false;
    updatedState.roundStartTime = null;
    updatedState.currentWordIndex = 0;

    // Update game via API with the round results AFTER moving to next team
    const tempStateForAPI = { ...updatedState, roundResults: resultsForAPI };
    updateGameViaAPI(tempStateForAPI);

    setGameState(updatedState);
    go("game-play");
  };

  const handleGameEnd = async () => {
    if (gameState) {
      // Mark game as ended via API
      try {
        const gameId = localStorage.getItem("tag_current_game_id");
        if (gameId) {
          // Convert final team scores to the expected format
          const teams = Object.entries(gameState.teamScores).map(
            ([name, score]) => ({
              name,
              score,
            }),
          );

          // Convert round results to words_guessed and words_skipped
          const wordsGuessed: string[] = [];
          const wordsSkipped: string[] = [];

          gameState.roundResults.forEach((result) => {
            if (result.guessed) {
              wordsGuessed.push(result.word);
            } else {
              wordsSkipped.push(result.word);
            }
          });

          const endData = {
            info: {
              teams,
              current_team_index: gameState.currentTeamIndex,
              current_round: gameState.currentRound,
            },
            words_guessed: wordsGuessed,
            words_skipped: wordsSkipped,
            ended_at: new Date().toISOString(),
          };
          if (isLocalGameId(gameId)) updateLocalGame(gameId, endData);
          else await updateGame(parseInt(gameId), endData);
        }
      } catch (error) {
        console.error("Failed to end game via API:", error);
      }
    }

    storage.clearGameState();
    localStorage.removeItem("tag_current_game_id");
    setGameState(null);
    setGameId(null);
    go("theme-selection", { replace: true });
  };

  return (
    <div
      className={`${
        hideHeaderButtons ? "h-dvh overflow-hidden p-2" : "min-h-dvh p-4"
      } w-full flex items-center justify-center bg-transparent`}
    >
      <div
        className={`w-full max-w-4xl mx-auto ${
          hideHeaderButtons ? "h-full" : ""
        }`}
      >
        {screen !== "login" && (
          <div className="mb-4 text-text">
            <div className="flex items-center justify-between gap-2">
              {/* Language pill — left */}
              <button
                type="button"
                onClick={() => setLocale(locale === "en" ? "ru" : "en")}
                aria-label="Switch language"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-text/15 bg-text/[0.07] text-base transition-colors hover:bg-text/[0.12]"
              >
                {locale === "en" ? "🇬🇧" : "🇷🇺"}
              </button>

              {/* User info — center */}
              <div className="flex items-center gap-3">
                {user?.picture && (
                  <img
                    src={user.picture}
                    alt={t.nav_profileAlt}
                    className="h-8 w-8 rounded-full border-2 border-text/15"
                  />
                )}
                {user && (
                  <div className="text-left">
                    <div className="text-sm font-semibold text-text">
                      {user.username}
                    </div>
                    {user.email ? (
                      <div className="text-sm text-text/80">{user.email}</div>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Dark mode toggle — right */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={t.nav_toggleDark}
                className="relative flex h-7 w-14 items-center rounded-full border border-text/15 bg-text/[0.07] px-1 transition-colors hover:bg-text/[0.12]"
              >
                <span className="absolute left-1.5 text-xs">☀️</span>
                <span className="absolute right-1.5 text-xs">🌙</span>
                <span
                  className={`relative z-10 h-5 w-5 rounded-full bg-card shadow transition-transform duration-300 ${
                    theme === "dark" ? "translate-x-7" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {!hideHeaderButtons && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 md:gap-3">
                <button
                  type="button"
                  onClick={() => {
                    go("theme-selection");
                  }}
                  className={`rounded-game px-4 py-2 text-sm font-semibold transition md:text-base ${
                    screen === "theme-selection"
                      ? "cursor-default bg-success text-white"
                      : "border border-text/15 bg-card text-text shadow-sm hover:border-success/40"
                  }`}
                  disabled={screen === "theme-selection"}
                >
                  {t.nav_home}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!user) return requestLogin();
                    go("game-history");
                  }}
                  className={`rounded-game px-4 py-2 text-sm font-semibold transition md:text-base ${
                    screen === "game-history"
                      ? "cursor-default bg-success text-white"
                      : "border border-text/15 bg-card text-text shadow-sm hover:border-success/40"
                  }`}
                  disabled={screen === "game-history"}
                >
                  {t.nav_history}
                </button>

                <button
                  type="button"
                  onClick={() => go("rules")}
                  className={`rounded-game px-4 py-2 text-sm font-semibold transition md:text-base ${
                    screen === "rules"
                      ? "cursor-default bg-success text-white"
                      : "border border-text/15 bg-card text-text shadow-sm hover:border-success/40"
                  }`}
                  disabled={screen === "rules"}
                >
                  {t.nav_rules}
                </button>

                {user ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-game bg-error px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 md:text-base"
                  >
                    {t.nav_logout}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={requestLogin}
                    className="rounded-game bg-success px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 md:text-base"
                  >
                    {t.nav_login}
                  </button>
                )}
              </div>
            )}

            {!hideHeaderButtons && (
              <div className="mt-2 flex items-center justify-center gap-2 text-xs text-text/60">
                <a href="/TAG/privacy.html" target="_blank" rel="noopener" className="hover:underline">
                  {t.nav_privacyPolicy}
                </a>
                {user && (
                  <>
                    <span aria-hidden>•</span>
                    <button
                      type="button"
                      onClick={() => { setDeleteError(null); setShowDeleteDialog(true); }}
                      className="text-error hover:underline"
                    >
                      {t.nav_deleteAccount}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {showDeleteDialog && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
          >
            <div className="w-full max-w-md rounded-game border border-text/15 bg-card p-6 text-text shadow-lg">
              <h2 id="delete-account-title" className="mb-3 text-xl font-bold">{t.nav_deleteAccountTitle}</h2>
              <p className="mb-4 text-sm text-text/80">{t.nav_deleteAccountBody}</p>
              {deleteError && <p className="mb-3 text-sm text-error">{deleteError}</p>}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowDeleteDialog(false)}
                  disabled={isDeleting}
                  className="flex-1 rounded-game border border-text/15 bg-text/[0.06] px-4 py-2 font-semibold transition hover:bg-text/10 disabled:opacity-50"
                >
                  {t.ct_cancel}
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  disabled={isDeleting}
                  className="flex-1 rounded-game bg-error px-4 py-2 font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                >
                  {isDeleting ? t.login_loading : t.nav_deleteAccountConfirm}
                </button>
              </div>
            </div>
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={screen}
            className={hideHeaderButtons ? "h-full" : ""}
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            transition={screenTransition}
          >
            {screen === "login" && (
              <Login onBack={handleLoginBack} />
            )}
            {screen === "theme-selection" && (
              <ThemeSelection
                key={user ? "member" : "guest"}
                user={user}
                resumeGame={
                  gameState && checkWinCondition(gameState).length === 0
                    ? {
                        themeName: gameState.settings.theme.name,
                        round: gameState.currentRound,
                        onResume: () =>
                          go(
                            gameState.roundResults.length > 0
                              ? "round-results"
                              : "game-play",
                          ),
                      }
                    : undefined
                }
                onCreateTheme={() =>
                  user ? go("create-theme") : requestLogin()
                }
                onThemeDetails={(themeId) => {
                  setSelectedThemeId(themeId);
                  go("theme-details", { themeId });
                }}
              />
            )}
            {screen === "theme-details" && selectedThemeId && (
              <ThemeDetails
                user={user}
                onLogin={requestLogin}
                onStart={handleGameStart}
                themeId={selectedThemeId}
                onBack={(filters) =>
                  goBack(() => {
                    const search = filters?.toString() ? `?${filters.toString()}` : "";
                    go("theme-selection", { url: `/TAG/${search}`, replace: true });
                  })
                }
                onEdit={() => go("edit-theme")}
              />
            )}
            {screen === "edit-theme" && user && selectedThemeId && (
              <EditTheme
                user={user}
                themeId={selectedThemeId}
                onBack={() => goBack(() => go("theme-details", { replace: true }))}
                onSaved={() => goBack(() => go("theme-details", { replace: true }))}
              />
            )}
            {screen === "create-theme" && user && (
              <CreateTheme
                user={user}
                onBack={() => goBack(() => go("theme-selection", { replace: true }))}
              />
            )}
            {screen === "game-play" && gameState && (
              <GamePlay
                gameState={gameState}
                setGameState={setGameState}
                onRoundEnd={handleRoundEnd}
                onGameEnd={handleGameEnd}
              />
            )}
            {screen === "round-results" && gameState && (
              <RoundResults
                results={gameState.roundResults}
                skipPenalty={Boolean(gameState.settings.skipPenalty)}
                teamName={gameState.settings.selectedTeams[gameState.currentTeamIndex]}
                teamColor={teamColor(gameState.currentTeamIndex)}
                currentScore={
                  gameState.teamScores[
                    gameState.settings.selectedTeams[gameState.currentTeamIndex]
                  ] ?? 0
                }
                lastWord={roundLastWord ?? undefined}
                lastWordInitialGuessed={roundLastWordGuessed}
                lastWordAnyTeam={Boolean(gameState.settings.lastWordAnyTeam)}
                teams={gameState.settings.selectedTeams.map((name, i) => ({
                  name,
                  color: teamColor(i),
                }))}
                onConfirm={handleRoundResultsConfirm}
              />
            )}
            {screen === "game-history" && user && (
              <GameHistory
                onBack={() => goBack(() => go("theme-selection", { replace: true }))}
                onResumeGame={(gameState, gameId) => {
                  setGameId(gameId.toString());
                  localStorage.setItem(
                    "tag_current_game_id",
                    gameId.toString(),
                  );
                  setGameState(gameState);
                  go("game-play");
                }}
              />
            )}
            {screen === "rules" && <Rules />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export default App;
