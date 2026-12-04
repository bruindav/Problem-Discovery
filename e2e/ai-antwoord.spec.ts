// fix-33: AI-antwoorden met denkwerk (thinking) vóór de tekst, en een duidelijke melding bij afbreken.
import { test, expect } from "@playwright/test";
import { openApp, nieuwCloudProject, AiAanroep } from "./support/app";

async function naarDoelStap(page: any) {
  await nieuwCloudProject(page, "Klantenservice");
  await page.locator(".ba-stap").nth(0).click();
}

test.describe("fix-33: AI-antwoorden", () => {
  test("een AI-antwoord met denkwerk vóór de tekst wordt goed getoond", async ({ page }) => {
    await openApp(page);
    await page.route("**/api/claude", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: "Waarom is dit project goedgekeurd?" }],
      stop_reason: "end_turn", usage: { input_tokens: 900, output_tokens: 300 } }) }));
    await naarDoelStap(page);
    await page.getByRole("button", { name: "AI-gesprek starten" }).click();
    await expect(page.locator(".ba-bubble").first()).toHaveText("Waarom is dit project goedgekeurd?");
  });

  test("het AI-gesprek vraagt genoeg tokens zodat denkwerk past", async ({ page }) => {
    const aanroepen: (AiAanroep & { max_tokens?: number })[] = [];
    await openApp(page, aanroepen);
    await naarDoelStap(page);
    await page.getByRole("button", { name: "AI-gesprek starten" }).click();
    await expect(page.locator(".ba-gebruik")).toHaveCount(1);
    expect(aanroepen[0].max_tokens).toBeGreaterThanOrEqual(4000);
  });

  test("een afgebroken antwoord geeft een duidelijke melding", async ({ page }) => {
    await openApp(page);
    await page.route("**/api/claude", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      content: [{ type: "thinking", thinking: "", signature: "x" }], stop_reason: "max_tokens", usage: { input_tokens: 900, output_tokens: 4000 } }) }));
    await naarDoelStap(page);
    await page.getByRole("button", { name: "AI-gesprek starten" }).click();
    await expect(page.locator(".ba-fout")).toContainText("te lang en is afgebroken");
  });
});
