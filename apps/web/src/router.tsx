import { useQuery } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";
import { get } from "./api/client.ts";
import { qk } from "./api/hooks.ts";
import type { ProjectOverview, SessionUser } from "./api/types.ts";
import { AppShell } from "./components/AppShell.tsx";
import { Toaster } from "./components/ui.tsx";
import type { MessageKey } from "./i18n/en.ts";
import { t } from "./i18n/index.tsx";
import { ActivityTracker } from "./lib/activity.ts";
import { queryClient } from "./lib/query.ts";
import { documentTitle } from "./lib/title.ts";

async function currentUser() {
  return queryClient.ensureQueryData({
    queryKey: ["me"],
    queryFn: () => get<{ user: SessionUser | null }>("/auth/me").then((r) => r.user),
    staleTime: 60_000,
  });
}

/**
 * One owner for document.title: every route carries its own label in staticData, the deepest one wins, and the
 * project name is appended so two tabs open on different projects are told apart.
 */
function DocumentTitle() {
  const matches = useRouterState({ select: (s) => s.matches });
  const titleKey = [...matches]
    .reverse()
    .map((m) => (m.staticData as { titleKey?: MessageKey } | undefined)?.titleKey)
    .find(Boolean);
  const projectId = matches.map((m) => (m.params as { projectId?: string }).projectId).find(Boolean);
  // The same key and fetcher as useProject, so the two observers share one request. It must be a real queryFn:
  // an observer carrying skipToken can become the one a refetch uses, and then every refetch of this key rejects
  // with "Missing queryFn" — which is what an invalidation from any job event used to do to the whole project.
  const { data } = useQuery({
    queryKey: qk.project(projectId ?? ""),
    queryFn: () => get<ProjectOverview>(`/projects/${projectId}`),
    enabled: Boolean(projectId),
  });
  const title = data?.project?.title;
  const film = data?.project?.settings.format === "film";
  const effectiveKey =
    film && titleKey === "route.pages"
      ? "route.shots"
      : film && titleKey === "route.pageEditor"
        ? "route.shotEditor"
        : titleKey;
  const label = effectiveKey ? t(effectiveKey) : undefined;
  useEffect(() => {
    document.title = documentTitle(label, title ? { title, film } : null);
  }, [label, film, title]);
  return null;
}

const rootRoute = createRootRoute({
  component: () => (
    <>
      <DocumentTitle />
      <ActivityTracker />
      <Outlet />
      <Toaster />
    </>
  ),
});

const auth = () => import("./features/auth/AuthPages.tsx");
const login = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  validateSearch: z.object({ next: z.string().optional() }),
  staticData: { titleKey: "route.signIn" as MessageKey },
  component: lazyRouteComponent(auth, "LoginPage"),
});
const register = createRoute({
  getParentRoute: () => rootRoute,
  path: "/register",
  staticData: { titleKey: "route.createAccount" as MessageKey },
  component: lazyRouteComponent(auth, "RegisterPage"),
});
const forgot = createRoute({
  getParentRoute: () => rootRoute,
  path: "/forgot-password",
  staticData: { titleKey: "route.resetPassword" as MessageKey },
  component: lazyRouteComponent(auth, "ForgotPasswordPage"),
});
const reset = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reset-password",
  validateSearch: z.object({ token: z.string().optional() }),
  staticData: { titleKey: "route.setANewPassword" as MessageKey },
  component: lazyRouteComponent(auth, "ResetPasswordPage"),
});
// Public: an emailed invitation link works before its reader has an account.
const invite = createRoute({
  getParentRoute: () => rootRoute,
  path: "/invite",
  validateSearch: z.object({ token: z.string().optional() }),
  staticData: { titleKey: "route.invitation" as MessageKey },
  component: lazyRouteComponent(() => import("./features/auth/InvitePage.tsx"), "InvitePage"),
});
const mailbox = createRoute({
  getParentRoute: () => rootRoute,
  path: "/dev/mailbox",
  staticData: { titleKey: "route.devMailbox" as MessageKey },
  component: lazyRouteComponent(() => import("./features/auth/DevMailboxPage.tsx"), "DevMailboxPage"),
});

// Public: a share link's reader needs no account.
const reader = createRoute({
  getParentRoute: () => rootRoute,
  path: "/read/$token",
  staticData: { titleKey: "route.reader" as MessageKey },
  component: lazyRouteComponent(() => import("./features/reader/ReaderPage.tsx"), "ReaderPage"),
});

// Public: a series' reader page (turned on by its owner, unlisted or public).
const seriesReader = createRoute({
  getParentRoute: () => rootRoute,
  path: "/s/$slug",
  staticData: { titleKey: "route.series" as MessageKey },
  validateSearch: z.object({ chapter: z.string().uuid().optional(), language: z.string().max(16).optional() }),
  component: lazyRouteComponent(() => import("./features/reader/SeriesReaderPage.tsx"), "SeriesReaderPage"),
});

const shell = createRoute({
  getParentRoute: () => rootRoute,
  id: "shell",
  beforeLoad: async ({ location }) => {
    const u = await currentUser().catch(() => null);
    if (!u) throw redirect({ to: "/login", search: { next: location.href } });
  },
  component: AppShell,
});
const dashboard = createRoute({
  getParentRoute: () => shell,
  path: "/",
  staticData: { titleKey: "route.projects" as MessageKey },
  component: lazyRouteComponent(() => import("./features/dashboard/DashboardPage.tsx"), "DashboardPage"),
});
const newProject = createRoute({
  getParentRoute: () => shell,
  path: "/projects/new",
  /** `profile`: a channel profile to start from (Profiles → New project). */
  validateSearch: z.object({ profile: z.string().optional() }),
  staticData: { titleKey: "route.newProject" as MessageKey },
  component: lazyRouteComponent(() => import("./features/dashboard/NewProjectWizard.tsx"), "NewProjectWizard"),
});
const profiles = createRoute({
  getParentRoute: () => shell,
  path: "/profiles",
  staticData: { titleKey: "route.channelProfiles" as MessageKey },
  component: lazyRouteComponent(() => import("./features/profiles/ChannelProfilesPage.tsx"), "ChannelProfilesPage"),
});
const seriesList = createRoute({
  getParentRoute: () => shell,
  path: "/series",
  staticData: { titleKey: "route.series" as MessageKey },
  component: lazyRouteComponent(() => import("./features/series/SeriesPage.tsx"), "SeriesListPage"),
});
const seriesDetail = createRoute({
  getParentRoute: () => shell,
  path: "/series/$seriesId",
  staticData: { titleKey: "route.series" as MessageKey },
  component: lazyRouteComponent(() => import("./features/series/SeriesPage.tsx"), "SeriesDetailPage"),
});
const usage = createRoute({
  getParentRoute: () => shell,
  path: "/usage",
  staticData: { titleKey: "route.usage" as MessageKey },
  component: lazyRouteComponent(() => import("./features/usage/UsagePage.tsx"), "UsagePage"),
});
const experts = createRoute({
  getParentRoute: () => shell,
  path: "/experts",
  staticData: { titleKey: "route.experts" as MessageKey },
  component: lazyRouteComponent(() => import("./features/experts/ExpertsPage.tsx"), "ExpertsPage"),
});
const expertChat = createRoute({
  getParentRoute: () => shell,
  path: "/experts/$chatId",
  staticData: { titleKey: "route.experts" as MessageKey },
  component: lazyRouteComponent(() => import("./features/experts/ExpertsPage.tsx"), "ExpertsPage"),
});
const agents = createRoute({
  getParentRoute: () => shell,
  path: "/agents",
  validateSearch: z.object({
    tab: z.enum(["connections", "pending", "history", "rules"]).optional(),
    request: z.string().optional(),
  }),
  staticData: { titleKey: "route.agentAccess" as MessageKey },
  component: lazyRouteComponent(() => import("./features/agents/AgentsPage.tsx"), "AgentsPage"),
});
const connect = createRoute({
  getParentRoute: () => shell,
  path: "/connect/$requestId",
  staticData: { titleKey: "route.connectAnAgent" as MessageKey },
  component: lazyRouteComponent(() => import("./features/agents/ConnectPage.tsx"), "ConnectPage"),
});
const admin = createRoute({
  getParentRoute: () => shell,
  path: "/admin",
  staticData: { titleKey: "route.admin" as MessageKey },
  validateSearch: z.object({
    tab: z.enum(["overview", "users", "jobs", "usage", "rates", "storage", "activity"]).optional(),
  }),
  component: lazyRouteComponent(() => import("./features/admin/AdminPage.tsx"), "AdminPage"),
});
const account = createRoute({
  getParentRoute: () => shell,
  path: "/account",
  staticData: { titleKey: "route.account" as MessageKey },
  component: lazyRouteComponent(() => import("./features/account/AccountPage.tsx"), "AccountPage"),
});

const project = createRoute({
  getParentRoute: () => shell,
  path: "/projects/$projectId",
  component: lazyRouteComponent(() => import("./features/project/ProjectLayout.tsx"), "ProjectLayout"),
});
const P = () => project;
const chapterSearch = z.object({ chapterId: z.string().optional() });
const projectChildren = [
  createRoute({
    getParentRoute: P,
    path: "/",
    staticData: { titleKey: "route.overview" as MessageKey },
    component: lazyRouteComponent(() => import("./features/project/OverviewPage.tsx"), "OverviewPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/story",
    staticData: { titleKey: "route.story" as MessageKey },
    component: lazyRouteComponent(() => import("./features/story/StoryPage.tsx"), "StoryPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/cast",
    staticData: { titleKey: "route.cast" as MessageKey },
    component: lazyRouteComponent(() => import("./features/cast/CastPage.tsx"), "CastPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/cast/$characterId",
    staticData: { titleKey: "route.character" as MessageKey },
    component: lazyRouteComponent(() => import("./features/cast/CharacterDetailPage.tsx"), "CharacterDetailPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/world",
    staticData: { titleKey: "route.world" as MessageKey },
    component: lazyRouteComponent(() => import("./features/world/WorldPage.tsx"), "WorldPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/world/locations/$entityId",
    staticData: { titleKey: "route.location" as MessageKey },
    component: lazyRouteComponent(() => import("./features/world/EntityDetailPage.tsx"), "LocationDetailPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/world/props/$entityId",
    staticData: { titleKey: "route.prop" as MessageKey },
    component: lazyRouteComponent(() => import("./features/world/EntityDetailPage.tsx"), "PropDetailPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/bible",
    staticData: { titleKey: "route.storyBible" as MessageKey },
    component: lazyRouteComponent(() => import("./features/bible/BiblePage.tsx"), "BiblePage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/prompts",
    staticData: { titleKey: "route.promptLab" as MessageKey },
    component: lazyRouteComponent(() => import("./features/project/PromptLabPage.tsx"), "PromptLabPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/board",
    staticData: { titleKey: "route.referenceBoard" as MessageKey },
    component: lazyRouteComponent(() => import("./features/board/BoardPage.tsx"), "BoardPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/timeline",
    staticData: { titleKey: "route.storyTimeline" as MessageKey },
    component: lazyRouteComponent(() => import("./features/bible/TimelinePage.tsx"), "TimelinePage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/chapters",
    staticData: { titleKey: "route.chapters" as MessageKey },
    component: lazyRouteComponent(() => import("./features/chapters/ChaptersPage.tsx"), "ChaptersPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/chapters/$chapterId",
    staticData: { titleKey: "route.chapter" as MessageKey },
    component: lazyRouteComponent(() => import("./features/chapters/ChapterDetailPage.tsx"), "ChapterDetailPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/pages",
    validateSearch: chapterSearch,
    staticData: { titleKey: "route.pages" as MessageKey },
    component: lazyRouteComponent(() => import("./features/pages/PagesPage.tsx"), "PagesPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/storyboard",
    validateSearch: chapterSearch.extend({
      filter: z.enum(["all", "noArt", "failed", "review", "mismatch", "unchecked", "repeated"]).optional(),
    }),
    staticData: { titleKey: "route.storyboard" as MessageKey },
    component: lazyRouteComponent(() => import("./features/pages/StoryboardPage.tsx"), "StoryboardPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/pages/$pageId",
    validateSearch: z.object({ panelId: z.string().optional(), tab: z.literal("comments").optional() }),
    staticData: { titleKey: "route.pageEditor" as MessageKey },
    component: lazyRouteComponent(() => import("./features/pages/PageEditorPage.tsx"), "PageEditorPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/read",
    validateSearch: chapterSearch,
    staticData: { titleKey: "route.read" as MessageKey },
    component: lazyRouteComponent(() => import("./features/pages/StripReader.tsx"), "StripReaderPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/agent",
    validateSearch: z.object({ run: z.string().uuid().optional() }),
    staticData: { titleKey: "route.agent" as MessageKey },
    component: lazyRouteComponent(() => import("./features/agent/AgentPage.tsx"), "AgentPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/comments",
    staticData: { titleKey: "route.comments" as MessageKey },
    component: lazyRouteComponent(() => import("./features/comments/CommentsPage.tsx"), "CommentsPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/health",
    staticData: { titleKey: "route.health" as MessageKey },
    component: lazyRouteComponent(() => import("./features/project/HealthPage.tsx"), "HealthPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/generation",
    staticData: { titleKey: "route.generation" as MessageKey },
    component: lazyRouteComponent(() => import("./features/generation/GenerationPage.tsx"), "GenerationPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/generation/$jobId",
    staticData: { titleKey: "route.job" as MessageKey },
    component: lazyRouteComponent(() => import("./features/generation/JobDetailPage.tsx"), "JobDetailPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/narration",
    validateSearch: chapterSearch,
    staticData: { titleKey: "route.narration" as MessageKey },
    component: lazyRouteComponent(() => import("./features/narration/NarrationPage.tsx"), "NarrationPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/narration/qa",
    validateSearch: chapterSearch,
    staticData: { titleKey: "route.narrationQA" as MessageKey },
    component: lazyRouteComponent(() => import("./features/narration/NarrationQaPage.tsx"), "NarrationQaPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/timing",
    validateSearch: chapterSearch,
    staticData: { titleKey: "route.timing" as MessageKey },
    component: lazyRouteComponent(() => import("./features/narration/TimingPage.tsx"), "TimingPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/repurpose",
    staticData: { titleKey: "route.repurpose" as MessageKey },
    component: lazyRouteComponent(() => import("./features/exports/RepurposePage.tsx"), "RepurposePage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/youtube",
    staticData: { titleKey: "route.youTubeStats" as MessageKey },
    component: lazyRouteComponent(() => import("./features/youtube/YoutubePage.tsx"), "YoutubePage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/describe",
    staticData: { titleKey: "route.describeImage" as MessageKey },
    component: lazyRouteComponent(() => import("./features/vision/DescribeImagePage.tsx"), "DescribeImagePage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/assets",
    staticData: { titleKey: "route.assets" as MessageKey },
    component: lazyRouteComponent(() => import("./features/assets/AssetsPage.tsx"), "AssetsPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/exports",
    staticData: { titleKey: "route.exports" as MessageKey },
    component: lazyRouteComponent(() => import("./features/exports/ExportsPage.tsx"), "ExportsPage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/usage",
    staticData: { titleKey: "route.usage" as MessageKey },
    component: lazyRouteComponent(() => import("./features/usage/UsagePage.tsx"), "ProjectUsagePage"),
  }),
  createRoute({
    getParentRoute: P,
    path: "/settings",
    staticData: { titleKey: "route.settings" as MessageKey },
    component: lazyRouteComponent(() => import("./features/project/SettingsPage.tsx"), "SettingsPage"),
  }),
];

const routeTree = rootRoute.addChildren([
  login,
  register,
  forgot,
  reset,
  invite,
  mailbox,
  reader,
  seriesReader,
  shell.addChildren([
    dashboard,
    newProject,
    profiles,
    seriesList,
    seriesDetail,
    usage,
    experts,
    agents,
    connect,
    expertChat,
    admin,
    account,
    project.addChildren(projectChildren),
  ]),
]);

export const router = createRouter({ routeTree, basepath: "/app", defaultPreload: "intent" });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
