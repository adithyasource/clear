import { createStore } from "solid-js/store";

const [libraryData, setLibraryData] = createStore({
  // default values
  games: {},
  folders: [],
  emulators: [],
  notepad: "",
  userSettings: {
    roundedBorders: true,
    showSideBar: true,
    gameTitle: true,
    folderTitle: true,
    minimizeAfterOpen: true,
    closeToTray: true,
    fontName: "sans serif",
    language: "en",
    currentTheme: "dark",
    zoomLevel: 1,
  },
});

export { libraryData, setLibraryData };
