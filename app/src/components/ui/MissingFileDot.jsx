import { Show } from "solid-js";
import { Tooltip } from "@/components/ui/Tooltip.jsx";
import { SaveDiskBroken } from "@/libraries/Icons.jsx";
import { missingGames } from "@/stores/gameFileStore";
import { libraryData } from "@/stores/libraryStore";
import { translateText } from "@/utils/translateText";

function noFileContent() {
  return (
    <span class="flex items-center gap-1">
      <SaveDiskBroken /> {translateText("game.no_file_short")}
    </span>
  );
}

export function gameFileTooltip(gameId) {
  const game = libraryData.games[gameId];

  if (game?.gameLocation && !missingGames()[gameId]) return translateText("common.play");

  return noFileContent();
}

export function MissingFileDot(props) {
  return (
    <Show when={props.show}>
      <span class={`h-2 w-2 shrink-0 cursor-pointer rounded-full bg-muted ${props.class ?? ""}`}>
        <Tooltip content={noFileContent()} />
      </span>
    </Show>
  );
}
