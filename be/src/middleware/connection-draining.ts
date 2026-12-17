import type { NextFunction, Request, Response } from "express";
import { isDraining } from "../modules/system/lifecycle.js";

type WriteHead = Response["writeHead"];

/**
 * While the process is shutting down, tell clients and proxies not to reuse
 * the connection, so keep-alive sockets close after the current response
 * instead of receiving a request the server is about to drop.
 *
 * The decision is made when the response headers are written, not when the
 * request arrives, so requests already in flight when draining starts are
 * covered too.
 */
export function closeConnectionWhenDraining(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  const originalWriteHead: WriteHead = res.writeHead.bind(res);

  res.writeHead = ((...args: Parameters<WriteHead>) => {
    if (isDraining()) {
      res.setHeader("Connection", "close");
    }

    return originalWriteHead(...args);
  }) as WriteHead;

  next();
}
