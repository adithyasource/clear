import { invoke } from "@tauri-apps/api/core";
import { logError } from "../utils/errorHandling";

// every program that has a start menu shortcut, as { name, path } where the path
// is the shortcut itself (clearing opens it like a double click)
export async function getSystemPrograms() {
  try {
    return await invoke("read_system_programs");
  } catch (err) {
    await logError("systemProgramService.getSystemPrograms", err);
    return [];
  }
}

// shortcut -> png, extracted on a worker thread so the list is already usable.
// returns {} on failure, the rows then simply have no icon
export async function extractProgramIcons() {
  try {
    return await invoke("extract_program_icons");
  } catch (err) {
    await logError("systemProgramService.extractProgramIcons", err);
    return {};
  }
}
