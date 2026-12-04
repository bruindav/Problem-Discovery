// fix-31 (fix-33: als Playwright-test vastgelegd): projecten in de cloud en als lokaal bestand.
import { test, expect } from "@playwright/test";
import { openApp, nieuwCloudProject, store } from "./support/app";

test.describe("fix-31: projecten en opslag", () => {
  test("een cloudproject aanmaken, wijzigen en opslaan", async ({ page }) => {
    await openApp(page);
    await expect(page.locator(".nav-brand")).toHaveText("Business Analyse");
    await nieuwCloudProject(page, "Testproject cloud");
    await expect(page.locator(".ba-stap")).toHaveCount(5);
    await page.locator(".doc-section textarea").first().fill("Omschrijving test");
    await expect(page.locator(".ba-niet-opgeslagen")).toHaveCount(1);
    await page.getByRole("button", { name: "💾 Opslaan" }).click();
    await expect(page.locator(".ba-niet-opgeslagen")).toHaveCount(0);
    await page.getByRole("button", { name: "✕ Sluiten" }).click();
    await expect(page.locator(".sessions-grid")).toContainText("Testproject cloud");
  });

  test("een lokaal project wordt versleuteld opgeslagen en niet in de clouddatabase", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "+ Nieuw project" }).click();
    await page.getByPlaceholder("bv. Digitale klantenservice").fill("Lokaal geheim");
    await page.locator("input[type=radio]").nth(1).check();
    await page.getByText("Bestand versleutelen met een wachtwoord").click();
    await page.getByRole("button", { name: "Project aanmaken" }).click();
    await page.locator(".ba-modal input").nth(0).fill("kort");
    await page.locator(".ba-modal input").nth(1).fill("kort");
    await page.getByRole("button", { name: "Bevestigen" }).click();
    await expect(page.locator(".ba-fout")).toBeVisible();
    await page.locator(".ba-modal input").nth(0).fill("Correct-Paard-42");
    await page.locator(".ba-modal input").nth(1).fill("Correct-Paard-42");
    await page.getByRole("button", { name: "Bevestigen" }).click();
    await page.getByText("Stappen").waitFor();
    const bestand = await page.evaluate(() => (window as any).__last as string);
    expect(JSON.parse(bestand).versleuteld).toBe(true);
    expect(bestand).not.toContain("Lokaal geheim");
    expect(JSON.stringify(await store(page))).not.toContain("Lokaal geheim");
  });

  test("een versleuteld bestand opent alleen met het juiste wachtwoord", async ({ page }) => {
    await openApp(page);
    const bestand = await page.evaluate(async () => {
      const w = window as any;
      const p = w.baNieuwProject({ naam: "Geheim", omschrijving: "Inhoud", opslag: "lokaal", versleuteld: true }, { email: "t@t.nl" });
      return w.baSerialiseer(p, "Correct-Paard-42");
    });
    await page.evaluate(t => ((window as any).__toOpen = t), bestand);
    await page.getByRole("button", { name: "📂 Bestand openen" }).click();
    await page.locator(".ba-modal input").fill("fout-wachtwoord");
    await page.getByRole("button", { name: "Bevestigen" }).click();
    await expect(page.locator(".fb-error-banner")).toContainText("Onjuist wachtwoord");
    await page.locator(".fb-error-dismiss").click();
    await page.getByRole("button", { name: "📂 Bestand openen" }).click();
    await page.locator(".ba-modal input").fill("Correct-Paard-42");
    await page.getByRole("button", { name: "Bevestigen" }).click();
    await expect(page.locator(".ba-titel-input")).toHaveValue("Geheim");
  });

  test("een ongeldig bestand wordt geweigerd", async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => ((window as any).__toOpen = '{"formaat":"iets"}'));
    await page.getByRole("button", { name: "📂 Bestand openen" }).click();
    await expect(page.locator(".fb-error-banner")).toContainText("geen Business Analyse-projectbestand");
  });

  test("de kosten worden berekend met de tarieven uit config/pricing.json", async ({ page }) => {
    await openApp(page);
    await page.waitForFunction(() => (window as any).PRICING?.gecontroleerd);
    expect(await page.evaluate(() => (window as any).calcCost("claude-haiku-5-5", 1000, 500))).toBeCloseTo(0.00035, 10);
    expect(await page.evaluate(() => (window as any).calcCost("claude-haiku-5-5", 200000, 0))).toBeCloseTo(0.1, 10);
  });

  test("via het menu wissel je naar Problem Discovery", async ({ page }) => {
    await openApp(page);
    await page.getByTitle("Menu").click();
    await page.getByText("Problem Discovery (één feature)").click();
    await expect(page.getByText("Mijn sessies")).toBeVisible();
    await expect(page.locator(".nav-brand")).toHaveText("Problem Discovery");
  });
});
