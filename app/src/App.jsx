import { getCurrentWindow } from "@tauri-apps/api/window";
import { createEffect, createMemo, createSignal, For, onMount, Show } from "solid-js";
import { ModalFrame } from "@/components/modal/ModalFrame";
import { SideBar } from "@/components/sidebar/SideBar.jsx";
import { Toast } from "@/components/Toast.jsx";
import { ContextMenu } from "@/components/ui/ContextMenu.jsx";
import { GameCards } from "@/components/ui/GameCards.jsx";
import { Hotkeys } from "@/components/ui/Hotkeys.jsx";
import { LanguageSelector } from "@/components/ui/LanguageSelector.jsx";
import { Tooltip } from "@/components/ui/Tooltip.jsx";
import { ChevronArrows, EmptyTray, EpicGames, Steam } from "@/libraries/Icons.jsx";
import { importEpicGames } from "@/services/epicService.js";
import { checkGameFiles } from "@/services/gameFileService.js";
import { getData } from "@/services/libraryService.js";
import { importSteamGames } from "@/services/steamService.js";
import { startTimeTracking } from "@/services/timeStatsService.js";
import { checkForUpdatesAndNotify } from "@/services/updaterService.js";
import { triggerToast } from "@/stores/toastStore.js";
import { getErrorMessage, logError } from "@/utils/errorHandling";
import { fuzzysearch } from "@/utils/fuzzysearch.js";
import { checkIfConnectedToInternet, checkIfConnectedToServer } from "@/utils/internet.js";
import { translateText } from "@/utils/translateText";
import { LoadingModal } from "./components/modal/Loading.jsx";
import { addEventListeners } from "./services/keyboardService.js";
import { toggleSideBar } from "./services/userSettingsService.js";
import { initApplicationStore, libraryReady, setLibraryReady, windowWidth } from "./stores/applicationStore.js";
import { libraryData } from "./stores/libraryStore.js";
import { closeModal, openModal } from "./stores/modalStore.js";
import { search } from "./stores/searchStore.js";
import "./App.css";

function App() {
  const [pendingImport, setPendingImport] = createSignal();
  let importConfirmTimer;

  // leaving the button forgets the pending confirm, so the next click asks again
  function resetImportConfirm() {
    clearTimeout(importConfirmTimer);
    setPendingImport(undefined);
  }

  async function handleImportGames(store) {
    try {
      await Promise.all([checkIfConnectedToInternet(), checkIfConnectedToServer()]);
    } catch (e) {
      triggerToast(e.message);
      return;
    }

    const hasStoreFolder = libraryData.folders.some((folder) => folder.name === `imported from ${store}`);

    // the first press only asks, the second one imports (unless the pointer left in between)
    if (hasStoreFolder && pendingImport() !== store) {
      setPendingImport(store);

      clearTimeout(importConfirmTimer);
      importConfirmTimer = setTimeout(resetImportConfirm, 2500);
      return;
    }

    resetImportConfirm();

    try {
      openModal({
        type: "loading",
        component: LoadingModal,
      });

      if (store === "steam") {
        await importSteamGames();
      } else {
        await importEpicGames();
      }

      closeModal(true);
    } catch (err) {
      closeModal(true);
      triggerToast(`error: ${err.message}`);
    }
  }

  // setting up effects for styles that can be changed in settings
  createEffect(() => {
    document.documentElement.classList.remove("dark", "black");

    const currentTheme = libraryData.userSettings.currentTheme;

    if (currentTheme === "light") return;

    document.documentElement.classList.add(currentTheme);
  });

  createEffect(() => {
    let fontFamily;
    switch (libraryData.userSettings.fontName) {
      case "sans serif":
        fontFamily = "Helvetica, Arial, sans-serif";
        break;
      case "serif":
        fontFamily = "Times New Roman, serif";
        break;
      case "mono":
        fontFamily = "IBM Plex Mono, Consolas, monospace";
        break;
    }
    document.body.style.setProperty("--font-family", fontFamily);
  });

  createEffect(() => {
    document.body.style.setProperty("--border-radius", libraryData.userSettings.roundedBorders ? "6px" : "0px");
  });

  const searchResults = createMemo(() => {
    const query = search()?.toLowerCase().trim();
    if (!query) return;

    const searchResults = [];

    for (const id in libraryData.games) {
      const game = libraryData.games[id];
      const result = fuzzysearch(search(), game.name.toLowerCase().replace("-", " "));
      if (result === true) {
        searchResults.push(id);
      }

      console.log(searchResults);
    }
    return searchResults;
  });

  function returnGridStyleForGameCard(zoomLevel, showSideBar) {
    switch (zoomLevel) {
      case 0:
        if (showSideBar) {
          return "grid-cols-4 medium:grid-cols-5 large:grid-cols-7";
        }
        return "grid-cols-4 medium:grid-cols-6 large:grid-cols-8";
      case 1:
        if (showSideBar) {
          return "grid-cols-3 medium:grid-cols-4 large:grid-cols-6";
        }
        return "grid-cols-3 medium:grid-cols-5 large:grid-cols-7";
      case 2:
        if (showSideBar) {
          return "grid-cols-2 medium:grid-cols-3 large:grid-cols-5";
        }
        return "grid-cols-2 medium:grid-cols-4 large:grid-cols-6";
    }
  }

  onMount(async () => {
    self.addEventListener("error", (event) => {
      logError("app.windowError", event.error ?? new Error(event.message));
    });

    self.addEventListener("unhandledrejection", (event) => {
      logError("app.unhandledRejection", event.reason);
      triggerToast(getErrorMessage(event.reason));
    });

    // fetches library data and populates the ui
    try {
      await getData();
    } catch (err) {
      triggerToast(err.message);
    }

    // only now let the "no data yet" welcome screen / cards render
    setLibraryReady(true);

    // flags every game whose location no longer exists
    checkGameFiles();

    initApplicationStore();

    addEventListeners();

    // closes sessions left behind by the last run, listens for f91 events and
    // rewrites a running session every 30s so a crash cannot lose it
    startTimeTracking();

    // closing the window manually goes to the tray (tracking keeps running)
    // unless the user turned that setting off
    const appWindow = getCurrentWindow();
    appWindow
      .onCloseRequested((event) => {
        if (!libraryData.userSettings.closeToTray) return;
        event.preventDefault();
        appWindow.hide().catch((err) => logError("app.closeToTray", err));
      })
      .catch((err) => logError("app.closeToTray", err));

    // fire and forget: an update check must never block or break startup, and the
    // updater only exists in bundled builds (no latest.json in dev)
    if (import.meta.env.PROD) {
      checkForUpdatesAndNotify().catch((err) => {
        logError("app.updateCheck", err);
      });
    }

    try {
      await Promise.all([checkIfConnectedToInternet(), checkIfConnectedToServer()]);
    } catch (e) {
      triggerToast(e.message);
    }
  });

  return (
    <>
      <ContextMenu />
      <ModalFrame />

      <div class="relative h-screen overflow-hidden">
        <Show when={libraryData.userSettings.showSideBar === false && windowWidth() >= 1000}>
          <button
            type="button"
            class="fixed! tooltip-delayed-left card-hover top-8 right-7 z-20 w-[25.25px] cursor-pointer p-2 duration-150"
            onClick={() => {
              toggleSideBar();
            }}
          >
            <ChevronArrows classProp="rotate-180" />
            <Tooltip content={translateText("sidebar.open")} />
          </button>
        </Show>
        <Show when={libraryData.userSettings.showSideBar && windowWidth() >= 1000}>
          <div class="fixed top-0 left-0 z-10 w-[calc(10rem+10%)]">
            <SideBar />
          </div>
        </Show>
        <Show when={libraryReady() && libraryData.folders.length === 0}>
          <div
            class={`absolute inset-0 flex flex-col items-center justify-center overflow-y-scroll py-5 pr-7 ${
              libraryData.userSettings.showSideBar && windowWidth() >= 1000 ? "pl-[calc(11.5rem+10%)]" : "pl-5"
            }`}
          >
            <div class="z-50!">
              <p class="subtle-text">
                {translateText("welcome.thank_you")}
                <br />
                <br />- {translateText("welcome.add_games")}
                <br />
                <br />- {translateText("welcome.create_folders")}
                <br />
                <br />- {translateText("welcome.check_settings")}
              </p>

              <div class="mt-8.5">
                <p class="pb-1 text-muted">import games from </p>
                <div class="flex gap-4">
                  <button
                    type="button"
                    class="tooltip-bottom icon-btn z-10"
                    onClick={() => handleImportGames("steam")}
                    onMouseLeave={resetImportConfirm}
                  >
                    {translateText("steam")}

                    <Steam />
                    {/* stays mounted so it can fade back out when the confirm window ends */}
                    <Tooltip
                      class={pendingImport() === "steam" ? "" : "tip-hidden"}
                      content={<span class="text-danger!">{translateText("steam.import_overwrite_warning")}</span>}
                    />
                  </button>

                  <button
                    type="button"
                    class="tooltip-bottom icon-btn z-10"
                    onClick={() => handleImportGames("epic")}
                    onMouseLeave={resetImportConfirm}
                  >
                    {translateText("epic")}

                    <EpicGames />
                    {/* stays mounted so it can fade back out when the confirm window ends */}
                    <Tooltip
                      class={pendingImport() === "epic" ? "" : "tip-hidden"}
                      content={<span class="text-danger!">{translateText("epic.import_overwrite_warning")}</span>}
                    />
                  </button>
                </div>
              </div>

              <div class="mt-8.5">
                <LanguageSelector onSettingsPage={false} />
              </div>

              <div class="mt-8.75 opacity-50">
                <Hotkeys onSettingsPage={false} />
              </div>
            </div>
          </div>
        </Show>

        {/* seperating out pr and pl here and adding it back in the folder is because we want to fix the style for the tabbing */}
        <div
          class={`h-screen overflow-y-scroll rounded-none! py-5 pr-7 ${
            libraryData.userSettings.showSideBar && windowWidth() >= 1000 ? "pl-[calc(11.5rem+10%)]" : "pl-5"
          }`}
        >
          <Show when={libraryData.folders && !search()}>
            <For each={libraryData.folders}>
              {(folder) => {
                return (
                  <Show when={folder.games.length !== 0 && !folder.hide}>
                    <div class="mb-10 pl-2">
                      <Show when={libraryData.userSettings.folderTitle}>
                        <h1 class="title">{folder.name}</h1>
                      </Show>
                      <div
                        class={`mt-4 grid gap-5 ${returnGridStyleForGameCard(
                          libraryData.userSettings.zoomLevel,
                          libraryData.userSettings.showSideBar,
                        )}`}
                      >
                        <GameCards gamesList={folder.games} />
                      </div>
                    </div>
                  </Show>
                );
              }}
            </For>
          </Show>

          <Show when={search()}>
            <div class="pl-2">
              <div
                class={`mt-4 grid gap-5 ${returnGridStyleForGameCard(
                  libraryData.userSettings.zoomLevel,
                  libraryData.userSettings.showSideBar,
                )}`}
              >
                <GameCards gamesList={searchResults()} />
              </div>
              <div class="items-center">
                <Show when={searchResults()?.length === 0}>
                  <div class="flex h-[calc(100vh-100px)] w-full justify-center gap-3 align-middle">
                    <EmptyTray />
                    {translateText("search.no_games_found")}
                  </div>
                </Show>
              </div>
            </div>
          </Show>
        </div>
      </div>
      <Toast />
    </>
  );
}

export default App;
