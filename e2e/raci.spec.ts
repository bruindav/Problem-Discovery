// fix-39: RACI beter ondersteund — uitleg, R+A, eigen werk goedkeuren en AI-voorstel per activiteit.
import { test, expect } from "@playwright/test";
import { openApp, openProjectMetDoel, AiAanroep } from "./support/app";

async function naarStakeholders(page: any) {
  await page.locator(".ba-stap").nth(1).click();
  await page.locator(".ba-raci").waitFor();
}
const rij = (page: any, naam: string) => page.locator(".ba-raci tbody tr", { hasText: naam });

test.describe("fix-39: RACI-ondersteuning", () => {
  test("de letters worden als vraag uitgelegd en ⓘ toont wat R en A bij een activiteit betekenen", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, ["Epic owner", "Business analist"]);
    await naarStakeholders(page);
    await expect(page.locator(".ba-raci-legenda")).toContainText("Wie doet het werk?");
    await expect(page.locator(".ba-raci-legenda")).toContainText("Wie besluit of tekent af?");
    await rij(page, "Requirements goedkeuren").getByTitle("Wat betekenen R en A hier?").click();
    const uitleg = page.locator(".ba-raci-uitleg");
    await expect(uitleg).toContainText("haalt de goedkeuring op");
    await expect(uitleg).toContainText("geeft de goedkeuring");
  });

  test("R+A telt als A en R; bij goedkeuren wordt het een open punt", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, ["Dave"]);
    await naarStakeholders(page);
    const rijen = page.locator(".ba-raci tbody tr");
    for (let i = 0; i < await rijen.count(); i++) await rijen.nth(i).locator("select").selectOption("RA");
    await expect(page.locator(".ba-controle.fout")).toHaveCount(0);
    await expect(page.locator(".ba-controle.open", { hasText: "Requirements goedkeuren" })).toContainText("keurt het zelf goed");
    await expect(page.locator(".ba-controle.open", { hasText: "Requirements opstellen" })).toHaveCount(0);
  });

  test("AI stelt per activiteit een RACI-verdeling voor die je kunt overnemen", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await openProjectMetDoel(page, ["Epic owner", "Business analist", "Klantenservice"]);
    await naarStakeholders(page);
    await rij(page, "Requirements goedkeuren").getByTitle("AI stelt de RACI-verdeling voor").click();
    const kaart = page.locator(".ba-voorstel", { hasText: "RACI voor Requirements goedkeuren" });
    await expect(kaart).toContainText("Epic owner: A");
    await expect(kaart).toContainText("haalt die op");
    expect(aanroepen[0].system).toContain("haalt de goedkeuring op");
    await kaart.getByRole("button", { name: "Overnemen" }).click();
    const selects = rij(page, "Requirements goedkeuren").locator("select");
    await expect(selects.nth(0)).toHaveValue("A");
    await expect(selects.nth(1)).toHaveValue("R");
    await expect(selects.nth(2)).toHaveValue("C");
    await expect(page.locator(".ba-raci tbody tr", { hasText: "Requirements goedkeuren" }).locator(".ba-raci-fout")).toHaveCount(0);
  });

  test("R+A blijft bewaard in een lokaal bestand; onbekende letters vervallen", async ({ page }) => {
    await openApp(page);
    const raci = await page.evaluate(() => (window as any).baNormaliseerData({ stakeholders: [{ id: "s1", rol: "X", raci: { besluit: "RA", analyse: "Z" } }] }).stakeholders[0].raci);
    expect(raci).toEqual({ besluit: "RA" });
  });

  test("bij een vertrouwelijk project is er geen AI-knop in de RACI-matrix", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, ["Epic owner"], { vertrouwelijk: true });
    await naarStakeholders(page);
    await expect(page.getByTitle("AI stelt de RACI-verdeling voor")).toHaveCount(0);
    await expect(page.getByTitle("Wat betekenen R en A hier?")).toHaveCount(7);
  });
});
