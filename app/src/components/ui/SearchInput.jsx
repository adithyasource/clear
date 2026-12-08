import { disableKeyboardMode } from "@/services/keyboardService.js";
import { search, setSearch } from "@/stores/searchStore";
import { translateText } from "@/utils/translateText";

export function SearchInput(props) {
  return (
    <input
      ref={props.ref}
      id={props.id}
      aria-autocomplete="none"
      type="text"
      class={`input-field ${props.class ?? ""}`}
      placeholder={translateText("search.title")}
      value={search() ?? ""}
      onInput={(e) => {
        disableKeyboardMode();
        setSearch(e.currentTarget.value);
      }}
    />
  );
}
