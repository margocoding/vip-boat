import { isLanguage, localized, type Language } from "@/data/locale";
import { t } from "@/i18n/messages";
import { acceptEnquiry, PastRentalDate } from "@/lib/enquiry-service";
import { Problem, fields, problem } from "@/lib/management";
import { readBody, readUrlEncoded } from "@/lib/urlencoded";
import { errorInfo, log } from "@/lib/log";

export async function POST(request: Request) {
  const json = request.headers.get("content-type")?.split(";")[0] === "application/json";
  const wantsJson = json || request.headers.get("accept")?.includes("application/json");
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  let language: Language = "ru";
  try {
    let form: URLSearchParams | null;
    if (json) {
      const body = await readBody(request, 24 * 1024);
      if (body === null) throw new Problem(413, "Слишком большая заявка.");
      let input;
      try {
        input = JSON.parse(body);
      } catch {
        throw new Problem(400, "Некорректный JSON.");
      }
      form = new URLSearchParams();
      for (const [k, v] of Object.entries(fields(input))) {
        if (k === "estimate") form.set(k, JSON.stringify(v));
        else if (typeof v === "string" || typeof v === "number") form.set(k, String(v));
        else if (v === true) form.set(k, "1");
      }
    } else form = await readUrlEncoded(request, 24 * 1024);
    if (!form) throw new Problem(400, "Проверьте формат заявки.");
    const locale = form.get("language") ?? "";
    language = isLanguage(locale) ? locale : "ru";
    form.set("language", language);
    log("info", "enquiry.received", { json, language, fields: [...new Set(form.keys())].sort() });
    if (form.get("website")?.trim()) log("warn", "enquiry.ignored", { reason: "hidden website field is filled (spam trap or browser autofill)" });
    const id = form.get("website")?.trim()
      ? undefined
      : await acceptEnquiry(form, request.headers.get("idempotency-key"));
    const location = localized(language, "/spasibo");
    return wantsJson
      ? Response.json({ id, location }, { status: json ? 201 : 200, headers: { "Cache-Control": "no-store" } })
      : new Response(null, { status: 303, headers: { Location: location } });
  } catch (error) {
    if (error instanceof PastRentalDate) {
      const message = t(language).enquiries.pastDate;
      return wantsJson ? Response.json({ code: "past_date", error: message }, { status: 422 }) : new Response(message, { status: 422 });
    }
    const failure = problem(error);
    log(failure.status >= 500 ? "error" : "warn", "enquiry.rejected", { status: failure.status, detail: failure.message, ...(failure.status >= 500 ? errorInfo(error) : {}) });
    const status = !json && failure.status === 422 ? 400 : failure.status;
    return wantsJson
      ? Response.json(
          { error: t(language).enquiries.failure, ...(json ? { detail: failure.message } : {}) },
          { status },
        )
      : new Response(t(language).enquiries.failure, { status });
  }
}
