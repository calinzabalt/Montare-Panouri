import type { ContactPayload } from "@/lib/contact-types";
import { readConsent } from "@/lib/cookie-consent";

type SubmitResult = { ok: true } | { ok: false; error: string };

const LEAD_FORM_EVENT = "manual_event_SUBMIT_LEAD_FORM";

function trackLeadFormConversion(): void {
  if (typeof window === "undefined") return;
  if (readConsent()?.analytics !== true) return;

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag === "function") {
    window.gtag("event", LEAD_FORM_EVENT);
    return;
  }

  window.dataLayer.push(["event", LEAD_FORM_EVENT]);
}

export async function submitContact(
  payload: ContactPayload
): Promise<SubmitResult> {
  try {
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; error?: string }
      | null;

    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || "Nu am putut trimite mesajul. Încercați din nou.",
      };
    }

    trackLeadFormConversion();
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Eroare de rețea. Verificați conexiunea și încercați din nou.",
    };
  }
}
