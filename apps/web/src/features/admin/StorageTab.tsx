import { RETENTION_LABELS, type RetentionKind } from "@openmanga/domain/browser";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { HardDrive } from "lucide-react";
import { useEffect, useState } from "react";
import { get, post, put } from "../../api/client.ts";
import { useAction } from "../../api/hooks.ts";
import { ErrorBox, Field, fmt, Spinner } from "../../components/ui.tsx";
import { t } from "../../i18n/index.tsx";
import { KindAges } from "../project/StorageSection.tsx";

type Policy = {
  enabled: boolean;
  maxAgeDays: number | null;
  maxTotalGb: number | null;
  mode: "auto" | "approve";
  kindAges?: Partial<Record<RetentionKind, number | null>>;
};
type Summary = {
  computedAt: string;
  files: number;
  bytes: number;
  totalBytes: number;
  afterBytes: number;
  overLimitBytes: number;
  reasons: { age: number; size: number };
  byKind: Partial<Record<RetentionKind, { files: number; bytes: number }>>;
};
type StorageView = {
  policy: Policy;
  usage: { totalBytes: number; expendable: Partial<Record<RetentionKind, { files: number; bytes: number }>> };
  preview: Summary | null;
  pending: Summary | null;
  disk: { totalBytes: number; freeBytes: number } | null;
};
export const storageKeys = { view: ["admin", "storage"] as const, alert: ["admin", "storage", "alert"] as const };

/** What a summary deletes, kind by kind. */
export function SummaryList({ s }: { s: Summary }) {
  return (
    <ul className="list-inside list-disc text-xs">
      {Object.entries(s.byKind).map(([k, v]) => (
        <li key={k}>
          {RETENTION_LABELS[k as RetentionKind]}: {v!.files} file(s), {fmt.bytes(v!.bytes)}
        </li>
      ))}
    </ul>
  );
}

/**
 * The server's storage policy: a maximum age and a maximum total size for the files the app can do without, applied by
 * the hourly maintenance pass, either at once or after an administrator approves.
 */
export function StorageTab() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: storageKeys.view, queryFn: () => get<StorageView>("/admin/storage") });
  const [p, setP] = useState<Policy | null>(null);
  useEffect(() => {
    if (q.data && !p) setP(q.data.policy);
  }, [q.data, p]);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: storageKeys.view });
    void qc.invalidateQueries({ queryKey: storageKeys.alert });
  };
  const save = useAction((v: Policy) => put<StorageView>("/admin/storage/policy", v), {
    success: t("admin.storagePolicySaved"),
    onSuccess: (v) => {
      qc.setQueryData(storageKeys.view, v);
      setP(v.policy);
      void qc.invalidateQueries({ queryKey: storageKeys.alert });
    },
  });
  const approve = useAction(() => post("/admin/storage/approve"), {
    success: t("admin.deletingWarning"),
    onSuccess: () => setTimeout(refresh, 3000),
  });
  if (q.error) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data || !p) return <Spinner />;
  const d = q.data;
  const expendable = Object.values(d.usage.expendable).reduce((n, v) => n + (v?.bytes ?? 0), 0);
  const number = (v: string) => (v.trim() === "" ? null : Number(v));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card space-y-3 p-4">
        <h2 className="flex items-center gap-2 font-medium">
          <HardDrive className="size-4" /> {t("admin.storagePolicy2")}{" "}
        </h2>
        <p className="muted text-xs">{t("admin.filesTheAppCanDoWithoutAreDeletedWhenTheyAreOlde")} </p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={p.enabled} onChange={(e) => setP({ ...p, enabled: e.target.checked })} />
          {t("admin.applyAStoragePolicy")}{" "}
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("admin.deleteFilesOlderThanDays")} hint={t("admin.emptyNoAgeLimit")}>
            <input
              className="input"
              type="number"
              min={1}
              value={p.maxAgeDays ?? ""}
              onChange={(e) => setP({ ...p, maxAgeDays: number(e.target.value) })}
            />
          </Field>
          <Field label={t("admin.keepTotalStorageUnderGB")} hint={t("admin.emptyNoSizeLimit")}>
            <input
              className="input"
              type="number"
              min={1}
              value={p.maxTotalGb ?? ""}
              onChange={(e) => setP({ ...p, maxTotalGb: number(e.target.value) })}
            />
          </Field>
        </div>
        <KindAges
          value={p.kindAges}
          defaultDays={p.maxAgeDays}
          expendable={d.usage.expendable}
          onChange={(kindAges) => setP({ ...p, kindAges })}
        />
        <fieldset className="space-y-1 text-sm">
          <legend className="label">{t("admin.whenFilesAreDue")}</legend>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name="storage-mode"
              checked={p.mode === "approve"}
              onChange={() => setP({ ...p, mode: "approve" })}
            />
            <span>
              {t("admin.askMeFirst")}{" "}
              <span className="muted block text-xs">
                {t("admin.aWarningStaysAtTheTopOfEveryPageForAdministrator")}{" "}
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name="storage-mode"
              checked={p.mode === "auto"}
              onChange={() => setP({ ...p, mode: "auto" })}
            />
            <span>
              {t("admin.deleteAutomatically")}{" "}
              <span className="muted block text-xs">
                {t("admin.atTheHourlyMaintenancePassWithAnEntryInTheAuditL")}{" "}
              </span>
            </span>
          </label>
        </fieldset>
        <button type="button" className="btn-primary" disabled={save.isPending} onClick={() => save.mutate(p)}>
          {t("admin.savePolicy")}{" "}
        </button>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-medium">{t("route.usage")}</h2>
        <p className="text-sm">
          {fmt.bytes(d.usage.totalBytes)} stored, {fmt.bytes(expendable)} {t("admin.ofItExpendable")}
          {d.disk && ` · disk ${fmt.bytes(d.disk.freeBytes)} free of ${fmt.bytes(d.disk.totalBytes)}`}
        </p>
        <ul className="space-y-0.5 text-xs">
          {Object.entries(RETENTION_LABELS).map(([k, label]) => {
            const v = d.usage.expendable[k as RetentionKind];
            return (
              <li key={k} className="flex justify-between gap-2">
                <span>{label}</span>
                <span className="muted tabular-nums">{v ? `${v.files} · ${fmt.bytes(v.bytes)}` : "none"}</span>
              </li>
            );
          })}
        </ul>
        {d.pending?.files ? (
          <div className="space-y-2 rounded-lg bg-amber-500/10 p-3 text-sm">
            <p>
              {t("admin.waitingForYourApproval")}{" "}
              <strong>
                {d.pending.files} file(s), {fmt.bytes(d.pending.bytes)}
              </strong>{" "}
              ({d.pending.reasons.age} {t("admin.pastTheAgeLimit")} {d.pending.reasons.size}{" "}
              {t("admin.toGetUnderTheSizeLimit")}
            </p>
            <SummaryList s={d.pending} />
            <button type="button" className="btn-danger" disabled={approve.isPending} onClick={() => approve.mutate()}>
              {t("series.delete")} {d.pending.files} {t("admin.fileSNow")}
            </button>
          </div>
        ) : d.preview ? (
          <div className="space-y-1 text-sm">
            <p>
              {t("admin.nowThePolicyWouldDelete")} {d.preview.files} file(s), {fmt.bytes(d.preview.bytes)}
              {t("admin.leaving")} {fmt.bytes(d.preview.afterBytes)}.
            </p>
            <SummaryList s={d.preview} />
          </div>
        ) : (
          <p className="muted text-sm">{t("admin.noPolicyAppliesNothingIsDeleted")}</p>
        )}
        {(d.pending?.overLimitBytes ?? 0) > 0 && (
          <p className="text-sm text-red-600 dark:text-red-400">
            {t("admin.stillOver")} {fmt.bytes(d.pending!.overLimitBytes)}{" "}
            {t("admin.overTheSizeLimitAfterEveryExpendableFileTheRestI")}
          </p>
        )}
      </section>
    </div>
  );
}
