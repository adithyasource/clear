import { exists } from "@tauri-apps/plugin-fs";
import { missingGames, setMissingGames } from "@/stores/gameFileStore";
import { libraryData } from "@/stores/libraryStore";
import { logError } from "@/utils/errorHandling";

export async function checkGameFile(gameId) {
  const gameLocation = libraryData.games[gameId]?.gameLocation;

  let missing = false;

  if (!gameLocation) {
    missing = true;
  }

  try {
    missing = !(await exists(gameLocation));
  } catch (err) {
    await logError("gameFileService.checkGameFile", err);
  }

  setMissingGames((games) => {
    const nextGames = { ...games };

    if (missing) {
      nextGames[gameId] = true;
    } else {
      delete nextGames[gameId];
    }

    return nextGames;
  });
}

export async function checkGameFiles() {
  setMissingGames({});

  for (const gameId in libraryData.games) {
    await checkGameFile(gameId);
  }
}
