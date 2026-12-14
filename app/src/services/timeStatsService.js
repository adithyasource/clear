import { listen } from "@tauri-apps/api/event";
import { produce } from "solid-js/store";
import { writeUpdateData } from "@/services/libraryService.js";
import { libraryData, setLibraryData } from "@/stores/libraryStore.js";
import { triggerToast } from "@/stores/toastStore.js";
import { logError } from "@/utils/errorHandling";

// playtime for every game, kept inside the game itself:
//
//   games[id].timeStats = {
//     sessions: [{ startedAt, endedAt, seconds, cpuSeconds, processes, game }]
//   }
//
// one entry per timed session, appended when f91 hands back a report.

function normalize(value) {
  return (value ?? "").toString().trim().toLowerCase();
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

// appends the finished session to every game it belongs to and saves
export async function recordSession(report) {
  if (!report) return;

  const session = toSession(report);
  if (!session.seconds && !session.cpuSeconds) return;

  const ids = Object.entries(libraryData.games ?? {})
    .filter(([, game]) => matchesSession(game, report))
    .map(([id]) => id);

  if (!ids.length) return;

  setLibraryData(
    produce((data) => {
      for (const id of ids) {
        const game = data.games[id];
        if (!game) continue;

        const stats = game.timeStats ?? { sessions: [] };
        // the same report can arrive twice; keep one copy of it
        const duplicate = stats.sessions.some(
          (existing) => existing.endedAt === session.endedAt && existing.seconds === session.seconds,
        );
        if (!duplicate) {
          stats.sessions.push(session);
        }
        game.timeStats = stats;
      }
    }),
  );

  await writeUpdateData();
}

// registered once, at startup
let registered;
export function listenForReports() {
  if (registered) return registered;

  registered = listen("f91:report", (event) => {
    recordSession(event.payload).catch((err) => logError("timeStats.recordSession", err));
  });

  listen("f91:error", (event) => {
    const message = String(event.payload ?? "the game could not be started");
    logError("f91.launch", new Error(message));
    triggerToast(message);
  }).catch((err) => logError("timeStats.listen", err));

  return registered;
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

export function secondsThisWeek(game, now = new Date()) {
  const weekStart = startOfWeek(now).getTime();
  return (game?.timeStats?.sessions ?? [])
    .filter((session) => Date.parse(session.endedAt ?? session.startedAt) >= weekStart)
    .reduce((sum, session) => sum + (session.seconds ?? 0), 0);
}

// "12.4h", "48m", "0m"
export function formatHours(seconds) {
  if (!seconds || seconds < 60) return "0m";
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  return `${(seconds / 3600).toFixed(1)}h`;
}
