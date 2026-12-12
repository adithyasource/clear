/** biome-ignore-all lint/a11y/noStaticElementInteractions: <explanation> */
/** biome-ignore-all lint/a11y/useKeyWithClickEvents: <explanation> */
import { createSignal, onCleanup, onMount, Show } from "solid-js";
import { Dynamic } from "solid-js/web";

// how long the panels take to fade out before the caller drops the popup
const EXIT_MS = 150;

// a floating panel that can stack a second panel on top of itself.
// `main` is a component that gets `open` (hand it the component to stack on top)
// and `closePopup`, everything inside either of them is up to the caller.
export function StackedPopup(props) {
  const [stackedFrame, setStackedFrame] = createSignal(null);
  const [closing, setClosing] = createSignal(false);
  const [stackedClosing, setStackedClosing] = createSignal(false);
  let closeTimer;
  let stackedTimer;

  // the panels fade in and out with the same animation the modals use
  const fadeIn = "animate-[dialogFadeIn_0.15s_ease_forwards]";
  const fadeOut = "animate-[dialogFadeOut_0.15s_ease_forwards]";

  function open(frame) {
    clearTimeout(stackedTimer);
    setStackedClosing(false);
    setStackedFrame(() => frame);
  }

  // fades the stacked frame out before dropping it
  function closeStacked() {
    if (!stackedFrame() || stackedClosing()) return;

    setStackedClosing(true);

    stackedTimer = setTimeout(() => {
      setStackedFrame(null);
      setStackedClosing(false);
    }, EXIT_MS);
  }

  // fades everything out first, then lets the caller unmount the popup
  function closePopup() {
    if (closing()) return;

    setClosing(true);

    closeTimer = setTimeout(() => {
      setClosing(false);
      setStackedClosing(false);
      setStackedFrame(null);
      props.onClose();
    }, EXIT_MS);
  }

  // dropping one level at a time, the stacked frame goes before the popup itself
  function dismiss() {
    if (stackedFrame()) {
      closeStacked();
    } else {
      closePopup();
    }
  }

  onMount(() => {
    function handler(e) {
      if (e.key !== "Escape") return;

      // escape should only drop the popup, not the whole modal behind it
      e.stopPropagation();
      dismiss();
    }

    document.addEventListener("keydown", handler, true);

    onCleanup(() => {
      document.removeEventListener("keydown", handler, true);
      clearTimeout(closeTimer);
      clearTimeout(stackedTimer);
    });
  });

  return (
    <>
      {/* click catcher, under the frames (z-100000) so a click anywhere else dismisses one level */}
      <div class="fixed inset-0 z-99999" onClick={dismiss} onContextMenu={dismiss} />

      {/* frames go bottom to top, the main frame stays visible under the stacked one */}
      <div
        class={`pointer-events-none absolute bottom-[calc(100%+5px)] left-1/2 z-100000 flex w-0 flex-col-reverse items-center gap-2 ${props.class ?? ""}`}
      >
        <div
          class={`panel-surface ${stackedFrame() ? "pointer-events-none" : "pointer-events-auto"} ${closing() ? fadeOut : fadeIn} transition duration-150 motion-reduce:animate-none motion-reduce:duration-0`}
        >
          {/* the main frame is inert while a store list is stacked on top, so its
              buttons cannot be clicked, focused or hovered */}
          <div class={stackedFrame() ? "pointer-events-none opacity-50" : ""} inert={stackedFrame()}>
            <Dynamic component={props.main} open={open} closePopup={closePopup} />
          </div>
        </div>

        <Show when={stackedFrame()}>
          <div
            class={`panel-surface pointer-events-auto ${closing() || stackedClosing() ? fadeOut : fadeIn} motion-reduce:animate-none`}
          >
            <Dynamic component={stackedFrame()} closeStacked={closeStacked} />
          </div>
        </Show>
      </div>
    </>
  );
}
