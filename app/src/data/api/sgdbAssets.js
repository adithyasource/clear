import { getErrorMessage } from "@/utils/errorHandling";
import { translateText } from "@/utils/translateText";

export async function gameSearchResults(searchQuery) {
  try {
    const response = await fetch(`${import.meta.env.VITE_CLEAR_API_URL}/games/search/${searchQuery}`);
    const searchResults = await response.json();

    console.log(searchResults);

    if (searchResults.data.length === 0) {
      throw new Error("empty results");
    }

    if (!searchResults.success) {
      throw new Error("search unsuccessful");
    }

    return searchResults.data;
  } catch (err) {
    throw new Error(`could not find that game: ${getErrorMessage(err)}`, { cause: err });
  }
}

export async function gameAssetResults(gameId) {
  try {
    const response = await fetch(`${import.meta.env.VITE_CLEAR_API_URL}/games/assets/${gameId}`);

    const images = await response.json();

    // filtering only falsy values and then getting their keys
    const missing = Object.entries(images)
      .filter(([_, v]) => v.length === 0)
      .map(([k]) => k);

    if (missing.length === 4) {
      throw new Error(translateText("error.assets_not_found"));
    }

    return {
      images,
      warning: missing.length > 0 ? `${translateText("couldn't find")}: ${missing.join(", ")} for ${gameId}` : null,
    };
  } catch (err) {
    throw new Error(`failed to download any assets: ${getErrorMessage(err)}`, { cause: err });
  }
}

export async function steamGameSearchResults(steamId) {
  try {
    const response = await fetch(`${import.meta.env.VITE_CLEAR_API_URL}/games/steam/${steamId}`);
    const searchResults = await response.json();

    if (searchResults.data.length === 0) {
      throw new Error("empty results");
    }

    if (!searchResults.success) {
      throw new Error("search unsuccessful");
    }

    return searchResults;
  } catch (err) {
    throw new Error(`could not find that game: ${getErrorMessage(err)}`, { cause: err });
  }
}

// name + most popular logo of one steam game, used when locating a steam game
export async function steamGameLogo(steamId) {
  try {
    const response = await fetch(`${import.meta.env.VITE_CLEAR_API_URL}/games/steam/${steamId}/logo`);
    const result = await response.json();

    if (!result.success) {
      throw new Error("steam game not found");
    }

    return result.data;
  } catch (err) {
    throw new Error(`could not find that steam game: ${getErrorMessage(err)}`, { cause: err });
  }
}

// name + most popular logo of one epic game, matched by its title on steamgriddb
export async function epicGameLogo(gameName) {
  try {
    const response = await fetch(
      `${import.meta.env.VITE_CLEAR_API_URL}/games/epic/${encodeURIComponent(gameName)}/logo`,
    );
    const result = await response.json();

    if (!result.success) {
      throw new Error("epic game not found");
    }

    return result.data;
  } catch (err) {
    throw new Error(`could not find that epic game: ${getErrorMessage(err)}`, { cause: err });
  }
}
