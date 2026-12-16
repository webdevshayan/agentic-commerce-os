"use client";

/**
 * AI assist + BYOK surfaces for the commerce admin console.
 *
 * The user's gateway key lives in localStorage only (`co.llm.key`), rides
 * every AI request on the X-LLM-API-Key header, and is never persisted or
 * logged server-side (the admin console is a trusted internal surface, so
 * unlike the public portals the key survives reloads — remove it any time
 * from the same modal). The model pick (`co.llm.model`) comes from the
 * gateway's FREE catalog only — the selector cannot offer a paid option,
 * and the backend re-validates the pick anyway. Empty pick = the free
 * auto-router default.
 *
 * The brief itself is grounded: the backend runs the deterministic agent
 * first and instructs the model to narrate only those numbers, so the AI
 * layer adds language, not fiction.
 */

import { useCallback, useEffect, useState } from "react";
import { Loader2, Settings2, Sparkles, X } from "lucide-react";

import { Button } from "@/components/ui/button";

const KEY_STORAGE = "co.llm.key";
const MODEL_STORAGE = "co.llm.model";

interface FreeModel {
  id: string;
  name: string;
  context_length: number;
}

export function getLlmKey(): string {
  return window.localStorage.getItem(KEY_STORAGE) ?? "";
}

export function getLlmModel(): string {
  return window.localStorage.getItem(MODEL_STORAGE) ?? "";
}

/** Error-code → user-safe copy for the AI routes. */
function assistErrorMessage(code: string): string {
  switch (code) {
    case "byok_key_required":
      return "Add your LLM API key in AI Settings first — it stays in this browser and is never stored server-side.";
    case "byok_key_rejected":
      return "The gateway rejected this key. Check it and paste it again in AI Settings.";
    case "model_not_allowed":
      return "That model is not free. Pick one from the AI Settings model list.";
    case "agent_failed":
      return "The underlying agent run failed — try again.";
    case "provider_unavailable":
      return "The free model is busy or unavailable upstream right now. Retry shortly or pick another free model.";
    default:
      return "AI brief failed. Try again.";
  }
}

/**
 * AI settings modal: BYOK key + free-model picker. The catalog loads lazily
 * on first open, and the key is validated implicitly by the next brief (the
 * settings surface performs no network write with it).
 */
export function AiSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState("");
  const [saved, setSaved] = useState(false);
  const [models, setModels] = useState<FreeModel[]>([]);
  const [defaultModel, setDefaultModel] = useState("openrouter/free");
  const [picked, setPicked] = useState("");
  const [modelsFailed, setModelsFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft("");
    setSaved(getLlmKey() !== "");
    setPicked(getLlmModel());
    fetch("/api/ai/models")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("catalog"))))
      .then((d: { models: FreeModel[]; default: string }) => {
        setModels(d.models);
        setDefaultModel(d.default);
      })
      .catch(() => setModelsFailed(true));
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/50 p-3 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="AI settings"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-auto rounded-xl border border-zinc-200 bg-white p-5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Settings2 className="h-4 w-4" aria-hidden="true" /> AI Settings
          </h2>
          <button
            type="button"
            aria-label="Close AI settings"
            onClick={onClose}
            className="rounded p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-4 py-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ai-key-input" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              LLM API key (OpenRouter)
            </label>
            {saved ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400" aria-label="Saved key is masked">
                <span aria-hidden="true">••••••••••••</span> — stored in this browser only.
              </p>
            ) : (
              <input
                id="ai-key-input"
                type="password"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="sk-or-v1-..."
                autoComplete="off"
                className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            )}
            <button
              type="button"
              onClick={() => {
                window.localStorage.removeItem(KEY_STORAGE);
                setSaved(false);
              }}
              className="self-start text-xs font-medium text-zinc-500 underline hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              {saved ? "Replace key" : "Clear input"}
            </button>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Bring your own key: it lives in this browser&apos;s localStorage, is attached
              per-request on the X-LLM-API-Key header, and is never persisted or logged
              server-side. Remove it any time here.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="ai-model-select" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              AI model (free models only)
            </label>
            {modelsFailed ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Model list unavailable — the free default ({defaultModel}) is used.
              </p>
            ) : (
              <select
                id="ai-model-select"
                value={picked}
                onChange={(e) => {
                  setPicked(e.target.value);
                  if (e.target.value === "") window.localStorage.removeItem(MODEL_STORAGE);
                  else window.localStorage.setItem(MODEL_STORAGE, e.target.value);
                }}
                className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                <option value="">{defaultModel} (default)</option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {Math.round(m.context_length / 1000)}k ctx
                  </option>
                ))}
              </select>
            )}
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              The list is fetched live from the gateway and contains zero-cost chat
              models only; paid picks are rejected server-side.
            </p>
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Briefs are grounded: the deterministic agent runs first and the model only
            narrates its real numbers.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          {saved ? (
            <Button variant="ghost" size="sm" onClick={onClose}>
              Done
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() => {
                if (draft.trim() === "") return;
                window.localStorage.setItem(KEY_STORAGE, draft.trim());
                setDraft("");
                setSaved(true);
              }}
            >
              Save key
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

interface BriefState {
  loading: boolean;
  brief: string;
  model: string;
  error: string;
}

/** AiBrief — one grounded AI brief button + result panel per agent card. */
export function AiBrief({ agentId }: { agentId: string }) {
  const [state, setState] = useState<BriefState>({
    loading: false,
    brief: "",
    model: "",
    error: "",
  });
  const [settingsOpen, setSettingsOpen] = useState(false);

  const request = useCallback(async () => {
    const key = getLlmKey();
    if (key === "") {
      setSettingsOpen(true);
      return;
    }

    setState({ loading: true, brief: "", model: "", error: "" });
    try {
      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-LLM-API-Key": key },
        body: JSON.stringify({
          agent: agentId,
          ...(getLlmModel() ? { model: getLlmModel() } : {}),
        }),
      });
      const body = (await res.json()) as {
        brief?: string;
        model?: string;
        error?: string;
      };
      if (!res.ok) {
        setState({
          loading: false,
          brief: "",
          model: "",
          error: assistErrorMessage(body.error ?? ""),
        });
        return;
      }
      setState({
        loading: false,
        brief: body.brief ?? "",
        model: body.model ?? "",
        error: "",
      });
    } catch {
      setState({ loading: false, brief: "", model: "", error: assistErrorMessage("") });
    }
  }, [agentId]);

  return (
    <div className="mt-2">
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={request} disabled={state.loading} className="flex-1">
          {state.loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Thinking...
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> AI brief
            </>
          )}
        </Button>
        {state.model && !state.loading ? (
          <span className="font-mono text-[10px] text-zinc-400">{state.model}</span>
        ) : null}
      </div>
      {state.error ? (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300"
        >
          {state.error}{" "}
          <button type="button" onClick={() => setSettingsOpen(true)} className="font-medium underline">
            Open AI Settings
          </button>
        </p>
      ) : null}
      {state.brief ? (
        <div className="mt-2 rounded-lg border border-violet-200 bg-violet-50 p-3 dark:border-violet-900 dark:bg-violet-950/50">
          <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-violet-300">
            AI brief — grounded in the agent&apos;s real output
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
            {state.brief}
          </p>
        </div>
      ) : null}

      <AiSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
