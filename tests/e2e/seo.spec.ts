import { test, expect, gotoReady } from "./fixtures";
import services from "../../src/data/services.json";
import blog from "../../src/data/blog.json";

const SITE = "https://montarepanouri.ro";

const STATIC_PAGES = [
  "/",
  "/servicii",
  "/galerie",
  "/blog",
  "/contact",
  "/cere-oferta",
  "/politica-confidentialitate",
  "/politica-cookies",
  "/termeni-conditii",
];
const ALL_PAGES = [
  ...STATIC_PAGES,
  ...services.map((s) => `/servicii/${s.slug}`),
  ...blog.map((b) => `/blog/${b.slug}`),
];

test.describe("pages render", () => {
  for (const path of ALL_PAGES) {
    test(`${path} returns 200 with one h1 and no runtime errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(err.message));

      const res = await page.goto(path, { waitUntil: "networkidle" });
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toBeVisible();
      await expect(page).toHaveTitle(/MontarePanouri\.ro/);
      expect(errors).toEqual([]);
    });
  }

  test("unknown routes return 404", async ({ page }) => {
    const res = await page.goto("/pagina-care-nu-exista");
    expect(res?.status()).toBe(404);
  });

  test("the layout does not scroll horizontally", async ({ page }) => {
    await gotoReady(page, "/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("crawler files", () => {
  test("sitemap.xml lists every public page", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("xml");
    const xml = await res.text();
    for (const path of ALL_PAGES) {
      const url = path === "/" ? SITE : `${SITE}${path}`;
      expect(xml).toContain(`<loc>${url}</loc>`);
    }
  });

  test("robots.txt allows crawling and points to the sitemap", async ({ request }) => {
    const res = await request.get("/robots.txt");
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toMatch(/User-Agent: \*/i);
    expect(body).toContain("Allow: /");
    expect(body).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });

  test("llms.txt is served as text and links to the services", async ({ request }) => {
    const res = await request.get("/llms.txt");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/plain");
    const body = await res.text();
    expect(body.startsWith("# MontarePanouri.ro")).toBe(true);
    for (const s of services) expect(body).toContain(`${SITE}/servicii/${s.slug}`);
  });
});

async function jsonLd(page: import("@playwright/test").Page) {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.map((text) => {
    const data = JSON.parse(text) as Record<string, unknown>;
    expect(data["@context"]).toBe("https://schema.org");
    return data;
  });
}

test.describe("structured data (JSON-LD)", () => {
  test("home page has LocalBusiness and FAQPage", async ({ page }) => {
    await gotoReady(page, "/");
    const items = await jsonLd(page);
    const types = items.map((i) => i["@type"]);
    expect(types).toEqual(expect.arrayContaining(["LocalBusiness", "FAQPage"]));

    const business = items.find((i) => i["@type"] === "LocalBusiness")!;
    expect(business).toMatchObject({ url: SITE, address: { addressCountry: "RO" } });
    expect(business.telephone).toBeTruthy();

    const faq = items.find((i) => i["@type"] === "FAQPage") as { mainEntity: Array<Record<string, unknown>> };
    expect(faq.mainEntity.length).toBeGreaterThan(0);
    for (const q of faq.mainEntity) {
      expect(q["@type"]).toBe("Question");
      expect(q.acceptedAnswer).toMatchObject({ "@type": "Answer" });
    }
  });

  test("service pages have a Service schema", async ({ page }) => {
    const service = services[0];
    await gotoReady(page, `/servicii/${service.slug}`);
    const types = (await jsonLd(page)).map((i) => i["@type"]);
    expect(types).toEqual(expect.arrayContaining(["LocalBusiness", "Service"]));
  });

  test("blog posts have a BlogPosting schema", async ({ page }) => {
    const post = blog[0];
    await gotoReady(page, `/blog/${post.slug}`);
    const items = await jsonLd(page);
    const article = items.find((i) => i["@type"] === "BlogPosting");
    expect(article).toBeDefined();
    expect(article!.headline).toBeTruthy();
    expect(article!.datePublished).toBeTruthy();
  });

  test("every page's JSON-LD parses", async ({ page }) => {
    for (const path of ["/contact", "/cere-oferta", "/galerie", "/blog"]) {
      await page.goto(path);
      const items = await jsonLd(page);
      expect(items.length).toBeGreaterThan(0);
    }
  });
});

test.describe("social sharing metadata", () => {
  for (const path of ALL_PAGES) {
    test(`${path} has lang, title, description and share images`, async ({ request }) => {
      const html = await (await request.get(path)).text();
      expect(html).toMatch(/<html[^>]*lang="ro"/);
      expect(html).toMatch(/<meta name="description" content="[^"]{20,}"/);
      expect(html).toMatch(/<meta property="og:title" content="[^"]+"/);
      expect(html).toMatch(new RegExp(`<meta property="og:image" content="${SITE}/images/[^"]+\\.jpg"`));
      expect(html).toMatch(new RegExp(`<meta name="twitter:image" content="${SITE}/images/[^"]+\\.jpg"`));
      expect(html).toContain('<meta name="twitter:card" content="summary_large_image"');
    });
  }
});
