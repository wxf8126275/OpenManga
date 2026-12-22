import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Bot, Check, CircleStop, X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { get, post } from "../../api/client.ts";
import { EmptyState, ErrorBox, Field, fmt, PageHeader, Spinner, StatusChip, toast } from "../../components/ui.tsx";
import { t } from "../../i18n/index.tsx";
import { AiChip, useAiBody } from "../ai/AiPicker.tsx";
import { useProjectId } from "../project/ProjectLayout.tsx";

type Step = {
  at: string;
  thought: string;
  tool: string | null;
  arguments?: Record<string, unknown>;
  status: "completed" | "pending_approval" | "error" | "denied" | "finished";
  result?: unknown;
};
type Run = {
  id: string;
  goal: string;
  status: string;
  model: string;
  budgetUsd: string | null;
  spentUsd: number;
  plan: {
    summary: string;
    steps: { title: string; tools: string[] }[];
    estimatedCostUsd: number | null;
    risks: string;
  } | null;
  steps: Step[];
  summary: string | null;
  error: string | null;
  createdAt: string;
  job: { id: string; status: string; failureReason: string | null } | null;
  approval: { id: string; status: string; summary: string; estimate: { estimatedUsd?: number } | null } | null;
};
type RunItem = Pick<Run, "id" | "goal" | "status" | "summary" | "createdAt">;

const ACTIVE = new Set(["planning", "awaiting_plan", "running", "waiting_approval"]);
const STATUS_LABEL: Record<string, string> = {
  planning: t("agent.status.planning"),
  awaiting_plan: t("agent.status.awaitingPlan"),
  running: t("agent.status.running"),
  waiting_approval: t("agent.status.waitingApproval"),
  completed: t("agent.status.completed"),
  stopped: t("agent.status.stopped"),
  failed: t("agent.status.failed"),
  cancelled: t("agent.status.cancelled"),
};
const EXAMPLES = [t("agent.exampleAudit"), t("agent.exampleFixNarration"), t("agent.exampleBudget")];

/**
 * The project agent: a goal in words, a plan to approve, then the agent works through the same tools and approvals
 * as a connected MCP agent, one step at a time, with every call shown.
 */
export function AgentPage() {
  const projectId = useProjectId();
  const search = useSearch({ strict: false }) as { run?: string };
  const navigate = useNavigate();
  const runs = useQuery({
    queryKey: ["agent-runs", projectId],
    queryFn: () => get<{ runs: RunItem[] }>(`/projects/${projectId}/agent-runs`),
    refetchInterval: (q) => (q.state.data?.runs.some((r) => ACTIVE.has(r.status)) ? 4000 : false),
  });
  const open = (id: string) => void navigate({ to: ".", search: { run: id }, replace: true });
  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <PageHeader title={t("route.agent")} subtitle={t("agent.giveTheProjectAgentAGoalItPlansFirstNothingRunsU")} />
      <NewRun projectId={projectId} onStarted={open} />
      <div className="mt-6 grid gap-6 lg:grid-cols-[16rem_1fr]">
        <aside aria-label={t("agent.runs")} className="min-w-0">
          <h2 className="label mb-2">{t("agent.runs")}</h2>
          <ErrorBox error={runs.error} />
          {runs.isLoading && <Spinner />}
          {runs.data && !runs.data.runs.length && <p className="muted text-sm">{t("agent.noRunsYet")}</p>}
          <ul className="space-y-1">
            {runs.data?.runs.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className={`w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-[var(--panel-2)] ${search.run === r.id ? "bg-[var(--panel-2)]" : ""}`}
                  onClick={() => open(r.id)}
                >
                  <span className="line-clamp-2">{r.goal}</span>
                  <span className="muted mt-0.5 flex items-center gap-1.5 text-xs">
                    <StatusChip status={r.status} label={STATUS_LABEL[r.status]} /> {fmt.ago(r.createdAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <section className="min-w-0">
          {search.run ? (
            <RunView key={search.run} id={search.run} projectId={projectId} />
          ) : (
            <EmptyState title={t("agent.noRunOpen")}>{t("agent.startOneAboveOrOpenAPastRun")}</EmptyState>
          )}
        </section>
      </div>
    </div>
  );
}

function NewRun({ projectId, onStarted }: { projectId: string; onStarted: (id: string) => void }) {
  const qc = useQueryClient();
  const aiText = useAiBody("text");
  const [goal, setGoal] = useState("");
  const [budget, setBudget] = useState("");
  const [busy, setBusy] = useState(false);
  const start = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { run } = await post<{ run: Run }>(`/projects/${projectId}/agent-runs`, {
        goal: goal.trim(),
        budgetUsd: budget === "" ? null : Number(budget),
        ...aiText(),
      });
      setGoal("");
      await qc.invalidateQueries({ queryKey: ["agent-runs", projectId] });
      onStarted(run.id);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card space-y-3 p-4" onSubmit={(e) => void start(e)}>
      <Field label={t("agent.goal")}>
        <textarea
          className="input min-h-20"
          maxLength={4000}
          placeholder={t("agent.whatShouldTheAgentDoInThisProject")}
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap gap-1.5">
        {EXAMPLES.map((x) => (
          <button key={x} type="button" className="chip hover:bg-[var(--panel-2)]" onClick={() => setGoal(x)}>
            {x}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t("agent.budgetUSDOptional")}>
          <input
            className="input w-32"
            type="number"
            min={0}
            step={0.5}
            placeholder={t("agent.noCapPlaceholder")}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </Field>
        <div className="pb-1">
          <span className="label">{t("agent.thinksWith")}</span>
          <AiChip cap="text" />
        </div>
        <button type="submit" className="btn-primary ml-auto" disabled={busy || goal.trim().length < 3}>
          {busy ? <Spinner /> : <Bot className="size-4" />} {t("agent.planIt")}{" "}
        </button>
      </div>
    </form>
  );
}

function RunView({ id, projectId }: { id: string; projectId: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["agent-run", id],
    queryFn: () => get<{ run: Run }>(`/agent-runs/${id}`),
    // Reading a run moves it on, so watching one is what keeps it quick.
    refetchInterval: (s) => (s.state.data && ACTIVE.has(s.state.data.run.status) ? 2000 : false),
  });
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  // The list beside it shows each run's status: keep it in step with the one being watched.
  const status = q.data?.run.status;
  useEffect(() => {
    if (status) void qc.invalidateQueries({ queryKey: ["agent-runs", projectId] });
  }, [status, projectId, qc]);
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ["agent-run", id] });
      await qc.invalidateQueries({ queryKey: ["agent-runs", projectId] });
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };
  if (q.isLoading) return <Spinner />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const r = q.data.run;
  const active = ACTIVE.has(r.status);
  return (
    <div className="space-y-4">
      <div className="card space-y-2 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip status={r.status} label={STATUS_LABEL[r.status]} />
          <span className="muted text-xs">
            {r.model} {t("agent.spent")}
            {r.spentUsd.toFixed(2)}
            {r.budgetUsd !== null && ` of $${Number(r.budgetUsd).toFixed(2)}`} · {fmt.ago(r.createdAt)}
          </span>
          {active && (
            <button
              type="button"
              className="btn-ghost ml-auto text-xs"
              disabled={busy}
              onClick={() => void act(() => post(`/agent-runs/${id}/cancel`, {}))}
            >
              <CircleStop className="size-3.5" /> {t("project.stop")}{" "}
            </button>
          )}
        </div>
        <p className="whitespace-pre-wrap text-sm">{r.goal}</p>
        {r.job?.status === "awaiting_input" && (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            {t("agent.waitingForYourPastedAnswer")}{" "}
            <Link className="link" to="/projects/$projectId/generation/$jobId" params={{ projectId, jobId: r.job.id }}>
              {t("agent.answerThisStep")}
            </Link>
            .
          </p>
        )}
        {(r.status === "planning" || r.status === "running") && r.job?.status !== "awaiting_input" && (
          <p className="muted flex items-center gap-2 text-sm">
            <Spinner /> {r.status === "planning" ? t("agent.writingAPlan") : t("agent.thinkingAboutTheNextStep")}
          </p>
        )}
        {r.summary && <p className="whitespace-pre-wrap rounded-lg bg-[var(--panel-2)] p-3 text-sm">{r.summary}</p>}
        {r.error && <p className="text-sm text-red-600 dark:text-red-300">{r.error}</p>}
      </div>

      {r.plan && (
        <section aria-label={t("project.stagePlan")} className="card space-y-2 p-4">
          <h2 className="font-medium">{t("project.stagePlan")}</h2>
          <p className="text-sm">{r.plan.summary}</p>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {r.plan.steps.map((s, i) => (
              <li key={i}>
                {s.title}
                {s.tools.length > 0 && <span className="muted text-xs"> · {s.tools.join(", ")}</span>}
              </li>
            ))}
          </ol>
          <p className="muted text-xs">
            {t("pages.estimatedCost")}{" "}
            {r.plan.estimatedCostUsd === null ? "unknown" : `$${r.plan.estimatedCostUsd.toFixed(2)}`}
            {r.plan.risks && ` · ${r.plan.risks}`}
          </p>
          {r.status === "awaiting_plan" && (
            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy}
                  onClick={() => void act(() => post(`/agent-runs/${id}/plan`, { decision: "approve" }))}
                >
                  <Check className="size-4" /> {t("agent.approveAndStart")}{" "}
                </button>
              </div>
              <Field label={t("agent.orSendItBack")}>
                <textarea
                  className="input min-h-14 text-sm"
                  placeholder={t("agent.whatShouldChangeInThePlan")}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                />
              </Field>
              <button
                type="button"
                className="btn-secondary text-sm"
                disabled={busy || !feedback.trim()}
                onClick={() =>
                  void act(async () => {
                    await post(`/agent-runs/${id}/plan`, { decision: "revise", feedback: feedback.trim() });
                    setFeedback("");
                  })
                }
              >
                {t("agent.reviseThePlan")}{" "}
              </button>
            </div>
          )}
        </section>
      )}

      {r.status === "waiting_approval" && r.approval && (
        <section
          aria-label={t("agent.approvalNeeded")}
          className="card space-y-2 border-amber-500/50 bg-amber-500/5 p-4 text-sm"
        >
          <h2 className="font-medium">{t("agent.approvalNeeded")}</h2>
          <p>{r.approval.summary}</p>
          {typeof r.approval.estimate?.estimatedUsd === "number" && (
            <p className="muted text-xs">
              {t("agent.estimatedCost")}
              {r.approval.estimate.estimatedUsd.toFixed(2)}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() =>
                void act(() => post(`/agents/approvals/${r.approval!.id}/decide`, { decision: "approve" }))
              }
            >
              <Check className="size-4" /> {t("cast.approve")}{" "}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => void act(() => post(`/agents/approvals/${r.approval!.id}/decide`, { decision: "deny" }))}
            >
              <X className="size-4" /> {t("agent.deny")}{" "}
            </button>
            <Link className="btn-ghost text-xs" to="/agents" search={{ tab: "pending", request: r.approval.id }}>
              {t("agent.openInAgentAccess")}{" "}
            </Link>
          </div>
        </section>
      )}

      {r.steps.length > 0 && (
        <section aria-label={t("agent.steps")}>
          <h2 className="label mb-2">{t("agent.steps")}</h2>
          <ol className="space-y-2">
            {r.steps.map((s, i) => (
              <li key={i} className="card space-y-1 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="muted tabular-nums">{i + 1}.</span>
                  {s.tool ? <code className="chip">{s.tool}</code> : <span className="chip">{t("agent.done")}</span>}
                  <StatusChip
                    status={
                      s.status === "completed" || s.status === "finished"
                        ? "completed"
                        : s.status === "denied"
                          ? "cancelled"
                          : s.status === "error"
                            ? "failed"
                            : "pending"
                    }
                    label={s.status.replace("_", " ")}
                  />
                </div>
                {s.thought && <p className="muted">{s.thought}</p>}
                {s.tool && (
                  <details>
                    <summary className="cursor-pointer text-xs">{t("agent.argumentsAndResult")}</summary>
                    <pre className="mt-1 max-h-72 overflow-auto rounded bg-[var(--panel-2)] p-2 text-xs">
                      {JSON.stringify({ arguments: s.arguments, result: s.result }, null, 2)}
                    </pre>
                  </details>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
