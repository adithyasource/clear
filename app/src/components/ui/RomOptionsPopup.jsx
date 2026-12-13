import { convertFileSrc } from "@tauri-apps/api/core";
import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { Tooltip } from "@/components/ui/Tooltip.jsx";
import { selectImageFileLocation } from "@/services/gameService.js";
import { libraryData } from "@/stores/libraryStore.js";
import { translateText } from "@/utils/translateText.js";

const EXIT_MS = 150;

function Picker(props) {
  return (
    <div class="flex w-max flex-col gap-2 p-2">
      <h2 class="h2-title opacity-80">pick your emulator</h2>

      <For each={libraryData.emulators}>{(emulator) => <div>{emulator.name}</div>}</For>

      <button type="button" class="small-btn w-max" onClick={props.onAdd}>
        + add
      </button>
    </div>
  );
}

function AddEmulator(props) {
  const [name, setName] = createSignal("");
  const [logoImage, setLogoImage] = createSignal({ type: "local", data: undefined });

  return (
    <div class="flex w-70 flex-col gap-2 p-2">
      <h2 class="h2-title opacity-80">add emulator</h2>

      <div class="flex flex-row items-stretch gap-2">
        <button
          class={`press-image tooltip-center relative w-max flex-1 cursor-pointer self-stretch p-[2px]! ${
            logoImage()?.data ? "asset-filled-minimal" : "asset-empty"
          } `}
          type="button"
          onClick={() => {
            selectImageFileLocation(setLogoImage);
          }}
        >
          <img
            src={
              logoImage()?.data
                ? convertFileSrc(logoImage()?.data)
                : // this is a gif which is completely empty
                  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII="
            }
            alt=""
            class="absolute inset-0 h-full w-full object-scale-down!"
          />
          <Tooltip content={translateText("assets.logo")} />
        </button>

        <div class="flex flex-col gap-2">
          <button type="button" class="small-btn w-max" onClick={props.onClose}>
            save
          </button>
          <button type="button" class="small-btn w-max" onClick={props.onClose}>
            locate
          </button>
        </div>
      </div>

      <input
        aria-autocomplete="none"
        type="text"
        class="small-input-field"
        placeholder="name"
        value={name()}
        onInput={(e) => {
          disableKeyboardMode();
          setName(e.currentTarget.value);
        }}
      />
    </div>
  );
}

export function RomOptionsPopup(props) {
  const [showAdd, setShowAdd] = createSignal(false);
  const [closing, setClosing] = createSignal(false);
  const [addClosing, setAddClosing] = createSignal(false);

  function closeAdd() {
    if (!showAdd() || addClosing()) return;

    setAddClosing(true);

    setTimeout(() => {
      setShowAdd(false);
      setAddClosing(false);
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
    if (showAdd()) closeAdd();
    else closePopup();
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
          class={`panel-surface ${showAdd() ? "pointer-events-none opacity-50" : "pointer-events-auto"} ${
            closing() ? "popup-fade-out" : "popup-fade-in"
          } transition duration-150`}
          inert={showAdd()}
        >
          <Picker onAdd={() => setShowAdd(true)} />
        </div>

        <Show when={showAdd()}>
          <div
            class={`panel-surface pointer-events-auto ${
              closing() || addClosing() ? "popup-fade-out" : "popup-fade-in"
            }`}
          >
            <AddEmulator onClose={closeAdd} />
          </div>
        </Show>
      </div>
    </>
  );
}
