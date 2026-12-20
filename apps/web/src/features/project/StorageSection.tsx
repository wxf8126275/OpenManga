import { RETENTION_KINDS, type RetentionKind } from "@openmanga/domain/browser";
import type { ProjectStorage } from "@openmanga/schemas";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { get, post, put } from "../../api/client.ts";
import { useAction } from "../../api/hooks.ts";
import { Field, fmt } from "../../components/ui.tsx";
import { currentLang, t } from "../../i18n/index.tsx";
import { retentionLabel } from "../../i18n/labels.ts";

type View = {
  policy: ProjectStorage;
  use: { bytes: number; capBytes: number | null; overCap: boolean };
  expendable: Partial<Record<RetentionKind, { files: number; bytes: number }>>;
  preview: { files: number; bytes: number; afterBytes: number; overLimitBytes: number } | null;
};

/**
 * The project's own storage policy (its owner's): how long each kind of expendable file is kept, and a cap the
 * project stays under. Files a panel shows, approved art, references, uploads and narration in use are never touched.
 */
export function StorageSection({ projectId, owner }: { projectId: string; owner: boolean }) {
  const qc = useQueryClient();
  const key = ["project", projectId, "storage"];
  const q = useQuery({ queryKey: key, queryFn: () => get<View>(`/projects/${projectId}/storage`) });
  if (!q.data) return null;
  return (
    <Form
      key={JSON.stringify(q.data.policy)}
      projectId={projectId}
      owner={owner}
      v={q.data}
      onSaved={(d) => qc.setQueryData(key, d)}
    />
  );
}

function Form({
  projectId,
  owner,
  v,
  onSaved,
}: {
  projectId: string;
  owner: boolean;
  v: View;
  onSaved: (v: View) => void;
}) {
  const [p, setP] = useState<ProjectStorage>(v.policy);
  const save = useAction(() => put<View>(`/projects/${projectId}/storage`, p), {
    success: t("project.storagePolicySaved"),
    onSuccess: onSaved,
  });
  const apply = useAction(
    () => post<View & { deleted: number; bytes: number }>(`/projects/${projectId}/storage/apply`),
    {
      success: (r) => t("project.storageApplied", { count: r.deleted, size: fmt.bytes(r.bytes) }),
      onSuccess: onSaved,
    },
  );
  const days = (x: string) => (x === "" ? null : Math.max(1, Math.round(Number(x))));
  return (
    <section className="card space-y-3 p-4" aria-label={t("project.storage")}>
      <div>
        <h2 className="font-medium">{t("project.storage")}</h2>
        <p className="muted text-xs">
          {t("project.thisProjectStores")} {fmt.bytes(v.use.bytes)}
          {v.use.capBytes !== null ? ` of its ${fmt.bytes(v.use.capBytes)} cap` : ""}.
          {v.use.overCap && (
            <strong className="text-red-600"> {t("project.overTheCapNewAIWorkAndExportsWaitUntilSpaceIsFre")}</strong>
          )}{" "}
          {t("project.aPolicyDeletesOnlyFilesThatCanBeMadeAgainOrAreNo")}{" "}
        </p>
      </div>
      <fieldset
        disabled={!owner}
        className="space-y-3"
        title={owner ? undefined : t("project.onlyTheProjectsOwnerSetsThis")}
      >
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={p.enabled} onChange={(e) => setP({ ...p, enabled: e.target.checked })} />
          {t("project.useAStoragePolicyForThisProject")}{" "}
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("project.deleteExpendableFilesOlderThanDays")} hint={t("project.emptyNoAgeLimit")}>
            <input
              className="input"
              type="number"
              min={1}
              value={p.maxAgeDays ?? ""}
              onChange={(e) => setP({ ...p, maxAgeDays: days(e.target.value) })}
            />
          </Field>
          <Field label={t("project.storageCapGB")} hint={t("project.theOldestExpendableFilesGoUntilTheProjectIsUnder")}>
            <input
              className="input"
              type="number"
              min={0.1}
              step={0.1}
              value={p.capGb ?? ""}
              onChange={(e) => setP({ ...p, capGb: e.target.value === "" ? null : Number(e.target.value) })}
            />
          </Field>
        </div>
        <KindAges
          value={p.kindAges}
          defaultDays={p.maxAgeDays}
          expendable={v.expendable}
          onChange={(kindAges) => setP({ ...p, kindAges })}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
            {t("project.saveStoragePolicy")}{" "}
          </button>
          {v.preview && v.preview.files > 0 && (
            <>
              <span className="muted text-xs">
                {t("project.storageDeleteNow", { files: v.preview.files, size: fmt.bytes(v.preview.bytes) })}
              </span>
              <button type="button" className="btn-secondary" disabled={apply.isPending} onClick={() => apply.mutate()}>
                {t("project.applyNow")}{" "}
              </button>
            </>
          )}
          {v.preview && v.preview.files === 0 && (
            <span className="muted text-xs">{t("project.nothingToDeleteNow")}</span>
          )}
        </div>
      </fieldset>
    </section>
  );
}

type KindAgesValue = Partial<Record<RetentionKind, number | null>> | undefined;

/** Per kind of expendable file: what is stored now, and whether it keeps the general age, its own, or no age limit. */
export function KindAges({
  value,
  defaultDays,
  expendable,
  onChange,
}: {
  value: KindAgesValue;
  defaultDays: number | null;
  expendable: Partial<Record<RetentionKind, { files: number; bytes: number }>>;
  onChange: (v: KindAgesValue) => void;
}) {
  const age = (k: RetentionKind) => value?.[k];
  return (
    <table className="w-full text-sm">
      <thead className="muted text-left text-xs">
        <tr>
          <th className="py-1 font-medium">{t("project.kind")}</th>
          <th className="py-1 font-medium">{t("project.storedNow")}</th>
          <th className="py-1 font-medium">{t("project.keepFor")}</th>
        </tr>
      </thead>
      <tbody>
        {RETENTION_KINDS.map((k) => (
          <tr key={k} className="border-t border-[var(--border)]">
            <td className="py-1">{retentionLabel(k, currentLang())}</td>
            <td className="muted py-1 text-xs">
              {expendable[k] ? `${expendable[k]!.files} · ${fmt.bytes(expendable[k]!.bytes)}` : "—"}
            </td>
            <td className="py-1">
              <select
                className="input w-auto py-0.5 text-xs"
                aria-label={t("project.retentionHowLongAria", { kind: retentionLabel(k, currentLang()) })}
                value={age(k) === undefined ? "default" : age(k) === null ? "never" : "days"}
                onChange={(e) => {
                  const rest = { ...value };
                  if (e.target.value === "default") delete rest[k];
                  else rest[k] = e.target.value === "never" ? null : (defaultDays ?? 30);
                  onChange(rest);
                }}
              >
                <option value="default">{t("project.likeTheRest")}</option>
                <option value="days">{t("project.itsOwnAge")}</option>
                <option value="never">{t("project.noAgeLimit")}</option>
              </select>
              {typeof age(k) === "number" && (
                <input
                  className="input ml-1 w-20 py-0.5 text-xs"
                  type="number"
                  min={1}
                  aria-label={t("project.retentionDaysAria", { kind: retentionLabel(k, currentLang()) })}
                  value={age(k)!}
                  onChange={(e) => onChange({ ...value, [k]: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
                />
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
