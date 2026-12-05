// fix-36: stap Requirements — verzamelen en analyseren.
import { test, expect } from "@playwright/test";
import { openApp, nieuwCloudProject, openProjectMetDoel, AiAanroep } from "./support/app";

async function naarRequirements(page: any) {
  await page.locator(".ba-stap").nth(2).click();
  await page.getByText("Analyse van de set").waitFor();
}

test.describe("fix-36: requirements", () => {
  test("requirements zijn geblokkeerd zonder compleet kerndoel", async ({ page }) => {
    await openApp(page);
    await nieuwCloudProject(page, "Leeg");
    await page.locator(".ba-stap").nth(2).click();
    await expect(page.locator(".ba-melding")).toContainText("Vul eerst de startstap Doel en succes in");
  });

  test("snel invoeren geeft opeenvolgende codes REQ-001 en REQ-002", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page);
    await naarRequirements(page);
    const veld = page.getByPlaceholder("bv. Klant ziet de status van zijn vraag");
    await veld.fill("Eerste wens"); await veld.press("Enter");
    await veld.fill("Tweede wens"); await page.getByRole("button", { name: "+ Toevoegen" }).click();
    await expect(page.locator(".ba-req-code")).toHaveText(["REQ-001", "REQ-002"]);
    await expect(page.locator(".ba-kaart").first()).toContainText("Verzameld");
  });

  test("requirements uit geplakte tekst: voorstellen met gekoppelde bron, alles overnemen", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, ["Klantenservice"]);
    await naarRequirements(page);
    await page.getByPlaceholder("Plak hier de tekst...").fill("Notities: de klantenservice wil dat klanten de status zien.");
    await page.getByRole("button", { name: /Haal requirements uit de tekst/ }).click();
    await expect(page.locator(".ba-voorstel")).toHaveCount(2);
    await expect(page.locator(".ba-kaart")).toHaveCount(0);
    await page.getByRole("button", { name: "Alles overnemen" }).click();
    await expect(page.locator(".ba-kaart")).toHaveCount(2);
    await page.locator(".ba-kaart").first().locator(".ba-kaart-kop").click();
    await expect(page.locator(".ba-bronnen input[type=checkbox]").first()).toBeChecked();
  });

  test("een kerndoel zonder Must-requirement geeft een waarschuwing", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, ["Klantenservice"]);
    await naarRequirements(page);
    const veld = page.getByPlaceholder("bv. Klant ziet de status van zijn vraag");
    await veld.fill("Status zichtbaar"); await veld.press("Enter");
    await expect(page.locator(".ba-controle.fout").first()).toContainText("heeft nog geen Must-requirement");
    await page.locator(".ba-kaart-kop").first().click();
    const selects = page.locator(".ba-kaart-body select");
    await selects.nth(1).selectOption("Must");
    await selects.nth(3).selectOption({ index: 1 });
    await expect(page.locator(".ba-controle.fout")).toHaveCount(0);
  });

  test("de AI-analyse toont bevindingen en de kosten tellen mee bij Requirements", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await openProjectMetDoel(page);
    await naarRequirements(page);
    const veld = page.getByPlaceholder("bv. Klant ziet de status van zijn vraag");
    await veld.fill("Een"); await veld.press("Enter");
    await veld.fill("Twee"); await veld.press("Enter");
    await page.getByRole("button", { name: /AI-analyse/ }).click();
    await expect(page.locator(".ba-analyse")).toContainText("beschrijven hetzelfde");
    expect(aanroepen.length).toBe(1);
    await page.getByRole("button", { name: /Terug naar het project/ }).click();
    await expect(page.locator(".oq-table")).toContainText("Requirements");
  });

  test("vanuit een stakeholder maak je een requirement met die stakeholder als bron", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, ["Klantenservice"]);
    await page.locator(".ba-stap").nth(1).click();
    await page.locator(".ba-kaart-kop").first().click();
    page.once("dialog", d => d.accept("Status zichtbaar voor klant"));
    await page.getByRole("button", { name: "+ Requirement van deze stakeholder" }).click();
    await expect(page.locator(".ba-melding")).toContainText("Klantenservice als bron");
    await page.getByRole("button", { name: /Verder naar Requirements/ }).click();
    await expect(page.locator(".ba-kaart")).toContainText("Status zichtbaar voor klant");
  });

  test("een lokaal bestand bewaart requirements; onbekende bronnen worden verwijderd", async ({ page }) => {
    await openApp(page);
    const data = await page.evaluate(() => {
      const w = window as any;
      return w.baNormaliseerData({ stakeholders: [{ id: "s1", rol: "Beheer" }], requirements: [{ titel: "A", bronStakeholders: ["s1", "bestaat-niet"] }, { titel: "B", code: "REQ-007" }] });
    });
    expect(data.requirements.map((r: any) => r.code)).toEqual(["REQ-008", "REQ-007"]);
    expect(data.requirements[0].bronStakeholders).toEqual(["s1"]);
  });

  test("bij een vertrouwelijk project zijn er geen AI-knoppen bij Requirements", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await openProjectMetDoel(page, [], { vertrouwelijk: true });
    await naarRequirements(page);
    await expect(page.getByRole("button", { name: /Haal requirements uit de tekst/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /AI-analyse/ })).toHaveCount(0);
    expect(aanroepen.length).toBe(0);
  });
});
