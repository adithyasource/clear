import { Show } from "solid-js";
import { Loading as LoadingIcon } from "@/libraries/Icons.jsx";
import { translateText } from "@/utils/translateText";
import { totalEpicGames, totalImportedEpicGames } from "../../stores/epicStore";
import { loadingProgress } from "../../stores/progressStore";
import { totalImportedSteamGames, totalSteamGames } from "../../stores/steamStore";

export function LoadingModal() {
  const total = () => totalSteamGames() || totalEpicGames();
  const imported = () => (totalSteamGames() ? totalImportedSteamGames() : totalImportedEpicGames());

  return (
    <div class="flex h-screen w-screen items-center justify-center bg-overlay align-middle">
      <div class="panel-surface flex w-max items-center justify-between gap-2 p-3">
        <Show when={total()}>{`${imported() + 1} / ${total()}`} </Show>
        {translateText("common.loading")} {loadingProgress()}%{" "}
        <div class="relative">
          <LoadingIcon />
        </div>
      </div>
    </div>
  );
}

export function LoadingTextAndIcon() {
  return (
    <div class="flex w-max items-center justify-between gap-2">
      {translateText("common.loading")}{" "}
      <div class="relative">
        <LoadingIcon />
      </div>
    </div>
  );
}
