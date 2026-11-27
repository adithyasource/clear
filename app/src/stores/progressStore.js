import { createSignal } from "solid-js";

export const [loadingProgress, setLoadingProgress] = createSignal(0);

let totalSteps = 0;
let finishedSteps = 0;

// specify how many items are loading
export function startProgress(stepCount) {
  totalSteps = stepCount;
  finishedSteps = 0;
  setLoadingProgress(0);
}

// call after each thing finishes
export function advanceProgress() {
  if (!totalSteps) return;

  finishedSteps++;
  setLoadingProgress(Math.round((finishedSteps / totalSteps) * 100));
}
