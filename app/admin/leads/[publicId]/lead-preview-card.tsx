"use client";
import { SplitContact } from "../linking/frame-contact";
import { LinkChat } from "./link-chat";
import { Editor } from "./card-editor";

import { WorkPanel, PinAction, NoteComposer } from "./work-panel";
import { ContactPanel } from "./contact-panel";
import { MessagePanel, FileTools, FileActions } from "./message-panel";
import { ChatPanel } from "./chat-panel";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { LeadPreview } from "@/lib/admin/lead-preview";
import s from "./lead-preview.module.css";

type Labels = Record<
  "status" | "priority" | "files" | "clients" | "relationships",
  Record<string, string>
>;
const sections = ["Хронологія", "Чат", "Документи", "Контакти"];
const number = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 });
const money = (value: number | null, unit: string) =>
  value === null
    ? "—"
    : number.format(value) + " " + (unit === "UAH" ? "грн" : unit);
function Pair({ name, children }: { name: string; children: ReactNode }) {
  if (children == null || children === "") return null;
  return (
    <div className={s.pair}>
      <span>{name}</span>
      <b>{children}</b>
    </div>
  );
}
function Filters({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className={s.filters}>
      {options.map((option) => (
        <button
          type="button"
          key={option}
          aria-pressed={option === value}
          onClick={() => onChange(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
function History({ card, chat }: { card: LeadPreview; chat: boolean }) {
  const all = chat ? "Усі канали" : "Усі";
  const [filter, setFilter] = useState(all);
  const entries = card.activity.filter((e) => !chat || e.kind === "Чат" || e.kind === "Листи");
  const options = chat
    ? [
        ...new Set([
          ...card.accounts.map((a) => a.type),
          ...entries.map((e) => e.channel),
        ]),
      ]
    : [
        "Листи",
        "Чат",
        "Нотатки",
        "Дзвінки",
        ...(entries.some((e) => e.kind === "Повідомлення")
          ? ["Повідомлення"]
          : []),
      ];
  const rows = entries.filter(
    (e) =>
      filter === all ||
      (filter === "Не доставлено"
        ? e.failed
        : (chat ? e.channel : e.kind) === filter),
  );
  return (
    <>
      <div className={s.row}>
        <h2>{chat ? "Спільний чат" : "Історія взаємодій"}</h2>
        <small>За Києвом · новіші згори</small>
      </div>
      <p className={s.caption}>
        Чат охоплює всі заявки клієнта.{" "}
        {chat
          ? "Показано збережені повідомлення."
          : "Інші записи стосуються " + card.code + "."}
      </p>
      <Filters
        options={[
          all,
          ...options,
          ...(entries.some((e) => e.failed) ? ["Не доставлено"] : []),
        ]}
        value={filter}
        onChange={setFilter}
      />
      {!chat &&
        filter === "Нотатки" &&
        (card.archived ? (
          <p className={s.caption}>
            Заявка в архіві. Додавання нотаток вимкнено.
          </p>
        ) : card.work ? (
          <NoteComposer card={card} />
        ) : (
          <p className={s.caption}>Тут доступний лише перегляд нотаток.</p>
        ))}
      {!rows.length && (
        <p className={s.empty}>Немає записів для цього фільтра.</p>
      )}
      {rows.map((e, i) => (
        <article
          key={i}
          id={e.noteId ? "note-" + e.noteId : undefined}
          className={s.event}
        >
          <div className={s.row}>
            <b
              className={
                e.kind === "Чат"
                  ? s.chat
                  : e.kind === "Нотатки"
                    ? s.note
                    : s.mail
              }
            >
              {e.channel || e.kind}
            </b>
            <small>{e.time}</small>
          </div>
          <h3>{e.title}</h3>
          <small>{e.context}</small>
          {card.work && e.frameRepeat && <SplitContact id={e.frameRepeat} />}
          {e.body && <p>{e.body}</p>}
          {card.work && e.noteId && <PinAction card={card} note={e.noteId} />}
          {e.status && (
            <span className={e.failed ? s.error : s.badge}>{e.status}</span>
          )}
        </article>
      ))}
    </>
  );
}
function Documents({ card, labels }: { card: LeadPreview; labels: Labels }) {
  const [category, setCategory] = useState("Усі");
  const files = card.files.map((f) => ({
    ...f,
    category: labels.files[f.category] || f.category || "Інше",
  }));
  return (
    <>
      <h2>Документи · {card.code}</h2>
      {card.dispatch && card.canEditFiles && !card.archived && (
        <FileTools card={card} labels={labels.files} />
      )}
      {card.bundles.length > 0 && (
        <details>
          <summary>Комплекти · {card.bundles.length}</summary>
          {card.bundles.map((b, i) => (
            <div className={s.event} key={i}>
              <b>
                {b.time} ·{" "}
                {b.revoked
                  ? "Відкликано"
                  : "У реєстрі " +
                    (b.total - b.missing.length) +
                    " із " +
                    b.total}
              </b>
              {b.active && <Editor card={card} op="revoke" id={b.id} value={b.time+" · "+b.names.join(", ")} />}
              {card.dispatch && (
                <>
                  <p>
                    {b.active
                      ? (card.pilotMail ? "Доступ до " : "Доступ у демо до ") +
                        b.until +
                        " за Києвом"
                      : "Доступ завершено"}{" "}
                    · доступно {b.active ? b.total - b.missing.length : 0} із{" "}
                    {b.total}
                  </p>
                  <small>{b.recipients.join(", ")}</small>
                  <details>
                    <summary>Початковий склад</summary>
                    {b.names.map((name, i) => (
                      <p key={i}>{name}</p>
                    ))}
                  </details>
                </>
              )}
              {!!b.missing.length && (
                <p>Відсутні в реєстрі · {b.missing.join(", ")}</p>
              )}
            </div>
          ))}
          <small>Доступність файлів за посиланням не перевірялась.</small>
        </details>
      )}
      <Filters
        options={["Усі", ...new Set(files.map((f) => f.category))]}
        value={category}
        onChange={setCategory}
      />
      {files
        .filter((f) => category === "Усі" || f.category === category)
        .map((f, i) => (
          <div className={s.event} key={i}>
            <div className={s.row}>
              <strong>{f.name}</strong>
              <span className={s.badge}>{f.category}</span>
            </div>
            <small>
              {f.date} · {f.shared ? "Спільний файл клієнта" : card.code}
              {f.size !== null && " · " + number.format(f.size / 1e6) + " МБ"}
            </small>
            {card.dispatch && <FileActions card={card} file={f} />}
            {f.protected && (
              <p className={s.caption}>
                Видалення заблоковано чинним посиланням або комплектом
              </p>
            )}
          </div>
        ))}
      {!files.length && <p className={s.empty}>Документів ще немає.</p>}
    </>
  );
}
function Contacts({ card }: { card: LeadPreview }) {
  return (
    <>
      <h2>Контакти клієнта</h2>
      {card.directory ? (
        <ContactPanel card={card} />
      ) : (
        <>
          {[...new Set(card.contacts.map((c) => c.type))].map((type) => (
            <section className={s.event} key={type}>
              <h3>{type}</h3>
              {card.contacts
                .filter((c) => c.type === type)
                .map((c, i) => (
                  <div key={i}>
                    <div className={s.row}>
                      <b>{c.value}</b>
                      {c.primary && (
                        <span className={c.conflict ? s.error : s.badge}>
                          {c.conflict ? "Кілька основних" : "Основний"}
                        </span>
                      )}
                    </div>
                    {c.label && <small>{c.label}</small>}
                  </div>
                ))}
            </section>
          ))}
          {!card.contacts.length && (
            <p className={s.empty}>Контактів у CRM немає.</p>
          )}
        </>
      )}
      <h3>Канали Leeloo</h3>
      {card.accounts.map((a, i) => (
        <Pair key={i} name={a.type}>
          {a.name || "Без підпису"}
        </Pair>
      ))}
      {!card.accounts.length && <small>Немає прив’язаних каналів.</small>}
      {card.edit && !card.archived && card.chat?.canMark && card.chat.canSync && (
        <LinkChat key={card.code + card.edit.clientId} code={card.code} client={card.edit.clientId} name={card.name} />
      )}
    </>
  );
}
export function LeadPreviewCard({
  data: d,
  pilot,
  primary,
  notice,
  initialChat,
  initialAccount,
  labels: l,
}: {
  data: LeadPreview;
  pilot: boolean;
  primary: boolean;
  notice?: string;
  initialChat: boolean;
  initialAccount: string;
  labels: Labels;
}) {
  const mail = useRef<((address: string, subject: string) => void) | null>(
    null,
  );
  const [historyKey, setHistoryKey] = useState(0);
  const [tab, setTab] = useState(initialChat ? 1 : 0);
  const router = useRouter();
  const live = !!d.chat;
  const unread = d.chat?.entries.filter((m) => m.unread).length || 0;
  useEffect(() => {
    if (!live) return;
    const bc = new BroadcastChannel("tx-chat-demo");
    const refresh = () => router.refresh();
    bc.onmessage = refresh;
    window.addEventListener("focus", refresh);
    return () => {
      bc.close();
      window.removeEventListener("focus", refresh);
    };
  }, [live, router]);
  const route = (code: string) =>
    "/admin/leads/" + encodeURIComponent(code) + "/";
  const status = (code: string) => l.status[code] || code;
  return (
    <main className={s.page}>
      <header>
        <div className={s.row}>
          <span className={s.brand}>
            Timber<i>X</i> <small>CRM</small>
          </span>
          <span>
            {primary
              ? d.archived ? "Архів" : d.readOnly ? "Лише перегляд" : d.canSend ? "Картка заявки" : "Надсилання вимкнено"
              : d.readOnly ? "Пілот · лише перегляд" : d.pilotMail
              ? d.canSend
                ? "Пілот · надсилання ввімкнено"
                : "Пілот · без надсилання"
              : pilot && d.directory && !d.archived
                ? d.work
                  ? "Пілот · нотатки, завдання й контакти"
                  : "Пілот · контакти"
                : pilot && d.work && !d.archived
                  ? "Пілот · нотатки й завдання"
                  : d.work && !pilot
                    ? "Локальне демо · " + d.code
                    : pilot
                      ? "Пілот · лише перегляд"
                      : "Нова картка · лише перегляд"}
          </span>
        </div>
      </header>
      <div className={s.wrap}>
        {notice && <p role="status">{notice}</p>}
        <div className={s.row}>
          <Link prefetch={false} href="/admin/leads/">
            ‹ Заявки
          </Link>
          <details className={s.switcher}>
            <summary>
              {d.name} · {d.code} · Заявки ({d.projects.length})
            </summary>
            <div>
              {d.projects.map((x) => (
                <Link
                  key={x.code}
                  prefetch={false}
                  aria-current={x.code === d.code ? "page" : undefined}
                  href={
                    route(x.code) +
                    (pilot ? "?view=pilot" : "?view=preview") +
                    (tab === 1 && (pilot || live)
                      ? "&section=chat#communication"
                      : "")
                  }
                >
                  <b>
                    {x.code} · {x.title}
                  </b>
                  <small>
                    {x.archived ? "Архів · " : ""}
                    {status(x.status)}
                  </small>
                </Link>
              ))}
            </div>
          </details>
        </div>
        <div className={s.row}>
          <h1>
            {d.title} <span className={s.status}>{status(d.status)}</span>{" "}
            {d.archived && <span className={s.error}>Архів</span>}
          </h1>
          <Link href={route(d.code) + "?view=classic"} prefetch={false} className={s.classic}>
            Попередня картка
          </Link>
        </div>
        <div className={s.meta}>
          <span>{d.owner}</span>
          <Editor card={d} op={d.archived ? "restore" : "archive"} />
          <button onClick={() => setTab(3)}>{d.preferred}</button>
          <span>Остання взаємодія · {d.last || "—"}</span>
        </div>
        {d.archived && (
          <p className={s.banner}>
            Архівна заявка {d.archive && "· " + d.archive}
          </p>
        )}
        {d.readOnly && !d.archived && <p className={s.caption}>Можна підготувати й переглянути повідомлення. Для збереження змін і надсилання відкрийте попередню картку.</p>}
        {d.work && (
          <WorkPanel
            key={d.code}
            card={d}
            showHistory={() => {
              setTab(0);
              setHistoryKey((k) => k + 1);
            }}
          />
        )}
        {d.dispatch && !d.archived && (
          <MessagePanel mail={mail} card={d} labels={l.files} />
        )}
        <div className={s.grid}>
          <div id="communication">
            <nav aria-label="Розділи заявки">
              {sections.map((name, i) => (
                <button
                  key={name}
                  onClick={() => setTab(i)}
                  aria-pressed={tab === i}
                >
                  {name}
                  {i === 1 && unread > 0 ? " · " + unread : ""}
                  {i > 1 && (
                    <span>
                      {" "}
                      · {i === 2 ? d.files.length : d.contacts.length}
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <section className={s.panel}>
              {tab === 1 && d.chat ? (
                <ChatPanel
                  openMail={(address, subject) =>
                    mail.current?.(address, subject)
                  }
                  card={d}
                  initial={initialAccount}
                />
              ) : tab < 2 ? (
                <History
                  key={tab + "-" + historyKey}
                  card={d}
                  chat={tab === 1}
                />
              ) : tab === 2 ? (
                <Documents card={d} labels={l} />
              ) : (
                <Contacts card={d} />
              )}
            </section>
          </div>
          <aside>
            <section className={s.panel}>
              <div className={s.row}><h2>Клієнт</h2><Editor card={d} op="client" labels={l}>Змінити</Editor></div>
              <Pair name="Ім’я">{d.name}</Pair>
              {d.company !== d.name && <Pair name="Компанія">{d.company}</Pair>}
              <Pair name="Тип">{l.clients[d.segment] || d.segment}</Pair>
              <Pair name="Відносини">
                {l.relationships[d.relationship] || d.relationship}
              </Pair>
              <Pair name="Канали">
                {[...new Set(d.accounts.map((a) => a.type))].join(" · ")}
              </Pair>
            </section>
            <section className={s.panel}>
              <div className={s.row}><h2>Заявка {d.code}</h2><Editor card={d} op="project" labels={l}>Змінити</Editor></div>
              <Pair name="Пріоритет">
                {l.priority[d.priority] || d.priority}
              </Pair>
              <Pair name="Напрям">{d.direction}</Pair>
              <Pair name="Тип проєкту">{d.projectType}</Pair>
              <Pair name="Регіон">{d.location}</Pair>
              <Pair name="Масштаб">{d.scale}</Pair>
              <Pair name="Строк">{d.timeline}</Pair>
              <Pair name="Джерело">{d.source}</Pair>
              <Pair name="Створено">{d.created}</Pair>
              <Pair name="Редагування">{d.updated}</Pair>
              <details>
                <summary>Первинний запит</summary>
                {d.original.length
                  ? d.original.map((v, i) => <p key={i}>{v}</p>)
                  : "Первинного запису немає."}
              </details>
            </section>
            <section className={s.panel}>
              <div className={s.row}><h2>Фінанси</h2><Editor card={d} op="finance" labels={l}>Змінити</Editor></div>
              <Pair name="КП">{money(d.proposal, d.proposalCurrency)}</Pair>
              <Pair name="Угода">{money(d.won, d.wonCurrency)}</Pair>
              {d.won !== null &&
                d.proposal !== null &&
                d.wonCurrency &&
                d.wonCurrency === d.proposalCurrency && (
                  <Pair name="Угода мінус КП">
                    {money(d.won - d.proposal, d.wonCurrency)}
                  </Pair>
                )}
              {d.terms !== null && (
                <Pair name="Спецумови">
                  {money(
                    d.terms,
                    d.termsUnit === "percent" ? "%" : d.termsUnit,
                  )}
                </Pair>
              )}
              <small>Суми введено вручну. Спецумови їх не змінюють.</small>
            </section>
            <details className={s.panel}>
              <summary>Технічні дані та журнал</summary>
              <Pair name="Сторінка">{d.sourcePage}</Pair>
              <Pair name="Форма">{d.cta}</Pair>
              {d.work?.log.map((e, i) => (
                <Pair key={"w" + i} name={e.label}>
                  {e.time}
                </Pair>
              ))}
              {d.log.map((e, i) => (
                <Pair key={i} name={e.label}>
                  {e.time}
                </Pair>
              ))}
            </details>
          </aside>
        </div>
      </div>
    </main>
  );
}
