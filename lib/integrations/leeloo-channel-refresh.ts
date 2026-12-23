import "server-only";
import { getLeelooPersonByAccountId, type LeelooPersonAccount } from "./leeloo";
import {
  insertSupabaseRow,
  selectSupabaseRows,
} from "@/lib/lead-system/supabase-rest";

type Target = { accountId: string; personId: string };
const table = "leeloo_communication_channels";
const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const disconnected = (account: LeelooPersonAccount) =>
  /^(disconnected|inactive|unsubscribed|blocked|deleted|disabled|unavailable|unlinked)$/i.test(
    text(account.connection_status),
  );
const messenger = (account: LeelooPersonAccount) => {
  const name = text(account.from)
    .toLowerCase()
    .replace(/[\s_-]/g, "");
  return ["whatsapp", "viber", "telegram"].includes(name) ? name : null;
};

// Never use a phone, display name or email to infer ownership of a new channel.
async function register(
  clientId: string,
  personId: string,
  accountId: string,
  kind: string,
) {
  const owners = await selectSupabaseRows({
    table,
    select: "client_id,account_id",
    filters: { person_id: personId },
  });
  if (!owners.length || owners.some((row) => row.client_id !== clientId))
    return false;
  const existing = await selectSupabaseRows({
    table,
    select: "client_id,person_id",
    filters: { account_id: accountId },
  });
  if (existing.length)
    return (
      existing.length === 1 &&
      existing[0].client_id === clientId &&
      existing[0].person_id === personId
    );
  const person = await getLeelooPersonByAccountId(accountId);
  const account = person.accounts?.find((a) => a.account_id === accountId);
  if (
    person.id !== personId ||
    !account ||
    disconnected(account) ||
    messenger(account) !== kind
  )
    return false;
  // INSERT only. A concurrent webhook must never have its mapping overwritten.
  await insertSupabaseRow({
    table,
    payload: {
      client_id: clientId,
      person_id: personId,
      account_id: accountId,
      communication_channel_id: text(account.connection_id) || accountId,
      channel_type: kind,
      display_name: text(person.name) || null,
      is_primary: false,
    },
  });
  return true;
}

export async function resolveChatTargets(clientId: string) {
  const rows = await selectSupabaseRows({
    table,
    select: "account_id,person_id,channel_type",
    filters: { client_id: clientId },
    order: "is_primary.desc,updated_at.desc,account_id.asc",
  });
  const targets = new Map<string, Target>();
  const people = new Map<string, Set<string>>();
  const kinds = new Map<string, string>();
  const issues: Record<string, number> = {};
  const issue = (reason: string) => {
    issues[reason] = (issues[reason] ?? 0) + 1;
  };
  let disconnectedCount = 0;
  for (const row of rows) {
    const accountId = text(row.account_id),
      personId = text(row.person_id);
    if (!accountId || !personId) {
      issue("invalid_link");
      continue;
    }
    const type = text(row.channel_type).toLowerCase();
    kinds.set(
      accountId,
      [
        "telegram",
        "viber",
        "whatsapp",
        "sendgrid",
        "email",
        "mandrill",
      ].includes(type)
        ? type
        : "other",
    );
    if (!people.has(personId)) people.set(personId, new Set());
    people.get(personId)!.add(accountId);
  }
  for (const [personId, ids] of people) {
    // One successful lookup covers the person's accounts. A failed seed can
    // be replaced by another already linked account of the same person.
    let profile;
    const invalid = new Set<string>();
    for (const id of ids) {
      try {
        const candidate = await getLeelooPersonByAccountId(id);
        if (candidate.id !== personId) {
          invalid.add(id);
          issue("owner_mismatch");
          continue;
        }
        if (!candidate.accounts?.some((a) => a.account_id === id)) {
          issue("seed_missing");
          invalid.add(id);
          continue;
        }
        profile = candidate;
        break;
      } catch {
        continue;
      }
    }
    if (!profile?.accounts?.length) issue("profile_unavailable");
    const accounts = profile?.accounts || [];
    for (const accountId of ids) {
      if (invalid.has(accountId)) continue;
      const account = accounts.find((a) => a.account_id === accountId);
      if (account && disconnected(account)) {
        disconnectedCount++;
        continue;
      }
      if (accounts.length && !account) {
        // A partial profile must not suppress a separately linked email account.
        try {
          const owner = await getLeelooPersonByAccountId(accountId);
          const match = owner.accounts?.find((a) => a.account_id === accountId);
          if (owner.id !== personId || !match) {
            issue("unconfirmed_link");
            continue;
          }
          if (disconnected(match)) {
            disconnectedCount++;
            continue;
          }
        } catch {
          issue("lookup_failed");
          continue;
        }
      }
      targets.set(accountId, { personId, accountId });
    }
    for (const account of accounts) {
      const accountId = text(account.account_id),
        kind = messenger(account);
      if (
        !kind ||
        !accountId ||
        ids.has(accountId) ||
        disconnected(account) ||
        targets.has(accountId)
      )
        continue;
      try {
        if (await register(clientId, personId, accountId, kind)) {
          kinds.set(accountId, kind);
          targets.set(accountId, { personId, accountId });
        } else issue("registration_rejected");
      } catch {
        issue("registration_failed");
      }
    }
  }
  return {
    targets: [...targets.values()],
    incomplete: Object.keys(issues).length > 0,
    linked: rows.length,
    kinds,
    issues,
    disconnectedCount,
  };
}
