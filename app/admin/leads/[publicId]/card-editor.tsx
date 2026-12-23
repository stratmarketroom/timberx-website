"use client";
import {
  useState,
  useEffect,
  useRef,
  useTransition,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { LeadPreview } from "@/lib/admin/lead-preview";
import { LeadProductFields } from "./lead-product-fields";
import { CloseFields } from "../close-fields";
import { saveCard } from "./card-action";
import s from "./card-editor.module.css";

type Options = Record<string, string>;
type Labels = Record<
  "status" | "priority" | "clients" | "relationships",
  Options
>;
const currencies = { UAH: "грн", EUR: "EUR", USD: "USD" };
const reasons = {
  temporary: "Тимчасово · етап збережеться",
  lost: "Втрачена",
  spam: "Спам",
  duplicate: "Дубль · втрачена",
  test: "Тестова · втрачена",
  non_target: "Нецільова · втрачена",
  wrong_contact: "Помилковий контакт · втрачена",
};
const titles = {
  project: "Заявка",
  finance: "Фінанси",
  client: "Клієнт",
  add: "Додати контакт",
  label: "Ім’я та роль",
  archive: "Архівувати заявку",
  restore: "Відновити заявку",
  revoke: "Відкликати доступ",
};
type Props = {
  card: LeadPreview;
  op: keyof typeof titles;
  labels?: Labels;
  id?: string;
  value?: string;
  children?: ReactNode;
};
export function Editor(props: Props) {
  const { card, op } = props;
  const [snapshot, setSnapshot] = useState<Props>();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 6000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  if (
    !card.edit ||
    card.readOnly ||
    (card.archived && !["restore", "revoke"].includes(op))
  )
    return null;
  return (
    <>
      <button
        type="button"
        className={s.trigger}
        aria-haspopup="dialog"
        aria-label={props.children ? "Змінити · " + titles[op] : titles[op]}
        onClick={() => setSnapshot(props)}
      >
        {props.children || titles[op]}
      </button>
      {snapshot &&
        createPortal(
          <Dialog
            {...snapshot}
            done={(msg) => {
              setSnapshot(undefined);
              setNotice(msg);
            }}
          />,
          document.body,
        )}
      {notice &&
        createPortal(
          <div role="status" className={s.toast}>
            {notice}
          </div>,
          document.body,
        )}
    </>
  );
}
function Dialog({
  card: c,
  op,
  labels: l,
  id,
  value,
  done,
}: Props & { done: (msg: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [product, setProduct] = useState(false);
  const e = c.edit!;
  const [nextStage,setStage]=useState(c.status);
  const [kind, setKind] = useState(e.type),
    [relation, setRelation] = useState(e.relation);
  const [type, setType] = useState("phone");
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const input = (
    key: string,
    label: string,
    v: string | number | null = "",
    max = 220,
  ) => (
    <label>
      {label}
      <input name={key} maxLength={max} defaultValue={v ?? ""} />
    </label>
  );
  const select = (
    key: string,
    label: string,
    v: string,
    options: Options,
    change?: (x: string) => void,
  ) => (
    <label>
      {label}
      <select
        name={key}
        defaultValue={v}
        onChange={(ev) => change?.(ev.target.value)}
      >
        {Object.entries(options).map(([k, t]) => (
          <option key={k} value={k}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
  const amount = (
    key: string,
    title: string,
    v: number | null,
    unit: string,
    u: string,
    opts: Options = currencies,
  ) => (
    <div className={s.money}>
      <label>
        {title}
        <input
          type="number"
          step="0.01"
          min="0"
          name={key}
          defaultValue={v ?? ""}
        />
      </label>
      {select(
        unit,
        unit === "specialTermsUnit" ? "Одиниця" : "Валюта",
        u,
        opts,
      )}
    </div>
  );
  const won = c.status === "won";
  return (
    <dialog
      ref={ref}
      className={s.box}
      aria-labelledby="edit-title"
      onCancel={(ev) => {
        ev.preventDefault();
        if (!pending) done("");
      }}
    >
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          const f = new FormData(ev.currentTarget);
          setError("");
          start(async () => {
            try {
              const r = await saveCard(f);
              if (r.error) setError(r.error);
              else done(r.notice || "");
            } catch {
              setError("Перевірте з’єднання й оновіть картку.");
            }
          });
        }}
      >
        <h2 id="edit-title">
          {titles[op]} · {c.code}
        </h2>
        <input type="hidden" name="op" value={op} />
        <input type="hidden" name="publicId" value={c.code} />
        <input type="hidden" name="version" value={e.version} />
        <input type="hidden" name="clientId" value={e.clientId} />
        <fieldset disabled={pending}>
          {op === "client" && l && (
            <>
              <p>Зміни стосуються всіх заявок клієнта.</p>
              <input
                type="hidden"
                name="previous"
                value={JSON.stringify([
                  e.name,
                  c.company,
                  e.type,
                  e.typeOther,
                  e.relation,
                  e.relationOther,
                ])}
              />
              {input("name", "Ім’я клієнта", e.name, 160)}
              {input("company", "Компанія", c.company, 180)}
              {select("clientType", "Тип клієнта", e.type, l.clients, setKind)}
              {kind === "other" &&
                input("clientTypeOther", "Уточнення типу", e.typeOther)}
              {select(
                "relationshipStatus",
                "Статус відносин",
                e.relation,
                l.relationships,
                setRelation,
              )}
              {relation === "other" &&
                input(
                  "relationshipStatusOther",
                  "Уточнення статусу",
                  e.relationOther,
                )}
            </>
          )}
          {op === "project" && l && (
            <>
              {input("projectTitle", "Назва проєкту", e.title)}
              <div className={s.grid}>
                {select("status", "Етап угоди", c.status, l.status,setStage)}
                {select("priority", "Пріоритет", c.priority, l.priority)}
                {select("owner", "Відповідальний", e.ownerId, {
                  "": "Не призначено",
                  ...(e.ownerId ? { [e.ownerId]: c.owner } : {}),
                  ...Object.fromEntries(e.owners.map((o) => [o.id, o.name])),
                })}
                {input("location", "Локація", c.location)}
                {input("scale", "Масштаб", c.scale)}
                {input("timeline", "Строки", c.timeline)}
              </div>
              {e.listEnabled&&<CloseFields status={nextStage} previous={c.status} amount={c.won} currency={c.wonCurrency||c.proposalCurrency} tasks={c.work?.tasks.filter(t=>!t.done)??[]}/>}
              <button type="button" onClick={() => setProduct(!product)}>
                {product
                  ? "Залишити попередні напрям і тип"
                  : "Змінити напрям і тип проєкту"}
              </button>
              {product && (
                <LeadProductFields
                  productInterest={e.product}
                  productInterestOther={e.productOther}
                  projectType={c.projectType}
                />
              )}
            </>
          )}
          {op === "finance" && (
            <>
              {amount(
                "proposalAmount",
                "Сума КП",
                c.proposal,
                "proposalCurrency",
                c.proposalCurrency || "UAH",
              )}
              {amount(
                "wonAmount",
                "Сума виграної угоди",
                c.won,
                "wonCurrency",
                c.wonCurrency || "UAH",
              )}
              {amount(
                "specialTermsValue",
                "Спецумови",
                c.terms,
                "specialTermsUnit",
                c.termsUnit || "percent",
                { percent: "%", ...currencies },
              )}
              <p>
                Спецумови зберігаються окремо. Суми залишаться такими, як ви їх
                ввели.
              </p>
            </>
          )}
          {op === "add" && (
            <>
              {select(
                "contactType",
                "Канал",
                "phone",
                { phone: "Телефон", email: "Email" },
                setType,
              )}
              <label>
                {type === "phone" ? "Номер телефону" : "Адреса Email"}
                <input
                  name="contactValue"
                  key={type}
                  required
                  maxLength={220}
                  type={type === "phone" ? "tel" : "email"}
                />
              </label>
            </>
          )}
          {op === "label" && (
            <>
              <input type="hidden" name="contactId" value={id} />
              <p>{c.directory?.contacts.find((x) => x.id === id)?.value}</p>
            </>
          )}
          {(op === "label" || op === "add") && (
            <>
              {input("label", "Ім’я та роль", value, 180)}
              <p>Контакт спільний для всіх заявок клієнта.</p>
            </>
          )}
          {op === "archive" && (
            <>
              <label>
                Причина архівації
                <select required name="reason" defaultValue="">
                  <option disabled value="">
                    Виберіть причину
                  </option>
                  {Object.entries(
                    won
                      ? {
                          completed: "Завершена угода",
                          temporary: reasons.temporary,
                        }
                      : reasons,
                  ).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              {input("note", "Коментар", "", 500)}
              <p>Заявка перейде до архіву зі збереженням історії та файлів.</p>
            </>
          )}
          {op === "restore" && <p>Повернути заявку до загального списку?</p>}
          {op === "revoke" && (
            <>
              <input type="hidden" name="bundleId" value={id} />
              <p>{value}</p>
              <p>
                Посилання на весь комплект перестане працювати для всіх
                одержувачів. Уже завантажені копії залишаться у них.
              </p>
            </>
          )}
        </fieldset>
        <footer>
          {error && <p role="alert">{error}</p>}
          <button type="button" disabled={pending} onClick={() => done("")}>
            Скасувати
          </button>
          <button type="submit" disabled={pending}>
            {pending
              ? "Збереження…"
              : op === "revoke"
                ? "Відкликати для всіх"
                : op === "archive"
                  ? "Архівувати"
                  : op === "restore"
                    ? "Відновити"
                    : "Зберегти"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
