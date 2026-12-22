import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { get } from "../../api/client.ts";
import type { ChapterListItem } from "../../api/types.ts";
import { EmptyState, ErrorBox, Field, fmt, PageHeader, Spinner, Tabs } from "../../components/ui.tsx";
import * as omI18n from "../../i18n/index.tsx";
import { t as tr } from "../../i18n/index.tsx";
import { useProjectId } from "../project/ProjectLayout.tsx";
import { type Comment, CommentText, commentKeys, Source } from "./comments.tsx";

type Status = "open" | "resolved" | "all";
type Row = Comment & {
  pageId: string;
  pageOrder: number;
  panelOrder: number;
  chapterId: string;
  chapterOrder: number;
  chapterTitle: string;
  replies: number;
  lastActivityAt: string;
};

/** Every comment thread in the project (or one chapter), open ones first: the review queue for a shared project. */
export function CommentsPage() {
  const projectId = useProjectId();
  const [status, setStatus] = useState<Status>("open");
  const [chapterId, setChapterId] = useState("");
  const [mine, setMine] = useState(false);
  const chapters = useQuery({
    queryKey: ["project", projectId, "chapters"],
    queryFn: () => get<{ chapters: ChapterListItem[] }>(`/projects/${projectId}/chapters`),
  });
  const q = useQuery({
    queryKey: [...commentKeys.project(projectId), status, chapterId, mine],
    queryFn: () =>
      get<{ threads: Row[] }>(
        `/projects/${projectId}/comments?status=${status}${chapterId ? `&chapterId=${chapterId}` : ""}${mine ? "&assignee=me" : ""}`,
      ),
  });
  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6">
      <PageHeader
        title={tr("route.comments")}
        subtitle={omI18n.t("comments.whatTheProjectsMembersSaidAboutItsPanels")}
      />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Tabs
          value={status}
          onChange={setStatus}
          tabs={[
            { value: "open", label: tr("comments.open") },
            { value: "resolved", label: tr("comments.resolved") },
            { value: "all", label: tr("comments.all") },
          ]}
        />
        <Field label={tr("route.chapter")}>
          <select className="input" value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
            <option value="">{tr("comments.allChapters")}</option>
            {chapters.data?.chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {tr("route.chapter")} {ch.order}: {ch.title}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex items-center gap-1.5 pb-2 text-sm">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          {tr("comments.assignedToMe")}{" "}
        </label>
      </div>
      {q.isLoading && <Spinner />}
      <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      {q.data && !q.data.threads.length && (
        <EmptyState title={status === "open" ? tr("comments.noOpenComments") : tr("comments.noComments")}>
          {tr("comments.commentOnAPanelFromThePageEditorsCommentsTab")}{" "}
        </EmptyState>
      )}
      <ul className="space-y-2">
        {q.data?.threads.map((t) => (
          <li key={t.id}>
            <Link
              to="/projects/$projectId/pages/$pageId"
              params={{ projectId, pageId: t.pageId }}
              search={{ panelId: t.panelId, tab: "comments" }}
              className="card block space-y-1 p-3 hover:border-accent-500"
            >
              <div className="muted flex flex-wrap gap-x-2 text-xs">
                <span>
                  {tr("comments.position", { chapter: t.chapterOrder, page: t.pageOrder, panel: t.panelOrder })}
                </span>
                <span className="inline-flex flex-wrap items-center gap-1">
                  {t.guestName
                    ? `${t.guestName}${tr("comments.guestSuffix")}`
                    : t.authorName || t.author || tr("comments.formerMember")}{" "}
                  {!t.guestName && <Source viaAgent={t.viaAgent} agentName={t.agentName} />} ·{" "}
                  {fmt.ago(t.lastActivityAt)}
                </span>
                {t.replies > 0 && <span>{tr("comments.replyCount", { count: t.replies })}</span>}
                {t.resolvedAt && (
                  <span>
                    {tr("comments.resolvedStatus")}
                    {t.resolvedViaAgent ? tr("comments.viaMCPInline") : ""}
                  </span>
                )}
                {t.assignee && <span>{tr("comments.assignedToUser", { name: t.assignee })}</span>}
                {t.anchor && <span>{tr("comments.pinnedSpot")}</span>}
                {t.timecodeMs !== null && (
                  <span>
                    {tr("comments.videoTime", {
                      time: `${Math.floor(t.timecodeMs / 60_000)}:${String(Math.floor(t.timecodeMs / 1000) % 60).padStart(2, "0")}`,
                    })}
                  </span>
                )}
              </div>
              {t.deletedAt ? (
                <p className="muted text-sm italic">{tr("comments.commentDeleted")}</p>
              ) : (
                <CommentText body={t.body} />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
