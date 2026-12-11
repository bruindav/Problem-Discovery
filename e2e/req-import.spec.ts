// fix-43: requirements importeren uit CSV.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { openApp, openProjectMetDoel } from "./support/app";

async function naarRequirements(page: any) {
  await page.locator(".ba-stap").nth(2).click();
  await page.getByText("Analyse van de set").waitFor();
}
const kies = (page: any, naam: string, inhoud: string) =>
  page.locator(".ba-req-balk input[type=file]").setInputFiles({ name: naam, mimeType: "text/csv", buffer: Buffer.from(inhoud, "utf8") });

test.describe("fix-43: requirements importeren", () => {
  test("Jira-CSV: voorbeeld, prioriteit vertaald, dubbele titel staat uit, import met nieuwe codes en bron", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, [], { requirements: [{ titel: "Bestaande wens" }] });
    await naarRequirements(page);
    await kies(page, "jira.csv", 'Issue key,Summary,Description,Priority\nGRS-12,Melding afsluiten,"Regel 1\nRegel 2",Highest\nGRS-13,Bestaande wens,,Low\nGRS-14,Rapport per maand,,Medium\n');
    const rijen = page.locator(".ba-import-rij");
    await expect(rijen).toHaveCount(3);
    await expect(rijen.nth(0)).toContainText("GRS-12 · Must");
    await expect(rijen.nth(1).locator("input")).not.toBeChecked();
    await expect(rijen.nth(1)).toContainText("bestaat al");
    await page.getByRole("button", { name: "Importeren (2)" }).click();
    await expect(page.locator(".ba-req-code")).toHaveText(["REQ-001", "REQ-002", "REQ-003"]);
    await page.locator(".ba-kaart-kop", { hasText: "Melding afsluiten" }).click();
    await expect(page.locator(".ba-kaart-body textarea").first()).toHaveValue("Regel 1\nRegel 2");
    await expect(page.locator(".ba-kaart-body")).toContainText("Import: jira.csv (GRS-12)");
  });

  test("de eigen CSV-export is weer te importeren: titel zonder code, acceptatiecriteria apart", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, [], { requirements: [{ titel: "Klant ziet status", acceptatiecriteria: "Dan ziet hij de status binnen 2 seconden", soort: "niet-functioneel", prioriteit: "Should" }] });
    await naarRequirements(page);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /CSV voor Jira/ }).click()]);
    const csv = readFileSync(await dl.path(), "utf8");
    // in een ander project inlezen
    await page.locator(".ba-kaart-kop").first().click();
    page.once("dialog", (d: any) => d.accept());
    await page.getByRole("button", { name: /Requirement verwijderen/ }).click();
    await kies(page, "export.csv", csv);
    await expect(page.locator(".ba-import-rij")).toContainText("Klant ziet status");
    await expect(page.locator(".ba-import-rij")).toContainText("REQ-001 · Should · niet-functioneel · met acceptatiecriteria");
    await page.getByRole("button", { name: "Importeren (1)" }).click();
    await page.locator(".ba-kaart-kop").first().click();
    await expect(page.locator(".ba-kaart-body input").first()).toHaveValue("Klant ziet status");
    await expect(page.locator(".ba-acceptatie")).toHaveValue("Dan ziet hij de status binnen 2 seconden");
    await expect(page.locator(".ba-kaart-body select").nth(2)).toHaveValue("verzameld");
  });

  test("puntkomma als scheidingsteken (Excel NL) en Nederlandse kolomnamen", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page);
    await naarRequirements(page);
    await kies(page, "excel.csv", "\uFEFFTitel;Beschrijving;Prioriteit;Soort\nSnel zoeken;Zoeken op naam;Must;Niet-functioneel\n");
    await expect(page.locator(".ba-import-rij")).toContainText("Must · niet-functioneel");
  });

  test("een bestand zonder titelkolom of van het verkeerde type wordt geweigerd", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page);
    await naarRequirements(page);
    await kies(page, "fout.csv", "Kolom A,Kolom B\nx,y\n");
    await expect(page.locator(".ba-fout")).toContainText("Geen kolom voor de titel gevonden");
    await page.locator(".ba-req-balk input[type=file]").setInputFiles({ name: "lijst.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("PK") });
    await expect(page.locator(".ba-fout")).toContainText("Kies een CSV-bestand");
    await expect(page.locator(".ba-import")).toHaveCount(0);
  });
});
