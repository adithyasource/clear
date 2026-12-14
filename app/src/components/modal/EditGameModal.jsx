import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { createEffect, createSignal, For, Match, onCleanup, onMount, Show, Switch } from "solid-js";
import { LoadingTextAndIcon } from "@/components/modal/Loading";
import { LoadingModal } from "@/components/modal/Loading.jsx";
import { LocateGamePopup } from "@/components/ui/LocateGamePopup.jsx";
import { Tooltip } from "@/components/ui/Tooltip.jsx";
import { gameSearchResults } from "@/data/api/sgdbAssets.js";
import { getImagePath } from "@/data/storage/imageStroage";
import { ChevronArrow, Close, EpicGames, SaveDisk, Steam, TrashDelete } from "@/libraries/Icons.jsx";
import { deleteGame, updateGame } from "@/services/gameService";
import {
  autofillGameAssets,
  changeImageRemoteLocationIndex,
  fetchGameAssets,
  selectGameLocation,
  selectImageFileLocation,
} from "@/services/gameService.js";
import { userIsTabbing, windowWidth } from "@/stores/applicationStore";
import { clearContextMenuData, openContextMenu } from "@/stores/contextMenuStore";
import { libraryData } from "@/stores/libraryStore";
import { openModal } from "@/stores/modalStore";
import { closeModal, modalShowCloseConfirm, setConfirmWhileClosing } from "@/stores/modalStore.js";
import { selectedGame } from "@/stores/selectedGameStore";
import { triggerToast } from "@/stores/toastStore.js";
import { assetTooltip, delayedLoading } from "@/utils/assetTooltip.jsx";
import { checkIfConnectedToInternet, checkIfConnectedToServer } from "@/utils/internet.js";
import { getExecutableFileName } from "@/utils/paths.js";
import { translateText } from "@/utils/translateText";
import { getExecutableParentFolder } from "../../utils/paths";

export function EditGameModal() {
  const originalGame = () => libraryData.games[selectedGame()];

  const [showGridImageLoading, setShowGridImageLoading] = createSignal(false);
  const [showHeroImageLoading, setShowHeroImageLoading] = createSignal(false);
  const [showLogoImageLoading, setShowLogoImageLoading] = createSignal(false);
  const [showIconImageLoading, setShowIconImageLoading] = createSignal(false);

  const gridTooltipLoading = delayedLoading(showGridImageLoading);
  const heroTooltipLoading = delayedLoading(showHeroImageLoading);
  const logoTooltipLoading = delayedLoading(showLogoImageLoading);
  const iconTooltipLoading = delayedLoading(showIconImageLoading);

  const [gameLocation, setGameLocation] = createSignal();
  const [showLocatePopup, setShowLocatePopup] = createSignal(false);
  const [pickedSteamGame, setPickedSteamGame] = createSignal();
  const [pickedEpicGame, setPickedEpicGame] = createSignal();

  const [gameName, setGameName] = createSignal();
  const [favourite, setFavourite] = createSignal();

  const [gridImage, setGridImage] = createSignal({ type: "local", data: undefined });
  const [heroImage, setHeroImage] = createSignal({ type: "local", data: undefined });
  const [logoImage, setLogoImage] = createSignal({ type: "local", data: undefined });
  const [iconImage, setIconImage] = createSignal({ type: "local", data: undefined });

  createEffect(() => {
    const isNameEmpty = !gameName() || gameName().trim() === "";
    const isLocationEmpty = !gameLocation();
    const isGridEmpty = !gridImage()?.data;
    const isHeroEmpty = !heroImage()?.data;
    const isLogoEmpty = !logoImage()?.data;
    const isIconEmpty = !iconImage()?.data;

    const isEmpty = isNameEmpty && isLocationEmpty && isGridEmpty && isHeroEmpty && isLogoEmpty && isIconEmpty;
    setConfirmWhileClosing(!isEmpty);
  });

  const [showDeleteConfirm, setShowDeleteConfirm] = createSignal(false);
  const [hoveredAsset, setHoveredAsset] = createSignal(null);

  // opens the folder holding the executable, launcher games (steam / epic) get launched instead
  function openGameLocation() {
    if (!gameLocation()) return;

    try {
      invoke("open_location", {
        location: gameLocation().includes("://") ? gameLocation() : getExecutableParentFolder(gameLocation()),
      });
    } catch (e) {
      triggerToast(e.message);
    }
  }

  function handleLocateContextMenu(e) {
    if (!gameLocation()) return;

    openContextMenu(e, [
      {
        title: translateText("game.clear_location"),
        onClick: () => setGameLocation(undefined),
      },
      {
        title: translateText("game.open_location"),
        onClick: openGameLocation,
      },
    ]);
  }

  async function deleteGameHandler() {
    // setting folder index before since close modal will
    // clear out the selected context
    const gameId = selectedGame();

    closeModal(true);

    // setting timeout cause closemodal animation
    setTimeout(async () => {
      try {
        await deleteGame({ gameId });
      } catch (e) {
        triggerToast(`error deleting folder: ${e.message}`);
      }
    }, 220);
  }

  function canChangeRemoteImage(image, changeBy) {
    if (image.type !== "remote" || !image.data?.length) return false;

    const newIndex = image.index + changeBy;

    return newIndex >= 0 && newIndex < image.data.length;
  }

  function changeHoveredAsset(changeBy) {
    switch (hoveredAsset()) {
      case "grid":
        if (canChangeRemoteImage(gridImage(), changeBy)) {
          changeImageRemoteLocationIndex({ setter: setGridImage, changeBy });
          if (changeBy > 0) setShowGridImageLoading(true);
        }
        break;
      case "hero":
        if (canChangeRemoteImage(heroImage(), changeBy)) {
          changeImageRemoteLocationIndex({ setter: setHeroImage, changeBy });
          if (changeBy > 0) setShowHeroImageLoading(true);
        }
        break;
      case "logo":
        if (canChangeRemoteImage(logoImage(), changeBy)) {
          changeImageRemoteLocationIndex({ setter: setLogoImage, changeBy });
          if (changeBy > 0) setShowLogoImageLoading(true);
        }
        break;
      case "icon":
        if (canChangeRemoteImage(iconImage(), changeBy)) {
          changeImageRemoteLocationIndex({ setter: setIconImage, changeBy });
          if (changeBy > 0) setShowIconImageLoading(true);
        }
        break;
    }
  }

  function isTypingTarget(element) {
    return element instanceof HTMLInputElement;
  }

  // moves focus from the game name input onto the hovered asset
  // so that the a / d asset scrolling keys work right after typing a name
  function focusHoveredAsset(element) {
    const activeElement = document.activeElement;

    const activeElementIsTyping =
      activeElement instanceof HTMLInputElement || activeElement instanceof HTMLTextAreaElement;

    if (!activeElementIsTyping || activeElement === element) return;

    element?.focus({ preventScroll: true });
  }

  onMount(async () => {
    originalGame().name && setGameName(originalGame().name);
    originalGame().favourite && setFavourite(originalGame().favourite);
    originalGame().gameLocation && setGameLocation(originalGame().gameLocation);

    originalGame().gridImagePath &&
      setGridImage({
        type: "local",
        data: await getImagePath({ type: "grid", fileName: originalGame().gridImagePath }),
      });

    originalGame().heroImagePath &&
      setHeroImage({
        type: "local",
        data: await getImagePath({ type: "hero", fileName: originalGame().heroImagePath }),
      });

    originalGame().logoImagePath &&
      setLogoImage({
        type: "local",
        data: await getImagePath({ type: "logo", fileName: originalGame().logoImagePath }),
      });

    originalGame().iconImagePath &&
      setIconImage({
        type: "local",
        data: await getImagePath({ type: "icon", fileName: originalGame().iconImagePath }),
      });

    function handleHoveredAssetKeyDown(e) {
      if (userIsTabbing() || !hoveredAsset() || isTypingTarget(document.activeElement)) return;

      if (e.key === "a" || e.key === "A") {
        e.preventDefault();
        changeHoveredAsset(-1);
      }

      if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        changeHoveredAsset(1);
      }
    }

    document.addEventListener("keydown", handleHoveredAssetKeyDown);

    onCleanup(() => {
      document.removeEventListener("keydown", handleHoveredAssetKeyDown);
    });
  });

  const [searchResults, setSearchResults] = createSignal();

  const [fetchingAssetsLoading, setFetchingAssetsLoading] = createSignal(false);

  createEffect(() => {
    console.log("type:", logoImage().type);
    console.log("data:", logoImage().data);
  });

  async function searchGameName() {
    try {
      await Promise.all([checkIfConnectedToInternet(), checkIfConnectedToServer()]);
    } catch (e) {
      triggerToast(e.message);
      return;
    }

    setSearchResults(undefined);

    try {
      const result = await gameSearchResults(gameName());

      setSearchResults(result);
    } catch (e) {
      triggerToast(e.message);
    }
  }

  async function handleContextMenu(e, type) {
    let originalImage;
    let currentImage;
    let setCurrentImage;

    switch (type) {
      case "grid":
        originalImage = originalGame().gridImagePath;
        currentImage = gridImage;
        setCurrentImage = setGridImage;
        break;

      case "hero":
        originalImage = originalGame().heroImagePath;
        currentImage = heroImage;
        setCurrentImage = setHeroImage;
        break;

      case "logo":
        originalImage = originalGame().logoImagePath;
        currentImage = logoImage;
        setCurrentImage = setLogoImage;
        break;

      case "icon":
        originalImage = originalGame().iconImagePath;
        currentImage = iconImage;
        setCurrentImage = setIconImage;
        break;
    }

    if (!originalImage && !currentImage().data) return;

    const currentImagePath = currentImage().data;

    const options = [];

    if (currentImagePath) {
      options.push({
        title: `remove ${type} image`,
        onClick: () => {
          setCurrentImage({ type: "local", data: undefined });
        },
      });
    }

    if (originalImage) {
      const originalImagePath = await getImagePath({ type: type, fileName: originalImage });

      if (currentImagePath !== originalImagePath || (!currentImagePath && originalImagePath)) {
        options.push({
          title: "revert to old image",
          onClick: () => {
            setCurrentImage({
              type: "local",
              data: originalImagePath,
            });

            clearContextMenuData();
          },
        });
      }
    }

    openContextMenu(e, options);
  }

  return (
    <div class="flex w-336 flex-col items-center justify-center gap-3 max-large:w-244">
      <div class="flex w-full justify-between">
        <div>
          <h1 class="title">{translateText("game.edit")}</h1>
        </div>
        <div class="flex items-center gap-4">
          <button
            type="button"
            class="cursor-pointer"
            onClick={() => {
              setFavourite((x) => !x);
            }}
          >
            <Show when={favourite()} fallback={<div class="w-max!">{translateText("common.favourite")}</div>}>
              <div class="relative">
                <div class="w-max!">{translateText("common.favourite")}</div>
                <div class="absolute inset-0 w-max! opacity-70 blur-[5px]">{translateText("common.favourite")}</div>
              </div>
            </Show>
          </button>
          <button
            type="button"
            onClick={async () => {
              if ([gridImage(), heroImage(), logoImage(), iconImage()].some((x) => x.type === "remote")) {
                try {
                  await Promise.all([checkIfConnectedToInternet(), checkIfConnectedToServer()]);
                } catch (e) {
                  triggerToast(e.message);
                  return;
                }
              }
              try {
                openModal({
                  type: "loading",
                  component: LoadingModal,
                });

                await updateGame(selectedGame(), {
                  name: gameName(),
                  favourite: favourite(),
                  gameLocation: gameLocation(),
                  gridImage: gridImage(),
                  heroImage: heroImage(),
                  logoImage: logoImage(),
                  iconImage: iconImage(),
                });
              } catch (e) {
                triggerToast(`error: ${e.message}`);
              }

              closeModal(true);
            }}
            class="icon-btn"
          >
            <p class="w-max!">{translateText("common.save")}</p>

            <SaveDisk />
          </button>
          <button
            type="button"
            onClick={() => {
              showDeleteConfirm() ? deleteGameHandler() : setShowDeleteConfirm(true);
              setTimeout(() => {
                setShowDeleteConfirm(false);
              }, 1500);
            }}
            class="icon-btn"
          >
            <span class="danger-text w-max">
              {showDeleteConfirm() ? translateText("common.confirm") : translateText("common.delete")}
            </span>
            <TrashDelete />
          </button>
          {
            // bumping up z index for this button cause the tooltip gets hidden
          }
          <button
            type="button"
            class="tooltip-delayed-bottom btn z-99999 w-max"
            onClick={() => {
              closeModal();
            }}
          >
            {modalShowCloseConfirm() ? (
              <span class="danger-text whitespace-nowrap">{translateText("common.hit_confirm")}</span>
            ) : (
              <Close />
            )}
            <Tooltip content={translateText("common.close")} />
          </button>
        </div>
      </div>

      <div class="flex gap-4">
        {/* grid image card */}

        <button
          type="button"
          onClick={() => {
            selectImageFileLocation(setGridImage);
          }}
          onScroll={() => {}}
          onMouseEnter={(e) => {
            focusHoveredAsset(e.currentTarget);
            setHoveredAsset("grid");
          }}
          onMouseLeave={() => {
            setHoveredAsset(null);
          }}
          onKeyDown={(e) => {
            if (gridImage().type === "remote") {
              if ((e.key === "ArrowRight" || e.key === "ArrowUp") && canChangeRemoteImage(gridImage(), 1)) {
                changeImageRemoteLocationIndex({ setter: setGridImage, changeBy: 1 });
                setShowGridImageLoading(true);
              }

              if ((e.key === "ArrowLeft" || e.key === "ArrowDown") && canChangeRemoteImage(gridImage(), -1)) {
                changeImageRemoteLocationIndex({ setter: setGridImage, changeBy: -1 });
              }
            }
          }}
          onContextMenu={async (e) => {
            await handleContextMenu(e, "grid");
          }}
          class="press-image tooltip-bottom aspect-2/3 h-[400px] cursor-pointer bg-media-placeholder p-0 max-large:h-[300px]"
        >
          <img
            src={
              gridImage().type === "remote"
                ? gridImage().data[gridImage().index].thumb
                : gridImage().type === "local" && gridImage().data
                  ? convertFileSrc(gridImage().data)
                  : // this is a gif which is completely empty
                    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII="
            }
            alt=""
            class={`relative inset-0 w-full ${showGridImageLoading() ? "opacity-0" : ""}  `}
            onLoad={() => {
              setShowGridImageLoading(false);
            }}
          />
          <Tooltip
            content={assetTooltip(gridImage(), gridTooltipLoading(), translateText("assets.cover"), changeHoveredAsset)}
          />
        </button>

        <div class="relative z-20 flex flex-col gap-3">
          <div class="flex">
            {/* hero image card */}

            <button
              type="button"
              onClick={() => {
                selectImageFileLocation(setHeroImage);
              }}
              onScroll={() => {}}
              onMouseEnter={(e) => {
                focusHoveredAsset(e.currentTarget);
                setHoveredAsset("hero");
              }}
              onMouseLeave={() => {
                setHoveredAsset(null);
              }}
              onKeyDown={(e) => {
                if (heroImage().type === "remote") {
                  if ((e.key === "ArrowRight" || e.key === "ArrowUp") && canChangeRemoteImage(heroImage(), 1)) {
                    changeImageRemoteLocationIndex({ setter: setHeroImage, changeBy: 1 });
                    setShowHeroImageLoading(true);
                  }

                  if ((e.key === "ArrowLeft" || e.key === "ArrowDown") && canChangeRemoteImage(heroImage(), -1)) {
                    changeImageRemoteLocationIndex({ setter: setHeroImage, changeBy: -1 });
                  }
                }
              }}
              onContextMenu={async (e) => {
                await handleContextMenu(e, "hero");
              }}
              class="press-image tooltip-center relative z-20 aspect-67/26 h-[350px] cursor-pointer bg-media-placeholder p-0 max-large:h-[250px]"
            >
              <img
                src={
                  heroImage().type === "remote"
                    ? heroImage().data[heroImage().index].thumb
                    : heroImage().type === "local" && heroImage().data
                      ? convertFileSrc(heroImage().data)
                      : // this is a gif which is completely empty
                        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII="
                }
                alt=""
                class={`relative z-10 aspect-96/31 h-full w-full ${showHeroImageLoading() ? "opacity-0" : ""}`}
                onLoad={() => {
                  setShowHeroImageLoading(false);
                }}
              />
              <img
                src={
                  heroImage().type === "remote"
                    ? heroImage().data[heroImage().index].thumb
                    : heroImage().type === "local" && heroImage().data
                      ? convertFileSrc(heroImage().data)
                      : // this is a gif which is completely empty
                        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII="
                }
                onLoad={() => {
                  setShowHeroImageLoading(false);
                }}
                alt=""
                class="pointer-events-none absolute inset-0 aspect-96/31 h-full w-full opacity-[0.4] blur-[80px]"
              />
              <Tooltip
                content={assetTooltip(
                  heroImage(),
                  heroTooltipLoading(),
                  translateText("assets.hero"),
                  changeHoveredAsset,
                )}
              />
            </button>

            {/* logo image card */}

            <button
              type="button"
              onClick={() => {
                selectImageFileLocation(setLogoImage);
              }}
              onContextMenu={async (e) => {
                await handleContextMenu(e, "logo");
              }}
              onScroll={() => {}}
              onMouseEnter={(e) => {
                focusHoveredAsset(e.currentTarget);
                setHoveredAsset("logo");
              }}
              onMouseLeave={() => {
                setHoveredAsset(null);
              }}
              onKeyDown={(e) => {
                if (logoImage().type === "remote") {
                  if ((e.key === "ArrowRight" || e.key === "ArrowUp") && canChangeRemoteImage(logoImage(), 1)) {
                    changeImageRemoteLocationIndex({ setter: setLogoImage, changeBy: 1 });
                    setShowLogoImageLoading(true);
                  }

                  if ((e.key === "ArrowLeft" || e.key === "ArrowDown") && canChangeRemoteImage(logoImage(), -1)) {
                    changeImageRemoteLocationIndex({ setter: setLogoImage, changeBy: -1 });
                  }
                }
              }}
              class={`press-image !absolute tooltip-bottom bottom-[70px] left-[20px] z-100 h-[90px] w-[250px] cursor-pointer p-[2px]! max-large:h-[90px] max-large:w-[243px] ${
                logoImage().data ? "asset-filled" : "asset-empty"
              } `}
            >
              <img
                src={
                  logoImage().type === "remote"
                    ? logoImage().data[logoImage().index].thumb
                    : logoImage().type === "local" && logoImage().data
                      ? convertFileSrc(logoImage().data)
                      : // this is a gif which is completely empty
                        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII="
                }
                alt=""
                class={`h-full w-full object-scale-down! ${showLogoImageLoading() ? "opacity-0" : ""}`}
                onLoad={() => {
                  setShowLogoImageLoading(false);
                }}
              />
              <Tooltip
                content={assetTooltip(
                  logoImage(),
                  logoTooltipLoading(),
                  translateText("assets.logo"),
                  changeHoveredAsset,
                )}
              />
            </button>
          </div>

          <div class="flex cursor-pointer items-center gap-3">
            <button
              type="button"
              onClick={() => {
                selectImageFileLocation(setIconImage);
              }}
              onContextMenu={async (e) => {
                await handleContextMenu(e, "icon");
              }}
              onScroll={() => {}}
              onMouseEnter={(e) => {
                focusHoveredAsset(e.currentTarget);
                setHoveredAsset("icon");
              }}
              onMouseLeave={() => {
                setHoveredAsset(null);
              }}
              onKeyDown={(e) => {
                if (iconImage().type === "remote") {
                  if ((e.key === "ArrowRight" || e.key === "ArrowUp") && canChangeRemoteImage(iconImage(), 1)) {
                    changeImageRemoteLocationIndex({ setter: setIconImage, changeBy: 1 });
                    setShowIconImageLoading(true);
                  }

                  if ((e.key === "ArrowLeft" || e.key === "ArrowDown") && canChangeRemoteImage(iconImage(), -1)) {
                    changeImageRemoteLocationIndex({ setter: setIconImage, changeBy: -1 });
                  }
                }
              }}
              class={`press-image group tooltip-bottom relative cursor-pointer p-0 ${
                iconImage().data ? "asset-filled-minimal" : "asset-empty"
              }`}
            >
              <img
                src={
                  iconImage().type === "remote"
                    ? iconImage().data[iconImage().index].thumb
                    : iconImage().type === "local" && iconImage().data
                      ? convertFileSrc(iconImage().data)
                      : // this is a gif which is completely empty
                        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII="
                }
                alt=""
                class={`h-12 w-12 object-scale-down! ${showIconImageLoading() ? "opacity-0" : ""}`}
                onLoad={() => {
                  setShowIconImageLoading(false);
                }}
              />
              <Tooltip
                content={assetTooltip(
                  iconImage(),
                  iconTooltipLoading(),
                  translateText("assets.icon"),
                  changeHoveredAsset,
                )}
              />
            </button>

            <div class="gameInput glass-input flex grow items-center">
              <input
                aria-autocomplete="none"
                type="text"
                name=""
                id=""
                onInput={(e) => {
                  setGameName(e.currentTarget.value);
                }}
                value={gameName()}
                class="input-field grow bg-transparent!"
                placeholder={translateText("game.name")}
              />
              <button
                type="button"
                class="small-btn mt-0! mr-2! w-max! px-3 py-1"
                onClick={() => {
                  if (!gameName()) {
                    triggerToast(translateText("error.no_game_name"));
                    return;
                  }

                  searchGameName();
                  setSearchResults(undefined);
                }}
              >
                <Show when={!fetchingAssetsLoading()} fallback={LoadingTextAndIcon()}>
                  <Switch>
                    <Match when={libraryData.userSettings.language === "fr" && windowWidth() >= 1500}>
                      {translateText("assets.auto_find")}
                    </Match>

                    <Match when={libraryData.userSettings.language === "fr" && windowWidth() <= 1500}>
                      <p class="w-[70px] text-clip text-[10px]">{translateText("assets.auto_find")}</p>
                    </Match>

                    <Match when={libraryData.userSettings.language !== "fr"}>{translateText("assets.auto_find")}</Match>
                  </Switch>
                </Show>
              </button>
              <button
                type="button"
                class="small-btn mt-0! mr-2! w-max! px-3 py-1"
                onClick={() => {
                  gameName() === undefined
                    ? invoke("open_location", {
                        location: "https://www.steamgriddb.com/",
                      })
                    : gameName() === ""
                      ? invoke("open_location", {
                          location: "https://www.steamgriddb.com/",
                        })
                      : invoke("open_location", {
                          location: `https://www.steamgriddb.com/search/grids?term=${gameName()}`,
                        });
                }}
              >
                <Switch>
                  <Match when={libraryData.userSettings.language === "fr" && windowWidth() >= 1500}>
                    {translateText("assets.find")}
                  </Match>

                  <Match when={libraryData.userSettings.language === "fr" && windowWidth() <= 1500}>
                    <p class="w-[100px] text-clip text-[10px]">{translateText("assets.find")}</p>
                  </Match>

                  <Match when={libraryData.userSettings.language !== "fr"}>{translateText("assets.find")}</Match>
                </Switch>
              </button>
            </div>

            <div class="relative">
              <button
                type="button"
                onClick={() => {
                  setShowLocatePopup((x) => !x);
                }}
                onContextMenu={handleLocateContextMenu}
                onAuxClick={(e) => {
                  e.preventDefault();
                  if (e.button === 1) openGameLocation();
                }}
                class="btn w-max"
              >
                <span
                  class={`transition-opacity duration-150 motion-reduce:duration-0 ${showLocatePopup() ? "opacity-70" : ""}`}
                >
                  <Show
                    when={gameLocation()?.includes("://")}
                    fallback={!gameLocation() ? translateText("game.locate") : getExecutableFileName(gameLocation())}
                  >
                    <span class="flex w-max items-center gap-2">
                      <Show when={gameLocation().startsWith("steam://")} fallback={<EpicGames />}>
                        <Steam />
                      </Show>
                      <span>{pickedSteamGame()?.name ?? pickedEpicGame()?.name ?? gameName()}</span>
                    </span>
                  </Show>
                </span>
              </button>

              <Show when={showLocatePopup()}>
                <LocateGamePopup
                  onClose={() => {
                    setShowLocatePopup(false);
                  }}
                  onPickFile={() => {
                    setPickedSteamGame(undefined);
                    setPickedEpicGame(undefined);
                    selectGameLocation(setGameLocation);
                  }}
                  onPickSteamGame={(game) => {
                    setGameLocation(`steam://rungameid/${game.steamId}`);

                    // the picked name is used for the locate button, the name field only
                    // gets it when nothing was typed in yet
                    setPickedSteamGame(game);

                    if (!gameName()) setGameName(game.name);
                    setPickedEpicGame(undefined);
                  }}
                  onPickEpicGame={(game) => {
                    setGameLocation(game.launchUri);

                    // same as steam, the epic launcher uri is the whole game location
                    setPickedEpicGame(game);

                    if (!gameName()) setGameName(game.name);
                    setPickedSteamGame(undefined);
                  }}
                  onPickProgram={(program) => {
                    setPickedSteamGame(undefined);
                    setPickedEpicGame(undefined);
                    setGameLocation(program.path);

                    if (!gameName()) setGameName(program.name);
                  }}
                  onAutofill={async (game) => {
                    try {
                      const { warning } = await autofillGameAssets({
                        steamId: game.steamId,
                        name: game.name,
                        setters: { grid: setGridImage, hero: setHeroImage, logo: setLogoImage, icon: setIconImage },
                      });

                      if (warning) triggerToast(warning);
                    } catch (e) {
                      triggerToast(e.message);
                    }
                  }}
                />
              </Show>
            </div>
          </div>
        </div>
      </div>

      <div class="flex w-336 justify-between max-large:w-244">
        <Show when={searchResults()}>
          <span class="opacity-80">{translateText("game.select_official_name")}</span>
        </Show>
        <span class="ml-auto opacity-50">{translateText("game.right_click_options")}</span>
      </div>

      <Show when={searchResults()}>
        <div class="gameInput glass-input flex h-12 w-full gap-2 px-2">
          <button
            type="button"
            onClick={() => {
              document.getElementById("SGDBGamesContainer").scrollLeft -= 40;
            }}
            class="tooltip-delayed-bottom cursor-pointer"
          >
            <ChevronArrow />
            <Tooltip content={translateText("assets.scroll_left")} />
          </button>
          <div id="SGDBGamesContainer" class="SGDBGamesContainer flex gap-6 overflow-x-auto scroll-smooth">
            <For each={searchResults()}>
              {(foundGame) => {
                return (
                  <button
                    type="button"
                    class="shrink-0 cursor-pointer"
                    onClick={async () => {
                      setSearchResults(undefined);
                      setFetchingAssetsLoading(true);

                      try {
                        const { warning } = await fetchGameAssets({
                          gameId: foundGame.id,
                          setters: {
                            grid: setGridImage,
                            hero: setHeroImage,
                            logo: setLogoImage,
                            icon: setIconImage,
                          },
                        });

                        if (warning) {
                          triggerToast(warning);
                        }
                      } catch (e) {
                        triggerToast(e.message);
                      } finally {
                        setFetchingAssetsLoading(false);
                      }
                    }}
                  >
                    {foundGame.name}
                  </button>
                );
              }}
            </For>
          </div>
          <button
            type="button"
            onClick={() => {
              document.getElementById("SGDBGamesContainer").scrollLeft += 40;
            }}
            class="tooltip-delayed-bottom cursor-pointer"
          >
            <div class="rotate-180">
              <ChevronArrow />
            </div>
            <Tooltip content={translateText("assets.scroll_right")} />
          </button>
        </div>
      </Show>
    </div>
  );
}
