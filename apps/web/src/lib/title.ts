/**
 * Tab title for a matched route. The project name is appended so two tabs open on different projects are told
 * apart. Film projects' Shots / Shot editor labels are chosen by the caller before translating.
 */
export function documentTitle(label: string | undefined, project?: { title: string; film?: boolean } | null) {
  return [label, project?.title, "OpenManga"].filter(Boolean).join(" · ");
}
