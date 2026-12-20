import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { applyDocumentLang, I18nProvider, initialLang } from "./i18n/index.tsx";
import { queryClient } from "./lib/query.ts";
import { router } from "./router.tsx";
import "./styles/app.css";

try {
  const theme = localStorage.getItem("mf-theme");
  document.documentElement.classList.toggle("dark", theme ? theme === "dark" : true);
} catch {}

const lang = initialLang();
applyDocumentLang(lang);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider initial={lang}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nProvider>
  </StrictMode>,
);
