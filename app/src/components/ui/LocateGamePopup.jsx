import { createSignal, For, onMount, Show } from "solid-js";
import { StackedPopup } from "@/components/ui/StackedPopup.jsx";
import { Loading, Steam, EpicGames } from "@/libraries/Icons.jsx";
import { getInstalledEpicGames } from "@/services/epicService.js";
import { getInstalledSteamGames } from "@/services/steamService.js";
import { translateText } from "@/utils/translateText";

// the games only show up once every one of them (and its logo) is in, the
// box grows to its height and the rows pop in one after another
function GameList(props) {
  const [hovered, setHovered] = createSignal();
  const [fadingRow, setFadingRow] = createSignal();
  // coming into the list arms the fade for the first row the pointer lands on,
  // sliding on to the others swaps their background straight away
  let freshEntry = false;

  return (
    <>
      <Show when={!props.loading() && props.games().length === 0}>
        <span class="mt-3 p-1 opacity-50">{translateText(props.emptyText)}</span>
      </Show>

      {/** biome-ignore lint/a11y/noStaticElementInteractions: <explanation> */}
      <div
        class={`w-80 overflow-hidden transition-[max-height] duration-300 ease-out motion-reduce:duration-0 ${
          props.loading() ? "max-h-0" : "max-h-53"
        }`}
        onMouseEnter={() => {
          freshEntry = true;
        }}
        onMouseLeave={() => {
          freshEntry = false;
          setHovered();
          setFadingRow();
        }}
      >
        <div class="pt-3">
          <div class="thin-scrollbar flex max-h-50 flex-col gap-1 overflow-y-auto">
            <For each={props.games()}>
              {(game, index) => (
                <div class="popup-fade-in" style={{ "animation-delay": `${Math.min(index() * 25, 400)}ms` }}>
                  <button
                    type="button"
                    class={`flex w-full cursor-pointer items-center gap-3 p-1 text-left ${
                      hovered() === game ? "bg-card-hover" : ""
                    } ${fadingRow() === game ? "popup-row-hover" : ""}`}
                    onMouseEnter={() => {
                      setHovered(game);

                      if (freshEntry) {
                        freshEntry = false;
                        setFadingRow(game);
                        return;
                      }

                      setFadingRow();
                    }}
                    onClick={() => {
                      props.onSelect(game);
                    }}
                  >
                    <Show when={game.logo} fallback={<div class="h-9 w-24 shrink-0 bg-media-placeholder" />}>
                      <img src={game.logo} alt="" class="h-9 w-24 shrink-0 object-contain!" />
                    </Show>

                    <span class="truncate">{game.name}</span>
                  </button>
                </div>
              )}
            </For>
          </div>
        </div>
      </div>
    </>
  );
}

// asked right after a steam / epic game is picked, the assets can be filled in
// from steamgriddb and stay editable in the modal afterwards
function AutofillFrame(props) {
  return (
    <div class="flex w-max flex-col gap-3 p-3">
      <h2 class="h2-title opacity-80">{translateText("game.autofill_assets")}</h2>

      <div class="flex items-center justify-end gap-2">
        <button type="button" class="small-btn" onClick={() => props.onAnswer(false)}>
          {translateText("common.no")}
        </button>

        <button type="button" class="small-btn" onClick={() => props.onAnswer(true)}>
          {translateText("common.yes")}
        </button>
      </div>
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
          props.pickFile();
          props.closePopup();
        }}
      >
        {translateText("game.locate_file")}
      </button>

      <button
        type="button"
        class="small-btn w-max"
        onClick={() => {
          props.open(() => (
            <SteamFrame
              onSelect={(game) => {
                props.open(() => (
                  <AutofillFrame
                    onAnswer={(autofill) => {
                      // committing here keeps the locate button (and the popup
                      // anchored to it) from resizing while the question is up
                      props.onPickSteamGame(game);

                      if (autofill) props.onAutofill(game);
                      props.closePopup();
                    }}
                  />
                ));
              }}
            />
          ));
        }}
      >
        <div class="flex flex-row gap-2">
          <Steam />
          {translateText("game.locate_steam")}
        </div>
      </button>

      <button
        type="button"
        class="small-btn w-max"
        onClick={() => {
          props.open(() => (
            <EpicFrame
              onSelect={(game) => {
                props.open(() => (
                  <AutofillFrame
                    onAnswer={(autofill) => {
                      // committing here keeps the locate button (and the popup
                      // anchored to it) from resizing while the question is up
                      props.onPickEpicGame(game);

                      if (autofill) props.onAutofill(game);
                      props.closePopup();
                    }}
                  />
                ));
              }}
            />
          ));
        }}
      >
        <div class="flex flex-row gap-2">
          <EpicGames />
          {translateText("game.locate_epic")}
        </div>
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
    // waiting for all of them keeps the list from flickering in piece by piece
    const games = [];

    await getInstalledSteamGames((game) => {
      games.push(game);
    });

    setSteamGames(games.sort((a, b) => a.name.localeCompare(b.name)));
    setLoading(false);
  });

  return (
    <div class="flex w-max flex-col p-3">
      <div class="flex w-80 items-center justify-between gap-2">
        <h2 class="h2-title opacity-80">{translateText("game.steam_locate_title")}</h2>

        <Show when={loading()}>
          <Loading />
        </Show>
      </div>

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
    // waiting for all of them keeps the list from flickering in piece by piece
    const games = [];

    await getInstalledEpicGames((game) => {
      games.push(game);
    });

    setEpicGames(games.sort((a, b) => a.name.localeCompare(b.name)));
    setLoading(false);
  });

  return (
    <div class="flex w-max flex-col p-3">
      <div class="flex w-80 items-center justify-between gap-2">
        <h2 class="h2-title opacity-80">{translateText("game.epic_locate_title")}</h2>

        <Show when={loading()}>
          <Loading />
        </Show>
      </div>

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
          onAutofill={props.onAutofill}
        />
      )}
      onClose={props.onClose}
    />
  );
}
