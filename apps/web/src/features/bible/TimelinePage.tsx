import type { TimelineExtraction } from "@openmanga/schemas";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Baby, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { del, get, patch, post } from "../../api/client.ts";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBox,
  Field,
  Modal,
  PageHeader,
  Spinner,
  StatusChip,
  toast,
} from "../../components/ui.tsx";
import { serverText, t } from "../../i18n/index.tsx";
import { AiChip, useAiBody } from "../ai/AiPicker.tsx";
import { useProjectId } from "../project/ProjectLayout.tsx";

type Event = {
  id: string;
  order: number;
  kind: "event" | "birth";
  title: string;
  description: string;
  when: string;
  day: number | null;
  chapterId: string | null;
  sceneNumber: number | null;
  characterIds: string[];
  since: number | null;
  elapsed: string | null;
  outOfOrder: boolean;
  ages: Record<string, number>;
};
type Data = {
  events: Event[];
  chapters: { id: string; order: number; title: string }[];
  characters: { id: string; name: string }[];
  states: { id: string; characterId: string; kind: string; text: string; eventId: string | null }[];
  extraction: {
    id: string;
    status: string;
    result: { data?: TimelineExtraction; applied?: unknown } | null;
    failureReason: string | null;
  } | null;
};

const key = (projectId: string) => ["project", projectId, "timeline"] as const;
const fmtDay = (d: number) => (Number.isInteger(d) ? String(d) : d.toFixed(2).replace(/0+$/, ""));

/**
 * The story timeline: what happens in story-time order (a flashback where it happened), with elapsed time, ages and
 * the chapter that tells each event. The bible's character states show at the event they start from.
 */
export function TimelinePage() {
  const projectId = useProjectId();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: key(projectId), queryFn: () => get<Data>(`/projects/${projectId}/timeline`) });
  const [edit, setEdit] = useState<Event | "new" | null>(null);
  const [removing, setRemoving] = useState<Event | null>(null);
  const [extracting, setExtracting] = useState(false);
  const d = q.data;
  const refresh = () => qc.invalidateQueries({ queryKey: key(projectId) });
  const move = async (i: number, by: -1 | 1) => {
    if (!d) return;
    const ids = d.events.map((e) => e.id);
    [ids[i], ids[i + by]] = [ids[i + by]!, ids[i]!];
    try {
      await post(`/projects/${projectId}/timeline/order`, { ids });
      await refresh();
    } catch (e) {
      toast.error(e);
    }
  };
  const name = (id: string) => d?.characters.find((c) => c.id === id)?.name ?? "?";
  const chapter = (id: string | null) => d?.chapters.find((c) => c.id === id);
  const statesAt = (eventId: string | null) => d?.states.filter((s) => s.eventId === eventId) ?? [];
  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6">
      <PageHeader
        title={t("route.storyTimeline")}
        subtitle={t("bible.whatHappensInStoryTimeOrderNotTheOrderChaptersTe")}
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => setExtracting(true)}>
              <Sparkles className="size-4" /> {t("bible.extractFromStory")}{" "}
            </button>
            <button type="button" className="btn-primary" onClick={() => setEdit("new")}>
              <Plus className="size-4" /> {t("bible.addEvent")}{" "}
            </button>
          </>
        }
      />
      {q.isLoading && <Spinner />}
      <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      {d && (
        <>
          <Review key={d.extraction?.id} data={d} onDone={refresh} />
          {!d.events.length && (
            <EmptyState title={t("bible.noEventsYet")}>
              {t("bible.addTheStorysEventsInTheOrderTheyHappenOrExtractT")}{" "}
            </EmptyState>
          )}
          {statesAt(null).length > 0 && d.events.length > 0 && (
            <StatesHere label={t("bible.fromTheStart")} states={statesAt(null)} name={name} />
          )}
          <ol className="space-y-1" aria-label={t("project.timeline")}>
            {d.events.map((e, i) => {
              const ch = chapter(e.chapterId);
              return (
                <li key={e.id}>
                  {e.outOfOrder ? (
                    <div className="py-1 pl-4 text-xs text-amber-700 dark:text-amber-300">
                      {t("bible.day")} {e.day !== null ? fmtDay(e.day) : "?"}{" "}
                      {t("bible.isEarlierThanAnEventAboveItMoveItOrFixItsDay")}
                    </div>
                  ) : (
                    e.elapsed &&
                    e.since !== null &&
                    e.since > 0 && (
                      <div className="muted py-1 pl-4 text-xs">{t("bible.elapsedLater", { elapsed: e.elapsed })}</div>
                    )
                  )}
                  <article className="card flex gap-3 p-3" aria-label={e.title}>
                    <div className="flex flex-col">
                      <button
                        type="button"
                        className="btn-ghost p-1"
                        aria-label={t("bible.moveEarlier", { title: e.title })}
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost p-1"
                        aria-label={t("bible.moveLater", { title: e.title })}
                        disabled={i === d.events.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1 text-sm">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        {e.kind === "birth" && <Baby className="size-3.5 self-center" aria-label={t("bible.birth")} />}
                        <span className="font-medium">{e.title}</span>
                        {e.when && <span className="muted text-xs">{e.when}</span>}
                        {e.day !== null && (
                          <span className="muted text-xs">· {t("bible.dayLine", { day: fmtDay(e.day) })}</span>
                        )}
                      </div>
                      {e.description && <p className="muted text-xs">{e.description}</p>}
                      <div className="flex flex-wrap gap-1 text-xs">
                        {ch && (
                          <Link
                            to="/projects/$projectId/chapters/$chapterId"
                            params={{ projectId, chapterId: ch.id }}
                            className="chip hover:underline"
                          >
                            {t("bible.chapterShort", { order: ch.order })}
                            {e.sceneNumber ? `, ${t("bible.sceneShort", { scene: e.sceneNumber })}` : ""}
                          </Link>
                        )}
                        {e.characterIds.map((c) => (
                          <span key={c} className="chip">
                            {name(c)}
                            {e.ages[c] !== undefined && `, ${e.ages[c]}`}
                          </span>
                        ))}
                      </div>
                      {statesAt(e.id).length > 0 && <StatesHere states={statesAt(e.id)} name={name} />}
                    </div>
                    <div className="flex items-start gap-1">
                      <button
                        type="button"
                        className="btn-ghost p-1.5"
                        aria-label={t("bible.editEventAria", { title: e.title })}
                        onClick={() => setEdit(e)}
                      >
                        <Pencil className="size-4" />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost p-1.5 text-red-500"
                        aria-label={t("bible.deleteEventAria", { title: e.title })}
                        onClick={() => setRemoving(e)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>
          {edit && <EventForm data={d} event={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
          {extracting && <ExtractDialog data={d} onClose={() => setExtracting(false)} />}
          <ConfirmDialog
            open={Boolean(removing)}
            title={t("bible.deleteEventTitle", { title: removing?.title ?? "" })}
            confirmLabel={t("series.delete")}
            danger
            onClose={() => setRemoving(null)}
            onConfirm={async () => {
              try {
                await del(`/timeline-events/${removing!.id}`);
                await refresh();
              } catch (e) {
                toast.error(e);
              }
              setRemoving(null);
            }}
          >
            {t("bible.itIsRemovedFromTheTimelineChaptersAndTheBibleAre")}{" "}
          </ConfirmDialog>
        </>
      )}
    </div>
  );
}

function StatesHere({ label, states, name }: { label?: string; states: Data["states"]; name: (id: string) => string }) {
  return (
    <div className="rounded-md bg-[var(--panel-2)] p-2 text-xs">
      {label && <div className="mb-1 font-medium">{label}</div>}
      <ul className="space-y-0.5">
        {states.map((s) => (
          <li key={s.id}>
            <span className="font-medium">{name(s.characterId)}</span> <span className="muted">({s.kind})</span>{" "}
            {s.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EventForm({ data, event, onClose }: { data: Data; event: Event | null; onClose: () => void }) {
  const projectId = useProjectId();
  const qc = useQueryClient();
  const [f, setF] = useState({
    kind: event?.kind ?? ("event" as Event["kind"]),
    title: event?.title ?? "",
    when: event?.when ?? "",
    day: event?.day ?? null,
    description: event?.description ?? "",
    chapterId: event?.chapterId ?? null,
    sceneNumber: event?.sceneNumber ?? null,
    characterIds: event?.characterIds ?? [],
  });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const b = { ...f, sceneNumber: f.chapterId ? f.sceneNumber : null };
      if (event) await patch(`/timeline-events/${event.id}`, b);
      else await post(`/projects/${projectId}/timeline/events`, b);
      await qc.invalidateQueries({ queryKey: key(projectId) });
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={event ? t("bible.editEvent") : t("bible.addEvent")}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t("common.cancel")}{" "}
          </button>
          <button type="button" className="btn-primary" disabled={busy || !f.title.trim()} onClick={save}>
            {busy && <Spinner />} {t("common.save")}{" "}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <Field label={t("bible.whatHappens")}>
          <input
            className="input"
            value={f.title}
            maxLength={200}
            onChange={(e) => setF({ ...f, title: e.target.value })}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t("bible.when")} hint={t("bible.inTheStorysWordsSpring1203TheNightOfTheStorm")}>
            <input
              className="input"
              value={f.when}
              maxLength={120}
              onChange={(e) => setF({ ...f, when: e.target.value })}
            />
          </Field>
          <Field label={t("bible.storyDay")} hint={t("bible.oneScaleForTheWholeStoryLaterIsLargerGivesElapse")}>
            <input
              className="input"
              type="number"
              step="any"
              value={f.day ?? ""}
              onChange={(e) => setF({ ...f, day: e.target.value === "" ? null : Number(e.target.value) })}
            />
          </Field>
          <Field label={t("project.kind")}>
            <select
              className="input"
              value={f.kind}
              onChange={(e) => setF({ ...f, kind: e.target.value as Event["kind"] })}
            >
              <option value="event">{t("bible.event")}</option>
              <option value="birth">{t("bible.birthGivesAnAge")}</option>
            </select>
          </Field>
        </div>
        <Field label={t("bible.details")}>
          <textarea
            className="input min-h-16"
            value={f.description}
            maxLength={1000}
            onChange={(e) => setF({ ...f, description: e.target.value })}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("bible.toldIn")}>
            <select
              className="input"
              value={f.chapterId ?? ""}
              onChange={(e) => setF({ ...f, chapterId: e.target.value || null })}
            >
              <option value="">{t("bible.notToldOnlyMentioned")}</option>
              {data.chapters.map((c) => (
                <option key={c.id} value={c.id}>
                  ch. {c.order}: {c.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("bible.sceneNumber")}>
            <input
              className="input"
              type="number"
              min={1}
              disabled={!f.chapterId}
              value={f.sceneNumber ?? ""}
              onChange={(e) => setF({ ...f, sceneNumber: e.target.value === "" ? null : Number(e.target.value) })}
            />
          </Field>
        </div>
        <fieldset>
          <legend className="label">{t("bible.who")}</legend>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {data.characters.map((c) => (
              <label key={c.id} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={f.characterIds.includes(c.id)}
                  onChange={(e) =>
                    setF({
                      ...f,
                      characterIds: e.target.checked
                        ? [...f.characterIds, c.id]
                        : f.characterIds.filter((x) => x !== c.id),
                    })
                  }
                />
                {c.name}
              </label>
            ))}
            {!data.characters.length && <span className="muted text-xs">{t("bible.noCharactersYet")}</span>}
          </div>
        </fieldset>
      </div>
    </Modal>
  );
}

function ExtractDialog({ data, onClose }: { data: Data; onClose: () => void }) {
  const projectId = useProjectId();
  const qc = useQueryClient();
  const aiText = useAiBody("text");
  const [chapterId, setChapterId] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await post(`/projects/${projectId}/timeline/extract`, { ...aiText(), chapterId: chapterId || undefined });
      await qc.invalidateQueries({ queryKey: key(projectId) });
      toast.success(t("bible.extractionQueued"));
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={t("bible.extractTimelineFromStory")}
      footer={
        <>
          <AiChip cap="text" className="mr-auto" />
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t("common.cancel")}{" "}
          </button>
          <button type="button" className="btn-primary" disabled={busy || !data.chapters.length} onClick={run}>
            {busy && <Spinner />} {t("bible.extract")}{" "}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p>{t("bible.theTextModelReadsTheChaptersAndProposesTheirEven")} </p>
        {!data.chapters.length && (
          <p className="text-amber-600">{t("bible.analyseAndApplyTheStoryFirstThereAreNoChapters")}</p>
        )}
        <Field label={t("project.statChapters")}>
          <select className="input" value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
            <option value="">{t("comments.allChapters")}</option>
            {data.chapters.map((c) => (
              <option key={c.id} value={c.id}>
                ch. {c.order}: {c.title}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </Modal>
  );
}

/** The latest extraction: running, waiting for a pasted answer, failed, or a proposal to review and apply. */
function Review({ data, onDone }: { data: Data; onDone: () => void }) {
  const projectId = useProjectId();
  const x = data.extraction;
  const proposal = x?.result?.data;
  const [skip, setSkip] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  if (!x || x.result?.applied) return null;
  if (x.status !== "completed")
    return (
      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3 text-sm">
        <span>{t("bible.timelineExtraction")}</span>
        <StatusChip status={x.status} />
        {x.status === "failed" && <span className="muted">{serverText(x.failureReason)}</span>}
        {x.status === "awaiting_input" && (
          <Link className="underline" to="/projects/$projectId/generation/$jobId" params={{ projectId, jobId: x.id }}>
            {t("bible.pasteTheAnswer")}{" "}
          </Link>
        )}
      </div>
    );
  if (!proposal) return null;
  const keep = proposal.events.length - skip.size;
  const apply = async (save: boolean) => {
    setBusy(true);
    try {
      const r = await post<{ events: number; skipped: { entry: string; reason: string }[] }>(
        `/timeline-extractions/${x.id}/apply`,
        { events: save ? proposal.events.filter((_, i) => !skip.has(i)) : [] },
      );
      onDone();
      if (save)
        toast.success(
          t("bible.savedEventsSummary", {
            events: r.events,
            skipped: r.skipped.length
              ? `; ${t("bible.notFoundCount", { count: r.skipped.length, reason: r.skipped[0]!.reason })}`
              : "",
          }),
        );
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card mb-4 space-y-3 p-3" aria-label={t("bible.reviewTheExtractedTimeline")}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-medium">{t("bible.reviewTheExtractedTimeline")}</h2>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => apply(false)}>
          {t("bible.discard")}{" "}
        </button>
        <button type="button" className="btn-primary" disabled={busy || keep === 0} onClick={() => apply(true)}>
          {busy && <Spinner />} {t("common.save")} {keep} {t("bible.events")}
        </button>
      </div>
      <p className="muted text-xs">{t("bible.untickWhatYouDoNotWantDatedEventsAreMergedInByTh")}</p>
      <ul className="space-y-1 text-sm">
        {proposal.events.map((e, i) => (
          <li key={i}>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={!skip.has(i)}
                onChange={() => {
                  const next = new Set(skip);
                  if (next.has(i)) next.delete(i);
                  else next.add(i);
                  setSkip(next);
                }}
              />
              <span>
                {e.kind === "birth" && <Baby className="mr-1 inline size-3.5" aria-label={t("bible.birth")} />}
                <strong>{e.title}</strong>{" "}
                <span className="muted text-xs">
                  {[
                    e.when,
                    e.day != null && `day ${fmtDay(e.day)}`,
                    e.chapter && `ch. ${e.chapter}${e.scene ? `, scene ${e.scene}` : ""}`,
                    e.characters.join(", "),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
