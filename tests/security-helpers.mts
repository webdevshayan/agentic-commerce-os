import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Shared harness for the security suite (issue webdevshayan/agentic-commerce-os#7).
 * Zero new dependencies: node:test + tsx + the repo's own Prisma tooling.
 */

export const TEST_TOKEN = "b1-security-suite-token-271828";
export const WRONG_TOKEN = "b1-not-the-real-token-999999";

let dbUrl: string | null = null;

/** Push the Prisma schema into a throwaway SQLite file (once per process).
 *  The schema carries a literal datasource url, so we copy it to a temp
 *  schema file with the url rewritten - the repo schema is never modified. */
export function initTestDb(): string {
  if (dbUrl) return dbUrl;
  const dir = mkdtempSync(join(tmpdir(), "commerce-os-security-"));
  const url = `file:${join(dir, "test.db")}`;
  const schema = readFileSync(join(import.meta.dirname, "..", "prisma", "schema.prisma"), "utf8")
    .replace(/url\s*=\s*"file:.*"/, `url      = "${url}"`);
  const schemaPath = join(dir, "schema.test.prisma");
  writeFileSync(schemaPath, schema);
  execSync(`npx prisma db push --skip-generate --schema "${schemaPath}"`, {
    cwd: join(import.meta.dirname, ".."),
    stdio: "pipe",
  });
  process.env.DATABASE_URL = url;
  dbUrl = url;
  return url;
}

/**
 * ADMIN_TOKEN is read at call time (not import time), so tests can flip the
 * environment between scenarios and restore it.
 */
export function setAdminTokenEnv(token: string | undefined): void {
  if (token === undefined) delete process.env.ADMIN_TOKEN;
  else process.env.ADMIN_TOKEN = token;
}

export function req(
  url: string,
  init: { method?: string; token?: string; body?: unknown } = {},
): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (init.token) headers["x-admin-token"] = init.token;
  return new Request(url, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

/** Next 15+ dynamic route context: `params` is a Promise. */
export function ctx(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}
