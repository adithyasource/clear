import { convertFileSrc } from "@tauri-apps/api/core";
import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { EpicGames, Loading, Steam } from "@/libraries/Icons.jsx";
import { getInstalledEpicGames } from "@/services/epicService.js";
import { disableKeyboardMode } from "@/services/keyboardService.js";
import { getInstalledSteamGames } from "@/services/steamService.js";
import { extractProgramIcons, getSystemPrograms } from "@/services/systemProgramService.js";
import { fuzzysearch } from "@/utils/fuzzysearch.js";
import { translateText } from "@/utils/translateText";

// the games only show up once every one of them (and its logo) is in, the
// box grows to its height and the rows pop in one after another
function GameList(props) {
  const [hovered, setHovered] = createSignal();
  const [fadingRow, setFadingRow] = createSignal();
  const [filter, setFilter] = createSignal("");
  const [highlighted, setHighlighted] = createSignal(-1);
  let listElement;
  let filterInput;

  // same fuzzy match the search bar uses
  const filteredGames = createMemo(() => {
    const query = filter().toLowerCase().trim();

    if (!query) return props.games();

    return props.games().filter((game) => fuzzysearch(query, game.name.toLowerCase()));
  });

  // a row is 44px plus the 4px gap, with 12px above the list
  const listHeight = () => {
    const rows = filteredGames().length;
    if (!rows) return 0;

    return Math.min(12 + rows * 48 - 4, 212);
  };

  // arrows walk the filtered list, wrapping at both ends
  function moveHighlight(step) {
    const rows = filteredGames().length;
    if (!rows) return;

    setHighlighted((current) => {
      const next = current + step;

      if (next < 0) return rows - 1;
      if (next >= rows) return 0;
      return next;
    });
  }

  // jump into the filter once the games are in, without the keyboard focus ring
  createEffect(() => {
    if (props.loading()) return;

    // this focus is not a tab stop, so drop the tabbing styles around it
    disableKeyboardMode();
    filterInput?.focus({ preventScroll: true, focusVisible: false });
  });

  // keep the highlighted row visible inside the scroller
  createEffect(() => {
    const index = highlighted();
    if (index < 0) return;

    listElement?.children[index]?.scrollIntoView({ block: "nearest" });
  });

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
        class="w-80 overflow-hidden transition-[max-height] duration-300 ease-out motion-reduce:duration-0"
        style={{ "max-height": props.loading() ? "0px" : `${listHeight()}px` }}
        onMouseEnter={() => {
          freshEntry = true;
        }}
        onMouseLeave={() => {
          freshEntry = false;
          setHovered();
          setFadingRow();
        }}
      >
        <div>
          <div ref={listElement} class="thin-scrollbar flex max-h-50 flex-col gap-1 overflow-y-auto">
            <For each={filteredGames()}>
              {(game, index) => {
                // a shortcut icon can arrive after the rows are already up
                const icon = () => game.icon ?? props.icons?.()[game.path];

                return (
                  <div class="popup-fade-in" style={{ "animation-delay": `${Math.min(index() * 25, 400)}ms` }}>
                    <button
                      type="button"
                      class={`flex w-full cursor-pointer items-center gap-3 p-1 text-left ${
                        hovered() === game || highlighted() === index() ? "bg-card-hover" : ""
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
                      {/* a shortcut icon if there is one, else the wide store logo */}
                      <Show when={icon()}>
                        <img src={convertFileSrc(icon())} alt="" class="h-6 w-6 shrink-0 object-contain!" />
                      </Show>

                      <Show when={!icon() && game.logo}>
                        <img src={game.logo} alt="" class="h-9 w-24 shrink-0 object-contain!" />
                      </Show>

                      <Show when={!icon() && !game.logo && props.placeholder !== false}>
                        <div class="h-9 w-24 shrink-0 bg-media-placeholder" />
                      </Show>

                      <span class="truncate">{game.name}</span>
                    </button>
                  </div>
                );
              }}
            </For>
          </div>
        </div>
      </div>

      <Show when={!props.loading() && props.games().length > 0 && filteredGames().length === 0}>
        <span class="mt-3 p-1 opacity-50">{translateText("search.no_games_found")}</span>
      </Show>

      <Show when={!props.loading() && props.games().length > 0}>
        <input
          ref={filterInput}
          type="text"
          class="input-field mt-3 h-8 w-80 px-2 py-0!"
          placeholder={translateText("search.filter")}
          value={filter()}
          onInput={(e) => {
            setFilter(e.currentTarget.value);
            setHighlighted(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              moveHighlight(e.key === "ArrowDown" ? 1 : -1);
              return;
            }

            if (e.key === "Enter") {
              e.preventDefault();

              // no row walked to yet, so take the first match
              const game = filteredGames()[highlighted()] ?? filteredGames()[0];
              if (game) props.onSelect(game);
            }
          }}
        />
      </Show>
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
      <Show when={loading()}>
        <div class="flex w-80 items-center justify-between gap-2">
          <h2 class="h2-title opacity-80">{translateText("game.steam_locate_title")}</h2>

          <Loading />
        </div>
      </Show>

      <GameList
        games={steamGames}
        loading={loading}
        emptyText="error.no_steam_games"
        onSelect={(game) => props.onSelect(game)}
      />
    </div>
  );
}

// every program with a start menu shortcut, its path becomes the game location
function SystemProgramsFrame(props) {
  const [programs, setPrograms] = createSignal([]);
  const [icons, setIcons] = createSignal({});
  const [loading, setLoading] = createSignal(true);

  onMount(async () => {
    // the list shows up right away, its icons are extracted afterwards
    setPrograms(await getSystemPrograms());
    setLoading(false);

    setIcons(await extractProgramIcons());
  });

  return (
    <div class="flex w-max flex-col p-3">
      <Show when={loading()}>
        <div class="flex w-80 items-center justify-between gap-2">
          <h2 class="h2-title opacity-80">{translateText("game.system_locate_title")}</h2>

          <Loading />
        </div>
      </Show>

      <GameList
        games={programs}
        icons={icons}
        loading={loading}
        emptyText="error.no_system_programs"
        placeholder={false}
        onSelect={(program) => props.onSelect(program)}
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
      <Show when={loading()}>
        <div class="flex w-80 items-center justify-between gap-2">
          <h2 class="h2-title opacity-80">{translateText("game.epic_locate_title")}</h2>

          <Loading />
        </div>
      </Show>

      <GameList
        games={epicGames}
        loading={loading}
        emptyText="error.no_epic_games"
        onSelect={(game) => props.onSelect(game)}
      />
    </div>
  );
}

const EXIT_MS = 150;

export function LocateGamePopup(props) {
  const [frame, setFrame] = createSignal(null); // "steam" | "epic" | "programs" | "autofill"
  const [picked, setPicked] = createSignal(null); // { type, game } waiting on the autofill answer
  const [closing, setClosing] = createSignal(false);
  const [frameClosing, setFrameClosing] = createSignal(false);

  function closeFrame() {
    if (!frame() || frameClosing()) return;

    setFrameClosing(true);

    setTimeout(() => {
      setFrame(null);
      setFrameClosing(false);
    }, EXIT_MS);
  }

  function closePopup() {
    if (closing()) return;

    setClosing(true);

    setTimeout(() => {
      setClosing(false);
      props.onClose();
    }, EXIT_MS);
  }

  function dismiss() {
    if (frame()) closeFrame();
    else closePopup();
  }

  function pick(type, game) {
    setPicked({ type, game });
    setFrame("autofill");
  }

  function commitPick(autofill) {
    const { type, game } = picked();

    if (type === "steam") props.onPickSteamGame(game);
    if (type === "epic") props.onPickEpicGame(game);
    if (type === "programs") props.onPickProgram(game);

    if (autofill) props.onAutofill(game);

    closePopup();
  }

  onMount(() => {
    function onKeyDown(e) {
      if (e.key !== "Escape") return;

      e.stopPropagation();
      dismiss();
    }

    document.addEventListener("keydown", onKeyDown, true);
    onCleanup(() => document.removeEventListener("keydown", onKeyDown, true));
  });

  return (
    <>
      <div class="fixed inset-0 z-99999" onClick={dismiss} onContextMenu={dismiss} />

      <div class="absolute bottom-[calc(100%+5px)] left-1/2 z-100000 flex w-0 -translate-x-1/2 flex-col-reverse items-center gap-2">
        <div
          class={`panel-surface ${frame() ? "pointer-events-none opacity-50" : "pointer-events-auto"} ${
            closing() ? "popup-fade-out" : "popup-fade-in"
          } transition duration-150`}
          inert={frame()}
        >
          <div class="flex w-max flex-col gap-2 p-2">
            <button
              type="button"
              class="small-btn w-max"
              onClick={() => {
                props.onPickFile();
                closePopup();
              }}
            >
              {translateText("game.locate_file")}
            </button>

            <button type="button" class="small-btn w-max" onClick={() => setFrame("programs")}>
              {translateText("game.locate_system_programs")}
            </button>

            <button type="button" class="small-btn w-max" onClick={() => setFrame("steam")}>
              <div class="flex flex-row gap-2">
                <Steam />
                {translateText("game.locate_steam")}
              </div>
            </button>

            <button type="button" class="small-btn w-max" onClick={() => setFrame("epic")}>
              <div class="flex flex-row gap-2">
                <EpicGames />
                {translateText("game.locate_epic")}
              </div>
            </button>
          </div>
        </div>

        <Show when={frame()}>
          <div
            class={`panel-surface pointer-events-auto ${
              closing() || frameClosing() ? "popup-fade-out" : "popup-fade-in"
            }`}
          >
            <Show when={frame() === "steam"}>
              <SteamFrame onSelect={(game) => pick("steam", game)} />
            </Show>

            <Show when={frame() === "epic"}>
              <EpicFrame onSelect={(game) => pick("epic", game)} />
            </Show>

            <Show when={frame() === "programs"}>
              <SystemProgramsFrame onSelect={(program) => pick("programs", program)} />
            </Show>

            <Show when={frame() === "autofill"}>
              <AutofillFrame onAnswer={commitPick} />
            </Show>
          </div>
        </Show>
      </div>
    </>
  );
}
