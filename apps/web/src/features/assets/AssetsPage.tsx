import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ExternalLink, FileArchive, Images, Music, RotateCcw, Search, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { assetUrl, del, get, post, put } from "../../api/client.ts";
import { qk, useAction } from "../../api/hooks.ts";
import type { AssetRow, AssetVariantRow } from "../../api/types.ts";
import {
  AssetImage,
  ConfirmDialog,
  clsx,
  EmptyState,
  ErrorBox,
  Field,
  fmt,
  KeyValue,
  Modal,
  PageHeader,
  Spinner,
  StatusChip,
  TagInput,
} from "../../components/ui.tsx";
import * as omI18n from "../../i18n/index.tsx";
import { t as tr } from "../../i18n/index.tsx";
import { JsonBlock } from "../generation/shared.tsx";
import { useProjectId } from "../project/ProjectLayout.tsx";

const TYPES = [
  "character_reference",
  "location_reference",
  "prop_reference",
  "style_reference",
  "panel_art",
  "panel_mask",
  "cover",
  "export",
  "audio",
];
type Detail = {
  asset: AssetRow;
  variants: AssetVariantRow[];
  lineage: { id: string; generationJobId: string | null; createdAt: string }[];
  children: { id: string; createdAt: string }[];
  source: {
    kind: "generated" | "uploaded" | "derived" | "made";
    job: {
      id: string;
      kind: string;
      provider: string | null;
      model: string | null;
      templateName: string | null;
      templateVersion: number | null;
    } | null;
    uploadedName: string | null;
    tool: string | null;
  };
  usedBy: { kind: string; label: string; panelId: string | null }[];
  marks: { tags: string[]; collections: string[]; favourite: boolean; licence: { text: string; url?: string } | null };
};
const SOURCE: Record<Detail["source"]["kind"], string> = {
  generated: tr("assets.sourceGenerated"),
  uploaded: tr("assets.sourceUploaded"),
  derived: tr("assets.sourceDerived"),
  made: tr("assets.sourceMade"),
};

function Thumb({ a, className }: { a: AssetRow; className: string }) {
  if (a.mimeType.startsWith("image/"))
    return <AssetImage assetId={a.id} alt={a.type} className={className} trashed={Boolean(a.deletedAt)} />;
  const Icon = a.mimeType.startsWith("audio/") ? Music : FileArchive;
  return (
    <div className={`flex items-center justify-center bg-[var(--panel-2)] ${className}`}>
      <Icon className="muted size-8" />
    </div>
  );
}

type LibraryAsset = AssetRow & {
  tags: string[];
  collections: string[];
  favourite: boolean;
  model: string | null;
};
type Library = {
  assets: LibraryAsset[];
  storage: { bytes: number; variant_bytes: number };
  facets: { tags: string[]; collections: string[]; models: string[] };
};
type View = "" | "favourite" | "unused" | "duplicates" | "trash";
type Entity = { id: string; name: string };

/**
 * The asset library: every file of the project, searchable by name, tag, character, place or prop and filtered by
 * source, model and date; favourites, collections, unused images and duplicate files; bulk actions; and, per file,
 * where it came from, what uses it and images that look like it.
 */
export function AssetsPage() {
  const projectId = useProjectId();
  const [f, setF] = useState({
    q: "",
    type: "",
    tag: "",
    collection: "",
    source: "",
    model: "",
    from: "",
    to: "",
    entity: "",
  });
  const [view, setView] = useState<View>("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkValue, setBulkValue] = useState("");
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const [kind, entityId] = f.entity.split(":");
  const params = new URLSearchParams({
    ...Object.fromEntries(Object.entries(f).filter(([k, v]) => v && k !== "entity")),
    ...(kind ? { [`${kind}Id`]: entityId! } : {}),
    trash: view === "trash" ? "1" : "0",
    ...(view === "favourite" ? { favourite: "1" } : view === "unused" || view === "duplicates" ? { view } : {}),
  });
  const q = useQuery({
    queryKey: [...qk.assets(projectId), params.toString()],
    queryFn: () => get<Library>(`/projects/${projectId}/assets?${params}`),
  });
  const entities = useQuery({
    queryKey: ["project", projectId, "asset-entities"],
    queryFn: async () => {
      const [c, l, p] = await Promise.all([
        get<{ characters: Entity[] }>(`/projects/${projectId}/characters`),
        get<{ locations: Entity[] }>(`/projects/${projectId}/locations`),
        get<{ props: Entity[] }>(`/projects/${projectId}/props`),
      ]);
      return { characters: c.characters, locations: l.locations, props: p.props };
    },
  });
  const bulk = useAction(
    (action: string) =>
      post<{ done: number; skipped: { reason: string }[] }>(`/projects/${projectId}/assets/bulk`, {
        ids: [...picked],
        action,
        ...(bulkValue.trim() ? { value: bulkValue.trim() } : {}),
      }),
    {
      invalidate: [qk.assets(projectId)],
      success: (r) =>
        `${r.done} done${r.skipped.length ? `, ${r.skipped.length} skipped: ${r.skipped[0]!.reason}` : ""}`,
      onSuccess: () => setPicked(new Set()),
    },
  );
  const favourite = useAction((a: LibraryAsset) => put(`/assets/${a.id}/marks`, { favourite: !a.favourite }), {
    invalidate: [qk.assets(projectId)],
  });
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };
  const facets = q.data?.facets;
  return (
    <div className="mx-auto max-w-7xl p-6">
      <PageHeader
        title={tr("route.assets")}
        subtitle={
          q.data
            ? `${fmt.bytes(q.data.storage.bytes)} canonical files · ${fmt.bytes(q.data.storage.variant_bytes)} derivatives`
            : tr("assets.canonicalImagesAudioAndExports")
        }
      />
      <div className="mb-3 flex flex-wrap gap-1" role="tablist" aria-label={tr("assets.views")}>
        {(
          [
            ["", tr("assets.all")],
            ["favourite", tr("assets.favourites")],
            ["unused", tr("assets.unused")],
            ["duplicates", tr("assets.duplicates")],
            ["trash", tr("assets.trash")],
          ] as [View, string][]
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            className={view === v ? "btn-primary" : "btn-secondary"}
            onClick={() => {
              setView(v);
              setPicked(new Set());
            }}
          >
            {v === "favourite" && <Star className="size-4" />}
            {v === "trash" && <Trash2 className="size-4" />}
            {label}
          </button>
        ))}
      </div>
      <div className="mb-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <input
          className="input"
          placeholder={tr("assets.searchNameTypeOrTag")}
          aria-label={tr("bible.search")}
          value={f.q}
          onChange={set("q")}
        />
        <select className="input" value={f.type} onChange={set("type")} aria-label={tr("assets.assetType")}>
          <option value="">{tr("assets.allTypes")}</option>
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {t.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <select
          className="input"
          value={f.entity}
          onChange={set("entity")}
          aria-label={tr("assets.characterPlaceOrProp")}
        >
          <option value="">{tr("assets.anyoneAnywhere")}</option>
          {(
            [
              ["character", tr("route.cast"), entities.data?.characters],
              ["location", tr("assets.places"), entities.data?.locations],
              ["prop", tr("assets.props"), entities.data?.props],
            ] as const
          ).map(([k, label, list]) =>
            list?.length ? (
              <optgroup key={k} label={label}>
                {list.map((e) => (
                  <option key={e.id} value={`${k}:${e.id}`}>
                    {e.name}
                  </option>
                ))}
              </optgroup>
            ) : null,
          )}
        </select>
        <select className="input" value={f.source} onChange={set("source")} aria-label={tr("assets.source")}>
          <option value="">{tr("assets.anySource")}</option>
          <option value="generated">{tr("assets.generated")}</option>
          <option value="uploaded">{tr("assets.uploaded")}</option>
          <option value="derived">{tr("assets.editedOrDerived")}</option>
        </select>
        <select className="input" value={f.model} onChange={set("model")} aria-label={tr("pages.inspectorModel")}>
          <option value="">{tr("assets.anyModel")}</option>
          {facets?.models.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <div className="flex min-w-0 gap-1 sm:col-span-2 lg:col-span-2">
          <input
            className="input min-w-0 flex-1"
            type="date"
            aria-label={tr("cast.from")}
            value={f.from}
            onChange={set("from")}
          />
          <input
            className="input min-w-0 flex-1"
            type="date"
            aria-label={tr("common.toBound")}
            value={f.to}
            onChange={set("to")}
          />
        </div>
        {Boolean(facets?.tags.length) && (
          <select className="input" value={f.tag} onChange={set("tag")} aria-label={tr("assets.tag")}>
            <option value="">{tr("assets.anyTag")}</option>
            {facets!.tags.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>
        )}
        {Boolean(facets?.collections.length) && (
          <select
            className="input"
            value={f.collection}
            onChange={set("collection")}
            aria-label={tr("assets.collection")}
          >
            <option value="">{tr("assets.anyCollection")}</option>
            {facets!.collections.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        )}
      </div>
      {picked.size > 0 && (
        <section
          aria-label={tr("assets.bulkActions")}
          className="card sticky top-2 z-10 mb-3 flex flex-wrap items-center gap-2 p-2 text-sm"
        >
          <span className="font-medium">
            {picked.size} {omI18n.t("assets.selected")}
          </span>
          <input
            className="input w-40 py-1"
            placeholder={tr("assets.tagOrCollection")}
            aria-label={tr("assets.tagOrCollection")}
            value={bulkValue}
            onChange={(e) => setBulkValue(e.target.value)}
          />
          {(
            [
              ["tag", tr("assets.tag")],
              ["untag", tr("assets.untag")],
              ["collect", tr("assets.addToCollection")],
              ["uncollect", tr("assets.removeFromCollection")],
            ] as const
          ).map(([a, label]) => (
            <button
              key={a}
              type="button"
              className="btn-secondary py-1"
              disabled={!bulkValue.trim() || bulk.isPending}
              onClick={() => bulk.mutate(a)}
            >
              {label}
            </button>
          ))}
          <button type="button" className="btn-secondary py-1" onClick={() => bulk.mutate("favourite")}>
            <Star className="size-4" /> {tr("assets.favourite")}{" "}
          </button>
          {view === "trash" ? (
            <button type="button" className="btn-secondary py-1" onClick={() => bulk.mutate("restore")}>
              <RotateCcw className="size-4" /> {tr("dashboard.restore")}{" "}
            </button>
          ) : (
            <button type="button" className="btn-secondary py-1" onClick={() => bulk.mutate("trash")}>
              <Trash2 className="size-4" /> {tr("dashboard.moveToTrash")}{" "}
            </button>
          )}
          <button type="button" className="btn-ghost py-1" onClick={() => setPicked(new Set())}>
            {tr("auth.clear")}{" "}
          </button>
        </section>
      )}
      {view === "unused" && (
        <p className="muted mb-2 text-xs">{tr("assets.imagesNothingUsesNotAPanelsArtworkAReferenceOnTh")} </p>
      )}
      {view === "duplicates" && <p className="muted mb-2 text-xs">{tr("assets.filesStoredMoreThanOnceSideBySide")}</p>}
      {q.error && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isLoading ? (
        <Spinner />
      ) : !q.data?.assets.length ? (
        <EmptyState
          icon={<Images className="size-8" />}
          title={view === "trash" ? tr("cast.trashIsEmpty") : tr("assets.noAssetsMatch")}
        />
      ) : (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label={tr("route.assets")}>
          {q.data.assets.map((a) => (
            <div
              key={a.id}
              className={clsx(
                "card relative overflow-hidden text-left hover:border-accent-500",
                picked.has(a.id) && "border-accent-500 ring-2 ring-accent-500/40",
              )}
            >
              <input
                type="checkbox"
                className="absolute top-2 left-2 z-[1] size-4"
                aria-label={`Select ${a.type.replace(/_/g, " ")} ${a.id.slice(0, 8)}`}
                checked={picked.has(a.id)}
                onChange={() => toggle(a.id)}
              />
              <button
                type="button"
                className="absolute top-1.5 right-1.5 z-[1] rounded-full bg-[var(--panel)]/80 p-1"
                aria-label={a.favourite ? tr("assets.unfavourite") : tr("assets.favourite")}
                aria-pressed={a.favourite}
                onClick={() => favourite.mutate(a)}
              >
                <Star className={clsx("size-4", a.favourite && "fill-amber-400 text-amber-400")} />
              </button>
              <button type="button" className="block w-full text-left" onClick={() => setOpenId(a.id)}>
                <Thumb a={a} className="aspect-square w-full" />
                <div className="p-2 text-xs">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-medium">{a.type.replace(/_/g, " ")}</span>
                    <StatusChip status={a.status} />
                  </div>
                  <div className="muted">
                    {a.width ? `${a.width}×${a.height} · ` : ""}
                    {fmt.bytes(a.byteSize)}
                    {a.durationMs ? ` · ${fmt.ms(a.durationMs)}` : ""}
                  </div>
                  <div className="muted truncate">
                    {fmt.ago(a.createdAt)}
                    {a.model ? ` · ${a.model}` : ""}
                  </div>
                  {(a.tags.length > 0 || a.collections.length > 0) && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {a.tags.map((t) => (
                        <span key={t} className="chip text-[10px]">
                          #{t}
                        </span>
                      ))}
                      {a.collections.map((t) => (
                        <span key={t} className="chip bg-accent-600/15 text-[10px]">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </button>
              {a.mimeType.startsWith("audio/") && (
                // biome-ignore lint/a11y/useMediaCaption: narration transcript lives in the Narration page text
                <audio
                  controls
                  preload="none"
                  src={assetUrl(a.id, undefined, undefined, Boolean(a.deletedAt))}
                  className="w-full px-2 pb-2"
                />
              )}
            </div>
          ))}
        </section>
      )}
      {openId && (
        <AssetDetail
          id={openId}
          projectId={projectId}
          onClose={() => setOpenId(null)}
          onOpen={setOpenId}
          listKey={qk.assets(projectId)}
        />
      )}
    </div>
  );
}

function AssetDetail({
  id,
  projectId,
  onClose,
  onOpen,
  listKey,
}: {
  id: string;
  projectId: string;
  onClose: () => void;
  /** Open another asset (an image like this one). */
  onOpen: (id: string) => void;
  listKey: readonly unknown[];
}) {
  const [like, setLike] = useState(false);
  const similar = useQuery({
    queryKey: ["asset", id, "similar"],
    queryFn: () => get<{ similar: (AssetRow & { score: number })[] }>(`/assets/${id}/similar`),
    enabled: like,
  });
  const q = useQuery({ queryKey: ["asset", id], queryFn: () => get<Detail>(`/assets/${id}`) });
  const [confirm, setConfirm] = useState(false);
  const inv = [listKey, ["asset", id]] as const;
  const trash = useAction(() => post(`/assets/${id}/trash`), {
    invalidate: inv,
    success: omI18n.t("world.movedToTrash"),
  });
  const restore = useAction(() => post(`/assets/${id}/restore`), {
    invalidate: inv,
    success: omI18n.t("world.restored"),
  });
  const remove = useAction(() => del(`/assets/${id}`), {
    invalidate: [listKey],
    success: tr("assets.deletedPermanently"),
    onSuccess: onClose,
  });
  const saveMarks = useAction((m: Partial<Detail["marks"]>) => put(`/assets/${id}/marks`, m), {
    invalidate: [listKey, ["asset", id]],
  });
  const a = q.data?.asset;
  return (
    <Modal open onClose={onClose} title={tr("assets.asset")} wide>
      {q.error && <ErrorBox error={q.error} />}
      {!a || !q.data ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {a.mimeType.startsWith("image/") ? (
              <AssetImage
                assetId={a.id}
                variant={null}
                alt={a.type}
                className="max-h-96 w-full rounded-lg"
                fit="contain"
                trashed={Boolean(a.deletedAt)}
              />
            ) : a.mimeType.startsWith("audio/") ? (
              // biome-ignore lint/a11y/useMediaCaption: narration transcript lives in the Narration page text
              <audio controls src={assetUrl(a.id, undefined, undefined, Boolean(a.deletedAt))} className="w-full" />
            ) : (
              <Thumb a={a} className="h-40 w-full rounded-lg" />
            )}
            <div className="space-y-3">
              <KeyValue
                items={[
                  [tr("assets.detailType"), a.type],
                  [
                    tr("assets.detailStatus"),
                    <StatusChip
                      key="s"
                      status={a.deletedAt ? "cancelled" : a.status}
                      label={a.deletedAt ? "trashed" : a.status}
                    />,
                  ],
                  ["MIME", a.mimeType],
                  [tr("assets.detailSize"), `${a.width ? `${a.width}×${a.height} · ` : ""}${fmt.bytes(a.byteSize)}`],
                  [
                    "SHA-256",
                    <code key="h" className="text-xs break-all">
                      {a.sha256}
                    </code>,
                  ],
                  [tr("project.createdLabel"), fmt.date(a.createdAt)],
                  [
                    tr("assets.detailGeneration"),
                    a.generationJobId ? (
                      <Link
                        key="g"
                        to="/projects/$projectId/generation/$jobId"
                        params={{ projectId, jobId: a.generationJobId }}
                        className="text-accent-500 hover:underline"
                      >
                        {a.generationJobId.slice(0, 8)}
                      </Link>
                    ) : (
                      "—"
                    ),
                  ],
                ]}
              />
              <div className="flex flex-wrap gap-2">
                <a
                  className="btn-secondary"
                  href={assetUrl(a.id, undefined, undefined, Boolean(a.deletedAt))}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink className="size-4" /> {tr("generation.fullResolution")}{" "}
                </a>
                {a.deletedAt ? (
                  <>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => restore.mutate()}
                      disabled={restore.isPending}
                    >
                      <RotateCcw className="size-4" /> {tr("dashboard.restore")}{" "}
                    </button>
                    <button type="button" className="btn-danger" onClick={() => setConfirm(true)}>
                      <Trash2 className="size-4" /> {tr("assets.deletePermanently")}{" "}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => trash.mutate()}
                    disabled={trash.isPending}
                  >
                    <Trash2 className="size-4" /> {tr("dashboard.moveToTrash")}{" "}
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <section aria-label={tr("assets.whereItCameFrom")} className="space-y-1 text-sm">
              <h3 className="font-medium">{tr("assets.whereItCameFrom")}</h3>
              <p>{SOURCE[q.data.source.kind]}</p>
              {q.data.source.job && (
                <p className="muted text-xs">
                  {q.data.source.job.kind.replace(/_/g, " ")}
                  {q.data.source.job.provider ? ` · ${q.data.source.job.provider}` : ""}
                  {q.data.source.job.model ? ` · ${q.data.source.job.model}` : ""}
                  {q.data.source.job.templateName
                    ? ` · ${q.data.source.job.templateName} v${q.data.source.job.templateVersion}`
                    : ""}
                </p>
              )}
              {q.data.source.uploadedName && (
                <p className="muted text-xs">
                  {tr("assets.fromTheFile")} {q.data.source.uploadedName}
                </p>
              )}
              {q.data.source.tool && (
                <p className="muted text-xs">
                  {tr("assets.madeWith")} {q.data.source.tool}
                </p>
              )}
              <h3 className="pt-2 font-medium">{tr("assets.usedBy")}</h3>
              {q.data.usedBy.length ? (
                <ul className="text-xs">
                  {q.data.usedBy.map((u) => (
                    <li key={`${u.kind}-${u.label}`}>
                      {u.kind === "panel"
                        ? tr("jobKind.panel_generation")
                        : u.kind === "reference"
                          ? omI18n.t("assets.referenceOf")
                          : ""}{" "}
                      {u.label}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted text-xs">{tr("assets.nothingUsesIt")}</p>
              )}
            </section>
            <section aria-label={tr("assets.filing")} className="space-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={q.data.marks.favourite}
                  onChange={(e) => saveMarks.mutate({ favourite: e.target.checked })}
                />
                {tr("assets.favourite")}{" "}
              </label>
              <Field label={tr("experts.tags")}>
                <TagInput
                  value={q.data.marks.tags}
                  onChange={(tags) => saveMarks.mutate({ tags })}
                  placeholder={tr("assets.addATag")}
                />
              </Field>
              <LicenceField
                key={JSON.stringify(q.data.marks.licence)}
                value={q.data.marks.licence}
                onSave={(licence) => saveMarks.mutate({ licence })}
              />
              <Field label={tr("assets.collections")}>
                <TagInput
                  value={q.data.marks.collections}
                  onChange={(collections) => saveMarks.mutate({ collections })}
                  placeholder={tr("assets.addToACollection")}
                />
              </Field>
            </section>
          </div>
          {a.mimeType.startsWith("image/") && (
            <section aria-label={tr("assets.imagesLikeThis")} className="space-y-2">
              {!like ? (
                <button type="button" className="btn-secondary" onClick={() => setLike(true)}>
                  <Search className="size-4" /> {tr("assets.findImagesLikeThis")}{" "}
                </button>
              ) : similar.isLoading ? (
                <Spinner />
              ) : (
                <>
                  <h3 className="text-sm font-medium">{tr("assets.imagesLikeThis")}</h3>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {similar.data?.similar.map((s) => (
                      <button key={s.id} type="button" className="text-left" onClick={() => onOpen(s.id)}>
                        <AssetImage assetId={s.id} alt={s.type} className="aspect-square w-full rounded" />
                        <span className="muted text-[10px]">
                          {Math.round(s.score * 100)}
                          {omI18n.t("assets.alike")}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}
          {q.data.variants.length > 0 && (
            <div>
              <h3 className="mb-1 text-sm font-medium">{tr("assets.derivatives")}</h3>
              <table className="w-full text-xs">
                <tbody>
                  {q.data.variants.map((v) => (
                    <tr key={v.id} className="border-b border-[var(--border)] last:border-0">
                      <td className="p-1.5 font-medium">{v.variant}</td>
                      <td className="p-1.5">
                        {v.width}×{v.height}
                      </td>
                      <td className="p-1.5">{fmt.bytes(v.byteSize)}</td>
                      <td className="muted p-1.5 font-mono">{JSON.stringify(v.params)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(q.data.lineage.length > 0 || q.data.children.length > 0) && (
            <div className="text-sm">
              <h3 className="mb-1 font-medium">{tr("assets.lineage")}</h3>
              <div className="flex flex-wrap items-center gap-1 text-xs">
                {[...q.data.lineage].reverse().map((l) => (
                  <span key={l.id} className="chip bg-[var(--panel-2)]">
                    {l.id.slice(0, 8)} →
                  </span>
                ))}
                <span className="chip bg-accent-600/20">{omI18n.t("assets.this")}</span>
                {q.data.children.map((c) => (
                  <span key={c.id} className="chip bg-[var(--panel-2)]">
                    → {c.id.slice(0, 8)}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div>
            <h3 className="mb-1 text-sm font-medium">{tr("assets.metadata")}</h3>
            <JsonBlock value={a.metadata} maxHeight="14rem" />
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title={tr("dashboard.deletePermanently")}
        danger
        confirmLabel={tr("series.delete")}
        busy={remove.isPending}
        onClose={() => setConfirm(false)}
        onConfirm={() => remove.mutate()}
      >
        {tr("assets.theFileAndAllDerivativesAreRemovedFromStorageThi")}{" "}
      </ConfirmDialog>
    </Modal>
  );
}

/** Where a file comes from and on what terms (an upload's licence), shown in provenance records. */
function LicenceField({
  value,
  onSave,
}: {
  value: { text: string; url?: string } | null;
  onSave: (v: { text: string; url?: string } | null) => void;
}) {
  const [text, setText] = useState(value?.text ?? "");
  const [url, setUrl] = useState(value?.url ?? "");
  const changed = text !== (value?.text ?? "") || url !== (value?.url ?? "");
  return (
    <Field label={tr("assets.licenceAndSource")} hint={tr("assets.recordedInProvenanceRecordsEGCCBY40PhotoBy")}>
      <div className="flex flex-wrap gap-1">
        <input
          className="input min-w-0 flex-1"
          aria-label={tr("assets.licence")}
          maxLength={500}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <input
          className="input min-w-0 flex-1"
          aria-label={tr("assets.licenceLink")}
          placeholder="https://…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button
          type="button"
          className="btn-secondary"
          disabled={!changed}
          onClick={() => onSave(text.trim() ? { text: text.trim(), ...(url.trim() ? { url: url.trim() } : {}) } : null)}
        >
          {tr("common.save")}{" "}
        </button>
      </div>
    </Field>
  );
}
