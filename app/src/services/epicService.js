import { invoke } from "@tauri-apps/api/core";
import { produce } from "solid-js/store";
import { epicGameLogo, gameAssetResults, gameSearchResults } from "../data/api/sgdbAssets";
import { downloadImageIntoBin } from "../data/storage/imageStroage";
import { setLibraryData } from "../stores/libraryStore";
import { advanceProgress, startProgress } from "../stores/progressStore";
import { getErrorMessage, logError } from "../utils/errorHandling";
import { generateId } from "../utils/generateId";
import { writeUpdateData } from "./libraryService";

// grid, hero, logo and icon are downloaded for every imported game
const assetTypes = ["grid", "hero", "logo", "icon"];

async function safeDownload(type, arr) {
  try {
    if (!arr?.[0]) return undefined;
    return await downloadImageIntoBin({ type, origin: arr[0].url });
  } catch {
    return undefined; // fail silently for assets
  }
}

// the epic launcher only stores the title, so the steamgriddb match comes from the name search
async function findSgdbGame(name) {
  const results = await gameSearchResults(name);

  if (!results?.length) return undefined;

  return results.find((result) => result.name?.toLowerCase() === name.toLowerCase()) ?? results[0];
}

// every epic game installed on this machine, handed over one at a time as
// { name, launchUri, logo } so a big library can fill the list while it loads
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

export async function importEpicGames() {
  try {
    const epicGames = await invoke("read_epic_games");

    // one step for the lookup and one per asset, so the bar moves per download
    const stepsPerGame = 1 + assetTypes.length;
    startProgress(epicGames.length * stepsPerGame);

    const newGames = {};
    const allGameIds = [];

    for (const epicGame of epicGames) {
      let stepsDone = 0;

      const step = () => {
        stepsDone++;
        advanceProgress();
      };

      try {
        const sgdbGame = await findSgdbGame(epicGame.name);
        step();

        if (!sgdbGame) continue;

        const { images } = await gameAssetResults(sgdbGame.id);

        const [grid, hero, logo, icon] = await Promise.all(
          assetTypes.map((type) => safeDownload(type, images[`${type}s`]).then((file) => (step(), file))),
        );

        const gameId = generateId();

        // the epic launcher uri is the whole game location, clear opens it as is
        newGames[gameId] = {
          gameLocation: epicGame.launchUri,
          name: sgdbGame.name ?? epicGame.name,
          gridImagePath: grid,
          heroImagePath: hero,
          logoImagePath: logo,
          iconImagePath: icon,
        };

        allGameIds.push(gameId);
      } catch (err) {
        await logError(`epicService.importEpicGames.import.${epicGame.appName}`, err);
      } finally {
        // skipped games still use up their steps so the bar always reaches 100%
        while (stepsDone < stepsPerGame) step();
      }
    }

    // single atomic update
    setLibraryData(
      produce((data) => {
        data.folders = data.folders.filter((folder) => folder.name !== "imported from epic");

        data.games = { ...data.games, ...newGames };

        data.folders.push({
          name: "imported from epic",
          hide: false,
          games: allGameIds,
        });
      }),
    );

    await writeUpdateData();
  } catch (err) {
    await logError("epicService.importEpicGames", err);

    throw new Error(`epic import failed: ${getErrorMessage(err)}`, {
      cause: err,
    });
  }
}
