import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Bot, Check, Copy, KeyRound, ShieldCheck, Trash2, X } from "lucide-react";
import { useState } from "react";
import { del, get, patch, post } from "../../api/client.ts";
import { useAction } from "../../api/hooks.ts";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBox,
  Field,
  fmt,
  Modal,
  PageHeader,
  Spinner,
  StatusChip,
  Tabs,
} from "../../components/ui.tsx";
import * as omI18n from "../../i18n/index.tsx";
import { t as tr } from "../../i18n/index.tsx";

export type Grant = {
  name: string;
  scopes: string[];
  projectAccess: "all" | "selected";
  projectIds: string[];
  allowProjectCreate: boolean;
  approvalMode: "ALLOW_ALL" | "REQUIRE_APPROVAL";
};

type Info = {
  enabled: boolean;
  endpoint: string;
  issuer: string;
  scopes: { scope: string; description: string }[];
  approvalTtlMinutes: number;
};
type Connection = Omit<Grant, "projectIds"> & {
  id: string;
  kind: "oauth" | "pat" | "app";
  clientId: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  metadata: { declinedScopes?: string[] };
  projects: { id: string; title: string }[];
  tokens: { id: string; hint: string; expiresAt: string | null; lastUsedAt: string | null; revokedAt: string | null }[];
};
type Approval = {
  id: string;
  status: string;
  tool: string;
  action: string;
  summary: string;
  sensitivity: string;
  estimate: { estimatedUsd?: number | null; count?: number } | null;
  decisionReason: string | null;
  error: { code: string; message: string } | null;
  createdAt: string;
  expiresAt: string;
  decidedAt: string | null;
  arguments: Record<string, unknown>;
  connection: { id: string; name: string } | null;
  project: { id: string; title: string } | null;
};
type Rule = {
  id: string;
  actionKey: string;
  decision: "ALLOW" | "DENY";
  connection: string;
  project: string;
  updatedAt: string;
};

const keys = {
  info: ["agents", "info"],
  connections: ["agents", "connections"],
  approvals: (v: string) => ["agents", "approvals", v],
  rules: ["agents", "rules"],
} as const;

export const useAgentInfo = () => useQuery({ queryKey: keys.info, queryFn: () => get<Info>("/agents/info") });

/** Scopes, project access, project creation and approval mode: the same form for a token, a connection and consent. */
export function GrantEditor({
  value,
  onChange,
  offered,
  nameLabel = tr("agents.connectionName"),
}: {
  value: Grant;
  onChange: (g: Grant) => void;
  offered?: string[];
  nameLabel?: string;
}) {
  const info = useAgentInfo();
  const projects = useQuery({
    queryKey: ["projects", "all-for-agents"],
    queryFn: () => get<{ projects: { id: string; title: string }[] }>("/projects?status=all"),
  });
  const scopes = (info.data?.scopes ?? []).filter((s) => !offered || offered.includes(s.scope));
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <div className="space-y-4">
      <Field label={nameLabel}>
        <input
          className="input"
          value={value.name}
          maxLength={100}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </Field>
      <fieldset>
        <legend className="label">{tr("agents.whatItMayDo")}</legend>
        <div className="mb-2 flex gap-2 text-xs">
          <button
            type="button"
            className="btn-ghost px-2 py-1"
            onClick={() => onChange({ ...value, scopes: scopes.map((s) => s.scope) })}
          >
            {tr("comments.all")}{" "}
          </button>
          <button
            type="button"
            className="btn-ghost px-2 py-1"
            onClick={() =>
              onChange({ ...value, scopes: scopes.filter((s) => s.scope.endsWith(":read")).map((s) => s.scope) })
            }
          >
            {tr("agents.readOnly")}{" "}
          </button>
          <button type="button" className="btn-ghost px-2 py-1" onClick={() => onChange({ ...value, scopes: [] })}>
            {tr("series.none")}{" "}
          </button>
        </div>
        <div className="grid gap-1 sm:grid-cols-2">
          {scopes.map((s) => (
            <label
              key={s.scope}
              className="flex items-start gap-2 rounded px-1 py-0.5 text-sm hover:bg-[var(--panel-2)]"
            >
              <input
                type="checkbox"
                className="mt-1"
                checked={value.scopes.includes(s.scope)}
                onChange={() => onChange({ ...value, scopes: toggle(value.scopes, s.scope) })}
              />
              <span>
                <code className="text-xs">{s.scope}</code>
                <span className="muted block text-xs">{s.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="label">{tr("route.projects")}</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            checked={value.projectAccess === "selected"}
            onChange={() => onChange({ ...value, projectAccess: "selected" })}
          />
          {tr("agents.onlyTheProjectsIChoose")}{" "}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            checked={value.projectAccess === "all"}
            onChange={() => onChange({ ...value, projectAccess: "all" })}
          />
          {tr("agents.allMyProjectsIncludingFutureOnes")}{" "}
        </label>
        {value.projectAccess === "selected" && (
          <div className="max-h-48 overflow-y-auto rounded border border-[var(--border)] p-2">
            {projects.isLoading && <Spinner />}
            {projects.data?.projects.length === 0 && (
              <p className="muted text-sm">{tr("agents.youHaveNoProjectsYet")}</p>
            )}
            {projects.data?.projects.map((p) => (
              <label key={p.id} className="flex items-center gap-2 py-0.5 text-sm">
                <input
                  type="checkbox"
                  checked={value.projectIds.includes(p.id)}
                  onChange={() => onChange({ ...value, projectIds: toggle(value.projectIds, p.id) })}
                />
                {p.title}
              </label>
            ))}
          </div>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.allowProjectCreate}
            onChange={(e) => onChange({ ...value, allowProjectCreate: e.target.checked })}
          />
          {tr("agents.mayCreateNewProjects")}{" "}
          {value.projectAccess === "selected" && (
            <span className="muted">{tr("agents.andGetsAccessToTheOnesItCreates")}</span>
          )}
        </label>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="label">{tr("agents.approvals")}</legend>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="radio"
            className="mt-1"
            checked={value.approvalMode === "REQUIRE_APPROVAL"}
            onChange={() => onChange({ ...value, approvalMode: "REQUIRE_APPROVAL" })}
          />
          <span>
            {tr("admin.askMeFirst")} <span className="muted">{tr("agents.recommended")}</span>
            <span className="muted block text-xs">
              {tr("agents.readingAndOrdinaryEditsRunAtOnceSpendingProvider")}{" "}
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="radio"
            className="mt-1"
            checked={value.approvalMode === "ALLOW_ALL"}
            onChange={() => onChange({ ...value, approvalMode: "ALLOW_ALL" })}
          />
          <span>
            {tr("agents.allowEverythingItHasScopesFor")}{" "}
            <span className="muted block text-xs">{tr("agents.budgetsLockedVersionsAndProjectAccessStillApply")}</span>
          </span>
        </label>
      </fieldset>
    </div>
  );
}

const emptyGrant = (name: string): Grant => ({
  name,
  scopes: [],
  projectAccess: "selected",
  projectIds: [],
  allowProjectCreate: false,
  approvalMode: "REQUIRE_APPROVAL",
});

function TokenWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [grant, setGrant] = useState<Grant>(emptyGrant(omI18n.t("agents.myAgent")));
  const [expires, setExpires] = useState<string>("90");
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const info = useAgentInfo();
  const create = useAction(
    () => post<{ token: string }>("/agents/tokens", { ...grant, expiresInDays: expires ? Number(expires) : null }),
    { invalidate: [keys.connections], onSuccess: (r) => setToken(r.token) },
  );
  const close = () => {
    setToken(null);
    setCopied(false);
    setGrant(emptyGrant(omI18n.t("agents.myAgent")));
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      wide
      title={token ? tr("agents.yourNewAccessToken") : tr("agents.newPersonalAccessToken")}
      footer={
        token ? (
          <button type="button" className="btn-primary" onClick={close}>
            {tr("agents.done")}{" "}
          </button>
        ) : (
          <>
            <button type="button" className="btn-secondary" onClick={close}>
              {tr("common.cancel")}{" "}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={create.isPending || !grant.name.trim() || !grant.scopes.length}
              onClick={() => create.mutate()}
            >
              {create.isPending && <Spinner />} {tr("agents.createToken")}{" "}
            </button>
          </>
        )
      }
    >
      {token ? (
        <div className="space-y-3 text-sm">
          <p>
            {tr("agents.copyItNow")} <strong>{tr("agents.itWillNotBeShownAgain")}</strong>
            {omI18n.t("agents.onlyAFingerprintOfItIsStoredIfYouLoseItRevokeThi")}
          </p>
          <div className="flex items-center gap-2">
            <code className="block flex-1 break-all rounded bg-[var(--panel-2)] p-2 text-xs">{token}</code>
            <button
              type="button"
              className="btn-secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(token);
                setCopied(true);
              }}
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}{" "}
              {copied ? tr("generation.copied") : tr("common.copy")}
            </button>
          </div>
          <p className="muted">
            {tr("agents.pointYourAgentAt")} <code>{info.data?.endpoint}</code>{" "}
            {tr("agents.mCPStreamableHTTPWithTheHeader")} <code>Authorization: Bearer &lt;token&gt;</code>.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="muted text-sm">{tr("agents.forMCPAgentsOtherThanChatGPTChatGPTConnectsWithO")} </p>
          <GrantEditor value={grant} onChange={setGrant} />
          <Field label={tr("agents.expires")}>
            <select className="input" value={expires} onChange={(e) => setExpires(e.target.value)}>
              <option value="7">{tr("agents.expires7d")}</option>
              <option value="30">{tr("agents.expires30d")}</option>
              <option value="90">{tr("agents.expires90d")}</option>
              <option value="365">{tr("agents.expires1y")}</option>
              <option value="">{tr("agents.never")}</option>
            </select>
          </Field>
        </div>
      )}
    </Modal>
  );
}

function EditConnection({ connection, onClose }: { connection: Connection; onClose: () => void }) {
  const [grant, setGrant] = useState<Grant>({ ...connection, projectIds: connection.projects.map((p) => p.id) });
  const save = useAction(() => patch(`/agents/connections/${connection.id}`, grant), {
    invalidate: [keys.connections],
    success: tr("agents.connectionUpdated"),
    onSuccess: onClose,
  });
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={tr("agents.editConnectionTitle", { name: connection.name })}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            {tr("common.cancel")}{" "}
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={save.isPending || !grant.scopes.length}
            onClick={() => save.mutate()}
          >
            {save.isPending && <Spinner />} {tr("common.save")}{" "}
          </button>
        </>
      }
    >
      <p className="muted mb-3 text-sm">{tr("agents.changesApplyToItsVeryNextCallNarrowingNeverWaits")} </p>
      <GrantEditor value={grant} onChange={setGrant} />
    </Modal>
  );
}

function Connections() {
  const q = useQuery({
    queryKey: keys.connections,
    queryFn: () => get<{ connections: Connection[] }>("/agents/connections"),
  });
  const [wizard, setWizard] = useState(false);
  const [editing, setEditing] = useState<Connection | null>(null);
  const [revoking, setRevoking] = useState<Connection | null>(null);
  const revoke = useAction((id: string) => post(`/agents/connections/${id}/revoke`), {
    invalidate: [keys.connections],
    success: tr("agents.connectionRevoked"),
    onSuccess: () => setRevoking(null),
  });
  const info = useAgentInfo();
  return (
    <div className="space-y-3">
      <div className="card space-y-1 p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {tr("agents.mCPEndpoint")} <code>{info.data?.endpoint ?? "…"}</code>
          </div>
          <button type="button" className="btn-primary" onClick={() => setWizard(true)}>
            <KeyRound className="size-4" /> {tr("agents.newAccessToken")}{" "}
          </button>
        </div>
        <p className="muted text-xs">{tr("agents.inChatGPTAddThisURLAsAConnectorItSignsInWithOAut")} </p>
      </div>
      {q.isLoading && <Spinner />}
      <ErrorBox error={q.error} />
      {q.data?.connections.length === 0 && (
        <EmptyState icon={<Bot className="size-8" />} title={tr("agents.noAgentsConnected")}>
          {tr("agents.connectChatGPTWithTheEndpointAboveOrCreateAPerso")}{" "}
        </EmptyState>
      )}
      {q.data?.connections.map((c) => (
        <div key={c.id} className={`card p-4 ${c.revokedAt ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 font-medium">
                {c.name}
                <span className="chip">
                  {c.kind === "oauth"
                    ? tr("agents.chatGPTOAuth")
                    : c.kind === "app"
                      ? omI18n.t("agents.inAppAgent")
                      : omI18n.t("agents.accessToken")}
                </span>
                {c.revokedAt ? (
                  <StatusChip status="cancelled" label="revoked" />
                ) : (
                  <StatusChip status="completed" label="active" />
                )}
              </div>
              <div className="muted mt-1 text-xs">
                {tr("agents.connected")} {fmt.date(c.createdAt)} {omI18n.t("agents.lastUsed")} {fmt.ago(c.lastUsedAt)}
                {c.tokens.map((t) => (
                  <span key={t.id}>
                    {" "}
                    {omI18n.t("agents.token")}
                    {t.hint} {t.expiresAt ? `expires ${fmt.date(t.expiresAt)}` : omI18n.t("agents.neverExpires")}
                  </span>
                ))}
              </div>
            </div>
            {!c.revokedAt && (
              <div className="flex gap-2">
                <button type="button" className="btn-secondary" onClick={() => setEditing(c)}>
                  {tr("pages.edit")}{" "}
                </button>
                <button type="button" className="btn-danger" onClick={() => setRevoking(c)}>
                  {tr("project.revoke")}{" "}
                </button>
              </div>
            )}
          </div>
          <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
            <div>
              <div className="label">{tr("agents.approvals")}</div>
              {c.approvalMode === "ALLOW_ALL" ? tr("agents.allowEverything") : tr("admin.askMeFirst")}
            </div>
            <div>
              <div className="label">{tr("route.projects")}</div>
              {c.projectAccess === "all"
                ? tr("agents.allProjects")
                : c.projects.map((p) => p.title).join(", ") || "None yet"}
              {c.allowProjectCreate && " · can create"}
            </div>
            <div>
              <div className="label">{tr("agents.scopes")}</div>
              <span className="break-words">{c.scopes.join(", ") || "none"}</span>
              {Boolean(c.metadata?.declinedScopes?.length) && (
                <div className="muted mt-1 break-words">
                  {tr("agents.declinedTheAgentWillNotAskAgainEditToGrant")} {c.metadata.declinedScopes!.join(", ")}
                </div>
              )}
            </div>
          </div>
        </div>
      ))}
      <TokenWizard open={wizard} onClose={() => setWizard(false)} />
      {editing && <EditConnection connection={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={Boolean(revoking)}
        title={tr("agents.revokeConnection")}
        danger
        confirmLabel={tr("project.revoke")}
        busy={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking.id)}
        onClose={() => setRevoking(null)}
      >
        {revoking?.name} {omI18n.t("agents.losesAccessImmediatelyItsTokensStopWorkingAndAny")}
      </ConfirmDialog>
    </div>
  );
}

const SENSITIVITY: Record<string, string> = {
  spend: tr("agents.sensitivity.spend"),
  delete: tr("agents.sensitivity.delete"),
  "sensitive-write": tr("agents.sensitivity.sensitiveWrite"),
  write: tr("agents.sensitivity.write"),
  read: tr("agents.sensitivity.read"),
};

function ApprovalCard({ a, focused }: { a: Approval; focused: boolean }) {
  const [reason, setReason] = useState("");
  const [showArgs, setShowArgs] = useState(false);
  const decide = useAction(
    (d: { decision: "approve" | "deny"; remember: boolean }) =>
      post<{ approval: Approval }>(`/agents/approvals/${a.id}/decide`, { ...d, reason: reason || undefined }),
    {
      invalidate: [keys.approvals("pending"), keys.approvals("history"), keys.rules],
      success: (r) =>
        r.approval.status === "executed"
          ? tr("agents.approvedDone")
          : r.approval.status === "denied"
            ? tr("agents.denied")
            : r.approval.status === "stale"
              ? omI18n.t("agents.notRunWhatItActedOnChangedMeanwhile")
              : r.approval.status === "execution_unknown"
                ? omI18n.t("agents.interruptedCheckWhetherItTookEffectBeforeTryingA")
                : tr("agents.approvedFailed", { error: r.approval.error?.message ?? r.approval.status }),
    },
  );
  const pending = a.status === "pending";
  return (
    <div className={`card space-y-2 p-4 ${focused ? "ring-2 ring-accent-500" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="chip">{SENSITIVITY[a.sensitivity] ?? a.sensitivity}</span>
        <span className="font-medium">{a.summary}</span>
        {!pending && (
          <StatusChip
            status={
              a.status === "executed"
                ? "completed"
                : a.status === "denied"
                  ? "cancelled"
                  : a.status === "failed" || a.status === "execution_unknown"
                    ? "failed"
                    : a.status === "approved"
                      ? "processing"
                      : "queued"
            }
            label={
              a.status === "execution_unknown"
                ? omI18n.t("agents.outcomeUnknown")
                : a.status === "approved"
                  ? "running"
                  : a.status
            }
          />
        )}
      </div>
      <div className="muted text-xs">
        {a.connection?.name ?? tr("agents.aConnection")} · {a.project?.title ?? tr("agents.noProject")} ·{" "}
        <code>{a.action}</code> <code>{a.tool}</code> · {fmt.ago(a.createdAt)}
        {pending && ` · expires ${fmt.date(a.expiresAt)}`}
        {a.estimate?.estimatedUsd != null && ` · about ${fmt.usd(a.estimate.estimatedUsd)}`}
        {a.estimate?.count != null && ` · ${a.estimate.count} item(s)`}
      </div>
      {a.decisionReason && (
        <p className="text-sm">
          {tr("agents.reason")} {a.decisionReason}
        </p>
      )}
      {a.error && a.status !== "denied" && <p className="text-sm text-red-500">{a.error.message}</p>}
      <button type="button" className="btn-ghost px-1 text-xs" onClick={() => setShowArgs(!showArgs)}>
        {showArgs ? tr("comments.hide") : tr("comments.show")} {omI18n.t("agents.exactRequest")}
      </button>
      {showArgs && (
        <pre className="max-h-64 overflow-auto rounded bg-[var(--panel-2)] p-2 text-xs">
          {JSON.stringify(a.arguments, null, 2)}
        </pre>
      )}
      {pending && (
        <div className="space-y-2">
          <input
            className="input"
            placeholder={tr("agents.reasonOptionalShownToTheAgentWhenDenied")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary"
              disabled={decide.isPending}
              onClick={() => decide.mutate({ decision: "approve", remember: false })}
            >
              <Check className="size-4" /> {tr("cast.approve")}{" "}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={decide.isPending || !a.project}
              title={a.project ? undefined : tr("agents.onlyProjectActionsCanBeRemembered")}
              onClick={() => decide.mutate({ decision: "approve", remember: true })}
            >
              {tr("agents.approveAlwaysAllowInThisProject")}{" "}
            </button>
            <button
              type="button"
              className="btn-danger"
              disabled={decide.isPending}
              onClick={() => decide.mutate({ decision: "deny", remember: false })}
            >
              <X className="size-4" /> {tr("agent.deny")}{" "}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={decide.isPending || !a.project}
              onClick={() => decide.mutate({ decision: "deny", remember: true })}
            >
              {tr("agents.denyAlwaysDenyInThisProject")}{" "}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Approvals({ view, focus }: { view: "pending" | "history"; focus?: string }) {
  const q = useQuery({
    queryKey: keys.approvals(view),
    queryFn: () => get<{ approvals: Approval[] }>(`/agents/approvals?view=${view}`),
    refetchInterval: view === "pending" ? 10_000 : false,
  });
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorBox error={q.error} />;
  if (!q.data?.approvals.length)
    return (
      <EmptyState
        icon={<ShieldCheck className="size-8" />}
        title={view === "pending" ? tr("agents.nothingWaitingForYou") : tr("agents.noDecisionsYet")}
      >
        {view === "pending" ? tr("agents.whenAnAgentAsksToDoSomethingSensitiveItAppearsHe") : undefined}
      </EmptyState>
    );
  return (
    <div className="space-y-3">
      {q.data.approvals.map((a) => (
        <ApprovalCard key={a.id} a={a} focused={a.id === focus} />
      ))}
    </div>
  );
}

function Rules() {
  const q = useQuery({ queryKey: keys.rules, queryFn: () => get<{ rules: Rule[] }>("/agents/rules") });
  const flip = useAction(
    (r: Rule) => patch(`/agents/rules/${r.id}`, { decision: r.decision === "ALLOW" ? "DENY" : "ALLOW" }),
    {
      invalidate: [keys.rules],
      success: tr("agents.ruleChanged"),
    },
  );
  const remove = useAction((id: string) => del(`/agents/rules/${id}`), {
    invalidate: [keys.rules],
    success: tr("agents.ruleRemoved"),
  });
  if (q.isLoading) return <Spinner />;
  if (!q.data?.rules.length)
    return (
      <EmptyState title={tr("agents.noRememberedDecisions")}>
        {tr("agents.alwaysAllowAndAlwaysDenyChoicesAppearHerePerConn")}{" "}
      </EmptyState>
    );
  return (
    <div className="card divide-y divide-[var(--border)]">
      {q.data.rules.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
          <span className={`chip ${r.decision === "ALLOW" ? "bg-green-500/15" : "bg-red-500/15"}`}>
            {r.decision === "ALLOW" ? tr("agents.alwaysAllow") : tr("agents.alwaysDeny")}
          </span>
          <code className="text-xs">{r.actionKey}</code>
          <span className="muted">
            {r.connection} · {r.project} · {fmt.ago(r.updatedAt)}
          </span>
          <div className="ml-auto flex gap-2">
            <button type="button" className="btn-secondary" disabled={flip.isPending} onClick={() => flip.mutate(r)}>
              {tr("agents.switchTo")} {r.decision === "ALLOW" ? "deny" : "allow"}
            </button>
            <button
              type="button"
              className="btn-ghost"
              aria-label={tr("agents.removeRule")}
              onClick={() => remove.mutate(r.id)}
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

type Tab = "connections" | "pending" | "history" | "rules";

export function AgentsPage() {
  const search = useSearch({ strict: false }) as { tab?: Tab; request?: string };
  const navigate = useNavigate();
  const tab: Tab = search.tab ?? "connections";
  const pending = useQuery({
    queryKey: keys.approvals("pending"),
    queryFn: () => get<{ approvals: Approval[] }>("/agents/approvals?view=pending"),
  });
  const waiting = pending.data?.approvals.length ?? 0;
  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6">
      <PageHeader
        title={tr("route.agentAccess")}
        subtitle={tr("agents.aIAgentsChatGPTAndOtherMCPClientsThatCanWorkOnYo")}
      />
      <Tabs<Tab>
        value={tab}
        onChange={(t) => navigate({ to: "/agents", search: { tab: t } })}
        tabs={[
          { value: "connections", label: tr("agents.connections") },
          {
            value: "pending",
            label: waiting ? tr("agents.waitingForYouCount", { count: waiting }) : tr("agents.waitingForYou"),
          },
          { value: "history", label: tr("agents.history") },
          { value: "rules", label: tr("agents.rememberedDecisions") },
        ]}
      />
      {tab === "connections" && <Connections />}
      {(tab === "pending" || tab === "history") && <Approvals view={tab} focus={search.request} />}
      {tab === "rules" && <Rules />}
    </div>
  );
}
