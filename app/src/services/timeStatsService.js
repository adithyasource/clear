import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { produce } from "solid-js/store";
import { dataFileWrite } from "@/data/storage/fileStorage.js";
import { writeUpdateData } from "@/services/libraryService.js";
import { libraryData, setLibraryData } from "@/stores/libraryStore.js";
import { triggerToast } from "@/stores/toastStore.js";
import { logError } from "@/utils/errorHandling";

// how often a running session is written back to data.json
const LIVE_WRITE_INTERVAL = 1_000;

// lower case, and one separator: a location typed with "/" still has to match a
// path that f91 reports with "\"
function normalize(value) {
  return (value ?? "").toString().trim().toLowerCase().replaceAll("/", "\\");
}

// a session belongs to a game when the launcher id in its location appears in
// the report, when the executable that was timed is the one this game points at,
// or when both agree on the name
export function matchesSession(game, report) {
  if (!game || !report) return false;

  const location = normalize(game.gameLocation);

  // steam://rungameid/220 and the epic launcher uri both carry the id
  const appId = normalize(report.game?.appId);
  if (appId && location.includes(appId)) return true;

  const root = report.processes?.[0] ?? {};

  // the executable that was timed is exactly the one this game points at
  const path = normalize(root.path || report.game?.path);
  if (path && location === path) return true;

  // a path, or a shortcut to one: "...\tlou-i.exe - Shortcut.lnk"
  const exe = normalize(root.exe || report.game?.exe);
  if (exe && location.includes(exe)) return true;

  // manual entries and shortcuts: trust the name when it is on both sides
  const name = normalize(report.game?.name);
  return Boolean(name) && name === normalize(game.name);
}

function secondsSince(startedAt, now = new Date()) {
  const start = Date.parse(startedAt);
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.round((now.getTime() - start) / 1000));
}

// the shape that gets written into the library data
function toSession(report) {
  const startedAt = report.startedAt ?? null;
  const endedAt = report.endedAt ?? startedAt;
  return {
    startedAt,
    endedAt,
    seconds: Math.max(0, Math.round(report.durationSeconds ?? 0)),
    cpuSeconds: Math.round((report.cpuSeconds ?? 0) * 10) / 10,
    processes: report.processCount ?? report.processes?.length ?? 0,
    game: report.game?.name ?? "",
  };
}

// true when `live` is the running copy of the session `report` finishes
function sameSession(live, report) {
  if (live.sessionId != null && report.id != null) return live.sessionId === report.id;
  return Boolean(live.startedAt) && live.startedAt === (report.startedAt ?? null);
}

// ------------------------------------------------- one game's session list
//
// these four work on a plain array and are what the store glue below calls, so
// the rules can be read (and tested) without any store in the way

// true while the session has not ended yet
function isRunning(session) {
  return session?.endedAt == null;
}

// the running session announced by a `session_started` event
export function addLiveSession(sessions, event) {
  if (event?.event !== "session_started") return false;

  const session = event.session;
  if (!session) return false;

  const startedAt = session.startedAt ?? event.at;
  const known = sessions.some(
    (existing) => isRunning(existing) && existing.startedAt === startedAt && existing.rootPid === session.rootPid,
  );
  if (known) return false;

  sessions.push({
    sessionId: session.id ?? null,
    rootPid: session.rootPid ?? null,
    startedAt,
    endedAt: null,
    seconds: 0,
    cpuSeconds: 0,
    processes: session.processes?.length ?? 0,
    game: session.game?.name ?? "",
    updatedAt: startedAt,
  });
  return true;
}

// moves every running session forward; true when something moved
export function advanceLiveSessions(sessions, now = new Date()) {
  let changed = false;

  for (const session of sessions) {
    if (!isRunning(session)) continue;

    const seconds = secondsSince(session.startedAt, now);
    if (seconds <= (session.seconds ?? 0)) continue;

    session.seconds = seconds;
    session.updatedAt = now.toISOString();
    changed = true;
  }
  return changed;
}

// the finished session replaces its running copy; true when something changed
export function finalizeSession(sessions, report) {
  if (!report) return false;

  const session = toSession(report);
  if (!session.seconds && !session.cpuSeconds) return false;

  let changed = false;
  for (let index = sessions.length - 1; index >= 0; index -= 1) {
    if (isRunning(sessions[index]) && sameSession(sessions[index], report)) {
      sessions.splice(index, 1);
      changed = true;
    }
  }

  // the same report can arrive twice; keep one copy of it
  const duplicate = sessions.some(
    (existing) => existing.endedAt === session.endedAt && existing.seconds === session.seconds,
  );
  if (!duplicate) {
    sessions.push(session);
    changed = true;
  }
  return changed;
}

// a session without an `endedAt` belongs to a run that never finished: keep the
// seconds written last and close it, rather than waiting for a report that will
// never come. returns how many were closed
export function recoverSessions(sessions) {
  let recovered = 0;

  for (const session of sessions) {
    if (!isRunning(session)) continue;

    session.endedAt = session.updatedAt ?? session.startedAt;
    session.seconds = Math.max(session.seconds ?? 0, secondsSince(session.startedAt, new Date(session.endedAt)));
    recovered += 1;
  }
  return recovered;
}

// ------------------------------------------------------------- store glue

function gamesFor(report) {
  return Object.entries(libraryData.games ?? {})
    .filter(([, game]) => matchesSession(game, report))
    .map(([id]) => id);
}

// the library data is what has to hit the disk here, not the whole store: this
// runs every LIVE_WRITE_INTERVAL, so it stays quiet on the console
async function persist() {
  try {
    await dataFileWrite(libraryData);
  } catch (err) {
    await logError("timeStats.persist", err);
  }
}

// f91 announced a session: remember it now, so its time can be written as it grows
// (a `session_stopped` event carries the finished session too, so it is saved
// even if the final report never arrives)
export function startLiveSession(event) {
  if (event?.event === "session_stopped" && event.session) {
    finishSession(event.session);
    return;
  }
  if (event?.event !== "session_started") return;

  const session = event.session;
  if (!session) return;

  const ids = gamesFor({ game: session.game, processes: session.processes ?? [] });
  if (!ids.length) return;

  let changed = false;
  setLibraryData(
    produce((data) => {
      for (const id of ids) {
        const game = data.games[id];
        if (!game) continue;
        if (!game.timeStats) game.timeStats = { sessions: [] };
        if (addLiveSession(game.timeStats.sessions, event)) changed = true;
      }
    }),
  );

  if (changed) persist();
}

// the window was hidden/kept in the tray while playing: bring it back when the
// game ends so the updated playtime is on screen
async function bringWindowBack() {
  try {
    const win = getCurrentWindow();
    if ((await win.isVisible()) && !(await win.isMinimized())) return;
    await win.show();
    await win.unminimize();
    await win.setFocus();
  } catch (err) {
    await logError("timeStats.bringWindowBack", err);
  }
}

// the session f91 stopped is already over: swap the running copy for the real
// one and write it out right away
function finishSession(session) {
  if (session?.alive) return;

  const ids = gamesFor(session);
  if (!ids.length) return;

  let changed = false;
  setLibraryData(
    produce((data) => {
      for (const id of ids) {
        const game = data.games[id];
        if (!game) continue;
        if (!game.timeStats) game.timeStats = { sessions: [] };
        if (finalizeSession(game.timeStats.sessions, session)) changed = true;
      }
    }),
  );

  if (changed) persist();
  bringWindowBack();
}

// writes every running session's current time. also called before the window
// closes, so the last few seconds are not lost
export async function flushLiveSessions() {
  const now = new Date();
  let hasRunning = false;

  setLibraryData(
    produce((data) => {
      for (const game of Object.values(data.games ?? {})) {
        const sessions = game?.timeStats?.sessions;
        if (!sessions?.some(isRunning)) continue;
        hasRunning = true;
        advanceLiveSessions(sessions, now);
      }
    }),
  );

  // while something is running the file is rewritten on every tick, so
  // data.json always holds the latest playtime
  if (hasRunning) await persist();
}

// appends the finished session to every game it belongs to and saves
export async function recordSession(report) {
  if (!report) return;

  const ids = gamesFor(report);
  if (!ids.length) return;

  let changed = false;
  setLibraryData(
    produce((data) => {
      for (const id of ids) {
        const game = data.games[id];
        if (!game) continue;
        if (!game.timeStats) game.timeStats = { sessions: [] };
        if (finalizeSession(game.timeStats.sessions, report)) changed = true;
      }
    }),
  );

  if (changed) await writeUpdateData();
  bringWindowBack();
}

// close whatever the last run left open, at startup
export async function recoverLiveSessions() {
  let recovered = 0;

  setLibraryData(
    produce((data) => {
      for (const game of Object.values(data.games ?? {})) {
        recovered += recoverSessions(game?.timeStats?.sessions ?? []);
      }
    }),
  );

  if (recovered) {
    console.log(`timeStats: closed ${recovered} session(s) left running by the last run`);
    await persist();
  }
  return recovered;
}

// registered once, at startup
let started;
export function startTimeTracking() {
  if (started) return started;

  started = (async () => {
    await recoverLiveSessions();

    await listen("f91:event", (event) => {
      try {
        startLiveSession(event.payload);
      } catch (err) {
        logError("timeStats.startLiveSession", err);
      }
    });

    listen("f91:report", (event) => {
      recordSession(event.payload).catch((err) => logError("timeStats.recordSession", err));
    }).catch((err) => logError("timeStats.listen", err));

    listen("f91:error", (event) => {
      const message = String(event.payload ?? "the game could not be started");
      logError("f91.launch", new Error(message));
      triggerToast(message);
      bringWindowBack();
    }).catch((err) => logError("timeStats.listen", err));

    setInterval(() => {
      flushLiveSessions().catch((err) => logError("timeStats.flushLiveSessions", err));
    }, LIVE_WRITE_INTERVAL);
  })();

  return started;
}

// ---------------------------------------------------------------- reading it

export function totalSeconds(game) {
  return (game?.timeStats?.sessions ?? []).reduce((sum, session) => sum + (session.seconds ?? 0), 0);
}

// monday 00:00 of the current week, local time
function startOfWeek(now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

// true when playtime has been tracked for more than a week: until then a
// week's total just repeats the overall total, so the popup hides it
export function trackedOverAWeek(game, now = new Date()) {
  const cutoff = now.getTime() - 7 * 24 * 3600 * 1000;
  return (game?.timeStats?.sessions ?? []).some(
    (session) => Date.parse(session.startedAt ?? session.endedAt) <= cutoff,
  );
}

export function secondsThisWeek(game, now = new Date()) {
  const weekStart = startOfWeek(now).getTime();
  return (game?.timeStats?.sessions ?? [])
    .filter((session) => Date.parse(session.endedAt ?? session.startedAt) >= weekStart)
    .reduce((sum, session) => sum + (session.seconds ?? 0), 0);
}

// seconds of the session that is running right now, 0 when there is none
export function liveSeconds(game) {
  return (game?.timeStats?.sessions ?? []).filter(isRunning).reduce((sum, session) => sum + (session.seconds ?? 0), 0);
}

// true while this game has a session that is still running
export function isPlaying(game) {
  return (game?.timeStats?.sessions ?? []).some(isRunning);
}

// "12.4h", "48m", "0m"
export function formatHours(seconds) {
  if (!seconds || seconds < 60) return "0m";
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  return `${(seconds / 3600).toFixed(1)}h`;
}
