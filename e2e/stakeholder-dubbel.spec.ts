// fix-43: wacht op de omzet-aanroep.
// fix-40: geen dubbele of niet-genoemde stakeholders uit het AI-gesprek.
import { test, expect } from "@playwright/test";
import { openApp, openProjectMetDoel, AiAanroep } from "./support/app";

async function gesprekMetVoorstellen(page: any) {
  await page.locator(".ba-stap").nth(1).click();
  await page.getByRole("button", { name: "✨ AI-assistent" }).click();
  await page.locator(".ba-ai-paneel textarea").fill("Klanten hebben er baat bij; de directie beslist.");
  await page.locator(".ba-ai-paneel .send-btn").click();
  await page.getByRole("button", { name: "✨ Voorstellen maken" }).click();
}
const shVoorstellen = (page: any) => page.locator(".ba-ai-paneel .ba-voorstel", { hasText: "invloed" });

test.describe("fix-40: stakeholdervoorstellen zonder dubbelingen", () => {
  test("varianten van dezelfde rol en niet-genoemde stakeholders vallen weg", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page);
    await gesprekMetVoorstellen(page);
    await expect(shVoorstellen(page)).toHaveCount(2);
    await expect(page.locator(".ba-ai-paneel")).not.toContainText("sleuteluitgifte");
    await expect(page.locator(".ba-ai-paneel")).not.toContainText("De klantenservice (team)");
    await expect(shVoorstellen(page).first()).toContainText("Jij zei");
  });

  test("een stakeholder die al bestaat wordt niet nog eens voorgesteld", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, ["De directie (MT)"]);
    await gesprekMetVoorstellen(page);
    await expect(shVoorstellen(page)).toHaveCount(1);
    await expect(shVoorstellen(page)).toContainText("Klantenservice");
  });

  test("de AI krijgt de bestaande stakeholders en de instructie om alleen genoemde stakeholders op te nemen", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await openProjectMetDoel(page, ["Architect"]);
    await gesprekMetVoorstellen(page);
    // fix-43: wachten tot de omzet-aanroep binnen is (de test was soms te vroeg)
    await expect.poll(() => aanroepen.some(a => (a.system || "").includes("Zet het gesprek om"))).toBe(true);
    const omzetten = aanroepen.find(a => (a.system || "").includes("Zet het gesprek om"))!;
    expect(omzetten.system).toContain("alleen stakeholders op die de gebruiker zelf in dit gesprek noemt");
    expect(omzetten.messages[0].content).toContain("Stakeholder: Architect");
  });

  test("varianten worden herkend", async ({ page }) => {
    await openApp(page);
    const r = await page.evaluate(() => {
      const w = window as any, f = (a: string, b: string) => w.baShLijktOp({ rol: a }, { rol: b });
      return [f("Initiatiefnemer", "De initiatiefnemer (Dave)"), f("Collega die test", "Testende collega"), f("Ontwikkelteam", "Het ontwikkelteam"), f("Architect", "Enterprise architect"), f("Architect", "Klantenservice"), f("Beheer", "Beheerder")];
    });
    expect(r).toEqual([true, true, true, true, false, true]);
  });
});
