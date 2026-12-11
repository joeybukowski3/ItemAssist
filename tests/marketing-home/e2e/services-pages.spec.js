// The services, quote and thank-you pages at 1280px and 390px: layout, the decodemyitem handoff, and that a serial number in the
// address is dropped before anything reads it. Analytics is blocked by the shared fixture; ad hosts and Turnstile are aborted.
const path = require("path");
const { test, expect, stubSite, horizontalOverflow } = require("./helpers.js");

const AD_HOSTS = /googlesyndication|doubleclick|adservice|googleadservices|adtrafficquality/;
const WIDTHS = [1280, 390];
const SHOTS = path.join(__dirname, "../../../test-results/services-screens");
const HANDOFF = "service=full_claim_report&brand=Goodman&model=GSX140361&category=Air%20conditioner&result_id=3f2a9c1e-8b7d-4c1a-9f0e-1a2b3c4d5e6f&result_status=resolved&placement=rcv-calculator&source=decodemyitem&serial=1806123456";

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-1440", "sets its own widths");
  await page.route(AD_HOSTS, (route) => route.abort());
});

async function open(page, url, width) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width, height: 900 });
  await page.goto(url);
  await page.waitForLoadState("load");
  return errors;
}

for (const width of WIDTHS) {
  test(`services page at ${width}px: four priced services, the quote band, no overflow and no page errors`, async ({ page }) => {
    await stubSite(page);
    const errors = await open(page, `/services?${HANDOFF}`, width);
    await expect(page.locator("[data-service]")).toHaveCount(4);
    await expect(page.locator(".svc-price strong")).toHaveText(["$25", "$35", "$49", "$149"]);
    await expect(page.locator(".svc-card--best .svc-badge")).toHaveText("Best value");
    // No Payment Link is set yet, so every pay button stays hidden and the fallback note shows.
    await expect(page.locator("[data-pay-service]:visible")).toHaveCount(0);
    await expect(page.locator("[data-pay-soon]:visible")).toHaveCount(4);
    await expect(page.locator('[data-service="full_claim_report"]')).toHaveClass(/is-selected/);
    await expect(page.locator("#svc-context")).toContainText("Goodman Air conditioner (GSX140361)");
    expect(page.url()).not.toContain("serial");
    const quoteHref = await page.locator(".svc-pro-btn").getAttribute("href");
    expect(quoteHref).toContain("service=professional");
    expect(quoteHref).toContain("placement=rcv-calculator");
    expect(quoteHref).not.toContain("serial");
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
    await page.screenshot({ path: path.join(SHOTS, `services-${width}.png`), fullPage: true });
  });

  test(`quote page at ${width}px: preselects the request, prefills the item and sends the handoff as attribution, never the serial`, async ({ page }) => {
    const calls = await stubSite(page);
    const errors = await open(page, `/quote?${HANDOFF.replace("full_claim_report", "age_verification_10")}`, width);
    await expect(page.locator('#consultation-form[data-turnstile-ready="true"]')).toBeAttached();
    await expect(page.locator("#consult-reason")).toHaveValue("multi_item_age");
    await expect(page.locator("#consult-count")).toHaveValue("1-10");
    await expect(page.locator("#consult-description")).toHaveValue("Item: Goodman Air conditioner (GSX140361).");
    expect(page.url()).not.toContain("serial");
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: path.join(SHOTS, `quote-${width}.png`), fullPage: true });
    await page.locator("#consult-name").fill("Jane Smith");
    await page.locator("#consult-email").fill("jane@example.com");
    await page.locator(".form-submit").click();
    await expect(page.locator("#consult-success")).toBeVisible();
    const [{ body }] = calls.consultation;
    expect(body).toMatchObject({ reason: "multi_item_age", item_count: "1-10", ref: "decodemyitem", utm_campaign: "rcv-calculator", utm_medium: "age_verification_10" });
    expect(JSON.stringify(body)).not.toContain("1806123456");
    expect(errors).toEqual([]);
  });

  test(`thank-you page at ${width}px: names the paid service, is noindex and has no overflow`, async ({ page }) => {
    const errors = await open(page, "/thank-you?service=lkq_pricing", width);
    await expect(page.locator("#ty-service")).toHaveText("LKQ and market pricing");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
    await page.screenshot({ path: path.join(SHOTS, `thank-you-${width}.png`), fullPage: true });
  });
}
