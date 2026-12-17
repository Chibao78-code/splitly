import type { Server } from "node:http";

const IDLE_SWEEP_INTERVAL_MS = 500;

/**
 * Stops accepting new connections and waits for in-flight requests to finish.
 *
 * Idle keep-alive sockets are closed right away, and again every
 * IDLE_SWEEP_INTERVAL_MS because sockets that finish their last response after
 * draining starts only become idle later. Anything still open after
 * `timeoutMs` is destroyed so the process exits before the platform sends
 * SIGKILL (Kubernetes: terminationGracePeriodSeconds, Docker: stop timeout).
 */
export function drainHttpServer(
  server: Server,
  timeoutMs: number,
): Promise<"drained" | "forced"> {
  return new Promise((resolve) => {
    let forced = false;

    const idleSweep = setInterval(
      () => server.closeIdleConnections(),
      IDLE_SWEEP_INTERVAL_MS,
    );
    const forceTimer = setTimeout(() => {
      forced = true;
      server.closeAllConnections();
    }, timeoutMs);

    idleSweep.unref();
    forceTimer.unref();

    server.close(() => {
      clearInterval(idleSweep);
      clearTimeout(forceTimer);
      resolve(forced ? "forced" : "drained");
    });
    server.closeIdleConnections();
  });
}
