"use client";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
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
