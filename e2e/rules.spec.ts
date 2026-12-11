// fix-44: stap Business rules.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { openApp, openProjectMetDoel, AiAanroep } from "./support/app";

async function naarRules(page: any) {
  await page.locator(".ba-stap").nth(3).click();
  await page.getByText("Conflicten zoeken").or(page.getByText("📏 Business rules")).first().waitFor();
}
const kaartBody = (page: any) => page.locator(".ba-kaart-body");

test.describe("fix-44: business rules", () => {
  test("snel invoeren geeft BR-001; een actievoorwaarde zonder 'Als … dan …' is een fout", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page);
    await naarRules(page);
    const veld = page.getByPlaceholder("bv. Melding afsluiten vraagt een oorzaak");
    await veld.fill("Waarschuwen bij storing"); await veld.press("Enter");
    await expect(page.locator(".ba-req-code")).toHaveText(["BR-001"]);
    await page.locator(".ba-kaart-kop").first().click();
    await kaartBody(page).locator("select").first().selectOption("actievoorwaarde");
    const regel = kaartBody(page).locator(".ba-regel");
    await regel.fill("De verkeerscentrale wordt gewaarschuwd door de brugwachter.");
    await expect(page.locator(".ba-controle.fout")).toContainText("schrijf de regel als 'Als … dan …'");
    await regel.fill("Als een brug langer dan 30 minuten storing heeft, dan waarschuwt de brugwachter de verkeerscentrale.");
    await expect(page.locator(".ba-controle.fout")).toHaveCount(0);
  });

  test("bevestigen kan pas met eigenaar en zonder vage woorden; wijzigen daarna geeft Concept v2", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, ["Afdelingshoofd"], { rules: [{ naam: "Afsluiten vraagt oorzaak", regel: "Een melding mag niet snel worden afgesloten zonder oorzaak." }] });
    await naarRules(page);
    await page.locator(".ba-kaart-kop").first().click();
    const knop = page.getByRole("button", { name: /✓ Bevestigd door/ });
    await expect(knop).toBeDisabled();
    await kaartBody(page).locator("select").nth(1).selectOption({ label: "Afdelingshoofd" });
    await expect(knop).toBeDisabled(); // 'snel' staat nog open
    await kaartBody(page).locator(".ba-regel").fill("Een melding mag niet worden afgesloten zonder oorzaak.");
    await expect(knop).toBeEnabled();
    await knop.click();
    await expect(page.locator(".ba-goedkeuring-uitkomst")).toContainText("Bevestigd door Afdelingshoofd");
    await kaartBody(page).locator(".ba-regel").fill("Een melding mag niet worden afgesloten zonder oorzaak en oplossing.");
    await expect(page.locator(".ba-kaart-kop").first()).toContainText("Concept · v2");
    await page.locator(".ba-historie summary").click();
    await expect(page.locator(".ba-historie")).toContainText("Bevestigd door Afdelingshoofd");
    await expect(page.locator(".ba-historie")).toContainText("nieuwe versie v2");
  });

  test("AI haalt regels uit tekst en koppelt bestaande requirements; de requirementkaart toont de regel", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await openProjectMetDoel(page, [], { requirements: [{ titel: "Melding afsluiten" }] });
    await naarRules(page);
    await page.getByPlaceholder("Plak hier de tekst...").fill("Werkinstructie: een melding sluit je nooit af zonder oorzaak.");
    await page.getByRole("button", { name: /Haal regels uit de tekst/ }).click();
    await expect(page.locator(".ba-voorstel")).toHaveCount(2);
    await expect(page.locator(".ba-voorstel").first()).toContainText("Requirements: REQ-001");
    await page.getByRole("button", { name: "Alles overnemen" }).click();
    await expect(page.locator(".ba-kaart")).toHaveCount(2);
    expect(aanroepen[0].system).toContain("Haal business rules uit de tekst");
    await page.getByRole("button", { name: /Terug naar het project/ }).click();
    await page.locator(".ba-stap").nth(2).click();
    await page.locator(".ba-kaart-kop").first().click();
    await expect(page.locator(".ba-kaart-body")).toContainText("BR-001 Afsluiten vraagt oorzaak");
  });

  test("conflictcheck toont bevindingen en de kosten tellen mee bij Business rules", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await openProjectMetDoel(page, [], { rules: [{ naam: "A", regel: "Een melding mag niet worden afgesloten zonder oorzaak." }, { naam: "B", regel: "Een melding mag alleen met oorzaak worden afgesloten." }] });
    await naarRules(page);
    await page.getByRole("button", { name: /Conflicten zoeken/ }).click();
    await expect(page.locator(".ba-analyse")).toContainText("zeggen hetzelfde");
    await page.getByRole("button", { name: /Terug naar het project/ }).click();
    await expect(page.locator(".oq-table")).toContainText("Business rules");
    await expect(page.locator(".ba-controle", { hasText: "BR-001" }).first()).toBeVisible();
  });

  test("export als Markdown bevat regel, type en eigenaar", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, ["Afdelingshoofd"], { rules: [{ naam: "Wachttijd", type: "berekening", regel: "Wachttijd = vertrektijd - aankomsttijd", eigenaar: "Afdelingshoofd" }] });
    await naarRules(page);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "⬇️ Markdown" }).click()]);
    expect(dl.suggestedFilename()).toBe("business-rules-proef.md");
    const md = readFileSync(await dl.path(), "utf8");
    expect(md).toContain("## BR-001 Wachttijd");
    expect(md).toContain("Wachttijd = vertrektijd - aankomsttijd");
    expect(md).toContain("| Type | Berekening |");
    expect(md).toContain("| Eigenaar | Afdelingshoofd |");
  });

  test("bij inlezen: onbekende requirements vervallen en 'bevestigd' zonder bevestiging wordt Concept", async ({ page }) => {
    await openApp(page);
    const d = await page.evaluate(() => (window as any).baNormaliseerData({
      requirements: [{ id: "q1", titel: "X" }],
      rules: [{ naam: "A", regel: "x", status: "bevestigd", requirementIds: ["q1", "bestaat-niet"], type: "onzin" }, { naam: "B", code: "BR-007" }],
    }));
    expect(d.rules.map((r: any) => r.code)).toEqual(["BR-008", "BR-007"]);
    expect(d.rules[0].requirementIds).toEqual(["q1"]);
    expect(d.rules[0].status).toBe("concept");
    expect(d.rules[0].type).toBe("beperking");
  });

  test("bij een vertrouwelijk project zijn er geen AI-knoppen bij Business rules", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await openProjectMetDoel(page, [], { vertrouwelijk: true });
    await naarRules(page);
    await expect(page.getByRole("button", { name: /Haal regels uit/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Conflicten zoeken/ })).toHaveCount(0);
    expect(aanroepen.length).toBe(0);
  });
});
