import { invoke } from "@tauri-apps/api/core";
import { appDataDir } from "@tauri-apps/api/path";
import { createSignal, onMount, Show } from "solid-js";
import { Hotkeys } from "@/components/ui/Hotkeys.jsx";
import { LanguageSelector } from "@/components/ui/LanguageSelector.jsx";
import { Tooltip } from "@/components/ui/Tooltip.jsx";
import { Close, EpicGames, Steam } from "@/libraries/Icons.jsx";
import { writeUpdateData } from "@/services/libraryService";
import { CLEAR_VERSION } from "@/stores/applicationStore.js";
import { libraryData, setLibraryData } from "@/stores/libraryStore";
import { closeModal } from "@/stores/modalStore.js";
import { triggerToast } from "@/stores/toastStore";
import { checkIfConnectedToInternet, checkIfConnectedToServer } from "@/utils/internet.js";
import { translateText } from "@/utils/translateText";
import { Disconnected, Globe, Server } from "../../libraries/Icons";
import { importEpicGames } from "../../services/epicService";
import { importSteamGames } from "../../services/steamService";
import { openModal } from "../../stores/modalStore";
import { LoadingModal } from "./Loading";

export function SettingsModal() {
  const [pendingImport, setPendingImport] = createSignal();
  let importConfirmTimer;
  const [connectedToInternet, setConnectedToInternet] = createSignal();
  const [connectedToServer, setConnectedToServer] = createSignal();

  onMount(async () => await checkConnections());

  // leaving the button forgets the pending confirm, so the next click asks again
  function resetImportConfirm() {
    clearTimeout(importConfirmTimer);
    setPendingImport(undefined);
  }

  async function checkConnections() {
    try {
      await checkIfConnectedToInternet();
      setConnectedToInternet(true);
    } catch {
      setConnectedToInternet(false);
    }

    try {
      await checkIfConnectedToServer();
      setConnectedToServer(true);
    } catch {
      setConnectedToServer(false);
    }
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

  return (
    <div class="flex h-screen w-screen items-center justify-center bg-overlay align-middle">
      <div class="panel-surface w-[70%] p-6">
        <div class="flex justify-between">
          <div>
            <h1 class="title">{translateText("settings.title")}</h1>
          </div>

          <button
            type="button"
            class="tooltip-delayed-bottom btn w-max"
            onClick={() => {
              closeModal();
            }}
          >
            <Close />
            <Tooltip content={translateText("common.close")} />
          </button>
        </div>
        <div class="mt-[15px] grid grid-cols-3 gap-y-4">
          <button
            type="button"
            onClick={async () => {
              setLibraryData("userSettings", "roundedBorders", (x) => !x);

              await writeUpdateData();
            }}
            class="relative cursor-pointer p-0 text-left"
          >
            <Show
              when={libraryData.userSettings.roundedBorders}
              fallback={<div class="">{translateText("settings.rounded_borders")}</div>}
            >
              <div class="relative">
                <div class="">{translateText("settings.rounded_borders")}</div>
                <div class="absolute inset-0 opacity-70 blur-[5px]">{translateText("settings.rounded_borders")}</div>
              </div>
            </Show>
          </button>
          <button
            type="button"
            onClick={async () => {
              setLibraryData("userSettings", "gameTitle", (x) => !x);

              await writeUpdateData();
            }}
            class="relative cursor-pointer p-0 text-left"
          >
            <Show
              when={libraryData.userSettings.gameTitle}
              fallback={<div class="">{translateText("game.title")}</div>}
            >
              <div class="relative">
                <div class="">{translateText("game.title")}</div>
                <div class="absolute inset-0 opacity-70 blur-[5px]">{translateText("game.title")}</div>
              </div>
            </Show>
          </button>
          <button
            type="button"
            onClick={async () => {
              setLibraryData("userSettings", "folderTitle", (x) => !x);

              await writeUpdateData();
            }}
            class="relative cursor-pointer p-0 text-left"
          >
            <Show
              when={libraryData.userSettings.folderTitle}
              fallback={<div class="">{translateText("folder.title")}</div>}
            >
              <div class="relative">
                <div class="">{translateText("folder.title")}</div>
                <div class="absolute inset-0 opacity-70 blur-[5px]">{translateText("folder.title")}</div>
              </div>
            </Show>
          </button>
          <button
            type="button"
            onClick={async () => {
              setLibraryData("userSettings", "minimizeAfterOpen", (x) => !x);

              await writeUpdateData();
            }}
            class="relative cursor-pointer p-0 text-left"
          >
            <Show
              when={libraryData.userSettings.minimizeAfterOpen}
              fallback={<div class="">{translateText("settings.minimize_after_launch")}</div>}
            >
              <div class="relative">
                <div class="">{translateText("settings.minimize_after_launch")}</div>
                <div class="absolute inset-0 opacity-70 blur-[5px]">
                  {translateText("settings.minimize_after_launch")}
                </div>
              </div>
            </Show>
          </button>

          <button
            type="button"
            onClick={async () => {
              setLibraryData("userSettings", "closeToTray", (x) => !x);

              await writeUpdateData();
            }}
            class="relative cursor-pointer p-0 text-left"
          >
            <Show
              when={libraryData.userSettings.closeToTray}
              fallback={<span class="">{translateText("settings.close_to_tray")}</span>}
            >
              <div class="tooltip-bottom inline-block w-max">
                <div class="relative">
                  <div class="">{translateText("settings.close_to_tray")}</div>
                  <div class="absolute inset-0 opacity-70 blur-[5px]">{translateText("settings.close_to_tray")}</div>
                </div>
                <Tooltip
                  content={
                    <div>
                      turning this off and closing a game fully while a
                      <br />
                      game is running will stop tracking playtime
                    </div>
                  }
                />
              </div>
            </Show>
          </button>

          <button
            type="button"
            onClick={async () => {
              const fonts = ["sans serif", "serif", "mono"];
              setLibraryData(
                "userSettings",
                "fontName",
                fonts[(fonts.indexOf(libraryData.userSettings.fontName) + 1) % 3],
              );

              await writeUpdateData();
            }}
            class="flex cursor-pointer gap-2 p-0 text-left"
          >
            <span class="text-muted">[{translateText("settings.font")}]</span>
            <div class="">
              {translateText(libraryData.userSettings.fontName) || translateText("settings.font_sans")}
            </div>
          </button>
          <button
            type="button"
            onClick={async () => {
              const themes = ["dark", "black", "light"];
              setLibraryData(
                "userSettings",
                "currentTheme",
                themes[(themes.indexOf(libraryData.userSettings.currentTheme) + 1) % 3],
              );

              await writeUpdateData();
            }}
            class="flex cursor-pointer gap-2 p-0 text-left"
          >
            <span class="text-muted">[{translateText("settings.theme")}]</span>
            <div class="">
              {translateText(libraryData.userSettings.currentTheme) || translateText("settings.theme_dark")}
            </div>
          </button>
          <div class="relative z-999999 flex cursor-pointer gap-2">
            <LanguageSelector onSettingsPage={true} />
          </div>
        </div>
        <div class="mt-[35px]">
          <div>
            <p class="pb-1 text-muted">import games from </p>
            <div class="flex gap-4">
              <button
                type="button"
                class="tooltip-bottom icon-btn"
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
                class="tooltip-bottom icon-btn"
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
        </div>
        <div class="mt-[20px]">
          <p class="pb-1 text-muted">{translateText("settings.library_location_title")}</p>
          <button
            type="button"
            class="btn w-max"
            onClick={async () => {
              const appDataDirPath = await appDataDir();

              invoke("open_location", {
                location: appDataDirPath,
              });
            }}
          >
            {translateText("settings.open_library_location")}
          </button>
        </div>

        <div class="mt-[25px]">
          <p class="pb-1 text-muted">hotkeys</p>
          <div class="opacity-50">
            <Hotkeys onSettingsPage={true} />
          </div>
        </div>
        <div class="mt-[35px] flex justify-between">
          <div class="flex items-center gap-2">
            <button class="small-btn tooltip-bottom" type="button" onClick={checkConnections}>
              clear <span class="text-muted">v{CLEAR_VERSION}</span>
              <Tooltip content={translateText("settings.connection_retest")} />
            </button>
            {connectedToInternet() ? (
              <>
                <div class="tooltip-bottom">
                  <Globe />
                  <Tooltip content={translateText("settings.connected_internet")} />
                </div>

                {connectedToServer() ? (
                  <div class="tooltip-bottom">
                    <Server />
                    <Tooltip content={translateText("settings.connected_server")} />
                  </div>
                ) : (
                  <div class="tooltip-bottom">
                    <Disconnected />
                    <Tooltip content={translateText("settings.disconnected_server")} />
                  </div>
                )}
              </>
            ) : (
              <div class="tooltip-bottom">
                <Disconnected />
                <Tooltip content={translateText("settings.disconnected_internet")} />
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              invoke("open_location", {
                location: "https://clear.adithya.zip/feedback",
              });
            }}
            class="cursor-pointer p-0 underline"
          >
            {translateText("settings.feedback")}
          </button>
          <button
            type="button"
            onClick={() => {
              invoke("open_location", {
                location: "https://clear.adithya.zip/",
              });
            }}
            class="cursor-pointer p-0 underline"
          >
            {translateText("settings.website")}
          </button>
          <div>
            {translateText("about.made_by")}{" "}
            <button
              type="button"
              onClick={() => {
                invoke("open_location", {
                  location: "https://adithya.zip/",
                });
              }}
              class="cursor-pointer p-0 underline"
            >
              {" "}
              adithya
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              invoke("open_location", {
                location: "https://ko-fi.com/adithyasource",
              });
            }}
            class="cursor-pointer p-0 underline"
          >
            {translateText("about.buy_me_a_coffee")}
          </button>
        </div>
      </div>
    </div>
  );
}
