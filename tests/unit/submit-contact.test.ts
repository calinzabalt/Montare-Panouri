import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONSENT_STORAGE_KEY, readConsent } from "@/lib/cookie-consent";
import { submitContact } from "@/lib/submit-contact";

const LEAD_EVENT = "manual_event_SUBMIT_LEAD_FORM";
const payload = { source: "Test", name: "Ion", phone: "0743" };

type FakeWindow = {
  localStorage: Storage;
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

function setup({ consent, gtag }: { consent?: string; gtag?: boolean } = {}) {
  const win: FakeWindow = {
    localStorage: fakeStorage(consent === undefined ? {} : { [CONSENT_STORAGE_KEY]: consent }),
  };
  if (gtag) win.gtag = vi.fn();
  vi.stubGlobal("window", win);
  return win;
}

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () =>
    typeof body === "string"
      ? new Response(body, { status })
      : Response.json(body, { status })
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe("submitContact", () => {
  it("POSTs JSON to /api/contact", async () => {
    setup();
    const fetchMock = mockFetch(200, { ok: true });
    await submitContact(payload);
    expect(fetchMock).toHaveBeenCalledWith("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  });

  it("returns ok on success", async () => {
    setup();
    mockFetch(200, { ok: true });
    await expect(submitContact(payload)).resolves.toEqual({ ok: true });
  });

  it("surfaces the server error message", async () => {
    setup();
    mockFetch(400, { ok: false, error: "Numele și telefonul sunt obligatorii." });
    await expect(submitContact(payload)).resolves.toEqual({
      ok: false,
      error: "Numele și telefonul sunt obligatorii.",
    });
  });

  it("uses a generic message when the response is not JSON", async () => {
    setup();
    mockFetch(502, "<html>Bad gateway</html>");
    await expect(submitContact(payload)).resolves.toEqual({
      ok: false,
      error: "Nu am putut trimite mesajul. Încercați din nou.",
    });
  });

  it("reports network errors", async () => {
    setup();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    const result = await submitContact(payload);
    expect(result).toEqual({
      ok: false,
      error: "Eroare de rețea. Verificați conexiunea și încercați din nou.",
    });
  });
});

describe("lead conversion tracking", () => {
  it("does not track without consent", async () => {
    const win = setup();
    mockFetch(200, { ok: true });
    await submitContact(payload);
    expect(win.dataLayer).toBeUndefined();
  });

  it("does not track when analytics was refused", async () => {
    const win = setup({ consent: JSON.stringify({ analytics: false }), gtag: true });
    mockFetch(200, { ok: true });
    await submitContact(payload);
    expect(win.gtag).not.toHaveBeenCalled();
    expect(win.dataLayer).toBeUndefined();
  });

  it("fires the gtag event after consent and a successful submit", async () => {
    const win = setup({ consent: JSON.stringify({ analytics: true }), gtag: true });
    mockFetch(200, { ok: true });
    await submitContact(payload);
    expect(win.gtag).toHaveBeenCalledWith("event", LEAD_EVENT);
  });

  it("queues the event in dataLayer when gtag has not loaded yet", async () => {
    const win = setup({ consent: JSON.stringify({ analytics: true }) });
    mockFetch(200, { ok: true });
    await submitContact(payload);
    expect(win.dataLayer).toEqual([["event", LEAD_EVENT]]);
  });

  it("does not track a failed submit", async () => {
    const win = setup({ consent: JSON.stringify({ analytics: true }), gtag: true });
    mockFetch(500, { ok: false, error: "x" });
    await submitContact(payload);
    expect(win.gtag).not.toHaveBeenCalled();
  });
});

describe("readConsent", () => {
  it.each([
    [undefined, null],
    ["not json", null],
    [JSON.stringify({ analytics: "yes" }), null],
    [JSON.stringify({}), null],
    [JSON.stringify({ analytics: true }), { analytics: true }],
    [JSON.stringify({ analytics: false, extra: 1 }), { analytics: false }],
  ])("parses %s as %j", (stored, expected) => {
    setup({ consent: stored });
    expect(readConsent()).toEqual(expected);
  });

  it("returns null on the server", () => {
    expect(readConsent()).toBeNull();
  });
});
