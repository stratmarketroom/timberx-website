"use client";
import { Editor } from "./card-editor";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { LeadPreview } from "@/lib/admin/lead-preview";
import { changeContacts } from "./contact-action";
import s from "./lead-preview.module.css";
type Contact = NonNullable<LeadPreview["directory"]>["contacts"][number];
const keyOf = (c: Contact) =>
  c.type === "phone"
    ? c.value.replace(/\D/g, "").replace(/^(0\d{9})$/, "38$1")
    : c.value.toLowerCase().trim();
const name = (type: string) => (type === "email" ? "Email" : "Телефон");
export function ContactPanel({ card }: { card: LeadPreview }) {
  const { contacts, draft, version } = card.directory!;
  const [dialog, setDialog] = useState<{
    c: Contact;
    op: "hide" | "restore" | "primary";
    version: string | null;
  }>();
  const modal = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const router = useRouter();
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener("focus", refresh);
    const channel = new BroadcastChannel("timberx-demo-contacts");
    channel.onmessage = refresh;
    return () => {
      channel.close();
      window.removeEventListener("focus", refresh);
    };
  }, [router]);
  const active = contacts.filter((c) => !c.hidden);
  const hidden = contacts.filter((c) => c.hidden);
  const email = active.filter((c) => c.type === "email");
  const same = (c: Contact) => active.filter((x) => x.type === c.type);
  const c = dialog?.c,
    op = dialog?.op;
  const alternatives = c ? same(c).filter((x) => keyOf(x) !== keyOf(c)) : [];
  const needsChoice =
    c &&
    same(c).some((x) => x.primary && keyOf(x) === keyOf(c)) &&
    alternatives.length > 0;
  function open(c: Contact, op: "hide" | "restore" | "primary") {
    setError("");
    setNotice("");
    setDialog({ c, op, version });
    modal.current?.showModal();
  }
  function run(data: FormData, action: string) {
    if (card.readOnly) return;
    data.set("op", action);
    data.set("version", (dialog ? dialog.version : version) || "");
    if (c) data.set("target", c.id);
    setNotice("");
    setError("");
    start(async () => {
      const msg = await changeContacts(card.code, data);
      if (msg) {
        setError(msg);
        return;
      }
      modal.current?.close();
      setDialog(undefined);
      setNotice(
        (
          {
            hide: "Контакт вилучено з усіх заявок клієнта.",
            restore:
              "Контакт відновлено. За потреби знову виберіть його в чернетці.",
            primary: "Основний контакт змінено.",
            recipients: "Адресатів чернетки збережено.",
            validate: "Вибрані адреси перевірено. Нічого не надсилали.",
          } as Record<string, string>
        )[action],
      );
      if (action !== "validate") {
        router.refresh();
        const bc = new BroadcastChannel("timberx-demo-contacts");
        bc.postMessage("refresh");
        bc.close();
      }
    });
  }
  return (
    <div className={s.directory}>
      <Editor card={card} op="add" />
      <p className={s.caption}>
        Спільні для всіх заявок клієнта. Зміни не впливають на історію
        листування.
      </p>
      {notice && <p role="status">{notice}</p>}
      {error && !dialog && <p role="alert">{error}</p>}
      {["email", "phone"].map((type) => {
        const rows = active.filter((x) => x.type === type);
        const primaries = rows.filter((x) => x.primary).length;
        return (
          <section className={s.event} key={type}>
            <h3>{name(type)}</h3>
            {!rows.length && <small>Активних контактів немає.</small>}
            {rows.length > 0 && primaries !== 1 && (
              <p className={s.error}>
                {primaries
                  ? "Кілька основних контактів"
                  : "Основний контакт не визначено"}
              </p>
            )}
            {rows.map((x) => (
              <div key={x.id} className={s.contactLine}>
                <div>
                  <b>{x.value}</b>{" "}
                  {x.primary && primaries === 1 && (
                    <span className={s.badge}>Основний</span>
                  )}
                  <div>
                    <small>{x.label}</small>
                  </div>
                </div>
                {!card.archived && (
                  <div className={s.row}>
                    <Editor card={card} op="label" id={x.id} value={x.label} />
                    {(!x.primary || primaries !== 1) && (
                      <button
                        disabled={pending || card.readOnly}
                        onClick={() => open(x, "primary")}
                      >
                        Зробити основним
                      </button>
                    )}
                    <button
                      disabled={pending || card.readOnly}
                      className={s.removeContact}
                      onClick={() => open(x, "hide")}
                    >
                      Видалити
                    </button>
                  </div>
                )}
              </div>
            ))}
          </section>
        );
      })}
      {active
        .filter((x) => !["email", "phone"].includes(x.type))
        .map((x) => (
          <p key={x.id}>
            {x.type === "telegram" ? "Telegram" : x.type === "viber" ? "Viber" : x.type === "whatsapp" ? "WhatsApp" : x.type} · {x.type==="telegram" && /^-?\d+$/.test(x.value) ? "ID " : ""}{x.value}
          </p>
        ))}
      {!!hidden.length && (
        <details className={s.event}>
          <summary>Вилучені контакти · {hidden.length}</summary>
          {hidden.map((x) => (
            <div key={x.id} className={s.contactLine}>
              <div>
                <b>{x.value}</b>
                <div>
                  <small>{x.label}</small>
                </div>
              </div>
              {!card.archived && (
                <button disabled={pending || card.readOnly} onClick={() => open(x, "restore")}>
                  Відновити
                </button>
              )}
            </div>
          ))}
        </details>
      )}
      {!card.archived && (
        <form
          key={JSON.stringify([version, draft])}
          className={s.event}
          onSubmit={(e) => {
            e.preventDefault();
            const button = (e.nativeEvent as SubmitEvent)
              .submitter as HTMLButtonElement;
            run(new FormData(e.currentTarget), button?.value || "recipients");
          }}
        >
          <h3>Адресати чернетки · {card.code}</h3>
          <small>Можна обрати кілька адрес. Лист не надсилається.</small>
          {email.map((x) => (
            <label key={x.id}>
              <input
                type="checkbox"
                disabled={card.readOnly}
                name="ids"
                value={x.id}
                defaultChecked={draft.includes(x.id)}
              />{" "}
              {x.value}
            </label>
          ))}
          {email.length ? (
            <div className={s.row}>
              <button value="recipients" disabled={pending || card.readOnly}>
                Зберегти вибір
              </button>
              <button value="validate" disabled={pending || card.readOnly}>
                Перевірити адресатів
              </button>
            </div>
          ) : (
            <p>Немає доступних email.</p>
          )}
        </form>
      )}
      <dialog
        aria-labelledby="contact-question"
        ref={modal}
        onClose={() => setDialog(undefined)}
        onCancel={(e) => {
          if (pending) e.preventDefault();
        }}
      >
        {c && op && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(new FormData(e.currentTarget), op);
            }}
          >
            <h2 id="contact-question">
              {op === "hide"
                ? c.type === "email"
                  ? "Видалити email?"
                  : "Видалити телефон?"
                : op === "restore"
                  ? "Відновити контакт?"
                  : "Зробити основним?"}
            </h2>
            <p>
              <b>{c.value}</b>
              <br />
              {c.label}
            </p>
            {op === "hide" ? (
              <>
                <p>
                  Контакт зникне з усіх заявок і чернеток цього клієнта. Його
                  можна буде відновити. Історія листування збережеться.
                </p>
                <small>
                  {c.type === "email"
                    ? "Дані в Leeloo не зміняться."
                    : "Окремі канали Viber та WhatsApp залишаться активними."}
                </small>
                {needsChoice && (
                  <label>
                    Новий основний контакт
                    <select name="replacement" required defaultValue="">
                      <option value="">Оберіть контакт</option>
                      {alternatives.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.value} · {x.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            ) : op === "restore" ? (
              <>
                <p>
                  Контакт знову буде доступний в усіх заявках. Чернетки
                  залишаться без змін.
                </p>
                <label>
                  <input type="checkbox" name="primary" /> Зробити основним
                </label>
              </>
            ) : (
              <p>Вибір діятиме для всіх заявок цього клієнта.</p>
            )}
            {error && <p role="alert">{error}</p>}
            <div className={s.row}>
              <button
                type="button"
                disabled={pending || card.readOnly}
                onClick={() => modal.current?.close()}
              >
                Скасувати
              </button>
              <button
                className={op === "hide" ? s.removeContact : ""}
                disabled={pending || card.readOnly}
              >
                {op === "hide"
                  ? "Видалити"
                  : op === "restore"
                    ? "Відновити"
                    : "Підтвердити"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
