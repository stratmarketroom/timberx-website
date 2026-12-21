import { createHash, createPublicKey, verify } from "node:crypto";

// Public verification key for the TimberX CRM delivery endpoint. No signing secret.
const key = createPublicKey({
  key: Buffer.from("MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEXCnzWEt3YmBpP2AwkTK+2xsFjv1DWa2a5LHg/Bc7Eyb2JTNjFjZ1NMgimmSSdHg/Y8QJSaqByKlz/Nseu5cgWg==", "base64"),
  format: "der", type: "spki",
});

export function verifyEventBatch(headers: Headers, body: Buffer) {
  const time = headers.get("x-twilio-email-event-webhook-timestamp");
  const signature = headers.get("x-twilio-email-event-webhook-signature");
  if (!time || !signature || !/^\d{10}$/.test(time) ||
    Math.abs(Date.now() - Number(time) * 1000) > 25 * 3600000) return false;
  return verify("sha256", Buffer.concat([Buffer.from(time), body]), key, Buffer.from(signature, "base64"));
}

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function addressKey(address: string) {
  return digest(address.trim().toLowerCase());
}

// SendGrid may retry a whole batch. Stable IDs make writes idempotent.
export function eventId(message: string, type: string) {
  const h = digest("sendgrid:" + message + ":" + type);
  return [h.slice(0,8), h.slice(8,12), "5"+h.slice(13,16), "a"+h.slice(17,20), h.slice(20,32)].join("-");
}

export function mapDeliveryEvent(raw: unknown) {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  const type = String(data.event);
  if (!["processed","delivered","bounce","dropped"].includes(type) ||
      typeof data.email !== "string" || !data.email.includes("@") ||
      typeof data.timestamp !== "number" || !Number.isSafeInteger(data.timestamp) ||
      data.timestamp < 1 || data.timestamp > 9999999999) return null;
  const recipient = addressKey(data.email);
  const external = data.sg_message_id || data["smtp-id"] || data.sg_event_id;
  if (typeof external !== "string" || !external.trim()) return null;
  const message = digest(recipient + ":" + external.trim());
  return {
    id: eventId(message, type), event_type: "sendgrid_" + type, channel: "email",
    metadata: { message, recipient, time: data.timestamp },
  };
}

export type DeliveryNotice = { id: string; address: string; publicId: string; time: number; subject: string };
export type SentMail = { address: string; publicId: string; subject: string; time: number; actor: string };

export function matchNotice(
  id: string, failure: {recipient: string; time: number}, processedTime: number | undefined,
  sends: SentMail[], actor: string,
): DeliveryNotice | null {
  // Leeloo does not return the SendGrid ID. Do not guess which document failed.
  const start = processedTime ?? failure.time;
  const matches = sends.filter(s => addressKey(s.address) === failure.recipient &&
    s.time >= start - 300 && s.time <= start + 60);
  const mine = matches.filter(s => s.actor === actor);
  if (!mine.length) return null;
  return {
    id, address: mine[0].address, time: failure.time,
    publicId: matches.every(s => s.publicId === mine[0].publicId) ? mine[0].publicId : "",
    subject: matches.length === 1 ? mine[0].subject : "",
  };
}
