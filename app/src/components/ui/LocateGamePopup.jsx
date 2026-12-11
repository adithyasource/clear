import { createSignal, For, onMount, Show } from "solid-js";
import { StackedPopup } from "@/components/ui/StackedPopup.jsx";
import { getInstalledSteamGames } from "@/services/steamService.js";
import { translateText } from "@/utils/translateText";

// the first frame of the popup, the three ways a game can be located
function MainFrame(props) {
  return (
    <div class="flex w-max flex-col gap-2 p-2">
      <button
        type="button"
        class="small-btn w-max"
        onClick={() => {
          console.log("system programs");
        }}
      >
        {translateText("game.locate_system_programs")}
      </button>

      <button type="button" class="small-btn w-max" onClick={props.open}>
        {translateText("game.locate_steam")}
      </button>

      <button type="button" class="small-btn w-max" onClick={props.pickFile}>
        {translateText("game.locate_file")}
      </button>
    </div>
  );
}

// the frame that opens on top of the main frame, lists the steam games the
// user already has installed so one of them can be picked directly
function SteamFrame(props) {
  const [steamGames, setSteamGames] = createSignal([]);
  const [loading, setLoading] = createSignal(true);

  onMount(async () => {
    await getInstalledSteamGames((game) => {
      setSteamGames((games) => [...games, game]);
    });

    setLoading(false);
  });

  return (
    <div class="flex w-max flex-col gap-2 p-2">
      <h2 class="h2-title opacity-80">{translateText("game.steam_locate_title")}</h2>

      <div class="flex max-h-72 w-96 flex-col gap-1 overflow-y-auto">
        <For each={steamGames()}>
          {(game) => (
            <button
              type="button"
              class="flex w-full cursor-pointer items-center gap-3 p-1 text-left transition hover:bg-card-hover"
              onClick={() => {
                props.onSelect(game);
              }}
            >
              <Show when={game.logo} fallback={<div class="h-9 w-24 shrink-0 bg-media-placeholder" />}>
                <img src={game.logo} alt="" class="h-9 w-24 shrink-0 object-contain!" />
              </Show>

              <span class="truncate">{game.name}</span>
            </button>
          )}
        </For>

        <Show when={loading()}>
          <span class="p-1 opacity-50">{translateText("common.loading")}</span>
        </Show>

        <Show when={!loading() && steamGames().length === 0}>
          <span class="p-1 opacity-50">{translateText("error.no_steam_games")}</span>
        </Show>
      </div>
    </div>
  );
}

export function LocateGamePopup(props) {
  return (
    <StackedPopup
      main={(frameProps) => <MainFrame open={frameProps.open} pickFile={props.onPickFile} />}
      stacked={(frameProps) => <SteamFrame close={frameProps.close} onSelect={props.onPickSteamGame} />}
      onClose={props.onClose}
    />
  );
}
