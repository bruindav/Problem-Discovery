// fix-34: AI als assistent per vraag, in een paneel naast de vragen.
import { test, expect } from "@playwright/test";
import { openApp, nieuwCloudProject, AiAanroep } from "./support/app";

async function naarDoelStap(page: any) {
  await nieuwCloudProject(page, "Klantenservice");
  await page.locator(".ba-stap").nth(0).click();
}

test.describe("fix-34: AI-assistent", () => {
  test("'Vraag AI' bij een vraag opent de assistent met die vraag", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await naarDoelStap(page);
    await page.locator(".ba-vraag-ai").first().click();
    await expect(page.locator(".ba-ai-paneel")).toBeVisible();
    await expect(page.locator(".ba-ai-paneel .msg.user .ba-bubble").first()).toContainText("Waarom is dit project goedgekeurd");
    await expect(page.locator(".ba-ai-paneel .ba-gebruik").first()).toBeVisible();
    const laatste = aanroepen[aanroepen.length - 1].messages;
    expect(laatste[laatste.length - 1].content).toContain("Help me bij deze vraag");
  });

  test("de AI-assistent-knop staat bovenaan de stap en opent het paneel", async ({ page }) => {
    await openApp(page);
    await naarDoelStap(page);
    const balk = await page.locator(".ba-ai-balk").boundingBox();
    const vragen = await page.locator(".doc-section").first().boundingBox();
    expect(balk!.y).toBeLessThan(vragen!.y);
    await page.getByRole("button", { name: "✨ AI-assistent" }).click();
    await expect(page.locator(".ba-ai-paneel .ba-bubble").first()).toBeVisible();
    await page.locator(".ba-ai-paneel-kop").getByTitle("Sluiten").click();
    await expect(page.locator(".ba-ai-paneel")).toHaveCount(0);
  });

  test("voorstellen verschijnen in het assistentpaneel", async ({ page }) => {
    await openApp(page);
    await naarDoelStap(page);
    await page.getByRole("button", { name: "✨ AI-assistent" }).click();
    await page.locator(".ba-ai-paneel textarea").fill("Klanten wachten nu 72 uur.");
    await page.locator(".ba-ai-paneel .send-btn").click();
    await page.getByRole("button", { name: "✨ Voorstellen maken" }).click();
    await expect(page.locator(".ba-ai-paneel .ba-voorstel")).toHaveCount(4);
  });

  test("de naar-boven-knop staat rechts en verdwijnt als de assistent open is", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await openApp(page);
    await naarDoelStap(page);
    await page.mouse.wheel(0, 2000);
    const knop = page.locator(".scroll-top-btn");
    await expect(knop).toBeVisible();
    expect((await knop.boundingBox())!.x).toBeGreaterThan(300);
    await page.locator(".ba-vraag-ai").first().click();
    await expect(knop).toBeHidden();
  });

  test("bij een vertrouwelijk project zijn er geen 'Vraag AI'-knoppen", async ({ page }) => {
    await openApp(page);
    await nieuwCloudProject(page, "Geheim");
    await page.getByText("Vertrouwelijk project: alle AI-hulp staat uit").check();
    await page.locator(".ba-stap").nth(0).click();
    await expect(page.locator(".ba-vraag-ai")).toHaveCount(0);
    await expect(page.locator(".ba-ai-uit")).toBeVisible();
  });
});
