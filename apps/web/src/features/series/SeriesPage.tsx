import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { BookCopy, Link2Off, Plus, RefreshCw, Scissors, Search } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { del, get, patch, post } from "../../api/client.ts";
import { useAction } from "../../api/hooks.ts";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBox,
  Field,
  fmt,
  PageHeader,
  Spinner,
  StatusChip,
  toast,
} from "../../components/ui.tsx";
import { t } from "../../i18n/index.tsx";

type SeriesItem = { id: string; title: string; description: string; episodes: number; libraryProjectId: string };
type Episode = {
  id: string;
  title: string;
  episodeNumber: number;
  status: string;
  chapters: number;
  panels: number;
  panelsDrawn: number;
  spendUsd: number;
  exports: number;
  openComments: number;
  behind: number;
};
type Dashboard = {
  series: SeriesItem & {
    channelProfileId: string | null;
    visibility: "off" | "unlisted" | "public";
    publicSlug: string | null;
  };
  library: { projectId: string; characters: number; locations: number; props: number; facts: number };
  episodes: Episode[];
  totals: {
    episodes: number;
    panels: number;
    panelsDrawn: number;
    spendUsd: number;
    exports: number;
    openComments: number;
    behind: number;
  };
};
type Profile = { id: string; name: string };

const useProfiles = () =>
  useQuery({ queryKey: ["channel-profiles"], queryFn: () => get<{ profiles: Profile[] }>("/channel-profiles") });

/** Every series of the user's, and a form to start one. */
export function SeriesListPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["series"], queryFn: () => get<{ series: SeriesItem[] }>("/series") });
  const profiles = useProfiles();
  const [title, setTitle] = useState("");
  const [profileId, setProfileId] = useState("");
  const [busy, setBusy] = useState(false);
  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await post("/series", { title: title.trim(), channelProfileId: profileId || null });
      setTitle("");
      await qc.invalidateQueries({ queryKey: ["series"] });
      toast.success(t("series.seriesCreated"));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6">
      <PageHeader title={t("route.series")} subtitle={t("series.listSubtitle")} />
      <form className="card mb-6 flex flex-wrap items-end gap-3 p-4" onSubmit={(e) => void create(e)}>
        <Field label={t("series.newSeries")}>
          <input
            className="input w-72 max-w-full"
            placeholder={t("series.title")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <Field label={t("series.channelProfile")}>
          <select className="input" value={profileId} onChange={(e) => setProfileId(e.target.value)}>
            <option value="">{t("series.none")}</option>
            {profiles.data?.profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <button type="submit" className="btn-primary" disabled={busy || !title.trim()}>
          {busy ? <Spinner /> : <Plus className="size-4" />} {t("series.create")}{" "}
        </button>
      </form>
      <ErrorBox error={q.error} />
      {q.isLoading && <Spinner />}
      {q.data && !q.data.series.length && (
        <EmptyState title={t("series.noSeriesYet")}>
          {t("series.createOneThenAddEpisodesOrAdoptProjectsYouAlread")}
        </EmptyState>
      )}
      <ul className="grid gap-3 sm:grid-cols-2">
        {q.data?.series.map((s) => (
          <li key={s.id}>
            <Link
              to="/series/$seriesId"
              params={{ seriesId: s.id }}
              className="card block p-4 hover:bg-[var(--panel-2)]"
            >
              <div className="font-medium">{s.title}</div>
              <div className="muted text-sm">
                {s.episodes} {t("series.episode2")}
                {s.episodes === 1 ? "" : "s"}
                {s.description && ` · ${s.description}`}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One series: its episodes at a glance, the shared library, and the tools to grow and sync it. */
export function SeriesDetailPage() {
  const { seriesId } = useParams({ strict: false }) as { seriesId: string };
  const qc = useQueryClient();
  const key = ["series", seriesId] as const;
  const q = useQuery({ queryKey: key, queryFn: () => get<Dashboard>(`/series/${seriesId}`) });
  const [busy, setBusy] = useState(false);
  const [detach, setDetach] = useState<Episode | null>(null);
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: key });
      if (done) toast.success(done);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };
  if (q.isLoading) return <Spinner className="m-6" />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const { series: s, library: lib, episodes, totals } = q.data;
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title={s.title}
        subtitle={s.description || t("series.seriesSubtitle")}
        actions={
          <>
            <button
              type="button"
              className="btn-secondary"
              disabled={busy || !episodes.length}
              onClick={() => void run(() => post(`/series/${s.id}/sync`, {}), t("series.episodesSynced"))}
            >
              <RefreshCw className="size-4" /> {t("series.syncAll")}{" "}
            </button>
            <SeriesSettings dashboard={q.data} onSaved={() => void qc.invalidateQueries({ queryKey: key })} />
          </>
        }
      />

      <section aria-label={t("series.totals")} className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          [t("series.episodes"), totals.episodes],
          [t("series.panelsDrawn"), `${totals.panelsDrawn} / ${totals.panels}`],
          [t("series.spent"), `$${totals.spendUsd.toFixed(2)}`],
          [t("series.exports"), totals.exports],
          [t("series.openComments"), totals.openComments],
        ].map(([label, value]) => (
          <div key={label} className="card p-3">
            <div className="muted text-xs">{label}</div>
            <div className="text-lg font-semibold tabular-nums">{value}</div>
          </div>
        ))}
      </section>

      <ReaderPage
        key={`${q.data.series.visibility}-${q.data.series.publicSlug}`}
        dashboard={q.data}
        onSaved={() => void qc.invalidateQueries({ queryKey: key })}
      />

      <section aria-label={t("series.library")} className="card space-y-2 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <BookCopy className="size-4" />
          <h2 className="font-medium">{t("series.library")}</h2>
          <span className="muted text-sm">
            {lib.characters} {t("series.characters")} {lib.locations} {t("series.places")} {lib.props}{" "}
            {t("series.props")} {lib.facts} {t("series.bibleFacts")}
          </span>
        </div>
        <p className="muted text-sm">{t("series.editTheSharedCastAndWorldHereEpisodesFollowItWhe")} </p>
        <div className="flex flex-wrap gap-2 text-sm">
          {(
            [
              [t("route.cast"), "/projects/$projectId/cast"],
              [t("series.worldAndStyle"), "/projects/$projectId/world"],
              [t("series.bible"), "/projects/$projectId/bible"],
            ] as const
          ).map(([label, to]) => (
            <Link key={label} className="btn-secondary" to={to} params={{ projectId: lib.projectId }}>
              {label}
            </Link>
          ))}
        </div>
      </section>

      <section aria-label={t("series.episodes")} className="space-y-2">
        <h2 className="font-medium">{t("series.episodes")}</h2>
        {!episodes.length && (
          <p className="muted text-sm">{t("series.noEpisodesYetAddOneAdoptAProjectOrSplitAStory")}</p>
        )}
        {episodes.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
            <table className="w-full text-sm">
              <thead className="muted text-left text-xs">
                <tr className="[&>th]:px-3 [&>th]:py-2">
                  <th>#</th>
                  <th>{t("series.episode")}</th>
                  <th>{t("series.status")}</th>
                  <th className="text-right">{t("series.drawn")}</th>
                  <th className="text-right">{t("series.spent")}</th>
                  <th className="text-right">{t("route.exports")}</th>
                  <th className="text-right">{t("route.comments")}</th>
                  <th>{t("series.library")}</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {episodes.map((e) => (
                  <tr key={e.id} className="[&>td]:px-3 [&>td]:py-2">
                    <td className="tabular-nums">{e.episodeNumber}</td>
                    <td>
                      <Link className="link" to="/projects/$projectId" params={{ projectId: e.id }}>
                        {e.title}
                      </Link>
                      <div className="muted text-xs">
                        {e.chapters} {t("narration.chapters")}
                      </div>
                    </td>
                    <td>
                      <StatusChip status={e.status} />
                    </td>
                    <td className="text-right tabular-nums">
                      {e.panelsDrawn} / {e.panels}
                    </td>
                    <td className="text-right tabular-nums">${e.spendUsd.toFixed(2)}</td>
                    <td className="text-right tabular-nums">{e.exports}</td>
                    <td className="text-right tabular-nums">{e.openComments}</td>
                    <td>
                      {e.behind ? (
                        <button
                          type="button"
                          className="chip bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          title={t("series.libraryEntriesStyleOrFactsThisEpisodeHasNotTaken")}
                          disabled={busy}
                          onClick={() =>
                            void run(() => post(`/series/${s.id}/sync`, { projectId: e.id }), t("series.episodeSynced"))
                          }
                        >
                          {t("series.behindSync", { count: e.behind })}
                        </button>
                      ) : (
                        <span className="chip bg-emerald-500/15 text-emerald-600">{t("series.inStep")}</span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn-ghost p-1"
                        aria-label={t("series.detachAria", { title: e.title })}
                        title={t("series.takeItOutOfTheSeries")}
                        onClick={() => setDetach(e)}
                      >
                        <Link2Off className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <AddEpisode seriesId={s.id} onDone={() => void qc.invalidateQueries({ queryKey: key })} />
        <AdoptProject seriesId={s.id} onDone={() => void qc.invalidateQueries({ queryKey: key })} />
        <SplitStory seriesId={s.id} onDone={() => void qc.invalidateQueries({ queryKey: key })} />
        <Appearances seriesId={s.id} libraryId={lib.projectId} />
      </div>

      <ConfirmDialog
        open={Boolean(detach)}
        title={t("series.detachTitle", { title: detach?.title ?? "" })}
        confirmLabel={t("series.detach")}
        onClose={() => setDetach(null)}
        onConfirm={() =>
          void run(
            () => post(`/series/${s.id}/episodes/${detach!.id}/detach`, {}).then(() => setDetach(null)),
            t("series.episodeDetached"),
          )
        }
      >
        {t("series.itLeavesTheSeriesAndKeepsItsCastAndWorldAsItsOwn")}{" "}
      </ConfirmDialog>
    </div>
  );
}

function SeriesSettings({ dashboard, onSaved }: { dashboard: Dashboard; onSaved: () => void }) {
  const profiles = useProfiles();
  const s = dashboard.series;
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <>
      <select
        className="input w-48"
        aria-label={t("series.channelProfile")}
        value={s.channelProfileId ?? ""}
        onChange={(e) =>
          void patch(`/series/${s.id}`, { channelProfileId: e.target.value || null })
            .then(onSaved)
            .catch(toast.error)
        }
      >
        <option value="">{t("series.noChannelProfile")}</option>
        {profiles.data?.profiles.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      {!dashboard.episodes.length && (
        <button type="button" className="btn-ghost text-red-600" onClick={() => setConfirmDelete(true)}>
          {t("series.delete")}{" "}
        </button>
      )}
      <ConfirmDialog
        open={confirmDelete}
        title={t("series.deleteTitle", { title: s.title })}
        confirmLabel={t("series.deleteSeries")}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={() =>
          void del(`/series/${s.id}`)
            .then(() => {
              window.location.assign(`${import.meta.env.BASE_URL}series`);
            })
            .catch(toast.error)
        }
      >
        {t("series.theLibraryProjectGoesToTheTrash")}{" "}
      </ConfirmDialog>
    </>
  );
}

function AddEpisode({ seriesId, onDone }: { seriesId: string; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [story, setStory] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await post(`/series/${seriesId}/episodes`, {
        title: title.trim(),
        ...(story.trim() ? { story: { content: story, inputKind: "story" } } : {}),
      });
      setTitle("");
      setStory("");
      onDone();
      toast.success(t("series.episodeAddedLinkedToTheLibrary"));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form aria-label={t("series.addEpisode")} className="card space-y-2 p-4" onSubmit={(e) => void add(e)}>
      <h3 className="font-medium">{t("series.addAnEpisode")}</h3>
      <Field label={t("series.title")}>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label={t("series.storyOptional")}>
        <textarea className="input min-h-20 text-sm" value={story} onChange={(e) => setStory(e.target.value)} />
      </Field>
      <button type="submit" className="btn-primary" disabled={busy || !title.trim()}>
        {busy ? <Spinner /> : <Plus className="size-4" />} {t("series.addEpisode")}{" "}
      </button>
    </form>
  );
}

function AdoptProject({ seriesId, onDone }: { seriesId: string; onDone: () => void }) {
  const projects = useQuery({
    queryKey: ["projects", "adoptable"],
    queryFn: () =>
      get<{ projects: { id: string; title: string; seriesId: string | null; role: string }[] }>("/projects"),
  });
  const [projectId, setProjectId] = useState("");
  const [applyProfile, setApplyProfile] = useState(false);
  const [busy, setBusy] = useState(false);
  const free = projects.data?.projects.filter((p) => !p.seriesId && p.role === "owner") ?? [];
  const adopt = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await post<{ synced: { linked: number; created: number } }>(`/series/${seriesId}/adopt`, {
        projectId,
        applyProfile,
      });
      setProjectId("");
      // It is in the series now: offering it again would only fail.
      void projects.refetch();
      onDone();
      toast.success(`Adopted: ${r.synced.linked} linked by name, ${r.synced.created} added from the library`);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form aria-label={t("series.adoptProject")} className="card space-y-2 p-4" onSubmit={(e) => void adopt(e)}>
      <h3 className="font-medium">{t("series.adoptAProject")}</h3>
      <p className="muted text-xs">{t("series.itBecomesTheNextEpisodeItsCharactersPlacesAndPro")} </p>
      <select
        className="input"
        aria-label={t("series.projectToAdopt")}
        value={projectId}
        onChange={(e) => setProjectId(e.target.value)}
      >
        <option value="">{t("series.chooseOneOfYourProjects")}</option>
        {free.map((p) => (
          <option key={p.id} value={p.id}>
            {p.title}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={applyProfile} onChange={(e) => setApplyProfile(e.target.checked)} />
        {t("series.alsoApplyTheSeriesChannelProfile")}{" "}
      </label>
      <button type="submit" className="btn-secondary" disabled={busy || !projectId}>
        {t("series.adopt")}{" "}
      </button>
    </form>
  );
}

function SplitStory({ seriesId, onDone }: { seriesId: string; onDone: () => void }) {
  const [story, setStory] = useState("");
  const [per, setPer] = useState(3);
  const [preview, setPreview] = useState<{ title: string; chapters: number; characters: number }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async (confirm: boolean) => {
    setBusy(true);
    try {
      const r = await post<{ episodes: { title: string; chapters: number; characters: number }[] }>(
        `/series/${seriesId}/split`,
        { story, perEpisode: per, confirm },
      );
      if (confirm) {
        setStory("");
        setPreview(null);
        onDone();
        toast.success(`${r.episodes.length} episodes created`);
      } else setPreview(r.episodes);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label={t("series.splitAStory")} className="card space-y-2 p-4">
      <h3 className="font-medium">{t("series.splitALongStoryIntoEpisodes")}</h3>
      <textarea
        className="input min-h-24 text-sm"
        aria-label={t("series.longStory")}
        placeholder={t("series.pasteTheWholeStoryItIsCutAtItsChapterHeadings")}
        value={story}
        onChange={(e) => {
          setStory(e.target.value);
          setPreview(null);
        }}
      />
      <div className="flex flex-wrap items-end gap-2">
        <Field label={t("series.chaptersPerEpisode")}>
          <input
            className="input w-24"
            type="number"
            min={1}
            max={50}
            value={per}
            onChange={(e) => {
              setPer(Math.max(1, Number(e.target.value) || 1));
              setPreview(null);
            }}
          />
        </Field>
        <button type="button" className="btn-secondary" disabled={busy || !story.trim()} onClick={() => void go(false)}>
          <Scissors className="size-4" /> {t("series.preview")}{" "}
        </button>
        {preview && (
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void go(true)}>
            {t("series.create")} {preview.length} {t("series.episodes2")}
          </button>
        )}
      </div>
      {preview && (
        <ol className="list-decimal space-y-0.5 pl-5 text-sm">
          {preview.map((p) => (
            <li key={p.title}>
              {p.title}{" "}
              <span className="muted text-xs">
                · {p.chapters ? `${p.chapters} chapters · ` : ""}
                {fmt.num(p.characters)} {t("series.characters2")}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Appearances({ seriesId, libraryId }: { seriesId: string; libraryId: string }) {
  const cast = useQuery({
    queryKey: ["project", libraryId, "characters"],
    queryFn: () => get<{ characters: { id: string; name: string }[] }>(`/projects/${libraryId}/characters`),
  });
  const [id, setId] = useState("");
  const q = useQuery({
    queryKey: ["series", seriesId, "appearances", id],
    enabled: Boolean(id),
    queryFn: () =>
      get<{
        episodes: {
          projectId: string;
          title: string;
          episodeNumber: number;
          panels: number;
          chapters: { id: string; order: number; title: string; panels: number }[];
        }[];
      }>(`/series/${seriesId}/appearances?kind=character&id=${id}`),
  });
  return (
    <section aria-label={t("series.appearances")} className="card space-y-2 p-4">
      <h3 className="flex items-center gap-2 font-medium">
        <Search className="size-4" /> {t("series.whereACharacterAppears")}{" "}
      </h3>
      <select
        className="input"
        aria-label={t("series.libraryCharacter")}
        value={id}
        onChange={(e) => setId(e.target.value)}
      >
        <option value="">{t("series.chooseALibraryCharacter")}</option>
        {cast.data?.characters.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {q.isFetching && <Spinner />}
      <ErrorBox error={q.error} />
      {q.data && !q.data.episodes.length && <p className="muted text-sm">{t("series.notInAnyEpisodeYet")}</p>}
      <ul className="space-y-1.5 text-sm">
        {q.data?.episodes.map((e) => (
          <li key={e.projectId}>
            <span className="font-medium">
              {e.episodeNumber}. {e.title}
            </span>{" "}
            <span className="muted">
              · {e.panels} {t("pages.nounPanels")}
            </span>
            <ul className="muted ml-4 text-xs">
              {e.chapters.map((ch) => (
                <li key={ch.id}>
                  <Link
                    className="link"
                    to="/projects/$projectId/storyboard"
                    params={{ projectId: e.projectId }}
                    search={{ chapterId: ch.id }}
                  >
                    {t("comments.chapterNumber", { order: ch.order })} {ch.title}
                  </Link>{" "}
                  · {ch.panels} {t("pages.nounPanels")}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The series' reader page: off, unlisted (anyone with the link) or public, at /s/<address>, with an RSS feed. Each
 * chapter appears there from its publish date; a future date shows it as coming.
 */
function ReaderPage({ dashboard, onSaved }: { dashboard: Dashboard; onSaved: () => void }) {
  const s = dashboard.series;
  const [visibility, setVisibility] = useState(s.visibility);
  const [slug, setSlug] = useState(s.publicSlug ?? "");
  const save = useAction(
    () =>
      patch(`/series/${s.id}`, {
        visibility,
        ...(slug.trim() && slug.trim() !== s.publicSlug ? { publicSlug: slug.trim() } : {}),
      }),
    { success: t("series.readerPageSaved"), onSuccess: onSaved },
  );
  const share = s.publicSlug ? `${window.location.origin}/s/${s.publicSlug}` : null;
  return (
    <section className="card space-y-3 p-4" aria-label={t("series.readerPage")}>
      <div>
        <h2 className="font-medium">{t("series.readerPage")}</h2>
        <p className="muted text-xs">{t("series.aPageWhereReadersFollowTheSeriesItsCoverDescript")} </p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Field label={t("series.visibility")}>
          <select
            className="input"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as typeof visibility)}
          >
            <option value="off">{t("series.off")}</option>
            <option value="unlisted">{t("series.unlistedAnyoneWithTheLinkNotInSearchEngines")}</option>
            <option value="public">{t("series.public")}</option>
          </select>
        </Field>
        <Field label={t("series.addressS")} hint={t("series.leftEmptyAnUnguessableOneIsMade")}>
          <input
            className="input w-56"
            value={slug}
            maxLength={60}
            placeholder="my-series"
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
          />
        </Field>
        <button type="button" className="btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
          {t("common.save")}{" "}
        </button>
      </div>
      {s.visibility !== "off" && share && (
        <p className="text-sm">
          <a className="underline" href={share} target="_blank" rel="noreferrer">
            {share}
          </a>
          <span className="muted"> · </span>
          <a
            className="underline"
            href={`/api/public/series/${s.publicSlug}/feed.xml`}
            target="_blank"
            rel="noreferrer"
          >
            {t("series.rSS")}{" "}
          </a>
        </p>
      )}
      <div className="space-y-1">
        <div className="label">{t("series.publishing")}</div>
        {dashboard.episodes.map((e) => (
          <details key={e.id}>
            <summary className="cursor-pointer text-sm">
              {t("series.episode")} {e.episodeNumber}: {e.title}
            </summary>
            <EpisodeSchedule projectId={e.id} />
          </details>
        ))}
      </div>
    </section>
  );
}

/** When each chapter of an episode appears on the reader page. */
function EpisodeSchedule({ projectId }: { projectId: string }) {
  const q = useQuery({
    queryKey: ["project", projectId, "chapters"],
    queryFn: () =>
      get<{ chapters: { id: string; order: number; title: string; publishAt: string | null }[] }>(
        `/projects/${projectId}/chapters`,
      ),
  });
  // One at a time, in the order made: leaving an edited date by clicking Unpublish sends the date, then null, and
  // the click must land last.
  const queue = useRef(Promise.resolve());
  const set = (id: string, publishAt: string | null) =>
    (queue.current = queue.current.then(() =>
      patch(`/chapters/${id}`, { publishAt })
        .then(() => q.refetch())
        .then(() => {})
        .catch(toast.error),
    ));
  // datetime-local speaks the reader's local time, without a zone.
  const local = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  };
  return (
    <ul className="mt-1 space-y-1 pl-4 text-sm">
      {q.data?.chapters.map((ch) => (
        <li key={ch.id} className="flex flex-wrap items-center gap-2">
          <span className="mr-auto">
            {ch.order}. {ch.title}
          </span>
          {/* Saved when the field is left, not per change: typing a year digit by digit passes through valid dates in
              the past (0002, 0020…), and each one published the chapter until the last digit landed. */}
          <input
            key={ch.publishAt ?? ""}
            type="datetime-local"
            className="input w-auto py-0.5 text-xs"
            aria-label={t("series.publishAtAria", { title: ch.title })}
            defaultValue={local(ch.publishAt)}
            onBlur={(e) => {
              if (e.target.value !== local(ch.publishAt))
                void set(ch.id, e.target.value ? new Date(e.target.value).toISOString() : null);
            }}
          />
          {!ch.publishAt && (
            <button
              type="button"
              className="btn-ghost text-xs"
              onClick={() => void set(ch.id, new Date().toISOString())}
            >
              {t("series.publishNow")}{" "}
            </button>
          )}
          {ch.publishAt && (
            <button type="button" className="btn-ghost text-xs" onClick={() => void set(ch.id, null)}>
              {t("series.unpublish")}{" "}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
