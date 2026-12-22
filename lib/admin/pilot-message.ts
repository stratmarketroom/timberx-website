import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { canViewCardPilot, getAdminActorName } from "./auth";
import {
  canManageContacts,
  contactRpc,
  contactSnapshot,
  type ContactSnapshot,
} from "./contact-preview";
import {
  getAdminLeadDetails,
  verifyPilotFile,
  type AdminLeadDetails,
} from "./leads";
import { letterContent, reviewMessage, kyiv, type Draft } from "./message-preview";
import { checkUploadBatch } from "./upload-batch";
import { letterFields } from "../integrations/leeloo-letter";
import {
  getLeelooPersonByAccountId,
  isLeelooEmailChannel,
  sendLeelooMessage,
  sendLeelooTemplate,
  updateLeelooPersonCustomFields,
} from "../integrations/leeloo";
import { absoluteUrl } from "../seo-config";

export async function pilotMailEnabled() {
  return (
    process.env.TIMBERX_CRM_PILOT_MESSAGES === "1" &&
    (await canViewCardPilot()) &&
    (await canManageContacts())
  );
}
export function pilotFileWritesEnabled() {
  return process.env.TIMBERX_CRM_PILOT_FILES === "1";
}
export function pilotDeliveryEnabled() {
  return (
    process.env.TIMBERX_CRM_PILOT_SEND === "1" &&
    !!process.env.TIMBERX_CRM_LETTER_TEMPLATE_ID?.trim()
  );
}
export function targets(lead: AdminLeadDetails, directory: ContactSnapshot) {
  const candidates = lead.recipients.flatMap((r) => {
    if (!r.available) return [];
    const address = r.address?.trim().toLowerCase();
    const found = directory.contacts.filter(
      (c) =>
        c.type === "email" &&
        !c.hidden &&
        c.value.trim().toLowerCase() === address,
    );
    if (r.email && (!address || found.length !== 1)) return [];
    return [
      {
        id: r.email ? found[0].id : "channel-" + r.key,
        email: r.email,
        label: r.email
          ? "Email · " + address
          : r.label.replace(/^(telegram|whatsapp|viber)(?= · |$)/i, (name) =>
              name.toLowerCase() === "telegram"
                ? "Telegram"
                : name.toLowerCase() === "whatsapp" ? "WhatsApp" : "Viber",
            ),
        route: r,
      },
    ];
  });
  return candidates.filter(
    (c) => candidates.filter((x) => x.id === c.id).length === 1,
  );
}
export function pilotDestinations(
  lead: AdminLeadDetails,
  directory: ContactSnapshot,
) {
  return targets(lead, directory).map(({ id, label, email }) => ({
    id,
    label,
    email,
  }));
}
async function journal(code: string, actor: string, id: string, data: object) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const response = await fetch(
    process.env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/rpc/crm_message_attempt",
    {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers: {
        apikey: key,
        authorization: "Bearer " + key,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        p_id: id,
        p_code: code,
        p_actor: actor,
        p_data: data,
      }),
    },
  );
  if (!response.ok) throw Error("journal");
}
export type Attempt = { id: string; time: number; signature?: string };
export async function pilotMessage(
  code: string,
  d: Draft,
  version: string | null,
  attempt: Attempt,
  send: boolean,
) {
  if (
    !(await pilotMailEnabled()) ||
    (send && !pilotDeliveryEnabled()) ||
    !/^TX-\d+$/.test(code) ||
    !/^[a-f0-9-]{36}$/i.test(attempt.id) ||
    !Number.isSafeInteger(attempt.time) ||
    Math.abs(Date.now() - attempt.time) > 600000 ||
    ![d.subject, d.body, d.messenger, d.links].every(
      (v) => typeof v === "string" && v.length <= 5000,
    ) ||
    ![d.files, d.to].every(
      (v) =>
        Array.isArray(v) &&
        v.every((x) => typeof x === "string") &&
        new Set(v).size === v.length,
    )
  )
    throw Error("access");
  const actor = await getAdminActorName();
  const directory = await contactSnapshot(code);
  if (!directory || directory.version !== version) throw Error("contacts");
  const lead = await getAdminLeadDetails(code);
  if (!lead || lead.isArchived) throw Error("lead");
  const routes = targets(lead, directory)
    .filter((t) => d.to.includes(t.id))
    .sort((a, b) => a.id.localeCompare(b.id));
  const files = lead.files.map((f) => ({
    id: f.id,
    name: f.fileName,
    size: f.fileSize ?? 0,
    category: f.fileCategory,
    version:
      1 +
      lead.files.filter(
        (x) =>
          x.fileName === f.fileName &&
          x.fileCategory === f.fileCategory &&
          x.createdAt < f.createdAt,
      ).length,
  }));
  const r = reviewMessage(d, files, routes);
  if (routes.length !== d.to.length) throw Error("recipients");
  if (r.files.length !== d.files.length) throw Error("missing-file");
  if (r.error) throw Error("draft");
  if (r.files.length && checkUploadBatch(r.files).error)
    throw Error("file-format");
  if (lead.files.some((f) => d.files.includes(f.id) && !f.signedUrl))
    throw Error("storage");
  for (const file of lead.files.filter((f) => d.files.includes(f.id))) {
    if (!(await verifyPilotFile(file))) throw Error("storage");
  }
  const emails = routes.filter((x) => x.email).map((x) => x.id);
  if (emails.length)
    await contactRpc(code, { op: "validate", version, ids: emails });
  const expiresAt = new Date(attempt.time + d.days * 86400000).toISOString();
  const token = randomBytes(18).toString("base64url");
  const url = absoluteUrl("/files/" + token + "/");
  if (
    r.files.length &&
    !/^https:\/\/(www\.)?timberx\.com\.ua\/files\/[\w-]{24}\/$/.test(url)
  )
    throw Error("origin");
  const pack = r.files.length
    ? { token, url, expiresAt, files: r.files, subject: d.subject }
    : undefined;
  const letter = letterContent(
    d.body, r.urls, pack ? kyiv(Date.parse(expiresAt)) : "", pack?.url ?? "",
  );
  const fields = r.email ? letterFields(d.subject, letter.body, letter.links) : [];
  const message = [
    d.messenger.trim(),
    ...r.urls,
    ...(pack
      ? [url, "Доступ до " + kyiv(Date.parse(expiresAt)) + " за Києвом"]
      : []),
  ].join("\n");
  if (r.chat && message.length > 2000) throw Error("length");
  const signature = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update(
      JSON.stringify([
        "pilot-mail",
        actor,
        code,
        lead.id,
        lead.client.id,
        lead.status,
        version,
        d,
        attempt.id,
        attempt.time,
        r.files,
        routes.map((t) => t.route.key),
        process.env.TIMBERX_CRM_LETTER_TEMPLATE_ID,
      ]),
    )
    .digest("hex");
  if (!send) return { signature, notice: "", accepted: 0, failed: false };
  if (signature !== attempt.signature) throw Error("changed");
  await journal(code, actor, attempt.id, {
    op: "begin",
    client: lead.client.id,
    lead: lead.id,
    targets: routes.map((x) => x.id),
    pack,
  });
  let accepted = 0;
  const results: string[] = [];
  for (const { route: t, id, label, email } of routes) {
    let externalId: string | undefined;
    let attempted = false;
    let outcome = "failed";
    try {
      const person = await getLeelooPersonByAccountId(t.accountId);
      const account = person.accounts?.find(
        (a) => a.account_id === t.accountId,
      );
      if (
        person.id !== t.personId ||
        !account?.from ||
        isLeelooEmailChannel(account.from || "") !== email ||
        /^(inactive|disabled|disconnected|blocked|unsubscribed|deleted|unavailable|unlinked)$/i.test(
          account.connection_status || "",
        )
      )
        throw Error("channel");
      const current = await getAdminLeadDetails(code);
      if (
        !current ||
        current.isArchived ||
        current.client.id !== lead.client.id ||
        current.id !== lead.id ||
        !current.recipients.some((x) => x.available && x.key === t.key)
      )
        throw Error("changed");
      if (email) {
        if (
          !t.address ||
          person.email?.trim().toLowerCase() !== t.address.trim().toLowerCase()
        )
          throw Error("changed");
        await contactRpc(code, { op: "validate", ids: [id], version });
        await updateLeelooPersonCustomFields(t.personId, fields, {
          accountId: t.accountId,
          email: t.address,
        });
        attempted = true;
        externalId = await sendLeelooTemplate(
          t.accountId,
          process.env.TIMBERX_CRM_LETTER_TEMPLATE_ID!.trim(),
        );
      } else {
        attempted = true;
        externalId = await sendLeelooMessage(t.accountId, message);
      }
      outcome = "accepted";
      accepted++;
    } catch {
      if (attempted) outcome = "unknown";
    }
    await journal(code, actor, attempt.id, {
      op: "result",
      destination: id,
      outcome,
      details: {
        account_id: t.accountId,
        external_message_id: externalId,
        recipient: label,
        address: email ? t.address : null,
        subject: email ? d.subject : "Повідомлення",
        body: email ? d.body : d.messenger,
        links: r.urls,
        files: r.files.map((f) => f.name),
        channel: t.channelType,
      },
    });
    results.push(
      label +
        " — " +
        (outcome === "accepted"
          ? "Передано в Leeloo"
          : outcome === "unknown"
            ? "Статус невідомий. Не повторюйте до перевірки."
            : "Не передано"),
    );
  }
  return {
    signature: "",
    accepted,
    failed: accepted !== routes.length,
    notice: results.join("\n"),
  };
}
