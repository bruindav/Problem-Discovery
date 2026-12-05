// fix-40: aantallen aangepast (variant en niet-genoemde stakeholder vallen weg).
// fix-37: het AI-gesprek bij Stakeholders vult ook de antwoorden op de vragen van ronde 1.
import { test, expect } from "@playwright/test";
import { openApp, openProjectMetDoel } from "./support/app";

async function gesprekMetVoorstellen(page: any, naarStap = true) {
  if (naarStap) await page.locator(".ba-stap").nth(1).click();
  await page.getByRole("button", { name: "✨ AI-assistent" }).click();
  await page.locator(".ba-ai-paneel textarea").fill("Klanten hebben er baat bij; de directie beslist.");
  await page.locator(".ba-ai-paneel .send-btn").click();
  await page.getByRole("button", { name: "✨ Voorstellen maken" }).click();
}

test.describe("fix-37: stakeholdergesprek vult de vragen", () => {
  test("voorstellen bevatten antwoorden per vraag én stakeholders", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page);
    await gesprekMetVoorstellen(page);
    const paneel = page.locator(".ba-ai-paneel");
    await expect(paneel.locator(".ba-voorstel")).toHaveCount(5);
    await expect(paneel.locator(".ba-voorstel").first()).toContainText("Wie heeft baat bij het resultaat?");
    await expect(paneel).toContainText("Klantenservice");
  });

  test("antwoord overnemen vult het veld aan zonder bestaande tekst te wissen", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page);
    await page.locator(".ba-stap").nth(1).click();
    const veld = page.locator(".doc-section").first().locator("textarea").first();
    await veld.fill("Burgers");
    await gesprekMetVoorstellen(page, false);
    await page.locator(".ba-ai-paneel .ba-voorstel").first().getByRole("button", { name: "Overnemen" }).click();
    await expect(veld).toHaveValue("Burgers\nKlanten die een vraag stellen");
  });

  test("alles overnemen vult de vragen en voegt de stakeholders toe", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page);
    await gesprekMetVoorstellen(page);
    await page.getByRole("button", { name: "Alles overnemen" }).click();
    await expect(page.locator(".ba-ai-paneel .ba-voorstel")).toHaveCount(0);
    const velden = page.locator(".doc-section").first().locator("textarea");
    await expect(velden.nth(0)).toHaveValue("Klanten die een vraag stellen");
    await expect(velden.nth(2)).toHaveValue("Medewerkers klantenservice");
    await expect(velden.nth(4)).toHaveValue("Directie");
    await expect(page.locator(".ba-kaart", { hasText: "Klantenservice" })).toHaveCount(1);
  });
});
