import { NextResponse } from "next/server";
import { openSharedFile } from "@/lib/lead-system/file-shares";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorPage(title: string, message: string, status: number) {
  return new Response(
    `<!doctype html>
<html lang="uk">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} | TimberX</title>
</head>
<body style="margin:0;background:#f6f1ea;color:#25201a;font-family:Arial,sans-serif">
  <main style="min-height:100vh;display:grid;place-items:center;padding:24px">
    <section style="width:min(560px,100%);border:1px solid #e1d7c8;border-radius:12px;background:#fff;padding:28px;box-sizing:border-box">
      <p style="margin:0 0 12px;color:#a95815;font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase">TimberX</p>
      <h1 style="margin:0;font-size:28px;line-height:1.2">${title}</h1>
      <p style="margin:16px 0 0;color:#6f675e;font-size:17px;line-height:1.65">${message}</p>
      <p style="margin:20px 0 0;color:#8a8176;font-size:14px;line-height:1.5">Зверніться до менеджера TimberX, щоб отримати нове посилання.</p>
    </section>
  </main>
</body>
</html>`,
    {
      status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store, max-age=0",
        "referrer-policy": "no-referrer",
        "x-robots-tag": "noindex, nofollow",
      },
    },
  );
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;

  try {
    const result = await openSharedFile(token);

    if (result.status === "ready") {
      const response = NextResponse.redirect(result.signedUrl, 302);
      response.headers.set("cache-control", "no-store, max-age=0");
      response.headers.set("referrer-policy", "no-referrer");
      response.headers.set("x-robots-tag", "noindex, nofollow");
      return response;
    }

    if (result.status === "expired") {
      return errorPage(
        "Термін посилання завершився",
        "Документ більше не доступний за цим посиланням.",
        410,
      );
    }

    if (result.status === "revoked") {
      return errorPage(
        "Доступ до документа закрито",
        "Менеджер відкликав це посилання.",
        410,
      );
    }

    return errorPage(
      "Документ не знайдено",
      "Посилання неправильне або документ більше недоступний.",
      404,
    );
  } catch (error) {
    console.error("Secure document access failed", error);
    return errorPage(
      "Документ тимчасово недоступний",
      "Спробуйте відкрити посилання ще раз за кілька хвилин.",
      503,
    );
  }
}
