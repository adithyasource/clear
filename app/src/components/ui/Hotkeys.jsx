import { For } from "solid-js";
import { systemPlatform } from "@/stores/applicationStore";
import { translateText } from "@/utils/translateText";

// the same list on both screens, only the column count differs
const hotkeys = [
  { key: "n", label: "sidebar.new_game" },
  { key: ",", label: "sidebar.open_settings" },
  { key: "f", label: "search.search_bar" },
  { key: "m", label: "sidebar.new_folder" },
  { key: "l", label: "sidebar.open_notepad" },
  { key: "s", label: "sidebar.hide" },
  { key: "w", label: "sidebar.close_app" },
  { key: "- / =", label: "sidebar.change_zoom" },
  { key: "click", label: "search.quick_open" },
];

function Hotkey(props) {
  // read inside the jsx so it follows the platform once it is known
  const modifier = () => (systemPlatform() === "windows" ? "ctrl" : "⌘");

  return (
    <div class="flex items-center gap-3">
      <div class="w-max bg-card-muted px-3 py-1">
        {modifier()} + {props.hotkey.key}
      </div>

      {translateText(props.hotkey.label)}
    </div>
  );
}

export function Hotkeys(props) {
  return (
    <div class={`grid gap-y-4 ${props.onSettingsPage ? "grid-cols-3" : "grid-cols-2"}`}>
      <For each={hotkeys}>{(hotkey) => <Hotkey hotkey={hotkey} />}</For>
    </div>
  );
}
