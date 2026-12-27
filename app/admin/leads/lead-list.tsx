"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";

import type { ListLead as Lead } from "@/lib/admin/lead-list";
import { kyivDateKey, kyivTimeZone } from "@/lib/admin/kyiv-time";
import { CloseFields } from "./close-fields";
import { completeTask, saveListWork } from "./list-action";
import { logoutAdmin } from "./actions";

import { saveCard } from "./[publicId]/card-action";
import s from "./lead-list.module.css";
type Task = Lead["tasks"][number];
type Props = {
  archived: boolean;
  needsRouting: boolean;
  initialBoard: boolean;
  labels: Record<
    "channel" | "priority" | "clientType" | "relation",
    Record<string, string>
  >;
  items: Lead[];
  owners: { id: string; name: string; role: string }[];
  role: string;
  actor: string;
  initialTime: number;
  stages: Record<string, string>;
};
const clock = new Intl.DateTimeFormat("uk-UA", {
  timeZone: kyivTimeZone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const date = (t: number) => kyivDateKey(new Date(t));
const fieldTime = (t: number) => date(t) + "T" + clock.format(t);
const paths = {
  chat: "M21 11a9 9 0 0 1-13 8l-6 2 2-6a9 9 0 1 1 17-4Z",
  phone: "M5 3h4l2 5-3 2q2 4 6 6l2-3 5 2v4q0 3-5 1Q5 17 3 6q0-3 2-3Z",
  pin: "M14 2l8 8-3 1-4 4v5L4 9h5l4-4zM9 15l-6 6",
  filter: "M3 7h3m4 0h11M3 17h11m4 0h3M6 5h4v4H6zM14 15h4v4h-4z",
  search: "M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
    >
      <path d={paths[name]} />
    </svg>
  );
}
const empty = {
  stage: "",
  owner: "",
  city: "",
  priority: "",
  channel: "",
  clientType: "",
  relation: "",
  direction: "",
  missing: false,
};
const extra = {
  priority: "Пріоритет",
  channel: "Канал",
  clientType: "Тип клієнта",
  relation: "Відносини",
  direction: "Напрям",
} as const;
const extraKeys = Object.keys(extra) as (keyof typeof extra)[];
// A one-use, in-memory return point. Never store customer search text in the URL or on disk.
let returnPoint:
  | {
      user: string;
      expires: number;
      q: string;
      mode: number;
      tab: number;
      sort: string;
      filters: typeof empty;
      board: boolean;
      y: number;
      x: number;
      archived: boolean;
    }
  | undefined;

const tabs = [
  "Нові",
  "Непрочитані",
  "Прострочені",
  "На сьогодні",
  "Заплановані",
];
const names = {
  options: "Вигляд списку",
  filters: "Фільтри",
  actions: "Дії із заявкою",
  pin: "Закріплена нотатка",
  phone: "Телефон",
  tasks: "Завдання",
  task: "Завдання",
  note: "Нотатка",
  owner: "Відповідальний",
  stage: "Етап заявки",
  free: "Без відповідального",
  archive: "Архівація",
  restore: "Відновлення",
  priority: "Пріоритет",
};
export function LeadList({
  items,
  archived,
  needsRouting,
  initialBoard,
  labels,
  owners,
  role,
  actor,
  initialTime,
  stages,
}: Props) {
  const [busy, start] = useTransition();
  const [now, tick] = useState(initialTime);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [mode, scope] = useState(0),
    [tab, choose] = useState(-1),
    [q, search] = useState(""),
    [filters, filter] = useState(empty),
    [sort, order] = useState("rank");
  const [panel, setPanel] = useState<keyof typeof names>("options"),
    [lead, select] = useState<Lead>(),
    [task, edit] = useState<Task>(),
    [error, fail] = useState(""),
    [notice, tell] = useState("");
  const [epoch, reset] = useState(0),
    [stage, setStage] = useState(""),
    [board, setBoard] = useState(initialBoard),
    [call, setCall] = useState(false);
  const [undo, setUndo] = useState<{
    lead: Lead;
    task: Task;
    version: string;
  }>();
  const lane = useRef<HTMLDivElement>(null);
  const user = owners.find((o) => o.role === role)?.id || role;
  function remember() {
    returnPoint = {
      user,
      expires: Date.now() + 900000,
      q,
      mode,
      tab,
      sort,
      filters,
      board,
      y: window.scrollY,
      x: lane.current?.scrollLeft ?? 0,
      archived,
    };
  }
  useEffect(() => {
    const r = returnPoint;
    if (
      !r ||
      r.user !== user ||
      r.archived !== archived ||
      r.expires < Date.now()
    )
      return;
    const id = requestAnimationFrame(() => {
      returnPoint = undefined;
      search(r.q);
      scope(r.mode);
      choose(r.tab);
      order(r.sort);
      filter(r.filters);
      setBoard(r.board);
      requestAnimationFrame(() => {
        window.scrollTo(0, r.y);
        if (lane.current) lane.current.scrollLeft = r.x;
      });
    });
    return () => cancelAnimationFrame(id);
  }, [user, archived]);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(undefined), 9000);
    return () => clearTimeout(timer);
  }, [undo]);
  function finish(l: Lead, t: Task, version?: string) {
    if (busy) return;
    start(async () => {
      try {
        const result = await completeTask(
          l.code,
          l.clientId,
          t.id,
          version || t.version,
          version ? "undo" : "finish",
        );
        if (!result.version) throw Error();
        setUndo(
          version ? undefined : { lead: l, task: t, version: result.version },
        );
        close();
        tell(version ? "Завдання відновлено" : "");
      } catch {
        const msg = "Не вдалося підтвердити дію. Оновіть сторінку.";
        if (version) tell(msg);
        else fail(msg);
      }
    });
  }
  const dialog = useRef<HTMLDialogElement>(null);
  function open(key: keyof typeof names, l?: Lead, t?: Task) {
    reset((n) => n + 1);
    setStage(l?.stage || "");
    setCall(false);
    setPanel(key);
    select(l);
    edit(t);
    fail("");
    tell("");
    dialog.current?.showModal();
  }
  function close() {
    dialog.current?.close();
  }
  const originals = new Map(items.map((item) => [item.code, item]));
  const me = owners.find((o) => o.role === role && o.name === actor)?.id;
  const free = archived ? [] : items.filter((l) => !l.owner);
  const today = date(now),
    tomorrow = kyivDateKey(new Date(now), -1);
  const when = (t: number) =>
    (date(t) === today
      ? "Сьогодні"
      : date(t) === tomorrow
        ? "Завтра"
        : date(t).split("-").reverse().join(".")) +
    " · " +
    clock.format(t);
  const missing = (l: Lead) =>
    !l.tasks.length && !["won", "lost", "spam"].includes(l.stage);
  const text = q.trim().toLowerCase(),
    digits = text.replace(/\D/g, "");
  const rows = items.flatMap((l) => {
    if (
      (mode === 1 && l.owner !== me) ||
      (filters.owner && filters.owner !== l.owner) ||
      (filters.stage && filters.stage !== l.stage) ||
      (filters.city && filters.city !== l.city) ||
      extraKeys.some((k) => filters[k] && l[k] !== filters[k]) ||
      (filters.missing && !missing(l))
    )
      return [];
    const found =
      [
        l.code,
        l.name,
        l.person,
        l.project,
        l.city,
        l.keywords,
        l.direction,
        l.clientType,
        l.relation,
        labels.clientType[l.clientType],
        labels.relation[l.relation],
        ...l.email,
        ...l.phone,
      ]
        .join(" ")
        .toLowerCase()
        .includes(text) ||
      (digits.length >= 3 &&
        /^[+\d ()-]+$/.test(text) &&
        l.phone.some((p) => p.replace(/\D/g, "").includes(digits)));
    return mode === 2
      ? l.tasks
          .filter(
            (t) =>
              t.owner === actor &&
              (found || t.title.toLowerCase().includes(text)),
          )
          .map((t) => ({ ...l, tasks: [t] }))
      : found
        ? [l]
        : [];
  });
  const late = (t: Task) => t.due < now;
  const dueToday = (t: Task) =>
    date(t.due) === today && (mode !== 2 || !late(t));
  const match = (l: Lead, n: number) =>
    n === 0
      ? l.stage === "new"
      : n === 1
        ? l.unread > 0
        : n === 2
          ? l.tasks.some(late)
          : n === 3
            ? l.tasks.some(dueToday)
            : n === 4
              ? l.tasks.some((t) => date(t.due) > today)
              : true;
  const rank = (l: Lead) =>
    l.stage === "new"
      ? 0
      : l.unread
        ? 1
        : match(l, 2)
          ? 2
          : match(l, 3)
            ? 3
            : missing(l)
              ? 4
              : 5;
  const due = (l: Lead) => l.tasks[0]?.due ?? Infinity;
  const shown = rows
    .filter((l) => match(l, tab))
    .map((l) =>
      tab === 2 || tab === 3
        ? { ...l, tasks: l.tasks.filter(tab === 2 ? late : dueToday) }
        : l,
    )
    .sort((a, b) =>
      sort === "new"
        ? b.created - a.created
        : (sort === "rank" && mode !== 2 && tab < 2 ? rank(a) - rank(b) : 0) ||
          due(a) - due(b) ||
          b.created - a.created,
    );
  const url = (l: Lead) => "/admin/leads/" + encodeURIComponent(l.code) + "/";
  function save(data: FormData, l: Lead, op: string, t?: Task) {
    if (busy) return;
    data.set("op", op);
    if (op === "agreement" || op === "note") data.set("version", l.pinVersion);
    start(async () => {
      try {
        let message = "Збережено";
        if (op.startsWith("list-") || op === "archive" || op === "restore") {
          data.set("version", l.version);
          data.set("clientId", l.clientId);
          data.set("publicId", l.code);
          const result = await saveCard(data);
          if (result.error) return fail(result.error);
          message = result.notice || message;
        } else {
          if (t) {
            data.set("target", t.id);
            data.set("version", t.version);
          }
          const problem = await saveListWork(l.code, data);
          if (problem) return fail(problem);
        }
        close();
        tell(message);
      } catch {
        fail("Збереження не підтверджено. Оновіть сторінку.");
      }
    });
  }
  function row(l: Lead) {
    const t = l.tasks[0],
      source = originals.get(l.code)!;
    return (
      <article
        draggable={board && !archived}
        onDragStart={(e) => e.dataTransfer.setData("text/x-timberx", l.code)}
        key={l.code + (mode === 2 ? t.id : "")}
      >
        <div className={s.person}>
          <Link prefetch={false} onNavigate={remember} href={url(l)}>
            <strong>{l.name}</strong>
            <small>{l.code}</small>
            <span>
              {l.project} ·{" "}
              {owners.find((o) => o.id === l.owner)?.name ||
                (l.owner ? "Призначено" : "Не призначено")}
            </span>
          </Link>
          {l.pin && (
            <button
              aria-label={"Закріплена нотатка " + l.code}
              onClick={() => open("pin", source)}
            >
              <Icon name="pin" />
            </button>
          )}
        </div>
        <button
          className={s.temperature}
          data-priority={l.priority}
          aria-label={`Стан заявки ${l.code} · ${labels.priority[l.priority] || "Не вказано"}`}
          title={archived ? "Пріоритет заявки" : "Змінити пріоритет заявки"}
          disabled={archived}
          onClick={() => open("priority", source)}
        >
          {labels.priority[l.priority] || "Не вказано"}
        </button>
        <button
          className={s.stage}
          disabled={archived}
          data-stage={l.stage}
          onClick={() => open("stage", source)}
        >
          {stages[l.stage] || l.stage} ﹀
        </button>
        <strong title={l.stage === "won" ? "Сума угоди" : "Сума КП"}>
          {l.amount === null
            ? "—"
            : l.amount.toLocaleString("uk-UA") +
              " " +
              ({ UAH: "₴", USD: "$", EUR: "€" }[l.currency] || l.currency)}
        </strong>
        <button
          className={s.task}
          disabled={archived}
          onClick={() => open(t ? "tasks" : "task", source, t)}
        >
          {t ? (
            <>
              <strong>{t.title}</strong>
              <small className={late(t) ? s.late : ""}>
                {when(t.due)}
                {t.owner !== actor ? " · " + t.owner : ""}
                {l.tasks.length > 1 ? " · +" + (l.tasks.length - 1) : ""}
              </small>
            </>
          ) : archived ? (
            "—"
          ) : (
            "＋ Додати завдання"
          )}
        </button>
        <div className={s.actions}>
          <Link
            prefetch={false}
            onNavigate={remember}
            aria-label={"Чат " + l.code}
            className={l.unread ? s.unread : ""}
            href={url(l) + "?section=chat"}
          >
            <Icon name="chat" />
            {l.unread || ""}
          </Link>
          <button
            aria-label={"Телефон " + l.code}
            onClick={() => open("phone", source)}
            disabled={!l.phone.length}
          >
            <Icon name="phone" />
          </button>
          <button
            aria-label={"Дії " + l.code}
            onClick={() => open("actions", source)}
          >
            •••
          </button>
        </div>
      </article>
    );
  }
  const ownerOptions = owners.map((o) => (
    <option key={o.id} value={o.id}>
      {o.name}
    </option>
  ));
  const stagesOptions = Object.entries(stages).map(([v, label]) => (
    <option key={v} value={v}>
      {label}
    </option>
  ));
  const submit = (
    <button className={s.primary} disabled={busy}>
      Зберегти
    </button>
  );
  return (
    <main className={s.root}>
      <header>
        <div className={s.wrap}>
          <strong>
            Timber<span>X</span>
          </strong>{" "}
          CRM <b>{actor}</b>
        </div>
      </header>
      <div className={s.wrap} inert={busy} aria-busy={busy}>
        {needsRouting && <Link className="block rounded bg-amber-100 p-3 font-semibold" href="/admin/leads/linking/">
          Перевірити звернення для вибору заявки →
        </Link>}
        <div className={s.line}>
          <h1>{archived ? "Архів" : board ? "Дошка" : "Заявки"}</h1>
          <Link
            onNavigate={remember}
            className={s.primary}
            href="/admin/leads/new/"
          >
            ＋ Нова заявка
          </Link>
          <button aria-label="Вигляд списку" onClick={() => open("options")}>
            •••
          </button>
        </div>
        <div className={s.line}>
          <label className={s.search}>
            <Icon name="search" />
            <input
              type="search"
              value={q}
              aria-label="Пошук заявок"
              onChange={(e) => search(e.target.value)}
              placeholder="Пошук заявок"
            />
          </label>
          <button onClick={() => open("filters")}>
            <Icon name="filter" /> Фільтри{" "}
            {!!free.length && <b>{free.length}</b>}
          </button>
        </div>
        {!archived && (
          <div className={s.tools}>
            <div>
              {["Усі", "Мої заявки", "Мої завдання"].map((x, i) => (
                <button
                  key={x}
                  aria-pressed={mode === i}
                  onClick={() => {
                    scope(i);
                    choose(-1);
                    filter({ ...filters, owner: "", missing: false });
                  }}
                >
                  {x}
                </button>
              ))}
            </div>
            <nav>
              {(mode === 2 ? [2, 3, 4] : [0, 1, 2, 3]).map((i) => {
                const subset = rows.filter((l) => match(l, i));
                return (
                  <button
                    key={i}
                    aria-pressed={tab === i}
                    className={i === 2 ? s.late : ""}
                    onClick={() => choose(tab === i ? -1 : i)}
                  >
                    {tabs[i]}{" "}
                    <b>
                      {i === 1
                        ? new Set(subset.map((l) => l.clientId)).size
                        : subset.length}
                    </b>
                  </button>
                );
              })}
            </nav>
          </div>
        )}
        <div className={s.chips}>
          {(Object.keys(filters) as (keyof typeof empty)[])
            .filter((k) => filters[k])
            .map((k) => {
              const v = filters[k];
              const label =
                k === "missing"
                  ? "Без завдання"
                  : k === "owner"
                    ? owners.find((o) => o.id === v)?.name
                    : k === "stage"
                      ? stages[filters.stage]
                      : k === "city" || k === "direction"
                        ? v
                        : labels[k][String(v)] || v;
              return (
                <button
                  key={k}
                  onClick={() => filter({ ...filters, [k]: empty[k] })}
                >
                  {label} ×
                </button>
              );
            })}
        </div>
        {undo && (
          <div className={s.undo}>
            Виконано · {undo.task.title}
            <button
              disabled={busy}
              onClick={() => finish(undo.lead, undo.task, undo.version)}
            >
              Скасувати
            </button>
          </div>
        )}
        {notice && (
          <p role="status">
            {notice}{" "}
            <button aria-label="Приховати" onClick={() => tell("")}>
              ×
            </button>
          </p>
        )}
        {tab === 1 && (
          <p>
            Клієнтів {new Set(shown.map((l) => l.clientId)).size} · Заявок{" "}
            {shown.length}
          </p>
        )}
        <section className={s.list}>
          <div hidden={board} className={board ? undefined : s.head}>
            <span>Клієнт / проєкт</span>
            <span>Стан</span>
            <span>Етап</span>
            <span>Сума</span>
            <span>Завдання</span>
            <span>Зв’язок</span>
          </div>
          {board ? (
            <div className={s.board} ref={lane}>
              {Object.entries(stages).map(([id, label]) => {
                const group = shown.filter((l) => l.stage === id);
                return (
                  <section
                    key={id}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const l = originals.get(
                        e.dataTransfer.getData("text/x-timberx"),
                      );
                      if (l && l.stage !== id) {
                        open("stage", l);
                        setStage(id);
                      }
                    }}
                  >
                    <h3>
                      {label} · {group.length}
                    </h3>
                    {group.map(row)}
                  </section>
                );
              })}
            </div>
          ) : (
            shown.map(row)
          )}
          {!shown.length && (
            <p>
              Нічого не знайдено.{" "}
              <button
                onClick={() => {
                  search("");
                  filter(empty);
                  scope(0);
                  choose(-1);
                }}
              >
                Скинути фільтри
              </button>
            </p>
          )}
        </section>
        <small>
          {mode === 2 ? "Завдань" : "Заявок"} · {shown.length}
        </small>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="dialog-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className={s.line}>
          <h2 id="dialog-title">{names[panel]}</h2>
          <button aria-label="Закрити" disabled={busy} onClick={close}>
            ×
          </button>
        </div>
        <fieldset disabled={busy} key={epoch}>
          {panel === "options" && (
            <>
              <label>
                Сортування
                <select
                  value={sort}
                  onChange={(e) => {
                    order(e.target.value);
                    close();
                  }}
                >
                  <option value="rank">За пріоритетом роботи</option>
                  <option value="new">Спочатку новіші</option>
                  <option value="due">За строком завдання</option>
                </select>
              </label>
              {!archived && (
                <button
                  onClick={() => {
                    setBoard(!board);
                    close();
                  }}
                >
                  {board ? "Список" : "Дошка"}
                </button>
              )}
              <Link
                prefetch={false}
                onNavigate={() => {
                  if (!archived) remember();
                }}
                href={
                  archived ? "/admin/leads/" : "/admin/leads/?archive=archived"
                }
              >
                {archived ? "Активні заявки" : "Архів"}
              </Link>
              <a href={archived ? "?view=list&archive=archived" : "?view=list"}>
                Попередній список
              </a>
              {role === "director" && (
                <>
                  <a href="/admin/dashboard/">Дашборд</a>
                  <a href="/admin/clients/duplicates/">Дублікати клієнтів</a>
                </>
              )}
              <form action={logoutAdmin}>
                <button>Вийти</button>
              </form>
            </>
          )}
          {panel === "filters" && (
            <>
              {!!free.length && (
                <button onClick={() => open("free")}>
                  Без відповідального · {free.length}
                </button>
              )}
              <form
                action={(data) => {
                  filter({
                    stage: String(data.get("stage") || ""),
                    city: String(data.get("city") || ""),
                    owner: String(data.get("owner") || ""),
                    priority: String(data.get("priority") || ""),
                    relation: String(data.get("relation") || ""),
                    clientType: String(data.get("clientType") || ""),
                    channel: String(data.get("channel") || ""),
                    direction: String(data.get("direction") || ""),
                    missing: data.has("missing"),
                  });
                  choose(-1);
                  close();
                }}
              >
                <label>
                  Етап
                  <select name="stage" defaultValue={filters.stage}>
                    <option value="">Усі</option>
                    {stagesOptions}
                  </select>
                </label>
                {mode !== 1 && (
                  <label>
                    Відповідальний
                    <select name="owner" defaultValue={filters.owner}>
                      <option value="">Усі</option>
                      {ownerOptions}
                    </select>
                  </label>
                )}
                <label>
                  Локація
                  <select name="city" defaultValue={filters.city}>
                    <option value="">Усі</option>
                    {[...new Set(items.map((l) => l.city).filter(Boolean))]
                      .sort()
                      .map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                  </select>
                </label>
                <details open={extraKeys.some((k) => !!filters[k])}>
                  <summary>Додаткові фільтри</summary>
                  {extraKeys.map((k) => (
                    <label key={k}>
                      {extra[k]}
                      <select name={k} defaultValue={filters[k]}>
                        <option value="">Усі</option>
                        {[...new Set(items.map((l) => l[k]).filter(Boolean))]
                          .sort()
                          .map((v) => (
                            <option value={v} key={v}>
                              {k === "direction" ? v : labels[k][v] || v}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}
                </details>
                {mode !== 2 && (
                  <label>
                    <input
                      name="missing"
                      type="checkbox"
                      defaultChecked={filters.missing}
                    />{" "}
                    Без завдання
                  </label>
                )}
                <button className={s.primary}>Застосувати</button>
              </form>
            </>
          )}
          {panel === "free" &&
            free.map((l) => (
              <button key={l.code} onClick={() => open("owner", l)}>
                {l.code} · {l.name} · {l.project}
              </button>
            ))}
          {lead && (
            <>
              <Link prefetch={false} onNavigate={remember} href={url(lead)}>
                {lead.name} · {lead.code}
              </Link>
              {panel === "phone" &&
                lead.phone.map((v, i) => (
                  <a key={i} href={"tel:" + v.replace(/[^\d+]/g, "")}>
                    {v}
                  </a>
                ))}
              {panel === "pin" && <p>{lead.pin}</p>}
              {panel === "phone" && (
                <>
                  {lead.person && <strong>{lead.person}</strong>}
                  {lead.phone.map((v, i) => (
                    <button
                      key={i}
                      onClick={async (e) => {
                        const b = e.currentTarget;
                        try {
                          await navigator.clipboard.writeText(v);
                          b.textContent = "Скопійовано";
                        } catch {
                          fail("Виділіть номер і скопіюйте його вручну.");
                        }
                      }}
                    >
                      Скопіювати {v}
                    </button>
                  ))}
                  {!archived && (
                    <button
                      onClick={() => {
                        open("task", lead);
                        setCall(true);
                      }}
                    >
                      Запланувати дзвінок
                    </button>
                  )}
                </>
              )}
              {panel === "actions" && archived && (
                <button onClick={() => open("restore", lead)}>
                  Повернути в роботу
                </button>
              )}
              {panel === "priority" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(new FormData(e.currentTarget), lead, "list-priority");
                  }}
                >
                  <select
                    aria-label="Пріоритет"
                    name="priority"
                    defaultValue={lead.priority}
                  >
                    {Object.entries(labels.priority).map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                  {submit}
                </form>
              )}
              {(panel === "archive" || panel === "restore") && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(new FormData(e.currentTarget), lead, panel);
                  }}
                >
                  {panel === "archive" && (
                    <>
                      <label>
                        Причина
                        <select required defaultValue="" name="reason">
                          <option value="">Оберіть причину</option>
                          <option value="temporary">
                            Тимчасово · зберегти етап
                          </option>
                          {lead.stage === "won" ? (
                            <option value="completed">Завершено</option>
                          ) : (
                            <>
                              <option value="lost">Втрачена</option>
                              <option value="duplicate">
                                Дубль · втрачена
                              </option>
                              <option value="test">Тестова · втрачена</option>
                              <option value="spam">Спам</option>
                              <option value="wrong_contact">
                                Помилковий контакт · втрачена
                              </option>
                              <option value="non_target">
                                Нецільова · втрачена
                              </option>
                            </>
                          )}
                        </select>
                      </label>
                      <label>
                        Коментар
                        <textarea name="note" maxLength={500} />
                      </label>
                    </>
                  )}
                  <button className={s.primary}>
                    {panel === "archive" ? "Архівувати" : "Відновити заявку"}
                  </button>
                </form>
              )}
              {panel === "actions" && !archived && (
                <>
                  <button onClick={() => open("tasks", lead)}>
                    Завдання · {lead.tasks.length}
                  </button>
                  <button onClick={() => open("note", lead)}>
                    Додати нотатку
                  </button>
                  <button onClick={() => open("priority", lead)}>
                    Пріоритет · {labels.priority[lead.priority]}
                  </button>
                  <button onClick={() => open("archive", lead)}>
                    Архівувати заявку
                  </button>
                  <button onClick={() => open("owner", lead)}>
                    Відповідальний
                  </button>
                  <Link
                    prefetch={false}
                    onNavigate={remember}
                    href={url(lead) + "?section=chat"}
                  >
                    Спільний чат
                  </Link>
                </>
              )}
              {panel === "owner" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(new FormData(e.currentTarget), lead, "list-owner");
                  }}
                >
                  <select
                    aria-label="Відповідальний"
                    name="owner"
                    defaultValue={lead.owner}
                  >
                    <option value="">Не призначено</option>
                    {lead.owner && !owners.some((o) => o.id === lead.owner) && (
                      <option value={lead.owner}>
                        Поточний відповідальний
                      </option>
                    )}
                    {ownerOptions}
                  </select>
                  {submit}
                </form>
              )}
              {panel === "stage" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(new FormData(e.currentTarget), lead, "list-stage");
                  }}
                >
                  <select
                    aria-label="Етап"
                    name="status"
                    value={stage}
                    onChange={(e) => setStage(e.target.value)}
                  >
                    {stagesOptions}
                  </select>
                  <CloseFields
                    status={stage}
                    previous={lead.stage}
                    amount={lead.deal}
                    currency={lead.dealCurrency || lead.currency}
                    tasks={lead.tasks}
                  />
                  {submit}
                </form>
              )}
              {panel === "note" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    save(d, lead, d.has("pin") ? "agreement" : "note");
                  }}
                >
                  <textarea
                    name="body"
                    aria-label="Нотатка"
                    rows={4}
                    maxLength={4000}
                    required
                  />
                  <label>
                    <input type="checkbox" name="pin" /> Закріпити як
                    домовленість
                  </label>
                  {submit}
                </form>
              )}
              {panel === "tasks" && (
                <>
                  {lead.tasks
                    .filter((t) => mode !== 2 || t.owner === actor)
                    .sort(
                      (a, b) =>
                        Number(b.id === task?.id) - Number(a.id === task?.id),
                    )
                    .map((t) => (
                      <section key={t.id}>
                        <strong>{t.title}</strong>
                        <small>
                          {when(t.due)} · {t.owner}
                        </small>
                        <button onClick={() => open("task", lead, t)}>
                          Змінити
                        </button>{" "}
                        <button onClick={() => finish(lead, t)}>
                          Виконано
                        </button>
                      </section>
                    ))}
                  <button onClick={() => open("task", lead)}>
                    ＋ Додати завдання
                  </button>
                </>
              )}
              {panel === "task" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(
                      new FormData(e.currentTarget),
                      lead,
                      task ? "edit" : "create",
                      task,
                    );
                  }}
                >
                  <label>
                    Завдання
                    <input
                      name="title"
                      defaultValue={
                        task?.title || (call ? "Зателефонувати" : "")
                      }
                      maxLength={300}
                      required
                    />
                  </label>
                  <label>
                    Виконавець
                    <select
                      name="owner"
                      defaultValue={
                        task?.owner ||
                        owners.find((o) => o.id === lead.owner)?.name ||
                        actor
                      }
                    >
                      {[
                        ...new Set([
                          ...owners.map((o) => o.name),
                          task?.owner || actor,
                        ]),
                      ].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Строк за Києвом
                    <input
                      type="datetime-local"
                      name="due"
                      required
                      defaultValue={
                        task ? fieldTime(task.due) : tomorrow + "T10:00"
                      }
                    />
                  </label>
                  {submit}
                </form>
              )}
            </>
          )}
        </fieldset>
        {error && (
          <p role="alert" className={s.late}>
            {error}
          </p>
        )}
      </dialog>
    </main>
  );
}
