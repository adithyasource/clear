import { systemPlatform } from "@/stores/applicationStore";

export function locationJoin(locationsList) {
  if (systemPlatform() === "windows") {
    return locationsList.join("\\");
  }

  return locationsList.join("/");
}

export function getExecutableFileName(location) {
  const value = location.toString();

  // splits both / and \ paths since a library created on windows can be
  // viewed on macos and vice versa
  if (value.startsWith("steam://")) {
    const id = value.split("/").pop();
    return `steamId: ${id}`;
  }

  // launcher uris (epic) have no file name, the game name is shown instead
  if (value.includes("://")) return "launcher";

  return value.split("\\").pop().split("/").pop();
}

export function getExecutableParentFolder(location) {
  if (location.toString().includes("://")) {
    throw new Error("no parent, location is a launcher game");
  }

  if (systemPlatform() === "windows") {
    return location.toString().split("\\").slice(0, -1).join("\\");
  }

  return location.toString().split("/").slice(0, -1).join("/");
}
