// fix-33: gedeelde testhulp. Opent de app met nagebootste Firebase, AI en CDN's,
// en met nep-bestandskiezers zodat lokaal opslaan en openen testbaar is.
// fix-42: mocks voor eigen AI-accounts: Anthropic direct, /api/relay (OpenAI, Azure) en Microsoft Graph (Copilot).
//         Elke aanroep komt in 'aanroepen' met url en headers.
// fix-44: mocks voor business rules.
// fix-41: SMART-check-mock en project met requirements/begrippen/RACI.
// fix-40: stakeholdervoorstellen met varianten en een niet-genoemde stakeholder.
// fix-39: AI-mock voor het RACI-voorstel.
// fix-37: AI-mock voor het stakeholdergesprek (ronde-1-antwoorden).
import { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HIER = dirname(fileURLToPath(import.meta.url));
const NM = join(HIER, "..", "node_modules");
const FAKE_FB = readFileSync(join(HIER, "fake-firebase.js"), "utf8");

export type AiAanroep = { system: string; messages: { role: string; content: string }[]; url?: string; headers?: Record<string, string>; ruw?: any };

// Antwoorden van de nagebootste AI, afhankelijk van de systeemprompt.
function aiAntwoord(body: AiAanroep): string {
  const s = body.system || "";
  if (s.includes("Zet het gesprek om") && s.includes("Doel")) {
    return JSON.stringify({ waarom: "Klanten wachten te lang", doelenEnRendement: "Snellere afhandeling", succesVraag: "Binnen 24 uur",
      kerndoelen: [{ omschrijving: "Snellere afhandeling klantvragen", succesmaat: "Afhandeltijd", nulmeting: "72 uur", streefwaarde: "24 uur" }] });
  }
  // fix-44: business rules uit tekst/requirements en conflictcheck
  if (s.includes("Haal business rules uit")) {
    return JSON.stringify({ rules: [
      { naam: "Afsluiten vraagt oorzaak", regel: "Een melding mag niet worden afgesloten zonder oorzaak.", type: "beperking", bron: "Werkinstructie meldingen", voorbeeld: "", requirements: ["REQ-001"] },
      { naam: "Waarschuwen bij storing", regel: "Als een brug langer dan 30 minuten storing heeft, dan wordt de verkeerscentrale gewaarschuwd.", type: "actievoorwaarde", bron: "Beleid", voorbeeld: "", requirements: ["REQ-999"] },
    ] });
  }
  if (s.includes("Controleer deze business rules")) {
    return JSON.stringify({ bevindingen: [{ soort: "overlap", tekst: "BR-001 en BR-002 zeggen hetzelfde.", rules: ["BR-001", "BR-002"] }] });
  }
  // fix-41: SMART-check van één requirement
  if (s.includes("Beoordeel één requirement")) {
    return JSON.stringify({ S: { oordeel: "groen", toelichting: "Duidelijk wie en wat." }, M: { oordeel: "oranje", toelichting: "Geen norm." }, A: { oordeel: "groen", toelichting: "Haalbaar." }, R: { oordeel: "groen", toelichting: "Past bij het kerndoel." }, T: { oordeel: "oranje", toelichting: "Geen acceptatiecriteria." },
      voorstel: { titel: "Klant ziet de status van zijn vraag", beschrijving: "", acceptatiecriteria: "Gegeven een open vraag\nAls de klant de app opent\nDan ziet hij de status binnen 2 seconden" },
      taal: [{ tekst: "statsu", voorstel: "status" }, { tekst: "staat niet in de tekst", voorstel: "x" }], kandidaatBegrippen: [{ term: "Afhandeltijd", definitie: "Tijd tussen melding en antwoord." }] });
  }
  // fix-39: RACI-voorstel per activiteit
  if (s.includes("RACI-verdeling")) {
    return JSON.stringify({ toewijzing: [{ nr: 1, letter: "A" }, { nr: 2, letter: "R" }, { nr: 3, letter: "C" }], uitleg: "De epic owner geeft de goedkeuring; de analist haalt die op." });
  }
  // fix-37: gesprek bij Stakeholders → antwoorden op ronde 1 én stakeholders
  if (s.includes("Zet het gesprek om") && s.includes("Stakeholders")) {
    return JSON.stringify({ ronde1: { baat: "Klanten die een vraag stellen", direct: "", verandert: "Medewerkers klantenservice", overheid: "", beslist: "Directie", belang: "" },
      // fix-40: met een variant, een niet-genoemde stakeholder en een die al bestaat (in de test)
      stakeholders: [
        { citaat: "Klanten hebben er baat bij", naam: "", rol: "Klantenservice", organisatie: "", soort: "gebruiker", categorie: "Eindgebruiker", invloed: "midden", belang: "hoog", behoeften: "" },
        { citaat: "Klanten hebben er baat bij", naam: "", rol: "De klantenservice (team)", organisatie: "", soort: "gebruiker", categorie: "Eindgebruiker", invloed: "midden", belang: "hoog", behoeften: "" },
        { citaat: "de medewerker die de sleuteluitgifte doet", naam: "", rol: "Medewerker sleuteluitgifte", organisatie: "", soort: "gebruiker", categorie: "Eindgebruiker", invloed: "laag", belang: "laag", behoeften: "" },
        { citaat: "de directie beslist", naam: "", rol: "Directie", organisatie: "", soort: "klant", categorie: "Beslisser", invloed: "hoog", belang: "midden", behoeften: "" },
      ] });
  }
  // fix-36: requirements uit tekst en analyse van de set
  if (s.includes("Haal uit de tekst")) {
    return JSON.stringify({ requirements: [
      { titel: "Klant ziet de status van zijn vraag", beschrijving: "", soort: "functioneel", prioriteit: "Must", bron: "Klantenservice" },
      { titel: "Antwoord binnen 24 uur", beschrijving: "", soort: "niet-functioneel", prioriteit: "Should", bron: "Onbekende partij" },
    ] });
  }
  if (s.includes("Analyseer de set requirements")) {
    return JSON.stringify({ bevindingen: [{ soort: "dubbeling", tekst: "REQ-001 en REQ-002 beschrijven hetzelfde.", requirements: ["REQ-001", "REQ-002"] }] });
  }
  if (s.includes("vergeten")) {
    return JSON.stringify({ stakeholders: [{ naam: "", rol: "Privacy officer", organisatie: "", soort: "stakeholder", categorie: "Expert", invloed: "hoog", belang: "midden", behoeften: "AVG" }] });
  }
  return "Waarom is dit project goedgekeurd?";
}

export async function openApp(page: Page, aanroepen: AiAanroep[] = []) {
  await page.addInitScript(() => {
    window.confirm = () => true;
    (window as any).showSaveFilePicker = async () => ({ createWritable: async () => { let b = ""; return { write: async (t: string) => { b += t; }, close: async () => { (window as any).__last = b; } }; } });
    (window as any).showOpenFilePicker = async () => [{ getFile: async () => ({ text: async () => (window as any).__toOpen }) }];
  });
  await page.route("**/*", route => {
    const u = route.request().url();
    const req = route.request();
    if (u.includes("/api/claude") || u.startsWith("https://api.anthropic.com/")) {
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
      const body = JSON.parse(req.postData() || "{}");
      aanroepen.push({ ...body, url: u, headers: req.headers() });
      return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ content: [{ type: "text", text: aiAntwoord(body) }], usage: { input_tokens: 1200, output_tokens: 80 } }) });
    }
    if (u.includes("/api/relay")) {
      const ruw = JSON.parse(req.postData() || "{}");
      const sys = ruw.messages?.[0]?.role === "system" ? ruw.messages[0].content : "";
      const body = { system: sys, messages: (ruw.messages || []).filter((m: any) => m.role !== "system") };
      aanroepen.push({ ...body, url: u, headers: req.headers(), ruw });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { content: aiAntwoord(body) }, finish_reason: "stop" }], usage: { prompt_tokens: 1000, completion_tokens: 100 } }) });
    }
    if (u.startsWith("https://graph.microsoft.com/")) {
      const ruw = JSON.parse(req.postData() || "{}");
      if (u.endsWith("/copilot/conversations")) return route.fulfill({ status: 201, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ id: "gesprek-1" }) });
      const tekst: string = ruw.message?.text || "";
      const body = { system: tekst, messages: [] };
      aanroepen.push({ ...body, url: u, headers: req.headers(), ruw });
      return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ id: "gesprek-1", messages: [{ text: "echo" }, { text: aiAntwoord(body) }] }) });
    }
    if (u.includes("react-dom@18")) return route.fulfill({ path: join(NM, "react-dom/umd/react-dom.development.js"), contentType: "application/javascript" });
    if (u.includes("react@18")) return route.fulfill({ path: join(NM, "react/umd/react.development.js"), contentType: "application/javascript" });
    if (u.includes("@babel/standalone")) return route.fulfill({ path: join(NM, "@babel/standalone/babel.min.js"), contentType: "application/javascript" });
    if (u.includes("jspdf")) return route.fulfill({ body: "window.jspdf={};", contentType: "application/javascript" });
    if (u.includes("gstatic.com/firebasejs")) return route.fulfill({ body: FAKE_FB, contentType: "application/javascript" });
    if (u.includes("fonts.googleapis")) return route.fulfill({ body: "", contentType: "text/css" });
    if (u.endsWith("/sw.js")) return route.fulfill({ body: "", contentType: "application/javascript" });
    return route.continue();
  });
  await page.goto("/index.html");
  await page.getByText("Mijn projecten").waitFor({ timeout: 30_000 });
}

export async function nieuwCloudProject(page: Page, naam: string) {
  await page.getByRole("button", { name: "+ Nieuw project" }).click();
  await page.getByPlaceholder("bv. Digitale klantenservice").fill(naam);
  await page.getByRole("button", { name: "Project aanmaken" }).click();
  await page.getByText("Stappen").waitFor();
}

// fix-36: opent een lokaal project met een compleet kerndoel en de opgegeven stakeholders (rollen).
// fix-41: extra.requirements (deelobjecten), extra.begrippen en extra.raci (rol -> {activiteit: letter}).
export async function openProjectMetDoel(page: Page, rollen: string[] = [], extra: { vertrouwelijk?: boolean; requirements?: any[]; begrippen?: any[]; raci?: Record<string, any>; rules?: any[] } = {}) {
  const bestand = await page.evaluate(async ({ rollen, extra }) => {
    const w = window as any;
    const p = w.baNieuwProject({ naam: "Proef", opslag: "lokaal", vertrouwelijk: !!extra.vertrouwelijk }, { email: "t@t.nl" });
    p.data.doel.kerndoelen = [{ id: "k1", omschrijving: "Snellere afhandeling", succesmaat: "Afhandeltijd", nulmeting: "72 uur", streefwaarde: "24 uur", redenGeenNulmeting: "" }];
    p.data.stakeholders = rollen.map((r: string) => w.baNieuweStakeholder({ rol: r, soort: "gebruiker", raci: (extra.raci || {})[r] || {} }));
    (extra.requirements || []).forEach((r: any) => p.data.requirements.push(w.baNieuweRequirement(p.data.requirements, { kerndoelId: "k1", prioriteit: "Must", ...r })));
    p.data.begrippen = extra.begrippen || [];
    (extra.rules || []).forEach((r: any) => p.data.rules.push(w.baNieuweRule(p.data.rules, { ...r, eigenaarId: r.eigenaar ? p.data.stakeholders.find((s: any) => s.rol === r.eigenaar)?.id : "" })));
    return w.baSerialiseer(p, null);
  }, { rollen, extra });
  await page.evaluate(t => ((window as any).__toOpen = t), bestand);
  await page.getByRole("button", { name: "📂 Bestand openen" }).click();
  await page.getByText("Open punten").waitFor();
}

// Inhoud van de nagebootste Firestore.
export async function store(page: Page): Promise<[string, any][]> {
  return page.evaluate(() => JSON.parse(JSON.stringify([...(window as any).__store.entries()])));
}
