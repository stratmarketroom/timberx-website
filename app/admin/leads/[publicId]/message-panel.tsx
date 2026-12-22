"use client";
import { useImperativeHandle, useEffect, useRef, useState } from "react";
import {
  checkOrSend,
  pilotFile,
  preparePilotFile,
  completePilotFile,
} from "./pilot-message-action";

import { uploadWithTus } from "@/components/admin/lead-file-upload-form";
import { checkUploadBatch } from "@/lib/admin/upload-batch";
import { useRouter } from "next/navigation";
import {
  allowed,
  reviewMessage,
  transition,
  kyiv,
  letterHtml,
  sizeLabel,
  describeFile,
  limit,
  type Draft,
} from "@/lib/admin/message-preview";
import { messageTemplate } from "@/lib/admin/message-template";
import type { LeadPreview } from "@/lib/admin/lead-preview";
import s from "./lead-preview.module.css";
const snippets = [
  [
    "КП",
    "Комерційна пропозиція",
    "Надсилаю комерційну пропозицію для вашого проєкту. Буду рада відповісти на запитання.",
  ],
  [
    "Договір",
    "Договір на погодження",
    "Прошу переглянути договір і перевірити реквізити. Якщо потрібні зміни, напишіть мені.",
  ],
  [
    "Рахунок",
    "Рахунок на оплату",
    "Надсилаю рахунок на оплату. Якщо потрібні додаткові документи, дайте знати.",
  ],
  [
    "Інші матеріали",
    "Матеріали до проєкту",
    "Надсилаю матеріали, про які ми домовилися. Які деталі ви хотіли б обговорити?",
  ],
];
const endpoint = (code: string) =>
  "/admin/leads/" + encodeURIComponent(code) + "/demo-mail/";
async function request(code: string, body: FormData | object) {
  const r = await fetch(endpoint(code), {
    method: "POST",
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Перевірте дані.");
  return data;
}
const toggle = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];
type Props = { card: LeadPreview; labels: Record<string, string> };
export function FileTools({
  card,
  labels,
}: {
  card: LeadPreview;
  labels: Record<string, string>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [queue, setQueue] = useState<File[]>([]);
  return (
    <details className={s.mailbox}>
      <summary>+ Додати файли</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const entries = new FormData(form);
          setBusy(true);
          setNotice("");
          let count = 0;
          try {
            for (const [i, file] of queue.entries()) {
              const data = new FormData();
              data.set("file", file);
              data.set("category", String(entries.get("category" + i)));
              if (card.pilotMail) {
                const check = checkUploadBatch([file]);
                if (check.error || file.size > limit)
                  throw Error(check.error || "Файл перевищує 50 МБ.");
                const [intent] = await preparePilotFile(
                  card.code,
                  { name: file.name, size: file.size, type: file.type },
                  String(data.get("category")),
                );
                await uploadWithTus({ ...intent, file, onProgress: () => {} });
                await completePilotFile(card.code, intent.receipt);
              } else await request(card.code, data);
              count++;
            }
            setNotice("Додано файлів · " + count);
          } catch (err) {
            setNotice(
              "Додано · " +
                count +
                ". " +
                (err instanceof Error ? err.message : "Перевірте файли."),
            );
          } finally {
            if (count) {
              form.reset();
              setQueue([]);
              router.refresh();
            }
            setBusy(false);
          }
        }}
      >
        <small>
          {card.pilotMail
            ? "Файли зберігаються у приватному сховищі CRM."
            : "Лише тестові матеріали. Файли зберігаються в пам’яті локального сервера до перезапуску."}
        </small>
        <input
          aria-label="Обрати файли"
          disabled={busy}
          type="file"
          multiple
          onChange={(e) => setQueue(Array.from(e.target.files || []))}
        />
        {queue.map((f, i) => (
          <label key={i}>
            {f.name} · {sizeLabel(f.size)}
            <select
              disabled={busy}
              name={"category" + i}
              required
              defaultValue=""
            >
              <option value="">Виберіть категорію</option>
              {Object.entries(labels)

                .map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
            </select>
          </label>
        ))}
        {!!queue.length && (
          <button disabled={busy} className={s.cta}>
            {busy ? "Додаємо…" : "Додати до заявки"}
          </button>
        )}
        <p role="status">{notice}</p>
      </form>
    </details>
  );
}
export function FileActions({
  card,
  file,
}: {
  card: LeadPreview;
  file: LeadPreview["files"][number];
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className={s.row}>
      <small>
        Версія {file.version}
        {file.uploaded || card.pilotMail ? "" : " · демозразок"}
      </small>
      {card.pilotMail && !card.readOnly && (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const url = await pilotFile(card.code, file.id, false);
              if (!url) throw Error();
              window.location.assign(url);
            } catch {
              setError("Файл недоступний. Оновіть картку.");
            } finally {
              setBusy(false);
            }
          }}
        >
          Завантажити
        </button>
      )}
      {file.uploaded && (
        <a download={file.name} href={endpoint(card.code) + "?file=" + file.id}>
          Завантажити
        </a>
      )}
      {card.canEditFiles && !file.protected && !card.archived && (
        <button
          className={s.removeContact}
          disabled={busy}
          onClick={async () => {
            if (
              !confirm(
                "Видалити " +
                  file.name +
                  " · v" +
                  file.version +
                  (card.pilotMail
                    ? " із заявки та чернетки?"
                    : " з демозаявки та чернетки?"),
              )
            )
              return;
            setBusy(true);
            try {
              if (card.pilotMail) {
                if (!(await pilotFile(card.code, file.id, true)))
                  throw Error(
                    "Видалення заблоковано. Перевірте чинні посилання й комплекти.",
                  );
              } else await request(card.code, { op: "delete", id: file.id });
              router.refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Не вдалося видалити");
            } finally {
              setBusy(false);
            }
          }}
        >
          Видалити версію
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function MessagePanel({
  card,
  labels,
  mail,
}: Props & { mail: React.Ref<(address: string, subject: string) => void> }) {
  const router = useRouter(),
    dialog = useRef<HTMLDialogElement>(null);
  const channels = card.dispatch!;
  const initial = (): Draft => ({
    subject: "",
    body: "",
    messenger: "",
    links: "",
    days: 7,
    files: [],
    to: card.directory!.draft.filter((id) => channels.some((c) => c.id === id)),
  });
  const [draft, setDraft] = useState(initial),
    [preview, setPreview] = useState(0),
    [mode, setMode] = useState("ok"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [receipt, setReceipt] = useState(""),
    [failed, setFailed] = useState(false),
    [previous, setPrevious] =
      useState<Pick<Draft, "subject" | "body" | "messenger">>();
  const originalDraft = useRef<Draft | null>(null);
  const responses = useRef(new Map<string, Draft>());
  const replyKey = useRef("");
  useImperativeHandle(mail, () => (address: string, subject: string) => {
    const target = channels.find(
      (c) => c.email && c.label === "Email · " + address,
    );
    if (!target || busy || dialog.current?.open) return;
    originalDraft.current = draft;
    replyKey.current = JSON.stringify([target.id, subject]);
    const prior = responses.current.get(replyKey.current);
    setDraft(
      prior
        ? { ...prior, to: [target.id] }
        : {
            ...initial(),
            to: [target.id],
            subject: subject ? "Re: " + subject.replace(/^re:\s*/i, "") : "",
          },
    );
    setPrevious(undefined);
    setPreview(0);
    setError("");
    setMode("ok");
    dialog.current?.showModal();
  });
  const signature = useRef("");
  const attempt = useRef("");
  const files = card.files
    .filter((f) => allowed.includes(f.category))
    .map((f) => ({ ...f, size: f.size ?? 0 }));
  const r = reviewMessage(draft, files, channels);
  const until =
    r.files.length && preview ? kyiv(preview + draft.days * 86400000) : "";
  const version = card.directory!.version;
  const saved = JSON.stringify(card.directory!.draft);
  const rev = JSON.stringify([
    version,
    saved,
    files.map((f) => f.id),
    channels,
  ]);
  const last = useRef({ rev, saved });
  useEffect(() => {
    const bc = new BroadcastChannel("timberx-demo-contacts");
    bc.onmessage = () => router.refresh();
    return () => bc.close();
  }, [router]);
  useEffect(() => {
    if (last.current.rev === rev) return;
    const reset = last.current.saved !== saved;
    const timer = setTimeout(() => {
      last.current = { rev, saved };
      setDraft((old) => ({
        ...old,
        files: old.files.filter((id) => files.some((f) => f.id === id)),
        to: channels
          .filter((c) =>
            c.email && reset
              ? card.directory!.draft.includes(c.id)
              : old.to.includes(c.id),
          )
          .map((c) => c.id),
      }));
      setPreview(0);
    }, 0);
    return () => clearTimeout(timer);
  }, [rev, saved, channels, files, card.directory]);
  function patch(changes: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...changes }));
    setError("");
  }
  async function submitMessage() {
    if (card.readOnly || busy || r.error) return;
    setBusy(true);
    try {
      const response = card.pilotMail
        ? await checkOrSend(
            card.code,
            draft,
            version,
            {
              id: attempt.current,
              time: preview,
              signature: signature.current,
            },
            true,
          )
        : await request(card.code, {
            ...draft,
            op: "simulate",
            requestId: attempt.current,
            mode,
            version,
          });
      if (response.error) throw Error(response.error);
      setReceipt(response.notice);
      setFailed(response.failed);
      setPreview(0);
      setMode("ok");
      setPrevious(undefined);
      if (response.accepted) setDraft({ ...initial(), to: [] });
      dialog.current?.close();
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Перевірте результат у хронології.",
      );
    } finally {
      setBusy(false);
    }
  }
  const textField = (
    field: "subject" | "body" | "messenger" | "links",
    label: string,
  ) => {
    const props = {
      value: draft[field],
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => patch({ [field]: e.target.value }),
    };
    return (
      <label>
        {label}
        {field === "subject" ? (
          <input maxLength={240} {...props} />
        ) : (
          <textarea
            rows={field === "body" ? 4 : 2}
            maxLength={5000}
            {...props}
          />
        )}
      </label>
    );
  };
  const previewHtml = letterHtml(
    messageTemplate,
    draft,
    r.urls,
    until,
    card.pilotMail
      ? "https://www.timberx.com.ua/files/…/"
      : "https://timberx.example.invalid/documents/demo",
    true,
  ).replace('src="https://www.timberx.com.ua/images/', 'src="/images/');
  return (
    <div className={s.mailbox}>
      <div className={s.row}>
        <button
          className={s.cta}
          onClick={() => {
            setPreview(0);
            setError("");
            setMode("ok");
            dialog.current?.showModal();
          }}
        >
          Надіслати повідомлення
        </button>
        <small>
          {card.pilotMail
            ? card.canSend
              ? "Надсилання через Leeloo"
              : "Доступний перегляд без надсилання"
            : "Демо · без реального надсилання"}
        </small>
      </div>
      {receipt && (
        <div role={failed ? "alert" : "status"} className={s.receipt}>
          <b>{card.pilotMail ? "Результат передачі" : "Результат імітації"}</b>
          <p>{receipt}</p>
          {failed && (
            <small>
              Перевірте кожного одержувача. Успішні передачі повторювати не
              потрібно.
            </small>
          )}
        </div>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="mail-title"
        onClose={() => {
          if (!originalDraft.current) return;
          if (draft.to.length) responses.current.set(replyKey.current, draft);
          else responses.current.delete(replyKey.current);
          setDraft(originalDraft.current);
          originalDraft.current = null;
          setPrevious(undefined);
        }}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className={s.row}>
          <h2 id="mail-title">
            {preview ? "Попередній перегляд" : "Надіслати повідомлення"}
          </h2>
          <button disabled={busy} onClick={() => dialog.current?.close()}>
            Закрити ×
          </button>
        </div>
        <small>
          {card.code} · {card.title}
          {!card.pilotMail ? " · Лише імітація" : ""}
        </small>
        {!preview ? (
          <fieldset disabled={busy}>
            <section>
              <h3>Одержувачі Leeloo</h3>
              {channels.map((c) => (
                <label key={c.id}>
                  <input
                    type="checkbox"
                    checked={draft.to.includes(c.id)}
                    onChange={() => patch({ to: toggle(draft.to, c.id) })}
                  />{" "}
                  {c.label}
                </label>
              ))}
              <details>
                <summary>Лише CRM · недоступні для передачі</summary>
                {card
                  .directory!.contacts.filter(
                    (c) => !c.hidden && !channels.some((x) => x.id === c.id ||
                      (card.readOnly && x.email && c.type === "email" &&
                        x.label.toLowerCase() === "email · " + c.value.trim().toLowerCase())),
                  )
                  .map((c) => (
                    <p key={c.id}>
                      {({phone:"Телефон",email:"Email",telegram:"Telegram",viber:"Viber",whatsapp:"WhatsApp"} as Record<string,string>)[c.type] || c.type} · {c.type === "telegram" && /^-?\d+$/.test(c.value) ? "ID " : ""}{c.value}
                    </p>
                  ))}
              </details>
            </section>
            <section>
              <h3>Вставити заготовку</h3>
              <div className={s.filters}>
                {snippets.map(([name, subject, body]) => (
                  <button
                    key={name}
                    onClick={() => {
                      setPrevious({
                        subject: draft.subject,
                        body: draft.body,
                        messenger: draft.messenger,
                      });
                      patch({
                        subject: subject + " · " + card.title,
                        body: "Добрий день!\n\n" + body,
                        messenger:
                          "Добрий день! " +
                          body.split(". ")[0].replace(/[.]$/, "") +
                          ".",
                      });
                    }}
                  >
                    {name}
                  </button>
                ))}
                {previous && (
                  <button
                    onClick={() => {
                      patch(previous);
                      setPrevious(undefined);
                    }}
                  >
                    Скасувати вставку
                  </button>
                )}
              </div>
              {(r.email || !r.recipients.length) && (
                <>
                  {textField("subject", "Тема листа")}
                  {textField("body", "Текст листа")}
                </>
              )}
              {r.chat && textField("messenger", "Текст для месенджерів")}
            </section>
            <section>
              <h3>Документи · {sizeLabel(r.bytes)} із 50 МБ</h3>
              {files.map((f) => (
                <label key={f.id}>
                  <input
                    type="checkbox"
                    checked={draft.files.includes(f.id)}
                    onChange={() => patch({ files: toggle(draft.files, f.id) })}
                  />{" "}
                  {labels[f.category]} · {describeFile(f)}
                </label>
              ))}
              {!files.length && (
                <small>Додайте файли у вкладці «Документи».</small>
              )}
              {r.bytes > limit ? (
                <p role="alert">
                  Зніміть вибір файлів понад ліміт і додайте зовнішнє посилання.
                </p>
              ) : (
                !!r.files.length && (
                  <label>
                    Строк доступу, днів
                    <select
                      value={draft.days}
                      onChange={(e) => patch({ days: Number(e.target.value) })}
                    >
                      {[1, 3, 7, 14, 30].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                )
              )}
              {textField(
                "links",
                "Зовнішні посилання · HTTPS, по одному в рядку",
              )}
            </section>
            {error && <p role="alert">{error}</p>}
            <button
              className={s.cta}
              disabled={busy}
              onClick={async () => {
                if (r.error) {
                  setError(r.error);
                  return;
                }
                attempt.current = crypto.randomUUID();
                const time = Date.now();
                if (card.pilotMail && !card.readOnly) {
                  setBusy(true);
                  try {
                    const check = await checkOrSend(
                      card.code,
                      draft,
                      version,
                      { id: attempt.current, time },
                      false,
                    );
                    if ("error" in check) {
                      setError(check.error);
                      return;
                    }
                    signature.current = check.signature;
                  } catch {
                    setError("Перевірка не вдалася. Спробуйте ще раз.");
                    return;
                  } finally {
                    setBusy(false);
                  }
                }
                setError("");
                setPreview(time);
                dialog.current?.scrollTo(0, 0);
              }}
            >
              Попередній перегляд
            </button>
          </fieldset>
        ) : (
          <>
            <section>
              <h3>Одержувачі</h3>
              {r.recipients.map((c) => (
                <p key={c.id}>{c.label}</p>
              ))}
              {r.files.length ? (
                <>
                  <h3>Одне захищене посилання · {sizeLabel(r.bytes)}</h3>
                  {r.files.map((f) => (
                    <p key={f.id}>
                      {labels[f.category]} · {describeFile(f)}
                    </p>
                  ))}
                  <small>
                    До {until} за Києвом{card.pilotMail ? "" : " · демо"}
                  </small>
                </>
              ) : (
                <small>Без комплекту документів</small>
              )}
              <p>
                {transition(card.status, r.files, 1) !== card.status
                  ? "Після успішної передачі КП етап зміниться на «КП відправлено»."
                  : "Етап угоди залишиться без змін."}
              </p>
            </section>
            {r.chat && (
              <section>
                <h3>Месенджери</h3>
                <p>
                  {[
                    draft.messenger,
                    ...(until
                      ? ["Одне захищене посилання · до " + until + " за Києвом"]
                      : []),
                    ...r.urls,
                  ].join("\n")}
                </p>
              </section>
            )}
            {r.email && (
              <>
                <h3>Тема · {draft.subject}</h3>
                <iframe
                  title="Лист TimberX"
                  sandbox="allow-popups allow-popups-to-escape-sandbox"
                  srcDoc={previewHtml}
                />
              </>
            )}
            {!card.pilotMail && (
              <label>
                Результат тестової передачі
                <select value={mode} onChange={(e) => setMode(e.target.value)}>
                  <option value="ok">Усі прийняті</option>
                  {r.recipients.length > 1 && (
                    <option value="partial">Останньому відмовлено</option>
                  )}
                  <option value="fail">Відмова всім</option>
                  {r.email && (
                    <option value="bounce">
                      Перший лист не доставлено після передачі
                    </option>
                  )}
                </select>
              </label>
            )}
            {(r.error || error) && <p role="alert">{error || r.error}</p>}
            <div className={s.row}>
              <button
                disabled={busy}
                onClick={() => {
                  setPreview(0);
                  setError("");
                  setMode("ok");
                  dialog.current?.scrollTo(0, 0);
                }}
              >
                ← До редагування
              </button>
              <button
                className={s.cta}
                disabled={
                  busy || !!r.error || (card.pilotMail && !card.canSend)
                }
                onClick={submitMessage}
              >
                {card.pilotMail
                  ? card.canSend
                    ? "Надіслати"
                    : "Надсилання вимкнено"
                  : "Імітувати надсилання"}
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
