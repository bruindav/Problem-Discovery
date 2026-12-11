// fix-43: requirements importeren uit CSV (baParseCsv, baCsvNaarRequirements).
// fix-41: SMART-check, taalcheck (vaagwoordenlijst), begrippenlijst met begrippencheck,
// auditspoor en CSV-export voor requirements (ontwerp B3 en B5, stap 3 en 4).
// De taalcheck en de begrippencheck draaien in de browser, zonder AI, dus ook bij vertrouwelijke projecten.

// ---- Vaagwoordenlijst (ontwerp B3) ----
const BA_VAAGWOORDEN = [
  { soort: { nl: "Onzekerheid", en: "Uncertainty" }, advies: { nl: "Formuleer stellig: 'moet', 'doet', of expliciet 'niet'.", en: "Be definite: 'must', 'does', or explicitly 'not'." },
    woorden: ["zou kunnen", "zouden kunnen", "zou", "zouden", "misschien", "mogelijk", "eventueel", "in principe", "waar nodig"] },
  { soort: { nl: "Onbepaalde hoeveelheid", en: "Vague quantity" }, advies: { nl: "Noem een getal of grens, bv. 'minimaal 10' of 'maximaal 5 MB'.", en: "Give a number or limit, e.g. 'at least 10' or 'at most 5 MB'." },
    woorden: ["de meeste", "veel", "weinig", "enkele", "voldoende", "groot", "grote", "klein", "kleine"] },
  { soort: { nl: "Onbepaalde tijd", en: "Vague time" }, advies: { nl: "Noem een termijn, bv. 'binnen 2 seconden' of 'uiterlijk 1 werkdag na melding'.", en: "Give a time limit, e.g. 'within 2 seconds'." },
    woorden: ["zo snel mogelijk", "zsm", "op termijn", "snel", "snelle", "tijdig", "binnenkort", "regelmatig", "direct"] },
  { soort: { nl: "Onbepaalde kwaliteit", en: "Vague quality" }, advies: { nl: "Maak het meetbaar of leg een acceptatiecriterium vast.", en: "Make it measurable or add an acceptance criterion." },
    woorden: ["gebruiksvriendelijk", "gebruiksvriendelijke", "eenvoudig", "eenvoudige", "goed", "goede", "adequaat", "adequate", "optimaal", "optimale", "flexibel", "flexibele", "intuïtief", "intuïtieve"] },
  { soort: { nl: "Meerduidig", en: "Ambiguous" }, advies: { nl: "Kies 'en' of 'of' en noem alles op.", en: "Choose 'and' or 'or' and list everything." },
    woorden: ["en/of", "etc.", "enz.", "o.a.", "zoals"] },
];
const BA_LETTER = "\\p{L}\\p{N}";
const baEscape = s => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const baZoekWoord = (tekst, woord) => {
  const re = new RegExp(`(?<![${BA_LETTER}])${baEscape(woord)}(?![${BA_LETTER}])`, "giu");
  const uit = []; let m;
  while ((m = re.exec(tekst))) uit.push({ index: m.index, lengte: m[0].length, tekst: m[0] });
  return uit;
};
// Veelvoorkomende afkortingen die geen vakterm zijn.
const BA_GEEN_BEGRIP = new Set(["OK", "MB", "KB", "GB", "TB", "ID", "PDF", "CSV", "JSON", "URL", "AI", "EN", "NL", "REQ", "BR", "AVG"]);

// Taal- en begrippencheck op één tekst. Geeft markeringen: { sleutel, tekst, soort, advies, vervang?, kandidaat? }.
function baTaalcheck(tekst, { begrippen = [], uitzonderingen = [], lang = "nl" } = {}) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const uit = [];
  const bezet = [];
  const vrij = (i, l) => !bezet.some(([a, b]) => i < b && i + l > a);
  const voeg = (m, extra) => { if (!vrij(m.index, m.lengte)) return; bezet.push([m.index, m.index + m.lengte]); uit.push({ index: m.index, tekst: m.tekst, sleutel: m.tekst.toLowerCase(), ...extra }); };
  if (!tekst) return uit;
  // Afgekeurde synoniemen uit de begrippenlijst gaan voor.
  begrippen.forEach(b => (b.synoniemen || []).forEach(s => {
    if (s) baZoekWoord(tekst, s).forEach(m => voeg(m, { soort: t("Begrip", "Term"), advies: t(`Gebruik de vaste term '${b.term}'.`, `Use the fixed term '${b.term}'.`), vervang: b.term }));
  }));
  // Vaagwoorden; langere woorden eerst, zodat 'zo snel mogelijk' niet ook als 'snel' telt.
  BA_VAAGWOORDEN.flatMap(g => g.woorden.map(w => ({ w, g }))).sort((a, b) => b.w.length - a.w.length)
    .forEach(({ w, g }) => baZoekWoord(tekst, w).forEach(m => voeg(m, { soort: g.soort[lang], advies: g.advies[lang] })));
  // Lijdende vorm zonder actor, bv. 'wordt gecontroleerd'.
  const lv = /(?<![\p{L}])(wordt|worden|werd|werden)\s+(ge\p{L}+(d|t|n))(?![\p{L}])/giu;
  let m;
  while ((m = lv.exec(tekst))) {
    const rest = tekst.slice(m.index + m[0].length, m.index + m[0].length + 40);
    if (!/^\s+door\s/i.test(rest)) voeg({ index: m.index, lengte: m[0].length, tekst: m[0] }, { soort: t("Lijdende vorm", "Passive voice"), advies: t("Benoem wie het doet, bv. 'de beheerder controleert'.", "Name who does it.") });
  }
  // Kandidaat-begrippen: afkortingen en woorden met een hoofdletter midden in een zin.
  const bekend = new Set([...begrippen.flatMap(b => [b.term, ...(b.synoniemen || [])]), ...uitzonderingen].filter(Boolean).map(x => x.toLowerCase()));
  const kandidaten = new Set();
  const afk = /(?<![\p{L}\p{N}-])\p{Lu}{2,6}s?(?![\p{L}\p{N}])/gu;
  while ((m = afk.exec(tekst))) { const w = m[0].replace(/s$/, ""); if (!BA_GEEN_BEGRIP.has(w) && !bekend.has(w.toLowerCase())) kandidaten.add(w); }
  const midden = /(?<=[\p{Ll}\p{N},;][ \t]+)\p{Lu}\p{Ll}{2,}/gu;
  while ((m = midden.exec(tekst))) { if (!bekend.has(m[0].toLowerCase())) kandidaten.add(m[0]); }
  kandidaten.forEach(k => uit.push({ index: tekst.indexOf(k), tekst: k, sleutel: k.toLowerCase(), soort: t("Kandidaat-begrip", "Candidate term"), advies: t("Staat niet in de begrippenlijst. Voeg toe met een definitie, of negeer.", "Not in the glossary. Add it with a definition, or ignore."), kandidaat: true }));
  return uit.sort((a, b) => a.index - b.index);
}

// ---- Requirements: tekst, taal en SMART ----
const BA_SMART_LETTERS = [
  { id: "S", nl: "Specifiek", en: "Specific", vraag: { nl: "Is eenduidig wat er moet gebeuren, voor wie en in welke situatie? Geen vage woorden.", en: "Is it unambiguous what must happen, for whom and when? No vague words." } },
  { id: "M", nl: "Meetbaar", en: "Measurable", vraag: { nl: "Is er een norm of grenswaarde waaraan je het resultaat afmeet?", en: "Is there a norm or limit to measure the result against?" } },
  { id: "A", nl: "Aannemelijk", en: "Attainable", vraag: { nl: "Is het technisch en organisatorisch mogelijk binnen de randvoorwaarden?", en: "Is it technically and organisationally feasible within the constraints?" } },
  { id: "R", nl: "Realistisch", en: "Realistic", vraag: { nl: "Is het realistisch binnen tijd, budget en mensen, en staat de inspanning in verhouding tot de bijdrage aan een doel?", en: "Is it realistic within time, budget and people, and proportionate to its contribution to a goal?" } },
  { id: "T", nl: "Testbaar", en: "Testable", vraag: { nl: "Kan een tester met de acceptatiecriteria vaststellen of het is gerealiseerd?", en: "Can a tester verify it with the acceptance criteria?" } },
];
const baReqTekst = r => [r.titel, r.beschrijving, r.acceptatiecriteria].filter(Boolean).join("\n");
// Korte vingerafdruk van de tekst, om te zien of een beoordeling nog over de huidige tekst gaat.
function baHash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

function baReqMarkeringen(r, data, lang) {
  const uitz = (data.stakeholders || []).flatMap(s => [s.naam, ...(s.rol || "").split(/\s+/)]).filter(Boolean);
  const gezien = new Set();
  return baTaalcheck(baReqTekst(r), { begrippen: data.begrippen || [], uitzonderingen: uitz, lang })
    .filter(m => !(r.taalGeaccepteerd || []).some(a => a.sleutel === m.sleutel))
    .filter(m => { const k = m.soort + m.sleutel; if (gezien.has(k)) return false; gezien.add(k); return true; });
}

// Effectieve SMART-kleur per letter: regels zonder AI kunnen een letter oranje maken; groen komt van AI of van jou.
function baSmart(r, data, lang) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const hash = baHash(baReqTekst(r));
  const open = baReqMarkeringen(r, data, lang).filter(m => !m.kandidaat);
  const regel = {
    S: open.length ? t(`Vage of afgekeurde woorden: ${open.map(m => `'${m.tekst}'`).join(", ")}.`, `Vague or rejected words: ${open.map(m => `'${m.tekst}'`).join(", ")}.`) : null,
    M: r.soort === "niet-functioneel" && !/\d/.test(baReqTekst(r)) ? t("Geen getal, norm of grenswaarde gevonden.", "No number, norm or limit found.") : null,
    T: !(r.acceptatiecriteria || "").trim() ? t("Nog geen acceptatiecriteria.", "No acceptance criteria yet.") : null,
  };
  const uit = {};
  BA_SMART_LETTERS.forEach(({ id }) => {
    const o = r.smart?.[id];
    if (regel[id]) uit[id] = { kleur: "oranje", toelichting: regel[id], bron: "regel" };
    else if (!o) uit[id] = { kleur: "grijs", toelichting: t("Nog niet beoordeeld.", "Not assessed yet."), bron: "" };
    else if (["S", "M", "T"].includes(id) && o.hash !== hash) uit[id] = { kleur: "grijs", toelichting: t("De tekst is gewijzigd sinds de beoordeling. Beoordeel opnieuw.", "The text changed since the assessment. Assess again."), bron: o.bron };
    else uit[id] = { kleur: o.kleur, toelichting: o.toelichting, bron: o.bron };
  });
  return uit;
}
const baSmartGroen = (r, data, lang) => Object.values(baSmart(r, data, lang)).every(x => x.kleur === "groen");

function BaSmartMeter({ smart, klein, actief, onKies }) {
  return (
    <span className={`ba-smart ${klein ? "klein" : ""}`}>
      {BA_SMART_LETTERS.map(l => (
        <span key={l.id} className={`ba-smart-letter k-${smart[l.id].kleur} ${actief === l.id ? "actief" : ""}`} title={`${l.nl}: ${smart[l.id].toelichting}`}
          role={onKies ? "button" : undefined} tabIndex={onKies ? 0 : undefined}
          onClick={onKies ? e => { e.stopPropagation(); onKies(l.id); } : undefined}
          onKeyDown={onKies ? e => (e.key === "Enter" || e.key === " ") && onKies(l.id) : undefined}>{l.id}</span>
      ))}
    </span>
  );
}

// ---- Auditspoor ----
// Alleen toevoegen via deze functie; de app biedt geen wijzigen of verwijderen.
function baAudit(d, user, object, wat) {
  const entry = { id: crypto.randomUUID(), datum: new Date().toISOString(), wie: user?.email || "lokaal", object, wat: String(wat).slice(0, 500) };
  return { ...d, activiteit: [...(d.activiteit || []), entry].slice(-5000) };
}

// ---- CSV voor Jira ----
const BA_JIRA_PRIO = { Must: "Highest", Should: "High", Could: "Medium", "Won't": "Low" };
function baRequirementsCsv(data, lang) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const sh = id => { const s = (data.stakeholders || []).find(x => x.id === id); return s ? baShNaam(s) : ""; };
  const kop = ["Summary", "Description", "Issue Type", "Priority", "Labels", "Code", "Status", t("Soort", "Type"), t("Kerndoel", "Key goal"), t("Bron", "Source"), "SMART", t("Versie", "Version"), t("Goedkeuring", "Approval")];
  const rijen = (data.requirements || []).map(r => {
    const smart = baSmart(r, data, lang);
    const kd = (data.doel?.kerndoelen || []).find(k => k.id === r.kerndoelId);
    const g = r.goedkeuring;
    const omschr = [r.beschrijving, r.acceptatiecriteria ? `${t("Acceptatiecriteria", "Acceptance criteria")}:\n${r.acceptatiecriteria}` : ""].filter(Boolean).join("\n\n");
    return [`${r.code} ${r.titel}`, omschr, "Story", BA_JIRA_PRIO[r.prioriteit] || "", `${r.code} ${r.soort}`, r.code, r.status, r.soort, kd?.omschrijving || "",
      r.bronStakeholders.map(sh).join(", "), BA_SMART_LETTERS.map(l => `${l.id}:${smart[l.id].kleur}`).join(" "), r.versie,
      g ? `${g.uitkomst} ${t("door", "by")} ${g.doorNaam} ${g.datum}${g.opmerking ? " — " + g.opmerking : ""}` : ""];
  });
  return "﻿" + [kop, ...rijen].map(r => r.map(q).join(",")).join("\r\n");
}
function baDownloadTekst(tekst, naam, type) {
  const blob = new Blob([tekst], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = naam;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---- Begrippenlijst ----
const BA_BEGRIP_STATUS = [{ id: "concept", nl: "Concept", en: "Draft" }, { id: "vastgesteld", nl: "Vastgesteld", en: "Established" }];
function baNieuwBegrip(v = {}) { return { id: crypto.randomUUID(), term: "", definitie: "", synoniemen: [], bron: "", eigenaar: "", status: "concept", ...v }; }
function baNormaliseerBegrippen(lijst) {
  const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  return (Array.isArray(lijst) ? lijst : []).slice(0, 500).map(b => ({
    id: str(b?.id, 80) || crypto.randomUUID(),
    term: str(b?.term, 100), definitie: str(b?.definitie, 2000),
    synoniemen: (Array.isArray(b?.synoniemen) ? b.synoniemen : []).map(s => str(s, 100)).filter(Boolean).slice(0, 20),
    bron: str(b?.bron, 300), eigenaar: str(b?.eigenaar, 200),
    status: b?.status === "vastgesteld" ? "vastgesteld" : "concept",
  })).filter(b => b.term);
}

function BaBegrippenlijst({ project, lang, wijzigData, user }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const begrippen = project.data.begrippen || [];
  const [openId, setOpenId] = useState(null);
  const [melding, setMelding] = useState(null);
  const zet = b => wijzigData(d => ({ ...d, begrippen: d.begrippen.map(x => x.id === b.id ? b : x) }));
  const nieuw = () => { const b = baNieuwBegrip(); wijzigData(d => ({ ...d, begrippen: [...d.begrippen, b] })); setOpenId(b.id); };
  const verwijder = b => { if (confirm(t(`Begrip '${b.term || "…"}' verwijderen?`, `Delete term '${b.term || "…"}'?`))) wijzigData(d => ({ ...d, begrippen: d.begrippen.filter(x => x.id !== b.id) })); };
  const exporteer = () => baDownloadTekst(JSON.stringify({ formaat: "begrippenlijst", versie: 1, begrippen }, null, 2), `begrippen-${slugifyName(project.naam) || "project"}.json`, "application/json");
  const importeer = async e => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    try {
      if (f.size > 1_000_000) throw new Error(t("Bestand is te groot.", "File too large."));
      const json = JSON.parse(await f.text());
      const nieuwe = baNormaliseerBegrippen(json?.begrippen).map(b => ({ ...b, id: crypto.randomUUID() }));
      let toegevoegd = 0;
      wijzigData(d => {
        const bestaand = new Set(d.begrippen.map(b => b.term.toLowerCase()));
        const erbij = nieuwe.filter(b => !bestaand.has(b.term.toLowerCase()));
        toegevoegd = erbij.length;
        return baAudit({ ...d, begrippen: [...d.begrippen, ...erbij].slice(0, 500) }, user, t("Begrippenlijst", "Glossary"), t(`${erbij.length} begrippen geïmporteerd`, `${erbij.length} terms imported`));
      });
      setTimeout(() => setMelding(t(`${toegevoegd} begrippen toegevoegd; bestaande termen zijn overgeslagen.`, `${toegevoegd} terms added; existing terms skipped.`)), 0);
    } catch (err) { setMelding(t("Importeren mislukt: ", "Import failed: ") + err.message); }
  };
  return (
    <div className="doc-section">
      <div className="doc-section-title">📖 {t("Begrippenlijst", "Glossary")} ({begrippen.length})</div>
      <p className="ba-hint" style={{ marginTop: 0 }}>{t("Eén vaste term per vakbegrip, met een definitie en de synoniemen die je niet wilt gebruiken. De taalcheck markeert die synoniemen en stelt de vaste term voor.", "One fixed term per concept, with a definition and the synonyms not to use. The language check marks those synonyms and suggests the fixed term.")}</p>
      {begrippen.map(b => (
        <div key={b.id} className="ba-kaart">
          <div className="ba-kaart-kop" style={{ cursor: "pointer" }} onClick={() => setOpenId(openId === b.id ? null : b.id)}>
            <span>{openId === b.id ? "▾" : "▸"}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong>{b.term || t("(nieuw begrip)", "(new term)")}</strong>
              <div className="session-meta">{BA_BEGRIP_STATUS.find(x => x.id === b.status)[lang]}{b.synoniemen.length ? ` · ${t("niet", "not")}: ${b.synoniemen.join(", ")}` : ""}</div>
            </div>
          </div>
          {openId === b.id && (
            <div className="ba-kaart-body">
              <label className="ba-label">{t("Term", "Term")}</label>
              <input className="input" value={b.term} onChange={e => zet({ ...b, term: e.target.value.slice(0, 100) })} />
              <label className="ba-label">{t("Definitie", "Definition")}</label>
              <AutoGrow className="input-edit" value={b.definitie} onChange={e => zet({ ...b, definitie: e.target.value.slice(0, 2000) })} />
              <label className="ba-label">{t("Synoniemen die je niet gebruikt (gescheiden door komma's)", "Synonyms not to use (comma-separated)")}</label>
              <input className="input" value={b.synoniemen.join(", ")} onChange={e => zet({ ...b, synoniemen: e.target.value.split(",").map(s => s.trimStart().slice(0, 100)).slice(0, 20) })}
                onBlur={() => zet({ ...b, synoniemen: b.synoniemen.map(s => s.trim()).filter(Boolean) })} />
              <div className="ba-drie">
                <div><label className="ba-label">{t("Bron", "Source")}</label><input className="input" value={b.bron} placeholder={t("stakeholder, wet of beleid", "stakeholder, law or policy")} onChange={e => zet({ ...b, bron: e.target.value.slice(0, 300) })} /></div>
                <div><label className="ba-label">{t("Eigenaar", "Owner")}</label><input className="input" value={b.eigenaar} onChange={e => zet({ ...b, eigenaar: e.target.value.slice(0, 200) })} /></div>
                <div><label className="ba-label">{t("Status", "Status")}</label><BaKeuze waarde={b.status} opties={BA_BEGRIP_STATUS} lang={lang} onChange={v => zet({ ...b, status: v })} /></div>
              </div>
              <div className="input-row"><button className="btn btn-ghost btn-sm" onClick={() => verwijder(b)}>🗑️ {t("Begrip verwijderen", "Delete term")}</button></div>
            </div>
          )}
        </div>
      ))}
      <div className="input-row">
        <button className="add-row-btn" style={{ marginTop: 0 }} onClick={nieuw}>+ {t("Begrip toevoegen", "Add term")}</button>
        <button className="btn btn-ghost btn-sm" disabled={begrippen.length === 0} onClick={exporteer}>⬇️ {t("Exporteren", "Export")}</button>
        <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>⬆️ {t("Importeren", "Import")}<input type="file" accept=".json,application/json" hidden onChange={importeer} /></label>
      </div>
      {melding && <div className="ba-melding" style={{ marginTop: ".6rem" }}>{melding}</div>}
    </div>
  );
}

// ---- fix-43: requirements importeren uit CSV (Jira-export, spreadsheet of de eigen export) ----
// Leest CSV met komma, puntkomma of tab als scheidingsteken, aanhalingstekens en regels binnen een veld.
function baParseCsv(tekst) {
  tekst = tekst.replace(/^﻿/, "");
  const eersteRegel = tekst.split(/\r?\n/, 1)[0] || "";
  const tel = c => (eersteRegel.match(new RegExp(c === "\t" ? "\\t" : c, "g")) || []).length;
  const sep = [",", ";", "\t"].sort((a, b) => tel(b) - tel(a))[0];
  const rijen = []; let rij = [], veld = "", tussen = false;
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst[i];
    if (tussen) {
      if (c === '"' && tekst[i + 1] === '"') { veld += '"'; i++; }
      else if (c === '"') tussen = false;
      else veld += c;
    } else if (c === '"' && veld === "") tussen = true;
    else if (c === sep) { rij.push(veld); veld = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && tekst[i + 1] === "\n") i++;
      rij.push(veld); veld = "";
      if (rij.some(v => v.trim())) rijen.push(rij);
      rij = [];
      if (rijen.length > 1001) break;
    } else veld += c;
  }
  rij.push(veld);
  if (rij.some(v => v.trim())) rijen.push(rij);
  return rijen;
}
// Kolomnamen die we herkennen (Nederlands, Engels en Jira).
const BA_IMPORT_KOLOMMEN = {
  titel: ["summary", "titel", "title", "naam", "requirement", "onderwerp"],
  beschrijving: ["description", "beschrijving", "omschrijving", "toelichting"],
  acceptatiecriteria: ["acceptatiecriteria", "acceptance criteria", "acceptance criterion", "acceptatiecriterium"],
  prioriteit: ["priority", "prioriteit", "moscow", "prio"],
  soort: ["soort", "type", "requirement type"],
  code: ["code", "id", "key", "issue key", "sleutel"],
};
const BA_PRIO_MAP = { must: "Must", "must have": "Must", highest: "Must", blocker: "Must", critical: "Must", should: "Should", "should have": "Should", high: "Should", could: "Could", "could have": "Could", medium: "Could", "won't": "Won't", wont: "Won't", "won't have": "Won't", low: "Won't", lowest: "Won't" };

// Zet CSV-tekst om in kandidaat-requirements. Status, goedkeuring en SMART-oordelen worden bewust NIET
// overgenomen: die leg je in de app zelf vast (auditspoor).
function baCsvNaarRequirements(tekst, bestaandeTitels = [], lang = "nl") {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const rijen = baParseCsv(tekst);
  if (rijen.length < 2) throw new Error(t("Het bestand bevat geen kopregel met daaronder requirements.", "The file has no header row with requirements below it."));
  const kop = rijen[0].map(k => k.trim().toLowerCase());
  const kolom = {};
  Object.entries(BA_IMPORT_KOLOMMEN).forEach(([veld, namen]) => { const i = kop.findIndex(k => namen.includes(k)); if (i >= 0) kolom[veld] = i; });
  if (kolom.titel === undefined) throw new Error(t(`Geen kolom voor de titel gevonden. Gebruik bijvoorbeeld 'Summary' of 'Titel'. Gevonden kolommen: ${rijen[0].join(", ").slice(0, 200)}`, "No title column found (e.g. 'Summary' or 'Title')."));
  const bekend = new Set(bestaandeTitels.map(x => x.trim().toLowerCase()));
  const gezien = new Set();
  const waarde = (r, veld) => (kolom[veld] === undefined ? "" : String(r[kolom[veld]] || "").trim());
  return rijen.slice(1, 1001).map((r, i) => {
    const code = waarde(r, "code").slice(0, 40);
    let titel = waarde(r, "titel");
    if (code && titel.startsWith(code + " ")) titel = titel.slice(code.length + 1); // eigen export: "REQ-001 Titel"
    let beschrijving = waarde(r, "beschrijving");
    let acceptatiecriteria = waarde(r, "acceptatiecriteria");
    const m = beschrijving.match(/\n*(Acceptatiecriteria|Acceptance criteria):\n([\s\S]*)$/i); // eigen export: criteria in Description
    if (m && !acceptatiecriteria) { acceptatiecriteria = m[2].trim(); beschrijving = beschrijving.slice(0, m.index).trim(); }
    const prio = BA_PRIO_MAP[waarde(r, "prioriteit").toLowerCase()] || "";
    const soortRuw = waarde(r, "soort").toLowerCase();
    const soort = /niet|non/.test(soortRuw) ? "niet-functioneel" : "functioneel";
    const sleutel = titel.toLowerCase();
    const dubbel = bekend.has(sleutel) || gezien.has(sleutel);
    if (titel) gezien.add(sleutel);
    return {
      rij: i + 2, titel: titel.slice(0, 300), beschrijving: beschrijving.slice(0, 5000), acceptatiecriteria: acceptatiecriteria.slice(0, 5000),
      prioriteit: prio, soort, code, dubbel, leeg: !titel,
    };
  });
}
