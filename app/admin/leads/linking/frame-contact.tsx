import { routeFrameContact } from "./actions";

export function SplitContact({ id }: { id: string }) {
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer font-semibold text-amber-800">Це інший проєкт?</summary>
      <form action={routeFrameContact} className="mt-2">
        <input type="hidden" name="event" value={id} />
        <input type="hidden" name="target" value="new" />
        <p>Лише це звернення перейде в нову заявку цього клієнта. Попередня історія залишиться на місці.</p>
        <button className="mt-2 rounded border p-2 font-semibold">Виділити в окрему заявку</button>
      </form>
    </details>
  );
}
