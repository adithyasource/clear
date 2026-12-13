import { produce } from "solid-js/store";
import { generateId } from "@/utils/generateId.js";
import { setLibraryData } from "./libraryStore.js";

export function addEmulator({ name, logo, location }) {
  const emulator = {
    id: generateId(),
    name,
    logo: logo ?? null,
    location,
  };

  setLibraryData(
    produce((data) => {
      data.emulators.push(emulator);
    }),
  );

  return emulator;
}

export function updateEmulator(id, changes) {
  setLibraryData(
    produce((data) => {
      const emulator = data.emulators.find((entry) => entry.id === id);
      if (!emulator) return;

      Object.assign(emulator, changes);
    }),
  );
}

export function removeEmulator(id) {
  setLibraryData(
    produce((data) => {
      data.emulators = data.emulators.filter((emulator) => emulator.id !== id);
    }),
  );
}
