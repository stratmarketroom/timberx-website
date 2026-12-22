"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  accepted,
  chatKey,
  delivered,
  failed,
  refused,
  type ChatCommand,
} from "@/lib/admin/chat-model";
import type { LeadPreview } from "@/lib/admin/lead-preview";
import { checkOrSend } from "./review-access";
import { syncCardChat } from "./review-access";
import { chatAction } from "./chat-action";
import s from "./lead-preview.module.css";
const listen = (cb: () => void) => {
  window.addEventListener("tx-draft", cb);
  return () => window.removeEventListener("tx-draft", cb);
};
const save = (key: string, value: string) => {
  if (value) sessionStorage.setItem(key, value);
  else sessionStorage.removeItem(key);
  window.dispatchEvent(new Event("tx-draft"));
};
export function ChatPanel({
  card,
  initial,
  openMail,
}: {
  openMail: (address: string, subject: string) => void;
  card: LeadPreview;
  initial: string;
}) {
  const { accounts, entries, pilot, canMark, canSync, actor } = card.chat!;
  const attempt = useRef<{ id: string; time: number; signature?: string }>(
    null,
  );
  const writable = (id: string) =>
    !pilot || !!accounts.find((a) => a.id === id)?.destination;
  const router = useRouter();
  const account = (id: string) => accounts.find((a) => a.id === id);
  const last = entries.findLast(
    (m) => m.incoming && account(m.account) && writable(m.account),
  );
  const [to, setTo] = useState(
    initial
      ? account(initial)?.id || ""
      : last?.account ||
          accounts.find((a) => a.channel !== "Email")?.id ||
          accounts[0]?.id ||
          "",
  );
  const [filter, setFilter] = useState(
    account(initial)?.channel === "Email" ? "Email" : "",
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [incoming, setIncoming] = useState(
    accounts.find((a) => a.channel !== "Email")?.id || "",
  );
  const [reject, setReject] = useState(false);
  const [pending, setPending] = useState<ChatCommand>();
  const modal = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    log = useRef<HTMLDivElement>(null);
  const selected = account(to);
  const key =
    (pilot ? "tx:pilot:chat:" : "tx:demo:chat:") +
    JSON.stringify([actor, card.code, to]);
  const text = useSyncExternalStore(
    listen,
    () => sessionStorage.getItem(key) || "",
    () => "",
  );
  const visible = entries.filter((m) => !filter || m.channel === filter);
  const unread = visible.filter(
    (m) => m.unread && (pilot || !m.email) && account(m.account),
  );
  const end = useRef(true);
  const lastKey = visible.at(-1)?.id;
  useEffect(() => {
    const el = log.current;
    if (el && end.current) el.scrollTop = el.scrollHeight;
  }, [filter, lastKey]);
  const link = (project: string, id: string) =>
    "/admin/leads/" +
    encodeURIComponent(project) +
    (pilot
      ? "/?view=pilot&section=chat&reply="
      : "/?view=preview&section=chat&reply=") +
    encodeURIComponent(id) +
    "#communication";
  function pick(id: string) {
    setTo(id);
    setError("");
    setNotice("");
    setReject(false);
    if (filter) setFilter(account(id)?.channel || "");
    input.current?.focus();
  }
  async function checkReply(command: ChatCommand, send: boolean) {
    const target = account(command.account);
    if (
      !target?.destination ||
      !card.directory ||
      !attempt.current ||
      command.account !== to ||
      command.body !== text
    )
      throw Error("changed");
    return checkOrSend(
      card.code,
      {
        to: [target.destination],
        files: [],
        subject: "",
        body: "",
        messenger: text,
        links: "",
        days: 7,
      },
      card.directory.version,
      attempt.current,
      send,
    );
  }
  async function refresh() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setNotice(await syncCardChat(card.code));
      router.refresh();
    } catch {
      setError("Оновлення недоступне. Збережена історія залишається в картці.");
    } finally {
      setBusy(false);
    }
  }
  async function confirmAction(command: ChatCommand, time = 0) {
    if (!card.readOnly && pilot && command.op === "send") {
      setBusy(true);
      setNotice("");
      setError("");
      try {
        attempt.current = { id: command.id, time };
        const check = await checkReply(command, false);
        if ("error" in check) {
          setError(check.error);
          return;
        }
        attempt.current.signature = check.signature;
      } catch {
        setError("Перевірте одержувача та текст.");
        return;
      } finally {
        setBusy(false);
      }
    }
    setPending(command);
    setError("");
    modal.current?.showModal();
  }
  async function run(commands: ChatCommand[]) {
    if (card.readOnly || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      for (const command of commands) {
        if (pilot && command.op === "send") {
          const result = await checkReply(command, true);
          if ("error" in result) {
            setError(result.error);
            router.refresh();
            return;
          }
          if (result.accepted) {
            save(key, "");
            end.current = true;
            setNotice(result.notice + " · доставку ще не підтверджено.");
          } else setError(result.notice + " Чернетку збережено.");
          continue;
        }
        const error = await chatAction(card.code, command);
        if (error) {
          setError(error);
          router.refresh();
          return;
        }
        if (command.op === "send") {
          if (command.status === refused)
            setError("Передачу відхилено. Чернетку збережено.");
          else {
            save(key, "");
            setNotice("Передано в демо. Доставку ще не підтверджено.");
          }
          setReject(false);
          end.current = true;
        }
        if (command.op === "incoming")
          setNotice(
            "Нове вхідне · " +
              account(command.account)?.channel +
              ". Канал відповіді не змінено.",
          );
        if (command.op === "assign")
          setNotice("Повідомлення прив’язано до " + card.code);
      }
      router.refresh();
      const bc = new BroadcastChannel("tx-chat-demo");
      bc.postMessage("refresh");
      bc.close();
    } catch {
      setError("Статус невідомий. Перевірте історію перед повторною спробою.");
    } finally {
      modal.current?.close();
      setPending(undefined);
      setBusy(false);
    }
  }
  return (
    <div className={s.thread}>
      <div className={s.row}>
        <h2>Спільний чат · {card.name}</h2>
        <small>Усі заявки · за Києвом</small>
        {canSync && !card.archived && (
          <button disabled={busy} onClick={refresh}>
            Оновити з Leeloo
          </button>
        )}
      </div>
      <div className={s.filters}>
        {[
          "",
          ...new Set([
            ...accounts.map((a) => a.channel),
            ...entries.map((m) => m.channel),
          ]),
        ].map((f) => {
          const count = entries.filter(
            (m) => m.unread && (!f || m.channel === f),
          ).length;
          return (
            <button
              key={f}
              disabled={busy}
              aria-pressed={filter === f}
              onClick={() => {
                end.current = true;
                setFilter(f);
                if (f && selected?.channel !== f)
                  setTo(accounts.find((a) => a.channel === f)?.id || "");
                setReject(false);
                setError("");
                setNotice("");
              }}
            >
              {f || "Усі канали"}
              {count ? " · " + count : ""}
            </button>
          );
        })}
      </div>
      {canMark && !card.archived && !!unread.length && (
        <button
          disabled={busy}
          onClick={() =>
            run(
              [...new Set(unread.map((m) => m.account))].flatMap((id) => {
                const ids = unread
                  .filter((m) => m.account === id)
                  .map((m) => m.id);
                return Array.from(
                  { length: Math.ceil(ids.length / 500) },
                  (_, i) =>
                    ({
                      op: "read",
                      id: "read",
                      account: id,
                      ids: ids.slice(i * 500, i * 500 + 500),
                    }) as ChatCommand,
                );
              }),
            )
          }
        >
          Позначити прочитаними · {unread.length}
        </button>
      )}
      <div
        className={s.messages}
        ref={log}
        role="log"
        tabIndex={0}
        aria-label="Повідомлення клієнта"
        onScroll={(e) => {
          const el = e.currentTarget;
          end.current = el.scrollHeight - el.scrollTop - el.clientHeight < 45;
        }}
      >
        {!visible.length && <p>У цьому каналі ще немає повідомлень.</p>}
        {visible.map((m) => {
          const a = account(m.account),
            project = card.projects.find((p) => p.code === m.project);
          const other = project && project.code !== card.code;
          return (
            <article
              className={m.incoming ? s.inbound : s.outbound}
              key={chatKey(m.account, m.id)}
            >
              <div className={s.row}>
                <strong>
                  {m.author} · {m.channel}
                </strong>
                <small>{m.time}</small>
              </div>
              {m.subject && <strong>{m.subject}</strong>}
              {m.unread && <span className={s.badge}>Нове</span>}
              <p>{m.body}</p>
              <small>
                {project ? project.code + " · " + project.title : "Без заявки"}
                {!m.incoming && a ? " · Для " + a.recipient : ""}
              </small>
              <div className={s.row}>
                {other && (
                  <Link prefetch={false} href={link(project.code, m.account)}>
                    Перейти до {project.code} →
                  </Link>
                )}
                {canMark &&
                  !project &&
                  (pilot || !m.email) &&
                  a &&
                  m.incoming &&
                  !card.archived && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        confirmAction({
                          op: "assign",
                          account: m.account,
                          id: m.id,
                          body: m.body,
                        })
                      }
                    >
                      Прив’язати до {card.code}
                    </button>
                  )}
                {m.email && a && !other && !card.archived && (
                  <button onClick={() => openMail(a.recipient, m.subject)}>
                    Відповісти на лист
                  </button>
                )}
                {!m.email &&
                  m.incoming &&
                  a &&
                  writable(a.id) &&
                  !other &&
                  !card.archived && (
                    <button disabled={busy} onClick={() => pick(m.account)}>
                      Відповісти
                    </button>
                  )}
                {m.status && (
                  <span
                    className={
                      [failed, refused].includes(m.status) ? s.error : s.badge
                    }
                  >
                    {m.status}
                  </span>
                )}
                {!pilot &&
                  !m.email &&
                  m.status === accepted &&
                  !other &&
                  !card.archived && (
                    <details>
                      <summary>Статус · демо</summary>
                      {[delivered, failed].map((status) => (
                        <button
                          key={status}
                          disabled={busy}
                          onClick={() =>
                            run([
                              {
                                op: "status",
                                account: m.account,
                                id: m.id,
                                status,
                              },
                            ])
                          }
                        >
                          {status}
                        </button>
                      ))}
                    </details>
                  )}
              </div>
            </article>
          );
        })}
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {card.archived ? (
        <p>Архівна заявка · тільки перегляд</p>
      ) : !accounts.length ? (
        <p>Немає підключених каналів Leeloo.</p>
      ) : (
        <>
          <div className={s.row}>
            <h3>Відповідь · {card.code}</h3>
            <details>
              <summary>Змінити заявку</summary>
              {card.projects
                .filter((p) => !p.archived && p.code !== card.code)
                .map((p) => (
                  <Link key={p.code} href={link(p.code, to)} prefetch={false}>
                    {p.code} · {p.title}
                  </Link>
                ))}
            </details>
          </div>
          <label>
            Канал та одержувач
            <select
              disabled={busy}
              value={to}
              onChange={(e) => pick(e.target.value)}
            >
              {!selected && (
                <option value="" disabled>
                  Канал недоступний для відповіді
                </option>
              )}
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.channel} · {a.recipient}
                </option>
              ))}
            </select>
          </label>
          {!selected || !writable(to) ? (
            <p>Для цього каналу доступний лише перегляд історії.</p>
          ) : selected.channel === "Email" ? (
            <button
              className={s.reply}
              onClick={() => openMail(selected.recipient, "")}
            >
              Написати лист
            </button>
          ) : (
            <>
              <textarea
                disabled={busy || !selected}
                aria-label="Відповідь клієнту"
                ref={input}
                rows={3}
                value={text}
                maxLength={2000}
                placeholder="Напишіть повідомлення…"
                onChange={(e) => save(key, e.target.value)}
              />
              <small>
                {actor} · {text.length}/2000 ·{" "}
                {text
                  ? "Чернетка у цій вкладці"
                  : pilot
                    ? card.canSend
                      ? "Через Leeloo"
                      : "Надсилання вимкнено"
                    : "Демо без надсилання"}
              </small>
              <div className={s.row}>
                <button
                  className={s.reply}
                  disabled={busy || !selected || !text.trim()}
                  onClick={() =>
                    confirmAction(
                      {
                        op: "send",
                        id: crypto.randomUUID(),
                        account: to,
                        body: text,
                        status: reject ? refused : accepted,
                      },
                      Date.now(),
                    )
                  }
                >
                  Переглянути відповідь
                </button>
                {selected?.fallback &&
                  (pilot ? (
                    <a
                      href={selected.fallback}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Відкрити в Leeloo ↗
                    </a>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() => {
                        setPending(undefined);
                        modal.current?.showModal();
                      }}
                    >
                      Відкрити в Leeloo ↗
                    </button>
                  ))}
              </div>
              {!pilot && (
                <details>
                  <summary>Перевірити вхідне або відмову</summary>
                  <label>
                    Вхідний канал
                    <select
                      value={incoming}
                      onChange={(e) => setIncoming(e.target.value)}
                    >
                      {accounts
                        .filter((a) => a.channel !== "Email")
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.channel} · {a.recipient}
                          </option>
                        ))}
                    </select>
                  </label>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run([
                        {
                          op: "incoming",
                          account: incoming,
                          id: crypto.randomUUID(),
                          body: "Чи можна погодити дату на п’ятницю?",
                        },
                      ])
                    }
                  >
                    Імітувати вхідне
                  </button>
                  <label>
                    <input
                      type="checkbox"
                      checked={reject}
                      onChange={(e) => setReject(e.target.checked)}
                    />{" "}
                    Імітувати відмову наступної передачі
                  </label>
                </details>
              )}
            </>
          )}
        </>
      )}
      <dialog
        ref={modal}
        aria-labelledby="thread-action"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <h2 id="thread-action">
          {pending?.op === "assign"
            ? "Прив’язати повідомлення?"
            : pending
              ? "Перевірте відповідь"
              : "Перехід у Leeloo · демо"}
        </h2>
        <p>
          {card.code} · {card.title}
        </p>
        <b>
          {account(pending?.account || to)?.channel} ·{" "}
          {account(pending?.account || to)?.recipient}
        </b>
        {pending ? (
          <>
            <p>{pending.body}</p>
            <small>
              {pilot
                ? pending.op === "assign"
                  ? "Повідомлення залишиться у спільному чаті."
                  : card.canSend
                    ? "Повідомлення буде передано через Leeloo."
                    : "Надсилання вимкнено."
                : "Локальне демо · нічого не буде надіслано клієнту."}
            </small>
          </>
        ) : (
          <>
            <p>
              У робочій версії відкриється діалог обраного каналу. Чернетка
              залишиться в CRM.
            </p>
            <small>{selected?.fallback}</small>
          </>
        )}
        <div className={s.row}>
          <button disabled={busy} onClick={() => modal.current?.close()}>
            Закрити
          </button>
          {pending && (
            <button
              className={s.reply}
              disabled={
                busy || (pilot && pending.op === "send" && !card.canSend)
              }
              onClick={() => run([pending])}
            >
              {pending.op === "assign"
                ? "Підтвердити"
                : pilot
                  ? "Надіслати"
                  : "Імітувати надсилання"}
            </button>
          )}
        </div>
      </dialog>
    </div>
  );
}
