import { test, expect, gotoReady, validity } from "./fixtures";

const SERVER_ERROR = "Nu am putut trimite mesajul. Încercați din nou.";
const REQUIRED_ERROR = "Numele și telefonul sunt obligatorii.";

test.describe("Hero quick-estimate form", () => {
  test("submits name, phone and county and shows the success state", async ({ page, leadApi }) => {
    await gotoReady(page, "/");
    const form = page.locator("form").filter({ has: page.locator("#hero-name") });

    await form.locator("#hero-name").fill("Ion Popescu");
    await form.locator("#hero-phone").fill("0743 000 000");
    await form.locator("#hero-county").selectOption("Arad");
    await form.getByRole("button", { name: "Solicită Estimarea Gratuită" }).click();

    await expect(page.getByText("Cerere Înregistrată!")).toBeVisible();
    await expect(page.getByText("Vă contactăm la 0743 000 000")).toBeVisible();
    expect(leadApi.requests).toEqual([
      { source: "Hero — Calcul Rapid Estimare", name: "Ion Popescu", phone: "0743 000 000", county: "Arad" },
    ]);
  });

  test("blocks submission while required fields are empty", async ({ page, leadApi }) => {
    await gotoReady(page, "/");
    await page.getByRole("button", { name: "Solicită Estimarea Gratuită" }).click();

    const name = await validity(page, "#hero-name");
    expect(name.valueMissing).toBe(true);
    expect(name.message).not.toBe("");

    await page.locator("#hero-name").fill("Ion");
    await page.getByRole("button", { name: "Solicită Estimarea Gratuită" }).click();
    expect((await validity(page, "#hero-phone")).valueMissing).toBe(true);
    expect(leadApi.requests).toHaveLength(0);
  });

  test("shows the API validation message from the real route", async ({ page, leadApi }) => {
    // Whitespace passes the browser's `required` check but not the server's
    // trimming; the route rejects it with 400 before any mail code runs.
    leadApi.passThrough();
    await gotoReady(page, "/");
    await page.locator("#hero-name").fill("   ");
    await page.locator("#hero-phone").fill("0743 000 000");
    await page.getByRole("button", { name: "Solicită Estimarea Gratuită" }).click();

    await expect(page.getByText(REQUIRED_ERROR)).toBeVisible();
    await expect(page.getByText("Cerere Înregistrată!")).toHaveCount(0);
  });

  test("shows a loading label, then the server error, and allows retrying", async ({ page, leadApi }) => {
    leadApi.respondWith({ status: 500, body: { ok: false, error: SERVER_ERROR }, delayMs: 400 });
    await gotoReady(page, "/");
    await page.locator("#hero-name").fill("Ion");
    await page.locator("#hero-phone").fill("0743");
    await page.getByRole("button", { name: "Solicită Estimarea Gratuită" }).click();

    await expect(page.getByRole("button", { name: "Se trimite..." })).toBeDisabled();
    await expect(page.getByText(SERVER_ERROR)).toBeVisible();

    leadApi.respondWith({ status: 200, body: { ok: true } });
    await page.getByRole("button", { name: "Solicită Estimarea Gratuită" }).click();
    await expect(page.getByText("Cerere Înregistrată!")).toBeVisible();
    expect(leadApi.requests).toHaveLength(2);
  });
});

test.describe("Extended quote form section", () => {
  test("submits every field and shows the success state", async ({ page, leadApi }) => {
    await gotoReady(page, "/");
    await page.locator("#quote-name").fill("Adrian Popescu");
    await page.locator("#quote-phone").fill("0743 000 001");
    await page.locator("#quote-county").selectOption("Bihor (Oradea)");
    await page.locator("#quote-property").selectOption("Spațiu Comercial / Hală");
    await page.locator("#quote-roof").selectOption("Terasă Plat / Beton");
    await page.locator("#quote-battery").selectOption("Doar panouri (On-Grid)");
    await page.locator("#quote-bill").selectOption("Peste 1200 lei/lună (B2B)");
    await page.locator("#quote-notes").fill("Hală 600 mp.");
    await page.getByRole("button", { name: "Trimite cererea pentru estimare" }).click();

    await expect(page.getByRole("heading", { name: "Solicitare Trimisă cu Succes!" })).toBeVisible();
    expect(leadApi.requests).toHaveLength(1);
    expect(leadApi.requests[0]).toMatchObject({
      source: "Formular Ofertă Extins",
      name: "Adrian Popescu",
      phone: "0743 000 001",
      county: "Bihor (Oradea)",
      propertyType: "Spațiu Comercial / Hală",
      roofType: "Terasă Plat / Beton",
      batteryOption: "Doar panouri (On-Grid)",
      monthlyBill: "Peste 1200 lei/lună (B2B)",
      notes: "Hală 600 mp.",
    });
  });

  test("sends exactly what the untouched dropdowns show", async ({ page, leadApi }) => {
    await gotoReady(page, "/");
    await page.locator("#quote-bill").selectOption("300 - 600 lei/lună"); // the only one without a default
    const shown = async (id: string) => page.locator(`#${id}`).evaluate((el: HTMLSelectElement) => el.value);
    const expected = {
      county: await shown("quote-county"),
      propertyType: await shown("quote-property"),
      roofType: await shown("quote-roof"),
      batteryOption: await shown("quote-battery"),
      monthlyBill: await shown("quote-bill"),
    };
    await page.locator("#quote-name").fill("Ion");
    await page.locator("#quote-phone").fill("0743");
    await page.getByRole("button", { name: "Trimite cererea pentru estimare" }).click();
    await expect(page.getByRole("heading", { name: "Solicitare Trimisă cu Succes!" })).toBeVisible();
    expect(leadApi.requests[0]).toMatchObject(expected);
  });

  test("requires name and phone", async ({ page, leadApi }) => {
    await gotoReady(page, "/");
    await page.getByRole("button", { name: "Trimite cererea pentru estimare" }).click();
    expect((await validity(page, "#quote-name")).valueMissing).toBe(true);
    expect(leadApi.requests).toHaveLength(0);
  });

  test("starts with no monthly bill and requires one", async ({ page, leadApi }) => {
    await gotoReady(page, "/");
    await expect(page.locator("#quote-bill")).toHaveValue("");
    await page.locator("#quote-name").fill("Ion");
    await page.locator("#quote-phone").fill("0743");
    const submit = page.getByRole("button", { name: "Trimite cererea pentru estimare" });
    await submit.click();
    expect((await validity(page, "#quote-bill")).valueMissing).toBe(true);
    expect(leadApi.requests).toHaveLength(0);

    await page.locator("#quote-bill").selectOption("Sub 300 lei/lună");
    await submit.click();
    await expect(page.getByRole("heading", { name: "Solicitare Trimisă cu Succes!" })).toBeVisible();
    expect(leadApi.requests[0]).toMatchObject({ monthlyBill: "Sub 300 lei/lună" });
  });

  test("is also rendered on service pages", async ({ page, leadApi }) => {
    await gotoReady(page, "/servicii/sisteme-de-stocare-si-baterii");
    await page.locator("#quote-bill").selectOption("Sub 300 lei/lună");
    await page.locator("#quote-name").fill("Ion");
    await page.locator("#quote-phone").fill("0743");
    await page.getByRole("button", { name: "Trimite cererea pentru estimare" }).click();
    await expect(page.getByRole("heading", { name: "Solicitare Trimisă cu Succes!" })).toBeVisible();
    expect(leadApi.requests).toHaveLength(1);
  });
});

test.describe("Header quote modal", () => {
  test("opens from the header, submits, and closes", async ({ page, leadApi, isMobile }) => {
    await gotoReady(page, "/galerie");
    const trigger = isMobile
      ? page.getByRole("button", { name: "Ofertă", exact: true })
      : page.getByRole("button", { name: "Cere Ofertă", exact: true });
    await trigger.click();

    await expect(page.getByRole("heading", { name: "Cere Ofertă Montaj la Cheie" })).toBeVisible();
    await page.locator("#modal-name").fill("Maria Ionescu");
    await page.locator("#modal-phone").fill("0743 000 002");
    await page.locator("#modal-notes").fill("Vreau și baterie.");
    await page.getByRole("button", { name: "Trimite Cerere Estimare Montaj" }).click();

    await expect(page.getByRole("heading", { name: "Solicitare Trimisă cu Succes!" })).toBeVisible();
    expect(leadApi.requests[0]).toMatchObject({
      source: "Modal Cere Ofertă",
      name: "Maria Ionescu",
      phone: "0743 000 002",
      notes: "Vreau și baterie.",
    });

    await page.getByRole("button", { name: "Am înțeles / Închide" }).click();
    await expect(page.locator("#modal-name")).toHaveCount(0);
  });

  test("validates required fields and can be closed without sending", async ({ page, leadApi, isMobile }) => {
    await gotoReady(page, "/");
    await page.getByRole("button", { name: isMobile ? "Ofertă" : "Cere Ofertă", exact: true }).click();
    await page.getByRole("button", { name: "Trimite Cerere Estimare Montaj" }).click();
    expect((await validity(page, "#modal-name")).valueMissing).toBe(true);

    await page.getByRole("button", { name: "Închide" }).click();
    await expect(page.locator("#modal-name")).toHaveCount(0);
    expect(leadApi.requests).toHaveLength(0);
  });

  test("opens from the mobile menu", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile menu only");
    await gotoReady(page, "/");
    await page.getByRole("button", { name: "Meniu" }).click();
    await page.getByRole("button", { name: "Cere Ofertă Personalizată" }).click();
    await expect(page.locator("#modal-name")).toBeVisible();
  });
});

test.describe("5-step quote form (/cere-oferta)", () => {
  test("walks through every step and submits the chosen options", async ({ page, leadApi }) => {
    await gotoReady(page, "/cere-oferta");
    const next = page.getByRole("button", { name: "Pasul Următor" });
    const back = page.getByRole("button", { name: "Înapoi" });

    // Step 1: property type
    await expect(page.getByText("Pasul 1 din 5")).toBeVisible();
    await expect(page.getByText("Tip Proprietate", { exact: true })).toBeVisible();
    await expect(back).toHaveCount(0);
    await page.getByRole("button", { name: "Spațiu Comercial / Hală" }).click();
    await next.click();

    // Step 2: roof type
    await expect(page.getByText("Pasul 2 din 5")).toBeVisible();
    await expect(page.getByRole("heading", { name: "2. Ce tip de acoperiș are clădirea?" })).toBeVisible();
    await page.getByRole("button", { name: "Tablă Cutată / Lindab" }).click();
    await next.click();

    // Step 3: batteries
    await expect(page.getByText("Pasul 3 din 5")).toBeVisible();
    await expect(page.getByText("Stocare & Baterii")).toBeVisible();
    await page.getByRole("button", { name: "Nu, doresc doar montaj panouri solare" }).click();

    // Going back keeps earlier choices
    await back.click();
    await expect(page.getByText("Pasul 2 din 5")).toBeVisible();
    await expect(page.getByRole("button", { name: "Tablă Cutată / Lindab" })).toHaveClass(/border-emerald-500/);
    await next.click();
    await expect(page.getByRole("button", { name: "Nu, doresc doar montaj panouri solare" })).toHaveClass(
      /border-emerald-500/
    );
    await next.click();

    // Step 4: monthly bill
    await expect(page.getByText("Pasul 4 din 5")).toBeVisible();
    await expect(page.getByText("Consum Lunar")).toBeVisible();
    await page.getByRole("button", { name: "600 - 1200 lei / lună (Consum ~800 kWh)" }).click();
    await next.click();

    // Step 5: contact details
    await expect(page.getByText("Pasul 5 din 5")).toBeVisible();
    await expect(page.getByText("Date Contact Final")).toBeVisible();
    await expect(next).toHaveCount(0);

    const submit = page.getByRole("button", { name: "Trimite pentru estimare" });
    await submit.click();
    expect((await validity(page, "#step-name")).valueMissing).toBe(true);

    await page.locator("#step-name").fill("Vasile Pop");
    await page.locator("#step-phone").fill("0743 000 003");
    await page.locator("#step-email").fill("not-an-email");
    await submit.click();
    expect((await validity(page, "#step-email")).typeMismatch).toBe(true);
    expect(leadApi.requests).toHaveLength(0);

    await page.locator("#step-email").fill("vasile@example.com");
    await page.locator("#step-county").selectOption("Hunedoara");
    await page.locator("#step-city").fill("Deva");
    await submit.click();

    await expect(page.getByRole("heading", { name: "Solicitare Înregistrată!" })).toBeVisible();
    await expect(page.getByText("Vasile Pop", { exact: true })).toBeVisible();
    await expect(page.getByText("Hunedoara", { exact: true })).toBeVisible();

    expect(leadApi.requests).toEqual([
      {
        source: "Formular Pași — Cere Ofertă",
        name: "Vasile Pop",
        phone: "0743 000 003",
        email: "vasile@example.com",
        county: "Hunedoara",
        city: "Deva",
        propertyType: "Spațiu Comercial / Hală",
        roofType: "Tablă Cutată / Lindab",
        batteryOption: "Nu, doresc doar montaj panouri solare",
        monthlyBill: "600 - 1200 lei / lună (Consum ~800 kWh)",
        notes: "",
      },
    ]);
  });

  test("preselected choices are visible, the bill must be chosen, and that is what gets sent", async ({ page, leadApi }) => {
    await gotoReady(page, "/cere-oferta");
    const selected = page.locator("form button.border-emerald-500");
    const picked: string[] = [];
    for (let step = 1; step <= 4; step++) {
      await expect(page.getByText(`Pasul ${step} din 5`)).toBeVisible();
      if (step === 4) {
        await expect(selected).toHaveCount(0);
        await page.getByRole("button", { name: "Pasul Următor" }).click();
        await expect(page.getByText("Alegeți o variantă pentru a continua.")).toBeVisible();
        await expect(page.getByText("Pasul 4 din 5")).toBeVisible();
        await page.getByRole("button", { name: "Sub 300 lei / lună (Consum ~200 kWh)" }).click();
        await expect(page.getByText("Alegeți o variantă pentru a continua.")).toHaveCount(0);
      }
      await expect(selected).toHaveCount(1);
      picked.push((await selected.innerText()).trim());
      await page.getByRole("button", { name: "Pasul Următor" }).click();
    }
    await page.locator("#step-name").fill("Ion");
    await page.locator("#step-phone").fill("0743");
    await page.getByRole("button", { name: "Trimite pentru estimare" }).click();
    await expect(page.getByRole("heading", { name: "Solicitare Înregistrată!" })).toBeVisible();

    const sent = leadApi.requests[0];
    expect(picked[0]).toBe("Casă / Vilă Rezidențială"); // label differs from value "Casă / Vilă"
    expect(sent.propertyType).toBe("Casă / Vilă");
    expect([sent.roofType, sent.batteryOption, sent.monthlyBill]).toEqual(picked.slice(1));
  });

  test("shows the server error on the last step", async ({ page, leadApi }) => {
    leadApi.respondWith({ status: 500, body: { ok: false, error: SERVER_ERROR } });
    await gotoReady(page, "/cere-oferta");
    const next = page.getByRole("button", { name: "Pasul Următor" });
    for (let i = 0; i < 3; i++) await next.click();
    await page.getByRole("button", { name: "Sub 300 lei / lună (Consum ~200 kWh)" }).click();
    await next.click();
    await page.locator("#step-name").fill("Ion");
    await page.locator("#step-phone").fill("0743");
    await page.getByRole("button", { name: "Trimite pentru estimare" }).click();
    await expect(page.getByText(SERVER_ERROR)).toBeVisible();
    await expect(page.getByText("Pasul 5 din 5")).toBeVisible();
  });
});

test.describe("Contact page form", () => {
  test("sends a message and shows the success state", async ({ page, leadApi }) => {
    await gotoReady(page, "/contact");
    await page.locator("#contact-name").fill("Elena Marin");
    await page.locator("#contact-phone").fill("0743 000 004");
    await page.locator("#contact-email").fill("elena@example.com");
    await page.locator("#contact-subject").fill("Garanție");
    await page.locator("#contact-message").fill("Bună ziua, aș dori detalii.");
    await page.getByRole("button", { name: "TRIMITE MESAJUL GENERAL" }).click();

    await expect(page.getByRole("heading", { name: "Mesaj Trimis cu Succes!" })).toBeVisible();
    expect(leadApi.requests).toEqual([
      {
        source: "Pagină Contact",
        name: "Elena Marin",
        phone: "0743 000 004",
        email: "elena@example.com",
        subject: "Garanție",
        message: "Bună ziua, aș dori detalii.",
      },
    ]);
  });

  test("requires name, phone and message", async ({ page, leadApi }) => {
    await gotoReady(page, "/contact");
    const submit = page.getByRole("button", { name: "TRIMITE MESAJUL GENERAL" });
    await submit.click();
    expect((await validity(page, "#contact-name")).valueMissing).toBe(true);

    await page.locator("#contact-name").fill("Elena");
    await page.locator("#contact-phone").fill("0743");
    await submit.click();
    expect((await validity(page, "#contact-message")).valueMissing).toBe(true);
    expect(leadApi.requests).toHaveLength(0);
  });

  test("shows the server error message", async ({ page, leadApi }) => {
    leadApi.respondWith({ status: 500, body: { ok: false, error: SERVER_ERROR } });
    await gotoReady(page, "/contact");
    await page.locator("#contact-name").fill("Elena");
    await page.locator("#contact-phone").fill("0743");
    await page.locator("#contact-message").fill("Test");
    await page.getByRole("button", { name: "TRIMITE MESAJUL GENERAL" }).click();
    await expect(page.getByText(SERVER_ERROR)).toBeVisible();
  });
});
