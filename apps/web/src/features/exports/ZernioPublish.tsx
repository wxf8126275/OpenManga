import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Send } from "lucide-react";
import { useState } from "react";
import { get, post } from "../../api/client.ts";
import { qk, useAction } from "../../api/hooks.ts";
import type { ExportListItem } from "../../api/types.ts";
import { ErrorBox, Field, Modal, Spinner } from "../../components/ui.tsx";
import { t } from "../../i18n/index.tsx";
import { useAiOptions } from "../ai/AiPicker.tsx";
import { useProject, useProjectId } from "../project/ProjectLayout.tsx";

type Account = {
  id: string;
  platform: string;
  username: string;
  displayName: string;
  picture: string | null;
  usable: boolean;
  supported: boolean;
};
type PlatformResult = { platform: string; accountId: string; status: string; url: string | null; error: string | null };

/** "Publish" on a finished video: sends it through the user's Zernio key to the accounts connected on zernio.com. */
export function ZernioPublishButton({ job }: { job: ExportListItem }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>
        <Send className="size-4" /> {t("exports.publish")}{" "}
      </button>
      {open && <PublishDialog job={job} onClose={() => setOpen(false)} />}
    </>
  );
}

function PublishDialog({ job, onClose }: { job: ExportListItem; onClose: () => void }) {
  const projectId = useProjectId();
  const { data: overview } = useProject();
  const keys = (useAiOptions().data?.credentials ?? []).filter((c) => c.kind === "zernio");
  const [credentialId, setCredentialId] = useState("");
  const cred = credentialId || keys[0]?.id || "";
  const accounts = useQuery({
    queryKey: ["zernio-accounts", cred],
    queryFn: () => get<{ accounts: Account[] }>(`/zernio/accounts?credentialId=${cred}`),
    enabled: Boolean(cred),
  });
  // Prefilled from the Short's own social text, else the project's YouTube package, else the project title.
  const social = (job.options as { social?: { title?: string; caption?: string } }).social;
  const yt = overview?.project.settings.youtubePackage;
  const [form, setForm] = useState({
    title: social?.title || yt?.titles[0] || overview?.project.title || "",
    caption: social?.caption || yt?.description || "",
    tags: yt?.tags ?? [],
    visibility: "public" as "public" | "unlisted" | "private",
    aiGenerated: true,
    tiktokConsent: false,
  });
  const [picked, setPicked] = useState<string[]>([]);
  const chosen = (accounts.data?.accounts ?? []).filter((a) => picked.includes(a.id));
  const has = (p: string) => chosen.some((a) => a.platform === p);
  const publish = useAction(
    () => post(`/exports/${job.id}/publish`, { ...form, credentialId: cred, accountIds: picked }),
    { invalidate: [qk.exports(projectId)], success: t("exports.publishingQueued"), onSuccess: onClose },
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={t("exports.publishWithZernio")}
      footer={
        keys.length > 0 && (
          <button
            type="button"
            className="btn-primary"
            disabled={publish.isPending || !picked.length || (has("tiktok") && !form.tiktokConsent)}
            onClick={() => publish.mutate()}
          >
            {publish.isPending ? <Spinner /> : <Send className="size-4" />} {t("series.publishNow")}{" "}
          </button>
        )
      }
    >
      {!keys.length ? (
        <p className="text-sm">
          {t("exports.addYourZernioAPIKeyUnder")}{" "}
          <Link to="/account" className="underline">
            {t("exports.accountAIProviders")}{" "}
          </Link>{" "}
          {t("exports.providerZernioAndConnectYourSocialAccountsOn")}{" "}
          <a className="underline" href="https://zernio.com/dashboard" target="_blank" rel="noreferrer">
            zernio.com
          </a>
          .
        </p>
      ) : (
        <div className="space-y-3">
          {keys.length > 1 && (
            <Field label={t("exports.zernioKey")}>
              <select
                className="input"
                value={cred}
                onChange={(e) => {
                  // Another key has other accounts: ticks from the previous one would be sent and refused.
                  setCredentialId(e.target.value);
                  setPicked([]);
                }}
              >
                {keys.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label} ({k.keyHint})
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field
            label={t("exports.accounts")}
            hint={
              <a className="underline" href="https://zernio.com/dashboard" target="_blank" rel="noreferrer">
                {t("exports.connectMoreAccountsOnZernioCom")}{" "}
              </a>
            }
          >
            {accounts.isLoading && <Spinner />}
            <ErrorBox error={accounts.error} onRetry={() => accounts.refetch()} />
            {accounts.data && !accounts.data.accounts.length && (
              <p className="muted text-sm">{t("exports.noAccountsConnectedOnZernioYet")}</p>
            )}
            <ul className="space-y-1">
              {accounts.data?.accounts.map((a) => {
                const ok = a.usable && a.supported;
                return (
                  <li key={a.id}>
                    <label className={`flex items-center gap-2 text-sm ${ok ? "" : "opacity-50"}`}>
                      <input
                        type="checkbox"
                        disabled={!ok}
                        checked={picked.includes(a.id)}
                        onChange={(e) =>
                          setPicked(e.target.checked ? [...picked, a.id] : picked.filter((x) => x !== a.id))
                        }
                      />
                      {a.picture && <img src={a.picture} alt="" className="size-5 rounded-full" />}
                      <span className="chip">{a.platform}</span>
                      <span>{a.displayName}</span>
                      <span className="muted text-xs">@{a.username}</span>
                      {!a.usable && <span className="text-xs text-amber-600">{t("exports.reconnectOnZernio")}</span>}
                      {a.usable && !a.supported && <span className="muted text-xs">{t("exports.noVideoPosts")}</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          </Field>
          <Field label={t("exports.titleYouTubeFacebook")}>
            <input
              className="input"
              maxLength={100}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </Field>
          <Field label={t("exports.captionDescription")}>
            <textarea
              className="input min-h-28"
              maxLength={5000}
              value={form.caption}
              onChange={(e) => setForm({ ...form, caption: e.target.value })}
            />
          </Field>
          {has("youtube") && (
            <Field label={t("exports.youTubeVisibility")}>
              <select
                className="input"
                value={form.visibility}
                onChange={(e) => setForm({ ...form, visibility: e.target.value as typeof form.visibility })}
              >
                <option value="public">{t("series.public")}</option>
                <option value="unlisted">{t("exports.unlisted")}</option>
                <option value="private">{t("exports.private")}</option>
              </select>
            </Field>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.aiGenerated}
              onChange={(e) => setForm({ ...form, aiGenerated: e.target.checked })}
            />
            {t("exports.labelAsAIGeneratedWhereThePlatformSupportsIt")}{" "}
          </label>
          {has("tiktok") && (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.tiktokConsent}
                onChange={(e) => setForm({ ...form, tiktokConsent: e.target.checked })}
              />
              {t("exports.iHaveWatchedThisVideoAndAgreeToPostItPubliclyToT")}{" "}
            </label>
          )}
          <ErrorBox error={publish.error} />
          <p className="muted text-xs">{t("exports.postsImmediatelyZernioRefusesTheSameVideoToTheSa")} </p>
        </div>
      )}
    </Modal>
  );
}

/** What a finished `social_publish` job reports per platform. */
export function ZernioResult({ result }: { result: Record<string, unknown> | null }) {
  const post = result?.zernio as { platforms: PlatformResult[] } | undefined;
  if (!post?.platforms.length) return null;
  return (
    <ul className="mt-1 space-y-0.5 text-xs">
      {post.platforms.map((p, i) => (
        <li key={`${p.accountId}-${i}`} className={p.error ? "text-red-600" : undefined}>
          <span className="chip">{p.platform}</span> {p.status}
          {p.url && (
            <a
              className="ml-1 inline-flex items-center gap-0.5 underline"
              href={p.url}
              target="_blank"
              rel="noreferrer"
            >
              {t("exports.open")} <ExternalLink className="size-3" />
            </a>
          )}
          {p.error && ` — ${p.error}`}
        </li>
      ))}
    </ul>
  );
}
