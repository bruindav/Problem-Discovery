// fix-35: de AI-assistent blijft bij het project waar het om gaat.
// Deze tests controleren de instructie die naar de AI gaat (het gedrag van het echte model zelf
// is hier niet te testen, omdat de AI in de tests wordt nagebootst).
import { test, expect } from "@playwright/test";
import { openApp, nieuwCloudProject, AiAanroep } from "./support/app";

async function startAssistent(page: any, aanroepen: AiAanroep[]) {
  await openApp(page, aanroepen);
  await nieuwCloudProject(page, "Proefproject Business Analyse");
  await page.locator(".ba-stap").nth(0).click();
  await page.getByRole("button", { name: "✨ AI-assistent" }).click();
  await expect(page.locator(".ba-ai-paneel .ba-gebruik")).toHaveCount(1);
}

test.describe("fix-35: AI blijft bij het project", () => {
  test("de assistent krijgt de opdracht bij dit project te blijven", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await startAssistent(page, aanroepen);
    const sys = aanroepen[0].system;
    expect(sys).toContain('Het gaat uitsluitend over dit project: "Proefproject Business Analyse"');
    expect(sys).toContain("Vraag niet door over andere projecten");
  });

  test("de assistent vraagt per vraag hooguit twee keer door", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await startAssistent(page, aanroepen);
    expect(aanroepen[0].system).toContain("Vraag per vraag hooguit twee keer door");
  });

  test("'vergeten stakeholders' baseert zich alleen op dit project", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    const bestand = await page.evaluate(async () => {
      const w = window as any;
      const p = w.baNieuwProject({ naam: "Focus", opslag: "lokaal" }, { email: "t@t.nl" });
      p.data.doel.kerndoelen = [{ id: "k", omschrijving: "D", succesmaat: "M", nulmeting: "1", streefwaarde: "2", redenGeenNulmeting: "" }];
      return w.baSerialiseer(p, null);
    });
    await page.evaluate(t => ((window as any).__toOpen = t), bestand);
    await page.getByRole("button", { name: "📂 Bestand openen" }).click();
    await page.locator(".ba-stap").nth(1).click();
    await page.getByRole("button", { name: /Stel vergeten stakeholders voor/ }).click();
    await expect(page.locator(".ba-voorstel")).toHaveCount(1);
    expect(aanroepen[aanroepen.length - 1].system).toContain("Baseer je uitsluitend op dit project");
  });
});
