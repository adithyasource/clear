import { invoke } from "@tauri-apps/api/core";
import { produce } from "solid-js/store";
import { gameAssetResults, steamGameLogo, steamGameSearchResults } from "../data/api/sgdbAssets";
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

// every steam game installed on this machine, handed over one at a time as
// { steamId, name, logo } so a big library can fill the list while it loads
export async function getInstalledSteamGames(onGame) {
  let steamGameIds;

  try {
    steamGameIds = await invoke("read_steam_vdf");
  } catch (err) {
    await logError("steamService.getInstalledSteamGames", err);
    return;
  }

  // ignoring steam common redist from installing
  steamGameIds = steamGameIds.filter((x) => x !== 228980);

  // small batches so a big library doesn't flood the api
  for (let i = 0; i < steamGameIds.length; i += 5) {
    await Promise.all(
      steamGameIds.slice(i, i + 5).map(async (steamId) => {
        try {
          onGame(await steamGameLogo(steamId));
        } catch (err) {
          await logError(`steamService.getInstalledSteamGames.${steamId}`, err);
        }
      }),
    );
  }
}

export async function importSteamGames() {
  try {
    let steamGameIds = await invoke("read_steam_vdf");

    // ignoring steam common redist from installing
    steamGameIds = steamGameIds.filter((x) => x !== 228980);

    // one step for the lookup and one per asset, so the bar moves per download
    const stepsPerGame = 1 + assetTypes.length;
    startProgress(steamGameIds.length * stepsPerGame);

    const newGames = {};
    const allGameIds = [];

    for (const steamId of steamGameIds) {
      let stepsDone = 0;

      const step = () => {
        stepsDone++;
        advanceProgress();
      };

      try {
        const gameData = await steamGameSearchResults(steamId);
        step();

        if (!gameData?.success) continue;

        const { id: sgdbId, name } = gameData.data;

        const { images } = await gameAssetResults(sgdbId);

        console.log(images);

        const [grid, hero, logo, icon] = await Promise.all(
          assetTypes.map((type) => safeDownload(type, images[`${type}s`]).then((file) => (step(), file))),
        );

        const gameId = generateId();

        const gameLocation = `steam://rungameid/${steamId}`;

        newGames[gameId] = {
          gameLocation,
          name,
          gridImagePath: grid,
          heroImagePath: hero,
          logoImagePath: logo,
          iconImagePath: icon,
        };

        allGameIds.push(gameId);
      } catch (err) {
        await logError(`steamService.importSteamGames.import.${steamId}`, err);
      } finally {
        // skipped games still use up their steps so the bar always reaches 100%
        while (stepsDone < stepsPerGame) step();
      }
    }

    // single atomic update
    setLibraryData(
      produce((data) => {
        data.folders = data.folders.filter((f) => f.name !== "imported from steam");

        data.games = { ...data.games, ...newGames };

        data.folders.push({
          name: "imported from steam",
          hide: false,
          games: allGameIds,
        });
      }),
    );

    await writeUpdateData();
  } catch (err) {
    await logError("steamService.importSteamGames", err);

    throw new Error(`steam import failed: ${getErrorMessage(err)}`, {
      cause: err,
    });
  }
}
