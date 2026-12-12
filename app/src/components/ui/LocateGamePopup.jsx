import { createSignal, For, onMount, Show } from "solid-js";
import { StackedPopup } from "@/components/ui/StackedPopup.jsx";
import { getInstalledEpicGames } from "@/services/epicService.js";
import { getInstalledSteamGames } from "@/services/steamService.js";
import { translateText } from "@/utils/translateText";

// a scrollable list of games with their logo, used by both store frames
function GameList(props) {
  return (
    <div class="flex max-h-50 w-96 flex-col gap-1 overflow-y-auto">
      <For each={props.games()}>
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

      <Show when={props.loading()}>
        <span class="p-1 opacity-50">{translateText("common.loading")}</span>
      </Show>

      <Show when={!props.loading() && props.games().length === 0}>
        <span class="p-1 opacity-50">{translateText(props.emptyText)}</span>
      </Show>
    </div>
  );
}

// the first frame of the popup, the ways a game can be located
function MainFrame(props) {
  return (
    <div class="flex w-max flex-col gap-2 p-2">
      <button
        type="button"
        class="small-btn w-max"
        onClick={() => {
          props.open(() => (
            <SteamFrame
              onSelect={(game) => {
                props.onPickSteamGame(game);
                props.closePopup();
              }}
            />
          ));
        }}
      >
        {translateText("game.locate_steam")}
      </button>

      <button
        type="button"
        class="small-btn w-max"
        onClick={() => {
          props.open(() => (
            <EpicFrame
              onSelect={(game) => {
                props.onPickEpicGame(game);
                props.closePopup();
              }}
            />
          ));
        }}
      >
        {translateText("game.locate_epic")}
      </button>

      <button
        type="button"
        class="small-btn w-max"
        onClick={() => {
          props.pickFile();
          props.closePopup();
        }}
      >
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

      <GameList
        games={steamGames}
        loading={loading}
        emptyText="error.no_steam_games"
        onSelect={(game) => props.onSelect(game)}
      />
    </div>
  );
}

// the same thing for the epic launcher, the launch uri of the picked game
// becomes the game location as is
function EpicFrame(props) {
  const [epicGames, setEpicGames] = createSignal([]);
  const [loading, setLoading] = createSignal(true);

  onMount(async () => {
    await getInstalledEpicGames((game) => {
      setEpicGames((games) => [...games, game]);
    });

    setLoading(false);
  });

  return (
    <div class="flex w-max flex-col gap-2 p-2">
      <h2 class="h2-title opacity-80">{translateText("game.epic_locate_title")}</h2>

      <GameList
        games={epicGames}
        loading={loading}
        emptyText="error.no_epic_games"
        onSelect={(game) => props.onSelect(game)}
      />
    </div>
  );
}

export function LocateGamePopup(props) {
  return (
    <StackedPopup
      main={(frameProps) => (
        <MainFrame
          open={frameProps.open}
          closePopup={frameProps.closePopup}
          pickFile={props.onPickFile}
          onPickSteamGame={props.onPickSteamGame}
          onPickEpicGame={props.onPickEpicGame}
        />
      )}
      onClose={props.onClose}
    />
  );
}
