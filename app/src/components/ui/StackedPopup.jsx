/** biome-ignore-all lint/a11y/noStaticElementInteractions: <explanation> */
/** biome-ignore-all lint/a11y/useKeyWithClickEvents: <explanation> */
import { createSignal, onCleanup, onMount, Show } from "solid-js";
import { Dynamic } from "solid-js/web";

// a floating panel that can stack a second panel on top of itself.
// `main` is a component that gets `open` (hand it the component to stack on top)
// `close`, everything inside either of them is up to the caller.
export function StackedPopup(props) {
  const [stackedFrame, setStackedFrame] = createSignal(null);

  function open(frame) {
    setStackedFrame(() => frame);
  }

  function close() {
    setStackedFrame(null);
  }

  onMount(() => {
    function handler(e) {
      if (e.key !== "Escape") return;

      // escape should only drop the popup, not the whole modal behind it
      e.stopPropagation();

      if (stackedFrame()) {
        close();
      } else {
        props.onClose();
      }
    }

    document.addEventListener("keydown", handler, true);

    onCleanup(() => {
      document.removeEventListener("keydown", handler, true);
    });
  });

  return (
    <>
      {/* <div class="fixed inset-0 z-999999" onClick={props.onClose} onContextMenu={props.onClose} */}

      {/* frames go bottom to top, the main frame stays visible under the stacked one */}
      <div
        class={`absolute bottom-[calc(100%+10px)] left-1/2 z-100000 flex -translate-x-1/2 flex-col-reverse items-center gap-2 ${props.class ?? ""}`}
      >
        <div class="relative">
          <div class="panel-surface transition duration-150 motion-reduce:duration-0">
            <div class={`${stackedFrame() ? "opacity-50" : ""}`}>
              <Dynamic component={props.main} open={open} />
            </div>
          </div>

          {/* while something is stacked on top, a click anywhere on the main frame drops it */}
          <Show when={stackedFrame()}>
            <div class="absolute inset-0 cursor-pointer" onClick={close} />
          </Show>
        </div>

        <Show when={stackedFrame()}>
          <div class="panel-surface">
            <Dynamic component={stackedFrame()} close={close} />
          </div>
        </Show>
      </div>
    </>
  );
}
