// fix-41: SMART-check, taalcheck, begrippenlijst, goedkeuring, auditspoor en CSV-export.
import { test, expect } from "@playwright/test";
import { readFileSync } from "fs";
import { openApp, openProjectMetDoel, AiAanroep } from "./support/app";

async function naarRequirements(page: any) {
  await page.locator(".ba-stap").nth(2).click();
  await page.getByText("Analyse van de set").waitFor();
}
async function openEerste(page: any) {
  await page.locator(".ba-kaart-kop").first().click();
}
const letter = (page: any, l: string) => page.locator(".ba-kaart-body .ba-smart-blok .ba-smart-letter", { hasText: l });

test.describe("fix-41: SMART en goedkeuring", () => {
  test("taalcheck markeert vaagwoorden zonder AI, ook bij een vertrouwelijk project", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await openProjectMetDoel(page, [], { vertrouwelijk: true, requirements: [{ titel: "Het systeem zou snel en gebruiksvriendelijk moeten zijn", beschrijving: "Misschien veel meldingen tonen en/of mailen, zo snel mogelijk. De melding wordt gecontroleerd." }] });
    await naarRequirements(page);
    await openEerste(page);
    const taal = page.locator(".ba-taal");
    for (const w of ["zou", "snel", "gebruiksvriendelijk", "Misschien", "veel", "en/of", "zo snel mogelijk", "wordt gecontroleerd"]) await expect(taal.locator("mark", { hasText: w }).first()).toBeVisible();
    await expect(taal.locator("mark", { hasText: /^mogelijk$/ })).toHaveCount(0);
    await expect(page.locator(".ba-kaart-kop .ba-smart-letter").first()).toHaveClass(/k-oranje/);
    await expect(page.getByRole("button", { name: /SMART-check/ })).toHaveCount(0);
    expect(aanroepen.length).toBe(0);
  });

  test("begrippencheck: afgekeurd synoniem vervangen door de vaste term", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, [], { begrippen: [{ id: "b1", term: "Stremming", definitie: "Vaarweg is dicht", synoniemen: ["blokkade"], bron: "", eigenaar: "", status: "vastgesteld" }], requirements: [{ titel: "De blokkade duurt 2 uur" }] });
    await naarRequirements(page);
    await openEerste(page);
    await expect(page.locator(".ba-markering").first()).toContainText("Gebruik de vaste term 'Stremming'");
    await page.getByRole("button", { name: "Vervang door 'Stremming'" }).click();
    await expect(page.locator(".ba-kaart-body input").first()).toHaveValue("De Stremming duurt 2 uur");
  });

  test("een vaagwoord accepteren met een reden komt in de historie", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, [], { requirements: [{ titel: "Klant krijgt snel antwoord" }] });
    await naarRequirements(page);
    await openEerste(page);
    page.once("dialog", d => d.accept("Citaat van de klantenservice"));
    await page.locator(".ba-markering", { hasText: "snel" }).getByRole("button", { name: "Accepteren met reden" }).click();
    await expect(page.locator(".ba-markering", { hasText: "snel" })).toHaveCount(0);
    await page.locator(".ba-historie summary").click();
    await expect(page.locator(".ba-historie")).toContainText("Citaat van de klantenservice");
  });

  test("AI-SMART-check: oordelen per letter, herschrijfvoorstel, taal en begrip", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await openProjectMetDoel(page, [], { requirements: [{ titel: "Klant ziet de statsu" }] });
    await naarRequirements(page);
    await openEerste(page);
    await expect(letter(page, "T")).toHaveClass(/k-oranje/);
    await page.getByRole("button", { name: /SMART-check/ }).click();
    await expect(letter(page, "A")).toHaveClass(/k-groen/);
    await expect(letter(page, "M")).toHaveClass(/k-oranje/);
    await letter(page, "A").click();
    await expect(page.locator(".ba-smart-detail")).toContainText("Haalbaar.");
    // taalvoorstel dat niet in de tekst staat, wordt niet getoond
    await expect(page.locator(".ba-voorstel", { hasText: "staat niet in de tekst" })).toHaveCount(0);
    await page.locator(".ba-voorstel", { hasText: "'statsu' → 'status'" }).getByRole("button", { name: "Overnemen" }).click();
    await expect(page.locator(".ba-kaart-body input").first()).toHaveValue("Klant ziet de status");
    await page.locator(".ba-voorstel", { hasText: "Begrip: Afhandeltijd" }).getByRole("button", { name: "Overnemen" }).click();
    await expect(page.locator(".doc-section", { hasText: "Begrippenlijst" })).toContainText("Afhandeltijd");
    await page.locator(".ba-voorstel", { hasText: "Herschrijfvoorstel" }).getByRole("button", { name: "Overnemen" }).click();
    await expect(page.locator(".ba-acceptatie")).toHaveValue(/binnen 2 seconden/);
    // na herschrijven gaat de beoordeling van S, M en T over de oude tekst: grijs; A en R blijven
    await expect(letter(page, "S")).toHaveClass(/k-grijs/);
    await expect(letter(page, "A")).toHaveClass(/k-groen/);
    expect(aanroepen.some(a => a.system.includes("Beoordeel één requirement"))).toBe(true);
  });

  test("goedkeuren: alleen als SMART groen is, standaard de A uit de RACI, en terug naar Gespecificeerd na wijziging", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, ["Analist", "Epic owner"], {
      raci: { "Analist": { reqGoedkeuren: "R" }, "Epic owner": { reqGoedkeuren: "A" } },
      requirements: [{ titel: "Klant ziet de status van zijn vraag", acceptatiecriteria: "Gegeven een open vraag\nAls de klant de app opent\nDan ziet hij de status binnen 2 seconden" }],
    });
    await naarRequirements(page);
    await openEerste(page);
    const status = page.locator(".ba-kaart-body select").nth(2);
    await expect(status.locator("option[value='gespecificeerd']")).toBeDisabled();
    for (const l of ["S", "M", "A", "R", "T"]) { await letter(page, l).click(); await page.getByRole("button", { name: "🟢 Voldoet" }).click(); }
    await expect(status.locator("option[value='gespecificeerd']")).toBeEnabled();
    await status.selectOption("gespecificeerd");
    await status.selectOption("ter goedkeuring");
    const gk = page.locator(".ba-goedkeuring");
    await expect(gk.locator("select")).toHaveValue(/.+/);
    await expect(gk).toContainText("Epic owner");
    await expect(gk.getByRole("button", { name: "✗ Afwijzen" })).toBeDisabled();
    await gk.getByRole("button", { name: "✓ Goedkeuren" }).click();
    await expect(page.locator(".ba-goedkeuring-uitkomst")).toContainText("Goedgekeurd door Epic owner");
    await expect(status).toHaveValue("goedgekeurd");
    await page.locator(".ba-kaart-body input").first().fill("Klant ziet de status van zijn vraag direct");
    await expect(status).toHaveValue("gespecificeerd");
    await expect(page.locator(".ba-kaart-kop")).toContainText("v2");
    await page.locator(".ba-historie summary").click();
    await expect(page.locator(".ba-historie")).toContainText("Goedgekeurd door Epic owner");
    await expect(page.locator(".ba-historie")).toContainText("nieuwe versie v2");
  });

  test("CSV voor Jira bevat code, prioriteit en acceptatiecriteria", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, [], { requirements: [{ titel: "Klant ziet \"status\"", acceptatiecriteria: "Dan ziet hij de status" }] });
    await naarRequirements(page);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /CSV voor Jira/ }).click()]);
    expect(dl.suggestedFilename()).toBe("requirements-proef.csv");
    const csv = readFileSync(await dl.path(), "utf8");
    expect(csv.split("\r\n")[0]).toContain('"Summary",');
    expect(csv).toContain('"REQ-001 Klant ziet ""status"""');
    expect(csv).toContain('"Highest"');
    expect(csv).toContain("Acceptatiecriteria:\nDan ziet hij de status");
  });

  test("begrippenlijst exporteren en importeren in een ander project", async ({ page }) => {
    await openApp(page);
    await openProjectMetDoel(page, [], { begrippen: [{ id: "b1", term: "Stremming", definitie: "Vaarweg is dicht", synoniemen: ["blokkade"], bron: "", eigenaar: "", status: "vastgesteld" }] });
    await naarRequirements(page);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "⬇️ Exporteren" }).click()]);
    const pad = await dl.path();
    await page.locator(".ba-kaart-kop", { hasText: "Stremming" }).click();
    page.once("dialog", d => d.accept());
    await page.getByRole("button", { name: "🗑️ Begrip verwijderen" }).click();
    await expect(page.locator(".ba-kaart-kop", { hasText: "Stremming" })).toHaveCount(0);
    await page.locator(".doc-section", { hasText: "Begrippenlijst" }).locator("input[type=file]").setInputFiles(pad!);
    await expect(page.locator(".ba-kaart-kop", { hasText: "Stremming" })).toHaveCount(1);
    await expect(page.locator(".ba-melding")).toContainText("1 begrippen toegevoegd");
  });

  test("nieuwe velden blijven bewaard en worden gecontroleerd bij inlezen", async ({ page }) => {
    await openApp(page);
    const d = await page.evaluate(() => (window as any).baNormaliseerData({
      stakeholders: [{ id: "s1", rol: "Epic owner" }],
      requirements: [{ titel: "A", status: "goedgekeurd", versie: "3", acceptatiecriteria: "Dan x", smart: { S: { kleur: "groen", toelichting: "ok", bron: "ai", hash: "h" }, M: { kleur: "paars" } }, goedkeuring: { uitkomst: "goedgekeurd", door: "s1", doorNaam: "Epic owner", datum: "2026-12-08", versie: 3 } }],
      begrippen: [{ term: "Stremming", synoniemen: ["blokkade", 5] }, { term: "" }],
      activiteit: [{ wie: "x", wat: "y", object: "REQ-001" }],
    }));
    expect(d.requirements[0].status).toBe("goedgekeurd");
    expect(d.requirements[0].versie).toBe(3);
    expect(Object.keys(d.requirements[0].smart)).toEqual(["S"]);
    expect(d.requirements[0].goedkeuring.door).toBe("s1");
    expect(d.begrippen.map((b: any) => b.term)).toEqual(["Stremming"]);
    expect(d.begrippen[0].synoniemen).toEqual(["blokkade"]);
    expect(d.activiteit.length).toBe(1);
  });
});
