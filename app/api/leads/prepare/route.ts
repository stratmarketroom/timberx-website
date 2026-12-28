import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { intakeRpc } from "@/lib/lead-system/supabase-rest";
import { generalTypicalProjects, modularTypicalProjects } from "@/lib/typical-projects";
import { generalDirection, generalDirectCtas, generalEmailCtas, isGeneralHeaderPage } from "@/lib/lead-system/attribution";
import { modularDirection, modularDirectCtas, isModularPage, glulamDirection, glulamDirectCtas, isGlulamPage, frameDirectCtas, frameDirection, isFramePage, isTrussPage, trussDirectCtas, trussDirection } from "@/lib/lead-system/attribution";

const limits = {
  sourcePage: 500, sourceCta: 160, scale: 220, timeline: 220, location: 220,
  name: 160, phone: 40, landingPage: 1000, referrer: 1000, gclid: 300, fbclid: 300,
  utmSource: 200, utmMedium: 200, utmCampaign: 200, utmTerm: 200, utmContent: 200,
};

function generalAllowed(page: unknown, cta: unknown) {
  if (typeof page !== "string" || !page.startsWith("/") || page.startsWith("//") ||
      ![...generalDirectCtas,...generalEmailCtas].some(value => value === cta)) return false;
  const path = page.replace(/\/$/, "");
  switch (cta) {
    case "general_header": case "general_mobile": return isGeneralHeaderPage(page);
    case "home_email": return path === "";
    case "footer_email": return path !== "" && !path.startsWith("/admin") && !path.startsWith("/monomodul");
    case "factory_hero": case "factory_materials": case "factory_economics": case "factory_estimate":
      return path === "/rishennia/dlya-zavodiv-ta-vyrobnytstv";
    case "crew_hero": case "crew_kit": case "crew_economics": case "crew_estimate":
      return path === "/rishennia/dlya-bryhad";
    case "community_hero": case "community_kit": case "community_economics": case "community_estimate":
      return path === "/modulni-budynky/dlya-gromad";
    case "builders_hero": case "builders_economics": case "builders_estimate":
      return path === "/rishennia/dlya-budivelnykh-kompaniy";
    case "production_hero": case "production_project": return path === "/technologies";
    default: return path === "/contacts";
  }
}

export async function POST(request: Request) {
  const trussEnabled = process.env.NEXT_PUBLIC_TRUSS_PILOT === "1";
  if (process.env.TIMBERX_CRM_SEQUENCE !== "1" ||
      process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC !== "1" || process.env.TIMBERX_QUIZ_CONFIRM !== "1") {
    return Response.json({ ok: false }, { status: 503 });
  }
  const rate = checkRateLimit({ key: "quiz:" + getClientIp(request), limit: 5, windowMs: 600000 });
  if (!rate.allowed) return rateLimitResponse(rate);
  const input = await request.json().catch(() => null);
  const glulam = input?.kind === "glulam_direct";
  const modular = input?.kind === "modular_direct";
  const general = input?.kind === "general_direct";
  const truss = input?.kind === "truss_direct";
  const direct = truss || general || modular || glulam || input?.kind === "frame_direct";
  const allowed = truss ? trussEnabled && input.productInterest === trussDirection &&
    isTrussPage(input.sourcePage) && trussDirectCtas.includes(input.sourceCta)
    : general ? input.productInterest === generalDirection && generalAllowed(input.sourcePage, input.sourceCta)
    : modular ? input.productInterest === modularDirection && isModularPage(input.sourcePage) &&
    modularDirectCtas.includes(input.sourceCta)
    : glulam ? input.productInterest === glulamDirection && isGlulamPage(input.sourcePage) &&
    glulamDirectCtas.includes(input.sourceCta) &&
    (input.sourcePage.replace(/\/$/, "") === "/kleyeni-konstruktsii" || ["glulam_header","glulam_mobile"].includes(input.sourceCta))
    : direct ? input.productInterest === frameDirection &&
    isFramePage(input.sourcePage) && frameDirectCtas.includes(input.sourceCta) &&
    (input.sourcePage.replace(/\/$/, "") === "/karkasno-panelni-budynky" || ["frame_header","frame_mobile"].includes(input.sourceCta))
    : input?.productInterest === generalDirection || input?.productInterest === modularDirection || input?.productInterest === glulamDirection || (trussEnabled && input?.productInterest === trussDirection) ||
    input?.productInterest === frameDirection;
  if ((!truss && trussDirectCtas.includes(input?.sourceCta)) || !allowed || (!direct && input?.hasConsent !== true) ||
      typeof input.retryId !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.retryId)) {
    return Response.json({ ok: false }, { status: 400 });
  }
  const details = Object.fromEntries(Object.entries(limits).map(([field, max]) => [
    field, typeof input[field] === "string" ? input[field].trim().slice(0, max) || null : null,
  ]));
  // Derive the model from the catalog, never from a browser-supplied title.
  if (input.productInterest === frameDirection) {
    const path = details.sourcePage?.replace(/\/$/, "");
    const project = generalTypicalProjects.find(p => p.category === "frame" && path === "/proekty/" + p.slug);
    if (!project && (details.sourceCta === "typical_project_estimate" || path?.startsWith("/proekty/") ||
        path?.startsWith("/modulni-budynky/proekty/"))) {
      return Response.json({ ok: false }, { status: 400 });
    }
    if (project) {
      details.projectTitle = project.title;
      details.projectSlug = project.slug;
      details.projectType = project.slug === "panelno-modulnyi-budynok-93m" ? "Каркасний будинок 93 м²" : project.title;
    }
  }
  if (input.productInterest === modularDirection) {
    const path = details.sourcePage?.replace(/\/$/, "");
    const project = modularTypicalProjects.find(p => path === "/modulni-budynky/proekty/" + p.slug);
    if (!project && (path?.startsWith("/modulni-budynky/proekty/") || details.sourceCta === "typical_project_estimate")) {
      return Response.json({ ok: false }, { status: 400 });
    }
    if (project) {
      details.projectTitle = project.title;
      details.projectSlug = project.slug;
    }
  }
  // Only Leeloo collects contact details for direct requests.
  if (direct) {
    for (const field of ["name", "phone", "scale", "timeline", "location"]) delete details[field];
  }
  const ticket = await intakeRpc("tx_prepare", {
    p_retry: input.retryId,
    p_details: { ...details, productInterest: input.productInterest,
      ...(direct ? { kind: input.kind } : { hasConsent: true }) },
  });
  return ticket ? Response.json({ ok: true, ticket }, { headers: { "Cache-Control": "no-store" } })
    : Response.json({ ok: false, error: "Спроба вже завершена або застаріла. Відкрийте квіз знову." }, { status: 409 });
}
