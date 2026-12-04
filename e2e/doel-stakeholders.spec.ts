// fix-32 (fix-33: als Playwright-test vastgelegd): startstap Doel en succes, Stakeholders, RACI en AI-gesprek.
import { test, expect } from "@playwright/test";
import { openApp, nieuwCloudProject, store, AiAanroep } from "./support/app";

test.describe("fix-32: doel, stakeholders en AI-gesprek", () => {
  test("stakeholders zijn geblokkeerd zonder compleet kerndoel (REQ-004)", async ({ page }) => {
    await openApp(page);
    await nieuwCloudProject(page, "Klantenservice");
    await expect(page.getByText("Er is nog geen kerndoel vastgelegd.")).toBeVisible();
    await page.locator(".ba-stap").nth(1).click();
    await expect(page.locator(".ba-melding")).toContainText("Vul eerst de startstap Doel en succes in");
  });

  test("AI-gesprek: kosten per antwoord en voorstellen pas na Overnemen (REQ-005, REQ-006)", async ({ page }) => {
    await openApp(page);
    await nieuwCloudProject(page, "Klantenservice");
    await page.locator(".ba-stap").nth(0).click();
    await page.getByRole("button", { name: "✨ AI-assistent" }).click();
    await expect(page.locator(".ba-gebruik").first()).toContainText("tokens");
    await expect(page.locator(".ba-gebruik").first()).toContainText("€");
    await page.locator(".ba-ai-paneel textarea").fill("Klanten wachten nu 72 uur, dat moet 24 uur worden.");
    await page.locator(".ba-ai-paneel .send-btn").click();
    await page.getByRole("button", { name: "✨ Voorstellen maken" }).click();
    await expect(page.locator(".ba-voorstel")).toHaveCount(4);
    await expect(page.locator(".ba-kaart")).toHaveCount(0);
    while (await page.locator(".ba-voorstel").count()) await page.locator(".ba-voorstel").first().getByRole("button", { name: "Overnemen" }).click();
    await expect(page.locator(".ba-kaart.compleet")).toHaveCount(1);
  });

  test("RACI-controle: precies één A en minstens één R per activiteit", async ({ page }) => {
    await openApp(page);
    await nieuwCloudProject(page, "Klantenservice");
    await page.locator(".ba-stap").nth(0).click();
    await page.getByRole("button", { name: "+ Kerndoel toevoegen" }).click();
    const velden = page.locator(".ba-kaart textarea");
    await velden.nth(0).fill("Snellere afhandeling");
    await velden.nth(1).fill("Afhandeltijd");
    await velden.nth(2).fill("72 uur");
    await velden.nth(3).fill("24 uur");
    await page.getByRole("button", { name: /Verder naar Stakeholders/ }).click();
    for (const rol of ["Opdrachtgever", "Product owner"]) {
      await page.getByRole("button", { name: "+ Stakeholder toevoegen" }).click();
      await page.locator(".ba-kaart-body input").nth(1).fill(rol);
    }
    await expect(page.locator(".ba-controle.fout").first()).toContainText("precies één A nodig");
    const rijen = page.locator(".ba-raci tbody tr");
    for (let i = 0; i < await rijen.count(); i++) {
      await rijen.nth(i).locator("select").nth(0).selectOption("A");
      await rijen.nth(i).locator("select").nth(1).selectOption("R");
    }
    await expect(page.locator(".ba-controle.fout")).toHaveCount(0);
    await expect(page.locator(".ba-controle.open").first()).toContainText("sneeuwbalvraag nog niet gesteld");
    await expect(page.locator(".ba-matrix .ba-chip")).toHaveCount(2);
  });

  test("AI-gebruik wordt per vraag vastgelegd en het totaal klopt", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await nieuwCloudProject(page, "Klantenservice");
    await page.locator(".ba-stap").nth(0).click();
    await page.getByRole("button", { name: "✨ AI-assistent" }).click();
    await expect(page.locator(".ba-gebruik")).toHaveCount(1);
    await page.getByRole("button", { name: "💾 Opslaan" }).first().click();
    await page.waitForTimeout(300);
    const st = await store(page);
    const gebruik = st.filter(([k]) => k.includes("/aiGebruik/")).map(([, v]) => v);
    const project = st.find(([k]) => k.startsWith("ba_projects/") && k.split("/").length === 2)![1];
    expect(gebruik.length).toBe(aanroepen.length);
    expect(project.aiTotaal.kostenEur).toBeCloseTo(gebruik.reduce((s: number, g: any) => s + g.kostenEur, 0), 12);
  });

  test("een vertrouwelijk project doet geen AI-aanroepen", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await nieuwCloudProject(page, "Geheim project");
    await page.getByText("Vertrouwelijk project: alle AI-hulp staat uit").check();
    await page.locator(".ba-stap").nth(0).click();
    await expect(page.locator(".ba-ai-uit")).toBeVisible();
    await expect(page.getByRole("button", { name: "✨ AI-assistent" })).toHaveCount(0);
    expect(aanroepen.length).toBe(0);
  });

  test("een lokaal bestand bewaart doel en stakeholders", async ({ page }) => {
    await openApp(page);
    const bestand = await page.evaluate(async () => {
      const w = window as any;
      const p = w.baNieuwProject({ naam: "Met inhoud", opslag: "lokaal" }, { email: "t@t.nl" });
      p.data.stakeholders = [w.baNieuweStakeholder({ rol: "Beheer" })];
      p.data.doel.waarom = "Omdat het moet";
      return w.baSerialiseer(p, null);
    });
    await page.evaluate(t => ((window as any).__toOpen = t), bestand);
    await page.getByRole("button", { name: "📂 Bestand openen" }).click();
    await expect(page.locator(".ba-titel-input")).toHaveValue("Met inhoud");
    await page.locator(".ba-stap").nth(0).click();
    await expect(page.locator("textarea").first()).toHaveValue("Omdat het moet");
  });
});
