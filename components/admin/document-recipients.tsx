"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

type Choice = {
  key: string;
  label: string;
  email: boolean;
  available: boolean;
  sent: boolean;
};

function Confirm({ count }: { count: number }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={!count || pending}
      className="min-h-11 rounded-[9px] bg-[#F2994A] px-4 py-2 text-sm font-bold text-[#25170B] disabled:opacity-50">
      {pending ? "Передаємо в Leeloo…" : `Підтвердити й надіслати (${count})`}
    </button>
  );
}

export function DocumentRecipients({ choices, subject, note, message, proposal }: {
  choices: Choice[];
  subject: string;
  note: string;
  message: string;
  proposal: boolean;
}) {
  const [keys, setKeys] = useState<string[]>(() =>
    choices.length === 1 && choices[0].available && !choices[0].sent ? [choices[0].key] : []);
  const selected = choices.filter(item => item.available && keys.includes(item.key));
  const field = "mt-1 block w-full rounded-[9px] border border-[#D8CFC2] bg-white px-3 py-2 text-sm font-normal";
  return (
    <>
      <fieldset className="grid min-w-0 gap-2 text-sm text-[#25201A]">
        <legend className="mb-2 font-bold">Одержувачі · можна вибрати кількох</legend>
        {choices.map(item => (
          <div key={item.key}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-[#E3DBD0] bg-white p-3 has-checked:border-[#A95815]">
              <input type="checkbox" name="recipientKey" value={item.key} disabled={!item.available}
                className="size-4 shrink-0 accent-[#A95815]"
                checked={selected.includes(item)} onChange={event => {
                  const checked = event.target.checked;
                  setKeys(prev => checked ? [...prev, item.key] : prev.filter(key => key !== item.key));
                }} />
              <span className="break-all">{item.label}{item.sent ? " · уже передано" : ""}</span>
            </label>
            {item.sent && selected.includes(item) && (
              <label className="mt-2 flex items-center gap-2 font-semibold text-amber-900">
                <input type="checkbox" required name="confirmResend" value={item.key} />
                Підтверджую повторне надсилання цьому одержувачу
              </label>
            )}
          </div>
        ))}
      </fieldset>
      {selected.some(item => item.email) && (
        <div className="grid gap-3 text-sm font-semibold">
          <label>Тема листа<input className={field} name="emailSubject" required maxLength={200} defaultValue={subject} /></label>
          <label>Текст листа{proposal ? " (необов’язково)" : ""}
            <textarea className={field} name="emailNote" required={!proposal} maxLength={255} rows={4} defaultValue={note} />
          </label>
          <p className="text-xs font-normal">Шаблон Leeloo додасть посилання, строк дії та підпис TimberX. Кожен отримає окремий лист.</p>
        </div>
      )}
      {selected.some(item => !item.email) && (
        <label className="text-sm font-semibold">Повідомлення в месенджері
          <textarea className={field} name="messageText" rows={7} required maxLength={2000} defaultValue={message} />
        </label>
      )}
      <Confirm count={selected.length} />
    </>
  );
}
