// fix-42: ook Problem Discovery gebruikt het ingestelde AI-account.
import { test, expect } from "@playwright/test";
import { openApp, AiAanroep } from "./support/app";

test.describe("fix-42: Problem Discovery en het AI-account", () => {
  test("het interview gebruikt het ingestelde account en telt de kosten mee", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await page.getByTitle("Menu").click();
    await page.locator(".ai-account-knop").click();
    const dlg = page.locator(".ai-account");
    await dlg.getByLabel(/OpenAI met je eigen API-sleutel/).check();
    await dlg.locator("input[type=password]").fill("sk-pd");
    await dlg.getByRole("button", { name: "Opslaan" }).click();
    await page.getByTitle("Menu").click();
    await page.getByRole("button", { name: /Problem Discovery/ }).click();
    await page.getByRole("button", { name: "+ Nieuwe sessie" }).click();
    await page.getByPlaceholder("bv. Klantportaal self-service").fill("Proef");
    await page.getByPlaceholder("bv. Klantportaal self-service").press("Enter");
    const veld = page.getByPlaceholder(/Typ je antwoord/);
    await veld.fill("Klanten wachten te lang op antwoord.");
    await page.getByRole("button", { name: "↑" }).click();
    await expect.poll(() => aanroepen.length).toBeGreaterThan(0);
    expect(aanroepen[0].url).toContain("/api/relay?doel=openai");
    expect(aanroepen[0].headers!["x-ai-key"]).toBe("sk-pd");
    // 1000 in × $0,10 + 100 uit × $0,50 per miljoen (GPT-6 Luna) = $0,00015
    await expect(page.getByTitle("Geschatte API-kosten van deze sessie")).toContainText("$0.0002");
  });
});
