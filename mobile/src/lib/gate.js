export const MODES = { opening: "opening", firstRun: "first-run", app: "app" };

export function initialMode({ seenOpening, firstRunDone }) {
  if (!seenOpening) return MODES.opening;
  if (!firstRunDone) return MODES.firstRun;
  return MODES.app;
}

export function completeOpening(state) {
  return { ...state, seenOpening: true };
}

export function completeFirstRun(state, profile) {
  return { ...state, firstRunDone: true, profile };
}

export function launchStages(state) {
  const stages = ["loading"];
  let current = { ...state };
  let mode = initialMode(current);
  stages.push(mode);
  if (mode === MODES.opening) {
    current = completeOpening(current);
    mode = initialMode(current);
    stages.push(mode);
  }
  if (mode === MODES.firstRun) {
    current = completeFirstRun(current, null);
    stages.push(initialMode(current));
  }
  return stages;
}
