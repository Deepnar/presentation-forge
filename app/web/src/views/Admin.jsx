import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { Button, Empty, IconButton, Loading, Page, Segmented, Skeleton } from "../components/ui.jsx";
import { RefreshIcon } from "../components/icons.jsx";
import { Attention, attentionOf } from "../components/AdminStatus.jsx";
import AdminPeople from "../components/AdminPeople.jsx";
import AdminSettings from "../components/AdminSettings.jsx";

// Three questions, in the order an admin has them: is anything wrong, who is
// here, and what is set. Figures nobody acts on are not shown.
export default function Admin({ user }) {
  const [data, setData] = useState(null); // { stats, people, autoKey }
  const [failed, setFailed] = useState(null);
  const [tab, setTab] = useState("people");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [stats, people, autoKey] = await Promise.all([api.adminStats(), api.adminUsers(), api.adminAutoKey().catch(() => null)]);
      setData({ stats, people: people.users ?? [], autoKey }); setFailed(null);
    } catch (e) { setFailed(e); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // The first look at a shared model can take twenty seconds; ask again until it has answered.
  const pending = Boolean(data?.autoKey?.serves && data.stats.system.auto?.pending);
  useEffect(() => { if (!pending) return; const t = setTimeout(load, 4000); return () => clearTimeout(t); }, [pending, load, data]);

  if (failed && !data) {
    return failed.status === 403
      ? <Empty title="This page is for admins" hint="Ask an admin of this site to give your account the role." />
      : <Empty title="Could not open the admin page" hint={failed.message} action={<Button variant="ink" onClick={load} loading={busy}>Try again</Button>} />;
  }
  const { stats, people, autoKey } = data ?? {};
  return (
    <Page title="Admin" actions={<IconButton label="Check again" icon={RefreshIcon} onClick={load} disabled={busy} className={busy ? "animate-spin" : ""} />}>
      {!data ? (
        <Loading label="Checking the site">
          <Skeleton className="h-16 rounded-card" /><div className="my-8 flex gap-10">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-28" />)}</div><Skeleton className="h-72 rounded-card" />
        </Loading>
      ) : (
        <>
          <Attention items={attentionOf({ stats, autoKey, people })} onChanged={load} onSettings={() => setTab("settings")} />
          <dl className="my-8 flex flex-wrap gap-x-12 gap-y-4">
            <Figure name="People" value={stats.users.total} note={stats.users.week ? `${stats.users.week} new this week` : null} />
            <Figure name="Presentations made" value={stats.decks.total} />
            <Figure name="Space used" value={size(stats.decks.size)} />
          </dl>
          <Segmented label="Admin section" value={tab} onChange={setTab} className="mb-4" options={[{ value: "people", label: "People" }, { value: "settings", label: "Site settings" }]} />
          {tab === "people" ? <AdminPeople people={people} me={user?.email} shared={Boolean(autoKey?.serves)} onChanged={load} /> : <AdminSettings stats={stats} autoKey={autoKey} onChanged={load} />}
        </>
      )}
    </Page>
  );
}

const size = (bytes) => (bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`);

function Figure({ name, value, note }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-sm text-fg-muted">{name}{note && <span className="text-fg-faint"> · {note}</span>}</dt>
      <dd className="text-heading font-semibold leading-tight tabular-nums text-fg">{value}</dd>
    </div>
  );
}
