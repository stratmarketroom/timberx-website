"use client";
import { useState, useTransition, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { LeadPreview } from "@/lib/admin/lead-preview";
import { saveWork } from "./work-action";
import s from "./lead-preview.module.css";
type Task = NonNullable<LeadPreview["work"]>["tasks"][number];
function useSave(card: LeadPreview) {
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const router = useRouter();
  function submit(data: FormData, done?: () => void) {
    if (card.readOnly) return;
    setError("");
    start(async () => {
      const message = await saveWork(card.code, data);
      if (message) {
        setError(message);
        return;
      }
      router.refresh();
      done?.();
    });
  }
  return { submit, busy, error };
}
export function PinAction({ card, note }: { card: LeadPreview; note: string }) {
  const { submit, error, busy } = useSave(card);
  const active = card.work?.pin === note;
  if (card.archived) return null;
  return (
    <form action={(data) => submit(data)}>
      <input type="hidden" name="op" value={active ? "unpin" : "pin"} />
      <input type="hidden" name="target" value={note} />
      <input type="hidden" name="version" value={card.work?.version} />
      <button className={s.workLink} disabled={busy || card.readOnly}>
        {active ? "Домовленість · Відкріпити" : "Закріпити як домовленість"}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
const display = (due: string) =>
  due.slice(8, 10) +
  "." +
  due.slice(5, 7) +
  "." +
  due.slice(0, 4) +
  " · " +
  due.slice(11);
function kyivNow() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date())
    .replace(" ", "T");
}
export function WorkPanel({
  card,
  showHistory,
}: {
  card: LeadPreview;
  showHistory: () => void;
}) {
  const w = card.work!;
  const [editor, setEditor] = useState<"task" | "note" | "agreement" | null>(
    null,
  );
  const [task, setTask] = useState<Task>();
  const dialog = useRef<HTMLDialogElement>(null);
  const { submit, error, busy } = useSave(card);
  const [now, setNow] = useState("");
  useEffect(() => {
    const first = setTimeout(() => setNow(kyivNow()), 0);
    const timer = setInterval(() => setNow(kyivNow()), 30000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  const pin = w.pin && card.activity.find((e) => e.noteId === w.pin);
  const open = w.tasks.filter((t) => !t.done),
    closed = w.tasks.filter((t) => t.done);
  function edit(mode: NonNullable<typeof editor>, t?: Task) {
    setTask(t);
    setEditor(mode);
    dialog.current?.showModal();
  }
  function locate() {
    showHistory();
    requestAnimationFrame(() =>
      document
        .getElementById("note-" + w.pin)
        ?.scrollIntoView({ block: "center" }),
    );
  }
  function row(t: Task) {
    const late = !t.done && t.due < now;
    return (
      <div className={s.taskRow} key={t.id}>
        <b>{t.title}</b>
        <div className={s.row}>
          <span className={late ? s.error : s.badge}>
            {t.done
              ? "Виконано"
              : late
                ? "Прострочено"
                : t.due.slice(0, 10) === now.slice(0, 10)
                  ? "Сьогодні"
                  : "Заплановано"}
          </span>
          <small>
            {display(t.due)} · Київ · {t.owner}
          </small>
        </div>
        {!t.done && !card.archived && (
          <div className={s.row}>
            <button
              disabled={busy}
              onClick={() => {
                const data = new FormData();
                data.set("op", "finish");
                data.set("target", t.id);
                data.set("version", t.version);
                submit(data);
              }}
            >
              ✓ Виконано
            </button>
            <button disabled={busy} onClick={() => edit("task", t)}>
              Змінити або перенести
            </button>
          </div>
        )}
      </div>
    );
  }
  return (
    <section className={s.work}>
      <div>
        <div className={s.row}>
          <h2>Домовленість</h2>
          {!card.archived && (
            <button onClick={() => edit("agreement")}>+ Нова</button>
          )}
        </div>
        {pin ? (
          <>
            <p>{pin.body}</p>
            <small>
              {pin.context} · {pin.time} · Київ
            </small>
            <div>
              <button onClick={locate}>Відкрити нотатку ↓</button>
            </div>
          </>
        ) : (
          <p>{card.readOnly ? "Закріплення нотаток доступне після ввімкнення редагування" : "Ще немає закріпленої нотатки"}</p>
        )}
        {!card.archived && (
          <button onClick={() => edit("note")}>+ Додати нотатку</button>
        )}
      </div>
      <div>
        <div className={s.row}>
          <h2>Завдання{!card.readOnly && " · " + open.length}</h2>
          {!card.archived && (
            <button
              className={s.addTask}
              disabled={busy}
              onClick={() => edit("task")}
            >
              + Додати завдання
            </button>
          )}
        </div>
        {!open.length && <p>{card.readOnly ? "Завдання ще не підключені в перегляді" : "Немає відкритих завдань"}</p>}
        {open.slice(0, 2).map(row)}
        {open.length > 2 && (
          <details>
            <summary>Інші завдання · {open.length - 2}</summary>
            {open.slice(2).map(row)}
          </details>
        )}
        {!!closed.length && (
          <details>
            <summary>Виконані · {closed.length}</summary>
            {closed.map(row)}
          </details>
        )}
        {!editor && error && <p role="alert">{error}</p>}
      </div>
      <dialog
        ref={dialog}
        onClose={() => setEditor(null)}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        {editor && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              data.set(
                "op",
                editor === "task"
                  ? task
                    ? "edit"
                    : "create"
                  : noteOperation(data),
              );
              data.set(
                "version",
                editor === "task" ? task?.version || "" : w.version,
              );
              if (task) data.set("target", task.id);
              submit(data, () => {
                dialog.current?.close();
                if (editor !== "task") showHistory();
              });
            }}
          >
            <h2>
              {editor === "task"
                ? task
                  ? "Змінити завдання"
                  : "Нове завдання"
                : "Нотатка"}{" "}
              · {card.code}
            </h2>
            {editor === "task" ? (
              <>
                <label>
                  Що зробити
                  <input
                    name="title"
                    required
                    maxLength={300}
                    defaultValue={task?.title}
                  />
                </label>
                <label>
                  Строк за Києвом
                  <input
                    type="datetime-local"
                    name="due"
                    required
                    defaultValue={task?.due || kyivNow()}
                  />
                </label>
                <label>
                  Відповідальний
                  <input
                    name="owner"
                    required
                    maxLength={120}
                    defaultValue={task?.owner || w.actor}
                  />
                </label>
              </>
            ) : (
              <>
                <label>
                  Текст нотатки
                  <textarea name="body" required rows={4} maxLength={4000} />
                </label>
                <AgreementOption
                  key={editor}
                  initial={editor === "agreement"}
                  busy={busy}
                />
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <div className={s.row}>
              <button
                type="button"
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                Скасувати
              </button>
              <button className={s.addTask} disabled={busy || card.readOnly}>
                {busy ? "Зберігаємо…" : "Зберегти"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  );
}

function AgreementOption({
  initial = false,
  busy,
}: {
  initial?: boolean;
  busy: boolean;
}) {
  return (
    <>
      <label>
        <input
          name="pin"
          type="checkbox"
          defaultChecked={initial}
          disabled={busy}
        />{" "}
        Закріпити як домовленість
      </label>
      <small>
        Попередня нотатка залишиться в історії. Завдання не зміняться.
      </small>
    </>
  );
}

function noteOperation(data: FormData) {
  return data.has("pin") ? "agreement" : "note";
}

export function NoteComposer({ card }: { card: LeadPreview }) {
  const { submit, error, busy } = useSave(card);
  const [body, setBody] = useState("");
  const [saved, setSaved] = useState("");
  return (
    <form
      className={s.noteComposer}
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || !body.trim()) return;
        const data = new FormData(event.currentTarget);
        const form = event.currentTarget;
        const op = noteOperation(data);
        data.set("op", op);
        data.set("version", card.work?.version || "");
        submit(data, () => {
          setBody("");
          form.reset();
          setSaved(
            op === "agreement"
              ? "Нотатку збережено й закріплено як домовленість"
              : "Нотатку збережено",
          );
        });
      }}
    >
      <label>
        Нова нотатка · {card.code}
        <textarea
          name="body"
          placeholder="Напишіть нотатку…"
          required
          rows={3}
          value={body}
          maxLength={4000}
          readOnly={busy}
          onChange={(event) => {
            setSaved("");
            setBody(event.target.value);
          }}
        />
      </label>
      <AgreementOption busy={busy} />
      <div className={s.row}>
        <button
          type="submit"
          className={s.addTask}
          disabled={busy || card.readOnly || !body.trim()}
        >
          {busy ? "Зберігаємо…" : "Зберегти нотатку"}
        </button>
        {saved && <span role="status">{saved}</span>}
        {error && <span role="alert">{error}</span>}
      </div>
    </form>
  );
}
