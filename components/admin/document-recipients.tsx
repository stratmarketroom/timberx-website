"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

type Choice = {
  key: string;
  label: string;
  email: boolean;
  available: boolean;
  sent: boolean;
  notified: boolean;
};

function Mode({ name, plain, change }: { name: string; plain: boolean; change: (plain: boolean) => void }) {
  return (
    <div className="flex flex-wrap gap-3 text-sm font-normal">
      {["З посиланням на документ", "Тільки текст"].map((label, index) => (
        <label key={label} className="flex min-h-9 items-center gap-2">
          <input type="radio" name={name} value={index ? "text" : "document"}
            checked={plain === Boolean(index)} onChange={() => change(Boolean(index))} />
          {label}
        </label>
      ))}
    </div>
  );
}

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
  const [keys, setKeys] = useState<string[]>([]);
  const [emailPlain, setEmailPlain] = useState(false);
  const [chatPlain, setChatPlain] = useState(false);
  const [chatText, setChatText] = useState("");
  const [notice, setNotice] = useState("");
  const [chatDocument, setChatDocument] = useState(message);
  const selected = choices.filter(item => item.available && keys.includes(item.key));
  const sendsEmailDocument = !emailPlain && selected.some(item => item.email);
  const plainDraft = sendsEmailDocument ? notice : chatText;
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
              <span className="break-all">{item.label}{item.sent ? " · документ передано" : ""}{item.notified ? " · текст передано" : ""}</span>
            </label>
            {((item.email ? emailPlain : chatPlain) ? item.notified : item.sent) && selected.includes(item) && (
              <label key={String(item.email ? emailPlain : chatPlain)} className="mt-2 flex items-center gap-2 font-semibold text-amber-900">
                <input type="checkbox" required name="confirmResend" value={item.key} />
                Підтверджую повторне надсилання цьому одержувачу
              </label>
            )}
          </div>
        ))}
      </fieldset>
      {selected.some(item => item.email) && (
        <div className="grid gap-3 text-sm font-semibold">
          <fieldset><legend>Email</legend><Mode name="emailMode" plain={emailPlain} change={setEmailPlain} /></fieldset>
          <div hidden={emailPlain}>
          <label>Тема листа<input className={field} name="emailSubject" disabled={emailPlain} required maxLength={200} defaultValue={subject} /></label>
          <label>Текст листа{proposal ? " (необов’язково)" : ""}
            <textarea className={field} name="emailNote" disabled={emailPlain} required={!proposal} maxLength={255} rows={4} defaultValue={note} />
          </label>
          <p className="text-xs font-normal">Шаблон Leeloo додасть посилання, строк дії та підпис TimberX. Кожен отримає окремий лист.</p>
          </div>
          <label hidden={!emailPlain}>Текст листа
            <textarea className={field} name="emailText" disabled={!emailPlain} required maxLength={2000} rows={4} />
            <span className="text-xs font-normal">Звичайне повідомлення Leeloo без шаблону, власної теми й автоматичного підпису.</span>
          </label>
        </div>
      )}
      {selected.some(item => !item.email) && (
        <fieldset className="text-sm font-semibold">
          <legend>Месенджер</legend>
          <Mode name="chatMode" plain={chatPlain} change={setChatPlain} />
          {chatPlain && sendsEmailDocument && (
            <button type="button" className="my-2 text-[#A95815] underline" disabled={Boolean(notice)}
              onClick={() => setNotice("Добрий день! Надіслали документ на вашу електронну пошту. Будь ласка, перевірте, чи отримали лист.")}>
              Вставити сповіщення про лист
            </button>
          )}
          <label className="block">Повідомлення в месенджері
            <textarea className={field} name="messageText" rows={chatPlain ? 4 : 7} required maxLength={2000}
              value={chatPlain ? plainDraft : chatDocument}
              onChange={event => {
                const setDraft = !chatPlain ? setChatDocument : sendsEmailDocument ? setNotice : setChatText;
                setDraft(event.target.value);
              }} />
          </label>
        </fieldset>
      )}
      {selected.length>0 && <div className="space-y-1 break-words rounded-lg border border-orange-200 bg-white p-3 text-sm">
        <strong>Перевірте одержувачів</strong>
        {selected.map(item=><p key={item.key}>{item.label} · {(item.email?emailPlain:chatPlain)?"Тільки текст":"З посиланням"}</p>)}
      </div>}
      <Confirm count={selected.length} />
    </>
  );
}
