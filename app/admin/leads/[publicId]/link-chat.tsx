"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { inspectOrLinkChat } from "./link-chat-action";
import s from "./lead-preview.module.css";
type Preview = Extract<
  Awaited<ReturnType<typeof inspectOrLinkChat>>,
  { preview: unknown }
>["preview"];
export function LinkChat({
  code,
  client,
  name,
}: {
  code: string;
  client: string;
  name: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [url, setUrl] = useState(""),
    [preview, setPreview] = useState<Preview>(),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  function close() {
    setOpen(false);
    setUrl("");
    setPreview(undefined);
    setError("");
  }
  async function run() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await inspectOrLinkChat(code, client, url, preview?.token);
      if ("done" in result) {
        close();
        setMessage(result.done);
        router.refresh();
      } else if ("preview" in result) setPreview(result.preview);
      else {
        setPreview(undefined);
        setError(result.error);
      }
    } catch {
      setPreview(undefined);
      setError("Немає зв’язку. Оновіть картку й перевірте канали.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.linkChat}>
      {!open ? (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setMessage("");
          }}
        >
          + Прив’язати чат Leeloo
        </button>
      ) : (
        <>
          {preview ? (
            <div aria-live="polite">
              <strong>Leeloo · {preview.channel}</strong>
              <p>
                {preview.name} {preview.contact}
              </p>
              <strong>CRM · {code}</strong>
              <p>{name}</p>
              <small>
                Чат буде спільним для всіх заявок цього клієнта. Перевірте, що
                це та сама людина.
              </small>
            </div>
          ) : (
            <label>
              Посилання на чат Leeloo
              <input
                type="url"
                disabled={busy}
                maxLength={500}
                autoComplete="off"
                placeholder="https://app.leeloo.ai/chats/all/…"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setError("");
                }}
              />
            </label>
          )}
          {error && (
            <p role="alert" className={s.error}>
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              key={preview ? "confirm" : "inspect"}
              type="button"
              disabled={busy || !url.trim()}
              onClick={run}
            >
              {busy
                ? preview
                  ? "Зберігаємо…"
                  : "Перевіряємо…"
                : preview
                  ? "Підтвердити прив’язку"
                  : "Перевірити чат"}
            </button>
            <button type="button" disabled={busy} onClick={close}>
              Скасувати
            </button>
          </div>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
