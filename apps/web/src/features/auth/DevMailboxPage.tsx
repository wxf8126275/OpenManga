import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Inbox, Trash2 } from "lucide-react";
import { useState } from "react";
import { del, get } from "../../api/client.ts";
import type { DevEmailRow } from "../../api/types.ts";
import { ConfirmDialog, EmptyState, ErrorBox, fmt, Spinner, toast } from "../../components/ui.tsx";
import { t } from "../../i18n/index.tsx";

export function DevMailboxPage() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const list = useQuery({
    queryKey: ["dev-mailbox"],
    queryFn: () => get<{ emails: DevEmailRow[] }>("/dev/mailbox"),
    refetchInterval: 5000,
  });
  const email = list.data?.emails.find((e) => e.id === selected) ?? null;
  const links = email ? [...email.textBody.matchAll(/https?:\/\/\S+/g)].map((m) => m[0]) : [];
  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <Inbox className="size-5" /> {t("route.devMailbox")}{" "}
          </h1>
          <p className="muted text-sm">{t("auth.emailDeliveryIsMockedMessagesSentByTheAppAreStor")} </p>
        </div>
        <div className="flex gap-2">
          <Link to="/login" search={{}} className="btn-secondary">
            {t("route.signIn")}{" "}
          </Link>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setConfirmClear(true)}
            disabled={!list.data?.emails.length}
          >
            <Trash2 className="size-4" /> {t("auth.clear")}{" "}
          </button>
        </div>
      </div>
      {list.isLoading && <Spinner />}
      <ErrorBox error={list.error} title={t("auth.mailboxUnavailable")} />
      {list.data && !list.data.emails.length && <EmptyState title={t("auth.noEmailsYet")} />}
      {list.data && list.data.emails.length > 0 && (
        <div className="grid gap-4 md:grid-cols-[320px_1fr]">
          <ul className="card divide-y divide-[var(--border)] overflow-hidden">
            {list.data.emails.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => setSelected(e.id)}
                  className={`w-full px-3 py-2 text-left text-sm hover:bg-[var(--panel-2)] ${selected === e.id ? "bg-[var(--panel-2)]" : ""}`}
                >
                  <div className={`truncate ${e.read ? "" : "font-semibold"}`}>{e.subject}</div>
                  <div className="muted truncate text-xs">
                    {e.to} · {fmt.ago(e.createdAt)}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <div className="card min-h-64 p-4">
            {email ? (
              <>
                <h2 className="font-semibold">{email.subject}</h2>
                <div className="muted mb-3 text-xs">
                  {t("auth.to")} {email.to} · {fmt.date(email.createdAt)}
                </div>
                <pre className="whitespace-pre-wrap break-words text-sm">{email.textBody}</pre>
                {links.map((l) => (
                  <a key={l} href={l} className="btn-primary mt-3">
                    {t("auth.openLink")}{" "}
                  </a>
                ))}
              </>
            ) : (
              <p className="muted text-sm">{t("auth.selectAnEmail")}</p>
            )}
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirmClear}
        title={t("auth.clearMailbox")}
        danger
        confirmLabel={t("auth.clear")}
        onClose={() => setConfirmClear(false)}
        onConfirm={async () => {
          try {
            await del("/dev/mailbox");
            await qc.invalidateQueries({ queryKey: ["dev-mailbox"] });
            setSelected(null);
          } catch (e) {
            toast.error(e);
          }
          setConfirmClear(false);
        }}
      >
        {t("auth.allStoredDevelopmentEmailsWillBeDeleted")}{" "}
      </ConfirmDialog>
    </div>
  );
}
