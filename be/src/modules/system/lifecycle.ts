/**
 * Process lifecycle as seen by the readiness probe (/readyz).
 *
 * starting -> ready     after the first successful MongoDB connection
 * any      -> draining  after SIGTERM/SIGINT; never goes back
 */
export type LifecycleState = "starting" | "ready" | "draining";

let state: LifecycleState = "starting";

export function getLifecycleState(): LifecycleState {
  return state;
}

export function markReady() {
  if (state === "starting") {
    state = "ready";
  }
}

export function markDraining() {
  state = "draining";
}

export function isDraining() {
  return state === "draining";
}
