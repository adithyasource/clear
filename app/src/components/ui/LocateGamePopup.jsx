import { createSignal } from "solid-js";
import { StackedPopup } from "@/components/ui/StackedPopup.jsx";
import { translateText } from "@/utils/translateText";

// the first frame of the popup, the three ways a game can be located
function MainFrame(props) {
  return (
    <div class="flex w-max flex-col gap-2 p-2">
      <button
        type="button"
        class="small-btn w-max"
        onClick={() => {
          console.log("system programs");
        }}
      >
        {translateText("game.locate_system_programs")}
      </button>

      <button type="button" class="small-btn w-max" onClick={props.open}>
        {translateText("game.locate_steam")}
      </button>

      <button type="button" class="small-btn w-max" onClick={props.pickFile}>
        {translateText("game.locate_file")}
      </button>
    </div>
  );
}

// the frame that opens on top of the main frame when "from steam" is picked
function SteamFrame(props) {
  const [steamGameName, setSteamGameName] = createSignal("");

  return (
    <div class="flex w-max flex-col gap-2 p-2">
      <h2 class="h2-title opacity-80">{translateText("game.steam_locate_title")}</h2>

      <div class="flex gap-2">
        <input
          type="text"
          class="input-field h-8 w-57 px-2 py-0!"
          placeholder={translateText("game.steam_official_name")}
          value={steamGameName()}
          onInput={(e) => {
            setSteamGameName(e.currentTarget.value);
          }}
        />

        <button
          type="button"
          class="small-btn"
          onClick={() => {
            console.log(steamGameName());
            props.close();
          }}
        >
          {translateText("game.locate_short")}
        </button>
      </div>
    </div>
  );
}

export function LocateGamePopup(props) {
  return (
    <StackedPopup
      main={(frameProps) => <MainFrame open={frameProps.open} pickFile={props.onPickFile} />}
      stacked={SteamFrame}
      onClose={props.onClose}
    />
  );
}
