"use server";

import { redirect } from "next/navigation";
import { isAdminAuthenticated } from "@/lib/admin/auth";
import { createManualAdminLead, lookupAdminClientCandidates } from "@/lib/admin/leads";

async function requireAdmin() {
  if (!(await isAdminAuthenticated())) {
    throw new Error("Admin authentication required");
  }
}

export async function lookupManualClientAction(input: {
  phone?: string;
  email?: string;
  telegram?: string;
  viber?: string;
}) {
  await requireAdmin();
  return lookupAdminClientCandidates(input);
}

export async function createManualLeadAction(formData: FormData) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/leads?auth=invalid");
  }

  const result = await createManualAdminLead({
    name: formData.get("name"),
    company: formData.get("company"),
    clientType: formData.get("clientType"),
    clientTypeOther: formData.get("clientTypeOther"),
    relationshipStatus: formData.get("relationshipStatus"),
    relationshipStatusOther: formData.get("relationshipStatusOther"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    telegram: formData.get("telegram"),
    viber: formData.get("viber"),
    sourceKind: formData.get("sourceKind"),
    sourceKindOther: formData.get("sourceKindOther"),
    productInterest: formData.get("productInterest"),
    productInterestOther: formData.get("productInterestOther"),
    projectTitle: formData.get("projectTitle"),
    projectType: formData.get("projectType"),
    projectTypeOther: formData.get("projectTypeOther"),
    scale: formData.get("scale"),
    location: formData.get("location"),
    timeline: formData.get("timeline"),
    status: formData.get("status"),
    priority: formData.get("priority"),
    proposalAmount: formData.get("proposalAmount"),
    proposalCurrency: formData.get("proposalCurrency"),
    specialTermsValue: formData.get("specialTermsValue"),
    specialTermsUnit: formData.get("specialTermsUnit"),
    wonAmount: formData.get("wonAmount"),
    wonCurrency: formData.get("wonCurrency"),
    note: formData.get("note"),
  });

  redirect(
    `/admin/leads/${result.leadPublicId}?saved=${result.clientWasCreated ? "manual_created" : "manual_reused"}`,
  );
}

