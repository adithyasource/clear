/** biome-ignore-all lint/a11y/noStaticElementInteractions: hover zone */
import { createEffect, createResource, createSignal, onCleanup, onMount, Show } from "solid-js";
import { gameFileTooltip } from "@/components/ui/MissingFileDot.jsx";
import { Tooltip } from "@/components/ui/Tooltip.jsx";
import { Clock, Close, Play, Settings } from "@/libraries/Icons.jsx";
import { openGame } from "@/services/gameService.js";
import {
  formatHours,
  isPlaying,
  liveSeconds,
  secondsThisWeek,
  totalSeconds,
  trackedOverAWeek,
} from "@/services/timeStatsService.js";
import { missingGames } from "@/stores/gameFileStore";
import { closeModal } from "@/stores/modalStore.js";
import { triggerToast } from "@/stores/toastStore.js";
import {
  getCachedGameImageSource,
  getGameImageSource,
  movePreloadedImageElement,
  restorePreloadedImageElement,
} from "@/utils/preloadGameImages.js";
import { translateText } from "@/utils/translateText";
import { libraryData } from "../../stores/libraryStore";
import { openModal } from "../../stores/modalStore";
import { selectedGame, setSelectedGame } from "../../stores/selectedGameStore";
import { EditGameModal } from "./EditGameModal";

export function GamePopUpModal() {
  // keep the last game around while the modal fades out: closing clears the
  // selection right away, and dropping the game mid-animation would collapse
  // the stats bar and shift the layout
  let lastGame;
  let lastGameId;
  const game = () => {
    const id = selectedGame();
    const current = libraryData.games[id];
    if (current) {
      lastGame = current;
      lastGameId = id;
    }
    return current ?? lastGame;
  };
  const gameId = () => selectedGame() ?? lastGameId;
  let heroImageTarget;
  let logoImageTarget;
  let heroBox;
  let deadzoneEl;

  // the bottom stats bar only fades in while the pointer is in the wedge below
  // the line from the screen centre through the hero's bottom corners
  const [showStats, setShowStats] = createSignal(false);
  const [zoneClip, setZoneClip] = createSignal("");

  const updateZoneClip = () => {
    const rect = heroBox?.getBoundingClientRect();
    const deadzone = deadzoneEl?.getBoundingClientRect();
    if (!rect) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const ox = width / 2;
    const oy = height / 2;
    const deadW = (deadzone?.width ?? 0) / 2;
    const deadH = (deadzone?.height ?? 0) / 2;

    // cast a ray from the screen centre through (x, y) and note where it
    // leaves the dead-zone rect and where it leaves the screen
    const cast = (x, y) => {
      const dx = x - ox;
      const dy = y - oy;
      const tDeadX = dx ? deadW / Math.abs(dx) : Number.POSITIVE_INFINITY;
      const tDeadY = dy > 0 ? deadH / dy : Number.POSITIVE_INFINITY;
      const tDead = Math.min(tDeadX, tDeadY);
      const tEdgeX = dx ? (dx < 0 ? ox : width - ox) / Math.abs(dx) : Number.POSITIVE_INFINITY;
      const tEdgeY = dy > 0 ? (height - oy) / dy : Number.POSITIVE_INFINITY;
      const tEdge = Math.min(tEdgeX, tEdgeY);
      const at = (t) => [ox + dx * t, oy + dy * t];
      return { edge: at(tEdge), cut: at(tDead), cutSide: tDeadX < tDeadY ? Math.sign(dx) : 0 };
    };

    const left = cast(rect.left, rect.bottom);
    const right = cast(rect.right, rect.bottom);

    const points = [
      left.edge,
      ...(left.edge[0] <= 0.5 ? [[0, height]] : []),
      ...(right.edge[0] >= width - 0.5 ? [[width, height]] : []),
      right.edge,
      right.cut,
      ...(right.cutSide === 1 ? [[ox + deadW, oy + deadH]] : []),
      ...(left.cutSide === -1 ? [[ox - deadW, oy + deadH]] : []),
      left.cut,
    ];
    setZoneClip(
      points.map(([x, y]) => `${((x / width) * 100).toFixed(2)}% ${((y / height) * 100).toFixed(2)}%`).join(", "),
    );
  };

  onMount(() => {
    updateZoneClip();
    window.addEventListener("resize", updateZoneClip);
    onCleanup(() => window.removeEventListener("resize", updateZoneClip));
  });

  const [heroImageFile] = createResource(
    () => game()?.heroImagePath,
    (filePath) => {
      if (!filePath) return null;
      return getCachedGameImageSource("hero", filePath) ?? getGameImageSource("hero", filePath);
    },
  );

  const [logoImageFile] = createResource(
    () => game()?.logoImagePath,
    (filePath) => {
      if (!filePath) return null;
      return getCachedGameImageSource("logo", filePath) ?? getGameImageSource("logo", filePath);
    },
  );

  const hero = () => heroImageFile();
  const logo = () => logoImageFile();

  // nothing is shown until the first session has been recorded
  const hasPlaytime = () => (game()?.timeStats?.sessions?.length ?? 0) > 0;

  createEffect(() => {
    const currentGame = game();
    if (!currentGame) return;

    if (heroImageTarget && currentGame.heroImagePath) {
      void movePreloadedImageElement(
        "hero",
        currentGame.heroImagePath,
        heroImageTarget,
        "aspect-96/31 h-[350px] max-large:h-[270px]",
      );
    }

    if (logoImageTarget && currentGame.logoImagePath) {
      void movePreloadedImageElement(
        "logo",
        currentGame.logoImagePath,
        logoImageTarget,
        "relative aspect-auto max-h-[100px] max-w-[400px] max-large:max-h-[70px] max-large:max-w-[300px]",
      );
    }
  });

  onCleanup(() => {
    const currentGame = game();
    if (!currentGame) return;

    restorePreloadedImageElement("hero", currentGame.heroImagePath);
    restorePreloadedImageElement("logo", currentGame.logoImagePath);
  });

  return (
    <div>
      <div class="relative flex h-screen w-screen flex-col items-center justify-center bg-overlay px-[40px]">
        <img src={hero()} alt="" class="absolute -z-10 h-[350px] opacity-[0.4] blur-[80px] max-large:h-[270px]" />
        <div ref={heroBox} class="relative">
          <div class="absolute right-[30px] bottom-[30px] z-20 flex items-end gap-[15px]">
            <Show
              when={game()?.gameLocation && !missingGames()[gameId()]}
              fallback={
                <button type="button" class="tooltip-bottom icon-btn-transparent w-max cursor-not-allowed!">
                  <div class="w-max! opacity-50">{translateText("common.play")}</div>
                  <div class="opacity-50">
                    <Play />
                  </div>
                  <Tooltip content={gameFileTooltip(gameId())} />
                </button>
              }
            >
              <button
                type="button"
                class="icon-btn-transparent w-max"
                onClick={async () => {
                  try {
                    const res = await openGame(game().gameLocation);
                    if (res?.ok) {
                      triggerToast(res.message);
                    }
                  } catch (err) {
                    triggerToast(err.message);
                  }
                  return;
                }}
              >
                <div class="w-max!">{translateText("common.play")}</div>
                <Play />
              </button>
            </Show>

            <button
              type="button"
              class="tooltip-delayed-bottom btn-transparent"
              onClick={() => {
                openModal({
                  type: "editGame",
                  component: EditGameModal,
                  confirmWhileClosing: true,
                  onClose: () => {
                    setSelectedGame();
                  },
                });
              }}
            >
              <Settings />
              <Tooltip content={translateText("settings.title")} />
            </button>
            <button
              type="button"
              class="tooltip-delayed-bottom btn-transparent"
              onClick={() => {
                closeModal(true);
              }}
            >
              <Close />
              <Tooltip content={translateText("common.close")} />
            </button>
          </div>
          <Show
            when={hero()}
            fallback={<div class="aspect-96/31 h-[350px] bg-media-placeholder max-large:h-[270px]" />}
          >
            <div ref={heroImageTarget} class="aspect-96/31 h-[350px] max-large:h-[270px]" />
          </Show>

          <Show when={logo()}>
            <div class="absolute bottom-[30px] left-[25px] flex h-[70px] w-[300px] items-center align-middle max-large:bottom-[15px]">
              <div ref={logoImageTarget} />
            </div>
          </Show>
        </div>

        <Show when={hasPlaytime()}>
          <div class="mt-3 flex w-293 flex-row justify-between max-large:w-222">
            <div />
            <div
              class={`pointer-events-none flex flex-row items-center gap-2 transition-opacity duration-200 ${showStats() ? "opacity-100" : "opacity-0"}`}
            >
              <Clock />
              <div class="text-[11px]">
                {formatHours(totalSeconds(game()))} {translateText("timeStats.total")}
              </div>
              <Show when={trackedOverAWeek(game())}>
                <div class="flex flex-row gap-2 text-[10px] opacity-80">
                  <p>|</p>
                  <Show
                    when={isPlaying(game())}
                    fallback={
                      <>
                        {formatHours(secondsThisWeek(game()))} {translateText("timeStats.this_week")}
                      </>
                    }
                  >
                    {formatHours(liveSeconds(game()))} {translateText("timeStats.this_session")}
                  </Show>
                </div>
              </Show>
            </div>
          </div>
        </Show>

        {/* size of the ignored middle zone: edit these Tailwind classes */}
        <div
          ref={deadzoneEl}
          class="pointer-events-none invisible absolute top-1/2 left-1/2 h-[25vh] w-[100vw] -translate-x-1/2 -translate-y-1/2 max-large:h-[22vh] max-large:w-[100vw]"
        />

        <Show when={hasPlaytime()}>
          {/* add to class for visual bg-red-500/25*/}
          <div
            class="absolute inset-0 z-10"
            style={{ "clip-path": `polygon(${zoneClip()})` }}
            onMouseEnter={() => setShowStats(true)}
            onMouseLeave={() => setShowStats(false)}
          />
        </Show>
      </div>
    </div>
  );
}
