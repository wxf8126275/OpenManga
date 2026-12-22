import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { del, get, patch, post } from "../../api/client.ts";
import { qk, useAction, useMe } from "../../api/hooks.ts";
import type { TtsStatus } from "../../api/types.ts";
import { ErrorBox, Field, fmt, PageHeader, Spinner, toast } from "../../components/ui.tsx";
import * as omI18n from "../../i18n/index.tsx";
import { t as tr } from "../../i18n/index.tsx";
import { ProviderKeys } from "../ai/AiPicker.tsx";
import { YoutubeChannels } from "../youtube/YoutubePage.tsx";
import { MyActivity } from "./ActivityStats.tsx";

type Session = {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  ip: string | null;
  userAgent: string | null;
  current: boolean;
};

/**
 * Account preferences that seed new projects. A project copies the voice at creation and owns it from then on, so
 * changing this never reaches a project that already exists — that is what the project's own settings are for.
 */
function NarrationDefaults() {
  const { data: me } = useMe();
  const tts = useQuery({ queryKey: ["tts-status"], queryFn: () => get<TtsStatus>("/tts/status") });
  const saved = me?.settings?.narrationVoice ?? "";
  const [voice, setVoice] = useState<string>();
  const value = voice ?? saved;
  const save = useAction((narrationVoice: string) => patch("/auth/settings", { narrationVoice }), {
    invalidate: [qk.me],
    success: tr("account.defaultVoiceSaved"),
    onSuccess: () => setVoice(undefined),
  });
  const voices = tts.data?.voices ?? [];
  return (
    <section className="card space-y-3 p-4">
      <h2 className="font-medium">{tr("project.stageNarration")}</h2>
      <Field
        label={tr("account.defaultVoiceForNewProjects")}
        hint={tr("account.projectsCreatedFromNowOnStartWithThisVoiceExisti")}
      >
        <select
          className="input"
          value={value}
          disabled={save.isPending}
          onChange={(e) => {
            setVoice(e.target.value);
            save.mutate(e.target.value);
          }}
        >
          <option value="">{tr("pages.serverDefault")}</option>
          {/* A saved voice the server no longer offers stays selectable rather than silently switching. */}
          {saved && !voices.some((v) => v.id === saved) && (
            <option value={saved}>
              {saved} {tr("account.unavailable")}
            </option>
          )}
          {voices.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} {v.language ? `· ${v.language}` : ""}
            </option>
          ))}
        </select>
      </Field>
      {!tts.data?.enabled && <p className="muted text-xs">{tr("account.speechSynthesisIsDisabledOnThisServer")}</p>}
    </section>
  );
}

export function AccountPage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const sessions = useQuery({ queryKey: ["sessions"], queryFn: () => get<{ sessions: Session[] }>("/auth/sessions") });
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const change = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return setError(new Error(tr("auth.passwordsDoNotMatch")));
    setBusy(true);
    setError(null);
    try {
      await post("/auth/password", { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      setPw({ currentPassword: "", newPassword: "", confirm: "" });
      toast.success(tr("account.passwordChangedOtherSessionsWereSignedOut"));
      await sessions.refetch();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
      <PageHeader title={tr("route.account")} subtitle={me ? `${me.username} · ${me.email} · ${me.role}` : undefined} />
      <NarrationDefaults />
      <ProjectTemplates />
      <ProviderKeys />
      <YoutubeChannels returnTo="/account" />
      <MyActivity />
      <form onSubmit={change} className="card space-y-3 p-4">
        <h2 className="font-medium">{tr("account.changePassword")}</h2>
        <Field label={tr("account.currentPassword")}>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={pw.currentPassword}
            onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
            required
          />
        </Field>
        <Field label={tr("account.newPasswordMin10")}>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            minLength={10}
            value={pw.newPassword}
            onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
            required
          />
        </Field>
        <Field label={tr("account.confirmNewPassword")}>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            minLength={10}
            value={pw.confirm}
            onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
            required
          />
        </Field>
        <ErrorBox error={error} />
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy && <Spinner />} {tr("auth.updatePassword")}{" "}
        </button>
      </form>
      <div className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">{tr("account.activeSessions")}</h2>
          <button
            type="button"
            className="btn-danger"
            onClick={async () => {
              try {
                await post("/auth/logout-all");
                qc.clear();
                navigate({ to: "/login", search: {} });
              } catch (e) {
                toast.error(e);
              }
            }}
          >
            {tr("account.signOutEverywhere")}{" "}
          </button>
        </div>
        {sessions.isLoading && <Spinner />}
        <ul className="divide-y divide-[var(--border)] text-sm">
          {sessions.data?.sessions.map((s) => (
            <li key={s.id} className="py-2">
              <div className="flex items-center gap-2">
                <span className="truncate">{s.userAgent ?? tr("account.unknownDevice")}</span>
                {s.current && <span className="chip bg-accent-600/20">{tr("account.thisDevice")}</span>}
              </div>
              <div className="muted text-xs">
                {tr("account.iP")} {s.ip ?? tr("account.unknown")} · {tr("account.lastUsed")} {fmt.ago(s.lastUsedAt)} ·{" "}
                {tr("account.expires")} {fmt.date(s.expiresAt)}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Templates saved from projects' settings; new projects can start from them. */
function ProjectTemplates() {
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["production-presets"],
    queryFn: () =>
      get<{ templates: { id: string; name: string; format: string; createdAt: string }[] }>("/production-presets"),
  });
  const remove = useAction((id: string) => del(`/auth/templates/${id}`), {
    success: tr("account.templateDeleted"),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["production-presets"] }),
  });
  if (!list.data?.templates.length) return null;
  return (
    <section className="card space-y-2 p-4">
      <h2 className="font-medium">{tr("account.projectTemplates")}</h2>
      <ul className="divide-y divide-[var(--border)] text-sm">
        {list.data.templates.map((t) => (
          <li key={t.id} className="flex items-center gap-2 py-2">
            <span className="mr-auto">
              {t.name}{" "}
              <span className="muted text-xs">
                · {t.format} {omI18n.t("account.saved")} {fmt.ago(t.createdAt)}
              </span>
            </span>
            <button type="button" className="btn-ghost text-xs text-red-500" onClick={() => remove.mutate(t.id)}>
              {tr("series.delete")}{" "}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
