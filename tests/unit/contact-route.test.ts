import { beforeEach, describe, expect, it, vi } from "vitest";

// Nodemailer is fully mocked: these tests can never open an SMTP connection
// or send a real email to the client.
const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  const createTransport = vi.fn(() => ({ sendMail }));
  return { sendMail, createTransport };
});

vi.mock("nodemailer", () => ({
  default: { createTransport },
  createTransport,
}));

import { POST } from "@/app/api/contact/route";

type MailOptions = {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
};

const TEST_ENV = {
  SMTP_HOST: "smtp.test.invalid",
  SMTP_PORT: "587",
  SMTP_USER: "test-user",
  SMTP_PASS: "test-pass",
  SMTP_FROM: "Test <noreply@test.invalid>",
  MAIL_TO: "leads@test.invalid",
};

function postJson(body: unknown): Request {
  return new Request("http://localhost/api/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function call(body: unknown) {
  const res = await POST(postJson(body));
  return { status: res.status, json: (await res.json()) as { ok: boolean; error?: string } };
}

function lastMail(): MailOptions {
  expect(sendMail).toHaveBeenCalledTimes(1);
  return sendMail.mock.calls[0][0] as MailOptions;
}

beforeEach(() => {
  sendMail.mockReset();
  sendMail.mockResolvedValue({ messageId: "test" });
  createTransport.mockClear();
  for (const [key, value] of Object.entries(TEST_ENV)) vi.stubEnv(key, value);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

// One valid payload per form on the site, matching what each component sends.
const FORM_PAYLOADS = {
  hero: {
    source: "Hero — Calcul Rapid Estimare",
    name: "Ion Popescu",
    phone: "0743 000 000",
    county: "Arad",
  },
  quoteSection: {
    source: "Formular Ofertă Extins",
    name: "Adrian Popescu",
    phone: "0743 000 001",
    email: "adrian@example.com",
    county: "Timiș (Timișoara)",
    propertyType: "Casă / Vilă",
    roofType: "Tablă Cutată / Lindab",
    batteryOption: "Doar panouri (On-Grid)",
    monthlyBill: "300 - 600 lei/lună",
    notes: "Acoperiș orientat sud.",
  },
  modal: {
    source: "Modal Cere Ofertă",
    name: "Maria Ionescu",
    phone: "0743 000 002",
    county: "Bihor (Oradea)",
    service: "Instalații Panouri Fotovoltaice (Rezidențial)",
    notes: "",
  },
  stepForm: {
    source: "Formular Pași — Cere Ofertă",
    name: "Vasile Pop",
    phone: "0743 000 003",
    email: "",
    county: "Hunedoara",
    city: "Deva",
    propertyType: "Spațiu Comercial / Hală",
    roofType: "Terasă Plat / Beton",
    batteryOption: "Doresc recomandare tehnică",
    monthlyBill: "Peste 1200 lei / lună (Consum Comercial)",
    notes: "",
  },
  contactPage: {
    source: "Pagină Contact",
    name: "Elena Marin",
    phone: "0743 000 004",
    email: "elena@example.com",
    subject: "Întrebare garanție",
    message: "Bună ziua,\nAș dori detalii despre garanție.",
  },
} as const;

describe("POST /api/contact: valid submissions", () => {
  it.each(Object.entries(FORM_PAYLOADS))("accepts the %s form payload and emails it", async (_form, payload) => {
    const { status, json } = await call(payload);

    expect(status).toBe(200);
    expect(json).toEqual({ ok: true });

    const mail = lastMail();
    expect(mail.to).toBe(TEST_ENV.MAIL_TO);
    expect(mail.from).toBe(TEST_ENV.SMTP_FROM);
    expect(mail.subject).toBe(`[MontarePanouri] ${payload.source} — ${payload.name}`);
    expect(mail.text).toContain(`Nume: ${payload.name}`);
    expect(mail.text).toContain(`Telefon: ${payload.phone}`);
  });

  it("builds the SMTP transport from environment variables", async () => {
    await call(FORM_PAYLOADS.hero);
    expect(createTransport).toHaveBeenCalledWith({
      host: TEST_ENV.SMTP_HOST,
      port: 587,
      secure: false,
      auth: { user: TEST_ENV.SMTP_USER, pass: TEST_ENV.SMTP_PASS },
    });
  });

  it("uses a secure connection on port 465", async () => {
    vi.stubEnv("SMTP_PORT", "465");
    await call(FORM_PAYLOADS.hero);
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ port: 465, secure: true }));
  });

  it("sets reply-to only when the visitor gave an email", async () => {
    await call(FORM_PAYLOADS.contactPage);
    expect(lastMail().replyTo).toBe("elena@example.com");

    sendMail.mockClear();
    await call(FORM_PAYLOADS.hero);
    expect(lastMail().replyTo).toBeUndefined();
  });

  it("falls back to a default source label", async () => {
    await call({ name: "Ion", phone: "0743" });
    expect(lastMail().subject).toBe("[MontarePanouri] Formular site — Ion");
  });

  it("falls back to SMTP_USER as sender when SMTP_FROM is empty", async () => {
    vi.stubEnv("SMTP_FROM", "");
    await call(FORM_PAYLOADS.hero);
    expect(lastMail().from).toBe(TEST_ENV.SMTP_USER);
  });
});

describe("POST /api/contact: trimming and limits", () => {
  it("trims whitespace from every field", async () => {
    await call({ source: "  Test  ", name: "  Ion Popescu \n", phone: "\t0743 000 000  ", email: " a@b.ro " });
    const mail = lastMail();
    expect(mail.subject).toBe("[MontarePanouri] Test — Ion Popescu");
    expect(mail.text).toContain("Nume: Ion Popescu\n");
    expect(mail.text).toContain("Telefon: 0743 000 000\n");
    expect(mail.replyTo).toBe("a@b.ro");
  });

  it("drops empty and whitespace-only optional fields from the email", async () => {
    await call({ name: "Ion", phone: "0743", email: "   ", city: "", notes: "\n\n" });
    const mail = lastMail();
    expect(mail.text).not.toContain("Email:");
    expect(mail.text).not.toContain("Localitate:");
    expect(mail.text).not.toContain("Observații:");
  });

  it.each([
    ["name", 120],
    ["phone", 40],
    ["source", 80],
    ["email", 160],
    ["county", 80],
    ["city", 80],
    ["subject", 160],
    ["service", 160],
    ["propertyType", 120],
    ["roofType", 120],
    ["batteryOption", 160],
    ["monthlyBill", 120],
    ["message", 4000],
    ["notes", 4000],
  ])("truncates oversized %s to %i characters", async (field, max) => {
    const huge = "x".repeat(max + 500);
    const body: Record<string, string> = { name: "Ion", phone: "0743", [field]: huge };
    const { status } = await call(body);

    expect(status).toBe(200);
    const { text } = lastMail();
    expect(text).toContain("x".repeat(max));
    expect(text).not.toContain("x".repeat(max + 1));
  });

  it("ignores unknown fields", async () => {
    await call({ name: "Ion", phone: "0743", isAdmin: true, bcc: "attacker@example.com" });
    const mail = lastMail() as MailOptions & Record<string, unknown>;
    expect(mail.bcc).toBeUndefined();
    expect(mail.text).not.toContain("attacker@example.com");
  });
});

describe("POST /api/contact: invalid submissions", () => {
  it.each([
    ["missing name", { phone: "0743" }],
    ["missing phone", { name: "Ion" }],
    ["empty body", {}],
    ["whitespace-only name", { name: "   ", phone: "0743" }],
    ["whitespace-only phone", { name: "Ion", phone: " \n\t " }],
    ["non-string name", { name: 123, phone: "0743" }],
    ["array phone", { name: "Ion", phone: ["0743"] }],
    ["object name", { name: { first: "Ion" }, phone: "0743" }],
    ["null fields", { name: null, phone: null }],
  ])("rejects %s with 400 and sends nothing", async (_label, body) => {
    const { status, json } = await call(body);
    expect(status).toBe(400);
    expect(json).toEqual({ ok: false, error: "Numele și telefonul sunt obligatorii." });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("returns 500 for malformed JSON and sends nothing", async () => {
    const { status, json } = await call("{not json");
    expect(status).toBe(500);
    expect(json.ok).toBe(false);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("returns 500 for a JSON null body", async () => {
    const { status } = await call("null");
    expect(status).toBe(500);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("returns 500 with a generic message when SMTP fails", async () => {
    sendMail.mockRejectedValueOnce(new Error("SMTP down"));
    const { status, json } = await call(FORM_PAYLOADS.hero);
    expect(status).toBe(500);
    expect(json).toEqual({ ok: false, error: "Nu am putut trimite mesajul. Încercați din nou." });
    expect(JSON.stringify(json)).not.toContain("SMTP down");
  });

  it.each(["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "MAIL_TO"])(
    "returns 500 without sending when %s is not configured",
    async (key) => {
      vi.stubEnv(key, "");
      const { status } = await call(FORM_PAYLOADS.hero);
      expect(status).toBe(500);
      expect(sendMail).not.toHaveBeenCalled();
    }
  );
});

describe("POST /api/contact: injection-like input", () => {
  it("HTML-escapes every field in the email body", async () => {
    await call({
      source: "<img src=x onerror=alert(1)>",
      name: '<script>alert("x")</script>',
      phone: "0743",
      message: 'Tom & Jerry "quoted" <b>bold</b>',
    });
    const { html } = lastMail();

    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("Tom &amp; Jerry &quot;quoted&quot; &lt;b&gt;bold&lt;/b&gt;");
  });

  it("keeps the plain-text body unchanged (no escaping needed)", async () => {
    await call({ name: "<b>Ion</b>", phone: "0743" });
    expect(lastMail().text).toContain("Nume: <b>Ion</b>");
  });

  it("passes SQL-like strings through as inert text", async () => {
    const sqlish = "Robert'); DROP TABLE leads;--";
    const { status } = await call({ name: sqlish, phone: "0743" });
    expect(status).toBe(200);
    expect(lastMail().text).toContain(`Nume: ${sqlish}`);
  });

  it("does not let a header-injection attempt add recipients", async () => {
    await call({
      name: "Ion\r\nBcc: attacker@example.com",
      phone: "0743",
      email: "visitor@example.com\r\nBcc: attacker@example.com",
    });
    const mail = lastMail() as MailOptions & Record<string, unknown>;
    expect(mail.to).toBe(TEST_ENV.MAIL_TO);
    expect(mail.bcc).toBeUndefined();
    expect(mail.cc).toBeUndefined();
  });

  it("ignores prototype-pollution keys", async () => {
    const { status } = await call('{"name":"Ion","phone":"0743","__proto__":{"polluted":true}}');
    expect(status).toBe(200);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
