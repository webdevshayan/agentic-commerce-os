"use client";

import { useCallback, useEffect, useState } from "react";
import { Bot, Package, ShieldAlert, Inbox, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { getJSON, postJSON, patchJSON } from "@/lib/client";
import { formatDateTime, severityBadgeClass, statusBadgeClass, statusLabel } from "@/lib/format";
import type {
  AdminAgentsData,
  AgentRunDTO,
  FraudFlagDTO,
  RestockTaskDTO,
  SupportMessageDTO,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CenteredSpinner } from "@/components/ui/spinner";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { AiBrief, AiSettings } from "@/components/ai-assist";

function runSummary(run: AgentRunDTO): string {
  try {
    const parsed = JSON.parse(run.output) as { summary?: string };
    return parsed.summary ?? "Completed";
  } catch {
    return "Completed";
  }
}

function RunLog({ runs }: { runs: AgentRunDTO[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
      {runs.map((r) => (
        <div key={r.id} className="py-2">
          <button
            type="button"
            onClick={() => setOpen(open === r.id ? null : r.id)}
            className="flex w-full items-baseline justify-between gap-3 text-left"
            aria-expanded={open === r.id}
          >
            <span className="min-w-0">
              <span className="font-mono text-xs font-semibold text-violet-600 dark:text-violet-400">
                {r.agent}
              </span>
              <span className="ml-2 text-sm text-zinc-700 dark:text-zinc-300">{runSummary(r)}</span>
            </span>
            <span className="shrink-0 font-mono text-[11px] text-zinc-400">{formatDateTime(r.createdAt)}</span>
          </button>
          {open === r.id && (
            <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-200">
              {JSON.stringify(JSON.parse(r.output), null, 2)}
            </pre>
          )}
        </div>
      ))}
    </div>
  );
}

export default function AdminAgentsPage() {
  const [data, setData] = useState<AdminAgentsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    getJSON<AdminAgentsData>("/api/admin/agents")
      .then(setData)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function triggerAgent(agent: string) {
    setRunning(agent);
    try {
      const res = await postJSON<{ run: AgentRunDTO }>("/api/agent/run", { agent });
      toast.success(`${agent}: ${runSummary(res.run)}`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Agent run failed");
    } finally {
      setRunning(null);
    }
  }

  async function advanceTask(t: RestockTaskDTO, status: string) {
    try {
      await patchJSON(`/api/admin/restock/${t.id}`, { status });
      toast.success(`Restock task for ${t.productName}: ${status}`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function resolveFlag(f: FraudFlagDTO, status: string) {
    try {
      await patchJSON(`/api/admin/fraud/${f.id}`, { status });
      toast.success(`Fraud flag ${f.orderCode ?? f.email}: ${status}`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  }

  if (loading && !data) return <CenteredSpinner label="Loading agent console..." />;

  if (error && !data) {
    return (
      <EmptyState
        icon={Bot}
        title="Agent console unavailable"
        description={error}
        action={<Button onClick={load}>Retry</Button>}
      />
    );
  }

  const agents = data?.agents ?? [];
  const runs = data?.runs ?? [];
  const tasks = data?.restockTasks ?? [];
  const flags = data?.fraudFlags ?? [];
  const inbox = data?.supportMessages ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Agent console
          </h1>
          <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
            Deterministic agents over live store data, every run persisted.
            AI briefs on top: bring your own OpenRouter key (free models only)
            and the model narrates the real run output — never invented numbers.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setAiSettingsOpen(true)}>
          <Settings2 className="h-4 w-4" aria-hidden="true" /> AI Settings
        </Button>
      </div>
      <AiSettings open={aiSettingsOpen} onClose={() => setAiSettingsOpen(false)} />
      <section aria-label="Agent registry">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((a) => (
            <Card key={a.key} className="flex flex-col p-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <Bot className="h-4 w-4 text-violet-500" aria-hidden="true" />
                {a.name}
              </CardTitle>
              <CardDescription className="mt-1">{a.tagline}</CardDescription>
              <ul className="mt-2 flex-1 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                {a.bullets.map((b) => (
                  <li key={b} className="flex gap-1.5">
                    <span aria-hidden="true">·</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <Button
                className="mt-3"
                size="sm"
                disabled={running === a.key}
                onClick={() => triggerAgent(a.key)}
              >
                {running === a.key ? "Running..." : "Run now"}
              </Button>
              <AiBrief agentId={a.key} />
            </Card>
          ))}
        </div>
      </section>

      <Card className="p-4">
        <CardHeader className="p-0 pb-2">
          <CardTitle className="text-base">Run log</CardTitle>
          <CardDescription>
            Every agent decision is persisted — agent, input, full output JSON, timestamp. Click a
            row to inspect the raw output.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {runs.length === 0 ? (
            <p className="py-3 text-sm text-zinc-500">
              No runs yet — trigger an agent above to populate the log.
            </p>
          ) : (
            <RunLog runs={runs} />
          )}
        </CardContent>
      </Card>

      <Card className="p-4">
        <CardHeader className="p-0 pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Package className="h-4 w-4" aria-hidden="true" /> Restock tasks
          </CardTitle>
          <CardDescription>Created automatically when stock falls below the reorder point.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {tasks.length === 0 ? (
            <p className="py-3 text-sm text-zinc-500">No restock tasks open.</p>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {tasks.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{t.productName}</span>
                    <span className="ml-2 text-xs text-zinc-500">+{t.qty} units</span>
                    <div className="text-xs text-zinc-400">{t.reason}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(t.status)}`}
                    >
                      {statusLabel(t.status)}
                    </span>
                    {t.status === "open" && (
                      <Button size="sm" variant="outline" onClick={() => advanceTask(t, "ordered")}>
                        Mark ordered
                      </Button>
                    )}
                    {t.status === "ordered" && (
                      <Button size="sm" variant="outline" onClick={() => advanceTask(t, "done")}>
                        Mark done
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="p-4">
        <CardHeader className="p-0 pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" /> Fraud watch
          </CardTitle>
          <CardDescription>Order-velocity and mismatch flags raised by the fraud-watch agent.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {flags.length === 0 ? (
            <p className="py-3 text-sm text-zinc-500">No flags open.</p>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {flags.map((f) => (
                <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {f.orderCode ?? f.email}
                    </span>
                    <span
                      className={`ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${severityBadgeClass(f.severity)}`}
                    >
                      {f.severity}
                    </span>
                    <div className="text-xs text-zinc-500">
                      {f.rule} — {f.detail}
                    </div>
                  </div>
                  {f.status === "open" ? (
                    <Button size="sm" variant="outline" onClick={() => resolveFlag(f, "reviewed")}>
                      Mark reviewed
                    </Button>
                  ) : (
                    <StatusBadge status={f.status} />
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="p-4">
        <CardHeader className="p-0 pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Inbox className="h-4 w-4" aria-hidden="true" /> Support inbox
          </CardTitle>
          <CardDescription>Messages triaged by the support agent into priority + queue.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {inbox.length === 0 ? (
            <p className="py-3 text-sm text-zinc-500">Support inbox is empty.</p>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {inbox.map((m) => (
                <div key={m.id} className="py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{m.subject}</span>
                    <span className="flex items-center gap-2 text-xs text-zinc-500">
                      <StatusBadge status={m.priority} />
                      <span className="font-mono">{m.queue}</span>
                    </span>
                  </div>
                  <div className="text-xs text-zinc-500">{m.customerEmail} · {formatDateTime(m.createdAt)}</div>
                  <p className="mt-1 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">{m.body}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
