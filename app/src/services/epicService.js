import { invoke } from "@tauri-apps/api/core";
import { epicGameLogo } from "../data/api/sgdbAssets";
import { logError } from "../utils/errorHandling";

export async function getInstalledEpicGames(onGame) {
  let games;

  try {
    games = await invoke("read_epic_games");
  } catch (err) {
    await logError("epicService.getInstalledEpicGames", err);
    return;
  }

  // small batches so a big library doesn't flood the api
  for (let i = 0; i < games.length; i += 5) {
    await Promise.all(
      games.slice(i, i + 5).map(async (game) => {
        try {
          const { logo } = await epicGameLogo(game.name);
          onGame({ ...game, logo });
        } catch (err) {
          await logError(`epicService.getInstalledEpicGames.${game.appName}`, err);
          onGame(game); // still list the game, just without a logo
        }
      }),
    );
  }
}
