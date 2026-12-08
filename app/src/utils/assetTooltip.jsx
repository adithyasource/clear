import { createEffect, createSignal, onCleanup } from "solid-js";
import { ChevronArrow } from "@/libraries/Icons.jsx";
import { translateText } from "@/utils/translateText";

export function delayedLoading(loading, delay = 500) {
  const [visible, setVisible] = createSignal(false);
  let timeout;

  createEffect(() => {
    clearTimeout(timeout);

    if (!loading()) {
      setVisible(false);
      return;
    }

    timeout = setTimeout(() => setVisible(true), delay);
  });

  onCleanup(() => clearTimeout(timeout));

  return visible;
}

export function assetTooltip(image, loading, placeholder, onChange) {
  if (image.type !== "remote") return placeholder;

  const position = `${image.index + 1} / ${image.data.length}`;

  function change(changeBy) {
    return (e) => {
      e.stopPropagation();
      onChange(changeBy);
    };
  }

  return [
    {
      onClick: change(-1),
      content: (
        <span class={`mono flex items-center gap-1 ${image.index === 0 ? "opacity-50" : ""}`}>
          <ChevronArrow />A
        </span>
      ),
    },
    <span class="mono">{loading ? translateText("common.loading") : position}</span>,
    {
      onClick: change(1),
      content: (
        <span class={`mono flex items-center gap-1 ${image.index + 1 === image.data.length ? "opacity-50" : ""}`}>
          <ChevronArrow class="rotate-180" />D
        </span>
      ),
    },
  ];
}
