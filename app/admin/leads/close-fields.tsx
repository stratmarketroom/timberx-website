"use client";
export function CloseFields({
  status,
  previous,
  amount,
  currency,
  tasks,
}: {
  status: string;
  previous: string;
  amount: number | null;
  currency: string;
  tasks: { title: string; version: string; owner: string }[];
}) {
  if (previous === status || !["won", "lost"].includes(status)) return null;
  return (
    <>
      {status === "won" ? (
        <>
          <label>
            Сума угоди
            <input
              required
              type="number"
              step="0.01"
              min="0.01"
              name="closeAmount"
              defaultValue={amount ?? ""}
            />
          </label>
          <label>
            Валюта
            <select name="closeCurrency" defaultValue={currency || "UAH"}>
              <option>UAH</option>
              <option>EUR</option>
              <option>USD</option>
            </select>
          </label>
        </>
      ) : (
        <label>
          Причина втрати
          <textarea required name="lossReason" maxLength={1200} />
        </label>
      )}
      {tasks.length > 0 && (
        <div>
          <strong>Відкриті завдання · {tasks.length}</strong>
          {tasks.map((t) => (
            <p key={t.version}>
              {t.title} · {t.owner}
              <input type="hidden" name="taskVersion" value={t.version} />
            </p>
          ))}
          <label>
            <input type="checkbox" name="finishAll" /> Завершити всі відкриті
            завдання
          </label>
        </div>
      )}
    </>
  );
}
