// fix-35: weergave op een telefoonscherm met lange stakeholdernamen.
import { test, expect, Page } from "@playwright/test";
import { openApp } from "./support/app";

const LANG = ["Collega business analist (testgebruiker voor de eerste versie)", "Partner (testgebruiker voor andere opdrachtgevers en klantorganisaties)", "Gebruiker die registreert wat nodig is (medewerker klantenservice)", "Architect", "Epic owner"];

async function projectMetStakeholders(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  const bestand = await page.evaluate(async (namen: string[]) => {
    const w = window as any;
    const p = w.baNieuwProject({ naam: "Mobiel", opslag: "lokaal" }, { email: "t@t.nl" });
    p.data.doel.kerndoelen = [{ id: "k1", omschrijving: "Doel", succesmaat: "Maat", nulmeting: "1", streefwaarde: "2", redenGeenNulmeting: "" }];
    p.data.stakeholders = namen.map(n => w.baNieuweStakeholder({ rol: n, soort: "gebruiker", categorie: "Eindgebruiker" }));
    return w.baSerialiseer(p, null);
  }, LANG);
  await page.evaluate(t => ((window as any).__toOpen = t), bestand);
  await page.getByRole("button", { name: "📂 Bestand openen" }).click();
  await page.locator(".ba-stap").nth(1).click();
  await page.getByText("Invloed/belang-matrix").waitFor();
}

test.describe("fix-35: mobiele weergave", () => {
  test("met lange stakeholdernamen is de pagina op een telefoon niet breder dan het scherm", async ({ page }) => {
    await projectMetStakeholders(page);
    const breedte = await page.evaluate(() => ({ pagina: document.documentElement.scrollWidth, scherm: window.innerWidth }));
    expect(breedte.pagina).toBeLessThanOrEqual(breedte.scherm);
  });

  test("de invloed/belang-matrix staat op een telefoon onder elkaar", async ({ page }) => {
    await projectMetStakeholders(page);
    const cellen = page.locator(".ba-matrix-cel");
    const a = await cellen.nth(0).boundingBox(), b = await cellen.nth(1).boundingBox();
    expect(b!.y).toBeGreaterThan(a!.y);
    expect(Math.abs(b!.x - a!.x)).toBeLessThan(2);
    for (const chip of await page.locator(".ba-chip").all()) {
      const vak = await chip.boundingBox();
      expect(vak!.x + vak!.width).toBeLessThanOrEqual(390);
    }
  });

  test("de naar-boven-knop bedekt de knop 'Stakeholder toevoegen' niet", async ({ page }) => {
    await projectMetStakeholders(page);
    const toevoegen = page.getByRole("button", { name: "+ Stakeholder toevoegen" });
    await toevoegen.scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 1);
    await page.waitForTimeout(200);
    const k = await page.locator(".scroll-top-btn").boundingBox();
    const t = await toevoegen.boundingBox();
    if (k && t) {
      const overlap = !(k.x > t.x + t.width || k.x + k.width < t.x || k.y > t.y + t.height || k.y + k.height < t.y);
      expect(overlap).toBe(false);
    }
  });

  test("de RACI-matrix scrollt binnen zijn eigen vak naar rechts", async ({ page }) => {
    await projectMetStakeholders(page);
    const r = await page.locator(".ba-raci-scroll").evaluate(el => ({ scroll: el.scrollWidth, breed: el.clientWidth, overflow: getComputedStyle(el).overflowX }));
    expect(r.overflow).toBe("auto");
    expect(r.scroll).toBeGreaterThan(r.breed);
    const pagina = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(pagina).toBeLessThanOrEqual(390);
  });
});
