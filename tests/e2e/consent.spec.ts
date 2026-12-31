import { test, expect, gotoReady, GA_ID, LEAD_EVENT } from "./fixtures";

test.use({ dismissCookieBanner: false });

const banner = (page: import("@playwright/test").Page) =>
  page.getByText("Folosim cookie-uri esențiale", { exact: false });

test("no Google tracking request is made before consent", async ({ page, trackingRequests }) => {
  await gotoReady(page, "/");
  await expect(banner(page)).toBeVisible();
  await page.waitForTimeout(1000);

  expect(trackingRequests.map((r) => r.url())).toEqual([]);
  expect(await page.evaluate(() => typeof window.gtag)).toBe("undefined");
  expect(await page.evaluate(() => window.dataLayer)).toBeUndefined();
});

test("accepting loads GA4 and remembers the choice", async ({ page, trackingRequests }) => {
  await gotoReady(page, "/");
  const gtagRequest = page.waitForRequest((r) => r.url().includes("googletagmanager.com/gtag/js"));
  await page.getByRole("button", { name: "Accept", exact: true }).click();

  expect((await gtagRequest).url()).toContain(`id=${GA_ID}`);
  await expect(banner(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => typeof window.gtag)).toBe("function");
  expect(await page.evaluate(() => localStorage.getItem("mp_cookie_consent"))).toBe('{"analytics":true}');

  // On the next visit GA loads straight away and the banner stays hidden.
  const before = trackingRequests.length;
  await gotoReady(page, "/contact");
  await expect(banner(page)).toHaveCount(0);
  await expect.poll(() => trackingRequests.length).toBeGreaterThan(before);
});

test("refusing keeps tracking off across page loads", async ({ page, trackingRequests }) => {
  await gotoReady(page, "/");
  await page.getByRole("button", { name: "Refuz", exact: true }).click();
  await expect(banner(page)).toHaveCount(0);

  await gotoReady(page, "/servicii");
  await expect(banner(page)).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(trackingRequests).toHaveLength(0);
});

test("the footer link reopens the cookie settings", async ({ page }) => {
  await gotoReady(page, "/");
  await page.getByRole("button", { name: "Refuz", exact: true }).click();
  await expect(banner(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Setări cookie" }).click();
  await expect(banner(page)).toBeVisible();
});

test("the lead conversion event fires only after consent", async ({ page, leadApi }) => {
  await gotoReady(page, "/");
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  await expect.poll(() => page.evaluate(() => typeof window.gtag)).toBe("function");

  await page.locator("#hero-name").fill("Ion");
  await page.locator("#hero-phone").fill("0743");
  await page.getByRole("button", { name: "Solicită Estimarea Gratuită" }).click();
  await expect(page.getByText("Cerere Înregistrată!")).toBeVisible();
  expect(leadApi.requests).toHaveLength(1);

  const fired = await page.evaluate(
    (event) => (window.dataLayer ?? []).some((e) => (e as unknown[])[0] === "event" && (e as unknown[])[1] === event),
    LEAD_EVENT
  );
  expect(fired).toBe(true);
});

test("no conversion event is queued without consent", async ({ page, leadApi }) => {
  await gotoReady(page, "/");
  await page.getByRole("button", { name: "Refuz", exact: true }).click();

  await page.locator("#hero-name").fill("Ion");
  await page.locator("#hero-phone").fill("0743");
  await page.getByRole("button", { name: "Solicită Estimarea Gratuită" }).click();
  await expect(page.getByText("Cerere Înregistrată!")).toBeVisible();
  expect(leadApi.requests).toHaveLength(1);
  expect(await page.evaluate(() => window.dataLayer)).toBeUndefined();
});
