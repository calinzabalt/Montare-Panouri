import { test as base, expect, type Page, type Request } from "@playwright/test";

export const LEAD_EVENT = "manual_event_SUBMIT_LEAD_FORM";
export const GA_ID = "G-47SVNCRJC8";
const TRACKING_HOSTS = /googletagmanager\.com|google-analytics\.com|doubleclick\.net|googleadservices\.com/;

type LeadResponse = { status: number; body: unknown; delayMs?: number };

export type LeadApi = {
  /** JSON bodies the browser POSTed to /api/contact. */
  requests: Array<Record<string, unknown>>;
  /** Change the mocked response for the next submissions. */
  respondWith(response: LeadResponse): void;
  /** Let requests reach the real route handler (SMTP is unreachable in E2E). */
  passThrough(): void;
};

type Fixtures = {
  /** When true (default), a "refused" consent is stored so the banner stays out of the way. */
  dismissCookieBanner: boolean;
  leadApi: LeadApi;
  trackingRequests: Request[];
};

export const test = base.extend<Fixtures>({
  dismissCookieBanner: [true, { option: true }],

  // Every request to Google tracking hosts is recorded and aborted, so tests
  // never send analytics hits but can still assert what the page tried to load.
  trackingRequests: [
    async ({ context }, use) => {
      const seen: Request[] = [];
      await context.route(TRACKING_HOSTS, (route) => {
        seen.push(route.request());
        return route.abort();
      });
      await use(seen);
    },
    { auto: true },
  ],

  // /api/contact is mocked by default: form tests never reach the mail code.
  leadApi: [
    async ({ page }, use) => {
      let response: LeadResponse = { status: 200, body: { ok: true } };
      let passThrough = false;
      const requests: Array<Record<string, unknown>> = [];

      await page.route("**/api/contact", async (route) => {
        requests.push(route.request().postDataJSON());
        if (passThrough) return route.continue();
        if (response.delayMs) await new Promise((r) => setTimeout(r, response.delayMs));
        return route.fulfill({ status: response.status, json: response.body });
      });

      await use({
        requests,
        respondWith: (r) => {
          response = r;
        },
        passThrough: () => {
          passThrough = true;
        },
      });
    },
    { auto: true },
  ],

  page: async ({ page, dismissCookieBanner }, use) => {
    if (dismissCookieBanner) {
      await page.addInitScript(() => {
        window.localStorage.setItem("mp_cookie_consent", JSON.stringify({ analytics: false }));
      });
    }
    await use(page);
  },
});

export { expect };

/** Navigate and wait until client components are hydrated and interactive. */
export async function gotoReady(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
}

/** Browser-native validation state of a form control. */
export async function validity(page: Page, selector: string) {
  return page.locator(selector).evaluate((el: HTMLInputElement) => ({
    valueMissing: el.validity.valueMissing,
    typeMismatch: el.validity.typeMismatch,
    message: el.validationMessage,
  }));
}
