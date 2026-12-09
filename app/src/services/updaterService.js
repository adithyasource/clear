import { ask } from "@tauri-apps/plugin-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import { triggerToast } from "@/stores/toastStore.js";
import { getErrorMessage, logError } from "@/utils/errorHandling";

/**
 * checks github releases (latest.json) for a newer version and, if the user agrees,
 * downloads + installs it and relaunches.
 *
 * resolves to the new version string when an update was offered, `null` otherwise.
 * never throws on a failed update: the failure is logged + shown as a toast instead.
 */
export async function checkForUpdatesAndNotify() {
  const update = await check();

  // no update available, we are on the latest version
  if (!update) return null;

  const notes = update.body?.trim() || "no release notes provided";

  const answer = await ask(
    `update to ${update.version} available!\n\nrelease notes:\n${notes}\n\ndo you wanna update now?`,
    {
      title: "clear: update",
      kind: "info",
      okLabel: "update",
      cancelLabel: "later",
    },
  );

  // user said later
  if (!answer) return update.version;

  let downloaded = 0;
  let contentLength = 0;
  let lastPercent = 0;

  try {
    await update.downloadAndInstall((event) => {
      switch (event.event) {
        case "Started":
          contentLength = event.data.contentLength ?? 0;
          break;
        case "Progress": {
          downloaded += event.data.chunkLength;
          if (contentLength <= 0) break;

          const percent = Math.floor((downloaded / contentLength) * 100);
          if (percent >= lastPercent + 25) {
            lastPercent = percent - (percent % 25);
            console.log(`update: downloaded ${percent}%`);
          }
          break;
        }
        case "Finished":
          console.log("update: download finished");
          break;
      }
    });
  } catch (err) {
    logError("updater.install", err);
    triggerToast(`update failed: ${getErrorMessage(err)}`);
    return update.version;
  }

  console.log("update: installed, relaunching");

  try {
    await relaunch();
  } catch (err) {
    logError("updater.relaunch", err);
    triggerToast("update installed, please restart clear");
  }

  return update.version;
}
