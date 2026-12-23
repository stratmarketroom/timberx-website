"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ListLead as Lead } from "@/lib/admin/lead-list";
import { kyivDateKey, kyivTimeZone } from "@/lib/admin/kyiv-time";
import { logoutAdmin } from "./actions";
import { saveWork } from "./[publicId]/work-action";
import { saveCard } from "./[publicId]/card-action";
import s from "./lead-list.module.css";
type Task = Lead["tasks"][number];
type Props = {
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
const empty = { stage: "", owner: "", city: "", hot: false, missing: false };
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
};
export function LeadList({
  items,
  owners,
  role,
  actor,
  initialTime,
  stages,
}: Props) {
  const router = useRouter();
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
  const dialog = useRef<HTMLDialogElement>(null);
  function open(key: keyof typeof names, l?: Lead, t?: Task) {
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
  const free = items.filter((l) => !l.owner);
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
      (filters.hot && l.priority !== "hot") ||
      (filters.missing && !missing(l))
    )
      return [];
    const found =
      [l.code, l.name, l.person, l.project, l.city, ...l.email, ...l.phone]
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
        if (op.startsWith("list-")) {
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
          const problem = await saveWork(l.code, data);
          if (problem) return fail(problem);
        }
        close();
        tell(message);
        router.refresh();
      } catch {
        fail("Збереження не підтверджено. Оновіть сторінку.");
      }
    });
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
      <div className={s.wrap}>
        <div className={s.line}>
          <h1>Заявки</h1>
          <Link className={s.primary} href="/admin/leads/new/">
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
        {Object.values(filters).some(Boolean) && (
          <button onClick={() => filter(empty)}>Скинути фільтри ×</button>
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
          <div className={s.head}>
            <span>Клієнт / проєкт</span>
            <span>Етап</span>
            <span>Сума</span>
            <span>Завдання</span>
            <span>Зв’язок</span>
          </div>
          {shown.map((l) => {
            const t = l.tasks[0],
              source = originals.get(l.code)!;
            return (
              <article key={l.code + (mode === 2 ? t.id : "")}>
                <div className={s.person}>
                  <a href={url(l)}>
                    <strong>{l.name}</strong> <small>{l.code}</small>
                    <span>
                      {l.project} ·{" "}
                      {owners.find((o) => o.id === l.owner)?.name ||
                        (l.owner ? "Призначено" : "Не призначено")}
                    </span>
                  </a>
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
                  className={s.stage}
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
                      ({ UAH: "₴", USD: "$", EUR: "€" }[l.currency] ||
                        l.currency)}
                </strong>
                <button
                  className={s.task}
                  onClick={() => open(t ? "tasks" : "task", source, t)}
                >
                  {t ? (
                    <>
                      <strong>{t.title}</strong>
                      <small className={late(t) ? s.late : ""}>
                        {when(t.due)}
                        {t.owner !== actor ? " · " + t.owner : ""}
                        {l.tasks.length > 1
                          ? " · +" + (l.tasks.length - 1)
                          : ""}
                      </small>
                    </>
                  ) : (
                    "＋ Додати завдання"
                  )}
                </button>
                <div className={s.actions}>
                  <a
                    aria-label={"Чат " + l.code}
                    className={l.unread ? s.unread : ""}
                    href={url(l) + "?section=chat"}
                  >
                    <Icon name="chat" />
                    {l.unread || ""}
                  </a>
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
          })}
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
        <fieldset disabled={busy} key={panel + lead?.version + task?.id}>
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
              <a href="?view=kanban">Дошка</a>
              <a href="?archive=archived">Архів</a>
              <a href="?view=list">Попередній список</a>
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
                    hot: data.has("hot"),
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
                <label>
                  <input
                    name="hot"
                    type="checkbox"
                    defaultChecked={filters.hot}
                  />{" "}
                  Гарячі
                </label>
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
              <a href={url(lead)}>
                {lead.name} · {lead.code}
              </a>
              {panel === "phone" &&
                lead.phone.map((v, i) => (
                  <a key={i} href={"tel:" + v.replace(/[^\d+]/g, "")}>
                    {v}
                  </a>
                ))}
              {panel === "pin" && <p>{lead.pin}</p>}
              {panel === "actions" && (
                <>
                  <button onClick={() => open("tasks", lead)}>
                    Завдання · {lead.tasks.length}
                  </button>
                  <button onClick={() => open("note", lead)}>
                    Додати нотатку
                  </button>
                  <button onClick={() => open("owner", lead)}>
                    Відповідальний
                  </button>
                  <a href={url(lead) + "?section=chat"}>Спільний чат</a>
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
                    defaultValue={lead.stage}
                  >
                    {stagesOptions}
                  </select>
                  <small>
                    Зміна етапу залишає завдання відкритими. Суму угоди можна
                    вказати в картці.
                  </small>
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
                        <button
                          onClick={() =>
                            save(new FormData(), lead, "finish", t)
                          }
                        >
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
                      defaultValue={task?.title}
                      maxLength={300}
                      required
                    />
                  </label>
                  <label>
                    Виконавець
                    <select name="owner" defaultValue={task?.owner || actor}>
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
                      defaultValue={fieldTime(task?.due ?? now + 3600000)}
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
