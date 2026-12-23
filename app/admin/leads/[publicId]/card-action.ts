"use server";
import { listCode } from "@/lib/admin/list-code";

import { workEnabled } from "@/lib/admin/lead-work";
import { pilotChatEnabled } from "@/lib/admin/pilot-chat";
import { revalidatePath } from "next/cache";
import {
  canViewCardPilot,
  cardIsDefault,
  crmOwners,
  getAdminActorName,
} from "@/lib/admin/auth";
import { canManageContacts } from "@/lib/admin/contact-preview";
import {
  addAdminClientContact,
  editAdminContact,
  getAdminLeadDetails,
  revokeDocumentBundle,
  saveCardSection,
  saveListField,
  setAdminLeadArchived,
  updateAdminClientFields,
} from "@/lib/admin/leads";

export async function saveCard(
  form: FormData,
): Promise<{ error?: string; notice?: string }> {
  const field = (k: string) => String(form.get(k) ?? "").trim();
  const publicId = field("publicId"),
    op = field("op");
  if (
    !cardIsDefault() ||
    !(await canViewCardPilot()) ||
    (!/^TX-\d+$/.test(publicId) &&
      !(listCode(publicId) &&
        ["list-stage", "list-owner", "list-priority", "archive", "restore"].includes(op)))
  )
    return { error: "Увійдіть у CRM повторно." };
  const stale = {
    error:
      "Дані змінилися. Закрийте форму й оновіть картку перед редагуванням.",
  };
  const actorName = await getAdminActorName();
  let notice = "Зміни збережено.";
  try {
    const lead = await getAdminLeadDetails(publicId);
    if (!lead || lead.client.id !== field("clientId")) return stale;
    if (lead.isArchived && !["restore", "revoke"].includes(op)) return stale;
    if (
      !["revoke", "add", "label"].includes(op) &&
      lead.updatedAt !== field("version")
    )
      return stale;
    if (op === "list-owner" || op === "list-stage" || op === "list-priority") {
      if (
        process.env.TIMBERX_CRM_SIMPLE_LIST !== "1" ||
        !(await workEnabled()) ||
        !(await pilotChatEnabled())
      )
        return stale;
      const owner = op === "list-owner" ? field("owner") || null : lead.ownerId;
      if (
        owner &&
        owner !== lead.ownerId &&
        !crmOwners().some((o) => o.id === owner)
      )
        return stale;
      const result = await saveListField(
        lead,
        actorName,
        op === "list-stage"
          ? { status: field("status") }
          : op === "list-priority"
            ? { priority: field("priority") }
            : { owner },
        form,
      );
      revalidatePath("/admin/leads");
      revalidatePath("/admin/leads/" + publicId);
      return {
        notice:
          result.leelooSync && !result.leelooSync.synced
            ? "Збережено в CRM. Угоду не синхронізовано з Leeloo."
            : notice,
      };
    }
    switch (op) {
      case "project":
      case "finance": {
        const owner = op === "project" ? field("owner") || null : lead.ownerId;
        if (
          owner &&
          owner !== lead.ownerId &&
          !crmOwners().some((x) => x.id === owner)
        )
          return stale;
        if (
          op === "finance" &&
          field("specialTermsUnit") === "percent" &&
          Number(field("specialTermsValue")) > 100
        )
          return { error: "Відсоток не може перевищувати 100." };
        const result = await saveCardSection(lead, op, form, actorName, owner);
        if (result.leelooSync && !result.leelooSync.synced)
          notice = "Збережено в CRM. Угоду не синхронізовано з Leeloo.";
        break;
      }
      case "client": {
        const name = field("name"),
          company = field("company"),
          clientType = field("clientType"),
          relationshipStatus = field("relationshipStatus"),
          clientTypeOther = field("clientTypeOther"),
          relationshipStatusOther = field("relationshipStatusOther");
        if (!name && !company) return { error: "Вкажіть ім’я або компанію." };
        if (
          (clientType === "other" && !clientTypeOther) ||
          (relationshipStatus === "other" && !relationshipStatusOther)
        )
          return { error: "Заповніть уточнення для «Інше»." };
        if (
          field("previous") !==
          JSON.stringify([
            lead.client.name || "",
            lead.client.company || "",
            lead.client.clientType || "unknown",
            lead.client.clientTypeOther || "",
            lead.client.relationshipStatus || "regular",
            lead.client.relationshipStatusOther || "",
          ])
        )
          return stale;
        await updateAdminClientFields({
          publicId,
          name,
          company,
          clientType,
          relationshipStatus,
          clientTypeOther,
          relationshipStatusOther,
          actorName,
        });
        break;
      }
      case "add":
      case "label": {
        if (!(await canManageContacts())) return stale;
        const label = field("label");
        if (op === "label") {
          const contact = lead.contacts.find(
            (c) =>
              c.id === field("contactId") &&
              ["email", "phone"].includes(c.type),
          );
          if (!contact) return stale;
          form.set("operation", "label");
          await editAdminContact(publicId, form, actorName);
        } else {
          const contactType = field("contactType");
          if (
            !["phone", "email"].includes(contactType) ||
            !field("contactValue")
          )
            return { error: "Вкажіть телефон або Email." };
          const result = await addAdminClientContact({
            publicId,
            contactType,
            contactValue: field("contactValue"),
            label,
            isPrimary: null,
            actorName,
          });
          if (result)
            return {
              error:
                result === "invalid"
                  ? "Перевірте формат телефону або Email."
                  : "Контакт уже існує. Перевірте також приховані контакти.",
            };
          notice = "Контакт додано. За потреби зробіть його основним.";
        }
        break;
      }
      case "revoke": {
        const id = field("bundleId");
        if (
          !lead.bundles.some(
            (b) =>
              b.id === id &&
              b.type === "document_bundle" &&
              Date.parse(String(b.metadata.expiresAt)) > Date.now(),
          )
        )
          return stale;
        await revokeDocumentBundle(publicId, id);
        notice = "Доступ відкликано для всіх одержувачів.";
        break;
      }
      case "archive":
      case "restore": {
        const archived = op === "archive";
        if (lead.isArchived === archived) return stale;
        const result = await setAdminLeadArchived({
          publicId,
          archived,
          expectedVersion:lead.updatedAt,
          actorName,
          reason: archived ? field("reason") : null,
          note: field("note"),
        });
        notice = archived ? "Заявку архівовано." : "Заявку відновлено.";
        if (result.leelooSync && !result.leelooSync.synced)
          notice += " Угоду не синхронізовано з Leeloo.";
        break;
      }
      default:
        return stale;
    }
  } catch (e) {
    if (e instanceof Error && ["Stale card", "Stale list"].includes(e.message))
      return stale;
    return {
      error:
        "Не вдалося підтвердити збереження. Перевірте поля й оновіть картку перед повтором.",
    };
  }
  revalidatePath("/admin/leads");
  revalidatePath("/admin/leads/" + publicId);
  return { notice };
}
