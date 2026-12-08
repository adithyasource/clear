import { onMount } from "solid-js";
import { SearchInput } from "@/components/ui/SearchInput.jsx";
import { closeModal } from "@/stores/modalStore.js";

export function SearchModal() {
  let searchInputRef;

  onMount(() => {
    searchInputRef.focus();
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();

        closeModal(true);

        setTimeout(() => {
          document.getElementById("firstGameCard")?.focus();
          document.body.classList.add("user-is-tabbing");
        }, 220);
      }}
      class="flex w-screen items-center justify-center"
    >
      <SearchInput ref={searchInputRef} id="searchModalInput" class="w-120 focus:outline-none!" />
    </form>
  );
}
