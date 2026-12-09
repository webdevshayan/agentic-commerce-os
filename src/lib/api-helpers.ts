import { NextResponse } from "next/server";

/** Typed error for route handlers with an HTTP status code. */
export class RouteError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function errorResponse(err: unknown) {
  if (err instanceof RouteError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error("[api]", err);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export function badRequest(message: string): RouteError {
  return new RouteError(400, message);
}

export function notFound(message = "Not found"): RouteError {
  return new RouteError(404, message);
}

export function conflict(message: string): RouteError {
  return new RouteError(409, message);
}

export function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "P2002"
  );
}

export function newOrderCode(): string {
  const time = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 6);
  return `ORD-${time}${rand}`;
}
