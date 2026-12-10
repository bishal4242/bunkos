import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import * as Sentry from "@sentry/nextjs";
import { PricingError } from "@/features/menu/pricing";
import { TransitionError } from "@/features/orders/state-machine";
import { log } from "./logger";

/** Errors with a stable machine-readable code; messages are localized on the client. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

export function json<T>(data: T, init?: ResponseInit): NextResponse {
  const headers = new Headers(init?.headers);
  if (!headers.has("Cache-Control")) headers.set("Cache-Control", "no-store");
  return NextResponse.json(data, { ...init, headers });
}

export function errorResponse(error: unknown, context: Record<string, unknown> = {}): NextResponse {
  if (error instanceof ApiError) return json({ error: error.code, ...(error.details ?? {}) }, { status: error.status });
  if (error instanceof ZodError) return json({ error: "VALIDATION_FAILED", issues: error.issues.map((i) => i.path.join(".")) }, { status: 422 });
  if (error instanceof PricingError) return json({ error: error.code, productSlug: error.productSlug }, { status: 409 });
  if (error instanceof TransitionError) return json({ error: "INVALID_TRANSITION", from: error.from, to: error.to }, { status: 409 });
  log.error("unhandled_error", { ...context, error });
  Sentry.captureException(error);
  return json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wraps a route handler: uniform error responses, request id, timing log. */
export function route<C>(name: string, handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    const started = Date.now();
    const requestId = req.headers.get("x-vercel-id") ?? crypto.randomUUID();
    try {
      const res = await handler(req, ctx);
      log.info("request", { route: name, method: req.method, status: res.status, ms: Date.now() - started, requestId });
      return res;
    } catch (error) {
      const res = errorResponse(error, { route: name, requestId });
      log.info("request", { route: name, method: req.method, status: res.status, ms: Date.now() - started, requestId });
      return res;
    }
  };
}

export async function readJson(req: Request, maxBytes = 32_768): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new ApiError(413, "PAYLOAD_TOO_LARGE");
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "INVALID_JSON");
  }
}
