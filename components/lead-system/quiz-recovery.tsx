"use client";

import { useEffect, useRef, useState } from "react";

type State = "waiting" | "pending" | "saved" | "confirmed" | "unavailable" | "error";
type Attempt = { retryId: string; ticket: string; url: string; opened: boolean };

async function check({retryId, ticket}: Attempt, email?: string): Promise<State> {
  try {
    const response = await fetch("/api/leads/recovery/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ retryId, ticket, email }),
      signal: AbortSignal.timeout(12000),
    });
    if (response.ok) return (await response.json()).status;
  } catch { /* Leave a direct contact available during an outage. */ }
  return "error";
}

export function QuizRecovery({ attempt }: { attempt: Attempt }) {
  const [state, setState] = useState<State>("waiting");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const version = useRef(0);

  useEffect(() => {
    if (busy || state === "confirmed" || state === "saved" || state === "unavailable") return;
    let active = true;
    const update = async () => {
      if (document.hidden) return;
      const request = ++version.current;
      const next = await check(attempt);
      if (active && request === version.current) setState(next);
    };
    const timer = setInterval(update, 20000);
    document.addEventListener("visibilitychange", update);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [attempt, busy, state]);

  const button = "inline-flex items-center justify-center min-h-12 rounded-lg bg-[#F2994A] px-5 font-bold text-[#1B1D1F]";
  return (
    <div role="status" className="space-y-4 rounded-xl border border-white/20 p-5 text-white">
      {state === "confirmed" ? <p>Дякуємо! Заявку зареєстровано. Менеджер отримає ваші відповіді.</p>
        : state === "saved" ? <p>Зберегли вашу адресу й відповіді для менеджера. Повторно заповнювати квіз не потрібно.</p>
        : state === "error" || state === "unavailable" ? (
          <p>Не вдалося перевірити заявку. Зв’яжіться з нами через <a className="underline" href="mailto:sales@timberx.com.ua">sales@timberx.com.ua</a>.</p>
        ) : (
          <>
            {state === "waiting" ? (
              <p>{attempt.opened ? "Завершіть вибір каналу в новій вкладці." : "Відкрийте форму й оберіть канал зв’язку."} Поверніться сюди, щоб перевірити реєстрацію заявки. Це може зайняти до двох хвилин.</p>
            ) : (
              <form className="grid gap-3" onSubmit={async event => {
                event.preventDefault();
                version.current++;
                setBusy(true);
                setState(await check(attempt, email));
                setBusy(false);
              }}>
                <p>Підтвердження ще немає. Якщо ви вже завершили форму, залиште Email для відповіді менеджера.</p>
                <label>Email
                  <input className="mt-1 block w-full rounded-lg bg-white p-3 text-stone-900" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} />
                </label>
                <button className={button} disabled={busy}>{busy ? "Зберігаємо…" : "Зберегти Email для менеджера"}</button>
              </form>
            )}
            <a className={attempt.opened ? "inline-block underline" : button} href={attempt.url} target="_blank" rel="noopener noreferrer">Відкрити форму зв’язку</a>
          </>
        )}
    </div>
  );
}
