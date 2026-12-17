import { setTimeout as sleep } from "node:timers/promises";
import { env } from "./config/env.js";
import { closeMongoConnection, connectToMongo } from "./db/mongo.js";
import { createApp } from "./app.js";
import { drainHttpServer } from "./modules/system/graceful-shutdown.js";
import { markDraining, markReady } from "./modules/system/lifecycle.js";

const MONGO_RETRY_MAX_DELAY_MS = 15000;

const app = createApp();
let shuttingDown = false;

const server = app.listen(env.port, (error?: Error) => {
  if (error) {
    console.error(`Backend server failed to listen on port ${env.port}:`, error.message);
    process.exit(1);
  }

  console.log(`Backend server listening on http://localhost:${env.port}`);
});

server.keepAliveTimeout = env.httpKeepAliveTimeoutMs;
server.headersTimeout = env.httpKeepAliveTimeoutMs + 1000;

// Containers often start before the database is reachable. Keep retrying
// instead of serving every request with "MongoDB has not been connected yet";
// /readyz reports 503 until this succeeds, so no traffic arrives meanwhile.
async function connectToMongoWithRetry() {
  for (let attempt = 1; !shuttingDown; attempt += 1) {
    try {
      await connectToMongo();
      markReady();
      console.log("MongoDB connected. Ready to receive traffic.");
      return;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown MongoDB error";
      const delayMs = Math.min(1000 * 2 ** (attempt - 1), MONGO_RETRY_MAX_DELAY_MS);

      console.error(
        `MongoDB connection attempt ${attempt} failed: ${message}. Retrying in ${delayMs} ms.`,
      );
      await sleep(delayMs);
    }
  }
}

async function shutdown(signal: NodeJS.Signals) {
  if (shuttingDown) {
    console.warn(`Received ${signal} again. Exiting immediately.`);
    process.exit(1);
  }

  shuttingDown = true;
  markDraining();
  console.log(`Received ${signal}. Draining: /readyz now returns 503.`);

  if (env.shutdownDelayMs > 0) {
    await sleep(env.shutdownDelayMs);
  }

  const result = await drainHttpServer(server, env.shutdownTimeoutMs);

  console.log(
    result === "drained"
      ? "All in-flight requests finished."
      : `Closed remaining connections after ${env.shutdownTimeoutMs} ms.`,
  );

  try {
    await closeMongoConnection();
  } catch (error) {
    console.error("Failed to close the MongoDB connection:", error);
  }

  process.exit(0);
}

process.on("SIGINT", (signal) => void shutdown(signal));
process.on("SIGTERM", (signal) => void shutdown(signal));

void connectToMongoWithRetry();
