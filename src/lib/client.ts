"use client";

import { ADMIN_TOKEN_HEADER, ADMIN_TOKEN_STORAGE_KEY } from "@/lib/admin-auth";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Stores the operator's admin token (localStorage). Admin API calls pick it
 * up automatically; public routes ignore the extra header.
 */
export function setAdminToken(token: string): void {
  if (typeof window === "undefined") return;
  const trimmed = token.trim();
  if (trimmed) {
    window.localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, trimmed);
  } else {
    window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  }
}

export function getAdminToken(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) ?? "";
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const adminToken = getAdminToken();
  const adminHeaders: Record<string, string> = adminToken
    ? { [ADMIN_TOKEN_HEADER]: adminToken }
    : {};
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...adminHeaders,
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error ?? `Request failed with status ${res.status}`
    );
  }
  return data as T;
}

export function getJSON<T>(url: string): Promise<T> {
  return request<T>(url, { cache: "no-store" });
}

export function postJSON<T>(url: string, body: unknown): Promise<T> {
  return request<T>(url, { method: "POST", body: JSON.stringify(body) });
}

export function patchJSON<T>(url: string, body: unknown): Promise<T> {
  return request<T>(url, { method: "PATCH", body: JSON.stringify(body) });
}

export function deleteJSON<T>(url: string): Promise<T> {
  return request<T>(url, { method: "DELETE" });
}
