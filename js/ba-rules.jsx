// fix-44: stap Business rules (ontwerp B6).
// Een regel heeft een code (BR-001), een naam, de regel zelf in Als/Dan-vorm, een type, bron, eigenaar
// (een stakeholder), een voorbeeld en gekoppelde requirements. Statussen: Concept → Bevestigd door eigenaar → Vervallen.
// Elke regel gaat door de taal- en begrippencheck. AI haalt regels uit tekst of uit de requirements en zoekt
// tegenstrijdige of overlappende regels. Een inhoudelijke wijziging van een bevestigde regel zet hem terug naar Concept.

const BA_RULE_TYPES = [
  { id: "beperking", nl: "Beperking", en: "Constraint", uitleg: { nl: "Iets mag niet of moet altijd.", en: "Something is never or always allowed." }, vb: { nl: "Een melding kan niet worden afgesloten zonder oorzaak.", en: "A report cannot be closed without a cause." } },
  { id: "actievoorwaarde", nl: "Actievoorwaarde", en: "Action trigger", uitleg: { nl: "Als iets gebeurt, dan volgt een actie.", en: "If something happens, an action follows." }, vb: { nl: "Als een brug langer dan 30 minuten storing heeft, dan wordt de verkeerscentrale gewaarschuwd.", en: "If a bridge has a fault for over 30 minutes, the traffic centre is alerted." } },
  { id: "berekening", nl: "Berekening", en: "Computation", uitleg: { nl: "Hoe een waarde wordt berekend.", en: "How a value is computed." }, vb: { nl: "Wachttijd = vertrektijd min aankomsttijd.", en: "Waiting time = departure time minus arrival time." } },
  { id: "afleiding", nl: "Afleiding", en: "Inference", uitleg: { nl: "Hoe een conclusie volgt uit gegevens.", en: "How a conclusion follows from data." }, vb: { nl: "Als een vaarweg twee of meer stremmingen heeft, dan geldt hij als 'verstoord'.", en: "If a waterway has two or more closures, it counts as 'disrupted'." } },
];
const BA_RULE_STATUSSEN = [
  { id: "concept", nl: "Concept", en: "Draft" },
  { id: "bevestigd", nl: "Bevestigd door eigenaar", en: "Confirmed by owner" },
  { id: "vervallen", nl: "Vervallen", en: "Withdrawn" },
];
const BA_RULE_VRAGEN = {
  nl: ["Welke wetten, regelingen of beleidsregels gelden voor dit onderwerp?", "Wat mag nooit gebeuren, of moet altijd?", "Welke gebeurtenis moet automatisch een actie of melding opleveren?", "Welke waarden worden berekend, en hoe?", "Wanneer geldt iets als een bepaalde toestand (bv. 'verstoord', 'te laat')?"],
  en: ["Which laws, regulations or policies apply?", "What must never happen, or always?", "Which event must trigger an action or notification?", "Which values are computed, and how?", "When does something count as a certain state?"],
};
const BA_RULE_SCHEMA = `{"rules": [{"naam": "korte naam", "regel": "Als ... dan ... (of: X mag niet / moet altijd; of: waarde = formule)", "type": "beperking|actievoorwaarde|berekening|afleiding", "bron": "wet, beleid of stakeholder uit de tekst", "voorbeeld": "concreet voorbeeld", "requirements": ["REQ-001"]}]}`;

function baVolgendeRuleCode(lijst) {
  const max = lijst.reduce((m, r) => Math.max(m, Number((r.code || "").slice(3)) || 0), 0);
  return "BR-" + String(max + 1).padStart(3, "0");
}
function baNieuweRule(lijst, v = {}) {
  return { id: crypto.randomUUID(), code: baVolgendeRuleCode(lijst), naam: "", regel: "", type: "beperking", bron: "", eigenaarId: "", voorbeeld: "",
    requirementIds: [], status: "concept", versie: 1, bevestiging: null, taalGeaccepteerd: [], aangemaakt: new Date().toISOString(), ...v };
}
const baRuleTekst = r => [r.naam, r.regel, r.voorbeeld].filter(Boolean).join("\n");
function baRuleMarkeringen(r, data, lang) {
  return baReqMarkeringen({ titel: r.naam, beschrijving: r.regel, acceptatiecriteria: r.voorbeeld, taalGeaccepteerd: r.taalGeaccepteerd }, data, lang);
}
// Past de regel bij zijn type? Een actievoorwaarde en afleiding hebben 'als … dan', een berekening een '='.
function baRuleVormOk(r) {
  const tekst = (r.regel || "").toLowerCase();
  if (!tekst.trim()) return false;
  if (r.type === "actievoorwaarde" || r.type === "afleiding") return /\bals\b[\s\S]*\bdan\b/.test(tekst) || /\bif\b[\s\S]*\bthen\b/.test(tekst);
  if (r.type === "berekening") return tekst.includes("=");
  return true;
}

function baRuleControles(data, lang) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const uit = [];
  const rules = (data.rules || []).filter(r => r.status !== "vervallen");
  const namen = {};
  rules.forEach(r => {
    const naam = `${r.code} ${r.naam || t("(zonder naam)", "(unnamed)")}`;
    if (!baRuleVormOk(r)) uit.push({ soort: "fout", tekst: `${naam}: ${r.type === "berekening" ? t("een berekening heeft de vorm 'waarde = formule'", "a computation needs 'value = formula'") : (r.type === "beperking" ? t("de regel is nog leeg", "the rule is empty") : t("schrijf de regel als 'Als … dan …'", "write the rule as 'If … then …'"))}` });
    if (!r.eigenaarId) uit.push({ soort: "open", tekst: `${naam}: ${t("nog geen eigenaar", "no owner yet")}` });
    if (r.requirementIds.length === 0) uit.push({ soort: "open", tekst: `${naam}: ${t("niet gekoppeld aan een requirement", "not linked to a requirement")}` });
    if (!r.bron) uit.push({ soort: "open", tekst: `${naam}: ${t("bron ontbreekt (wet, beleid of stakeholder)", "source missing")}` });
    const open = baRuleMarkeringen(r, data, lang).filter(m => !m.kandidaat);
    if (open.length) uit.push({ soort: "open", tekst: `${naam}: ${t(`${open.length} open taalmarkering(en)`, `${open.length} open language marking(s)`)}` });
    if (r.status === "concept") uit.push({ soort: "open", tekst: `${naam}: ${t("nog niet bevestigd door de eigenaar", "not yet confirmed by the owner")}` });
    const k = (r.naam || "").trim().toLowerCase();
    if (k) { if (namen[k]) uit.push({ soort: "open", tekst: `${naam}: ${t(`zelfde naam als ${namen[k]}`, `same name as ${namen[k]}`)}` }); else namen[k] = r.code; }
  });
  return uit;
}

// Een regel kan pas bevestigd worden als de vorm klopt, er een eigenaar is en er geen open taalmarkeringen zijn.
function baRuleKanBevestigen(r, data, lang) {
  return baRuleVormOk(r) && !!r.eigenaarId && baRuleMarkeringen(r, data, lang).filter(m => !m.kandidaat).length === 0;
}

function baRulesMarkdown(data, lang) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const sh = id => { const s = (data.stakeholders || []).find(x => x.id === id); return s ? baShNaam(s) : "–"; };
  const req = id => (data.requirements || []).find(x => x.id === id);
  const c = v => String(v ?? "").replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");
  const regels = (data.rules || []).map(r => [
    `## ${r.code} ${r.naam}`, "",
    `**${t("Regel", "Rule")}:** ${c(r.regel)}`, "",
    `| ${t("Veld", "Field")} | ${t("Waarde", "Value")} |`, "| --- | --- |",
    `| ${t("Type", "Type")} | ${BA_RULE_TYPES.find(x => x.id === r.type)[lang]} |`,
    `| ${t("Bron", "Source")} | ${c(r.bron) || "–"} |`,
    `| ${t("Eigenaar", "Owner")} | ${sh(r.eigenaarId)} |`,
    `| ${t("Status", "Status")} | ${BA_RULE_STATUSSEN.find(x => x.id === r.status)[lang]}${r.bevestiging ? ` (${r.bevestiging.doorNaam}, ${r.bevestiging.datum}, v${r.bevestiging.versie})` : ""} |`,
    `| ${t("Versie", "Version")} | v${r.versie} |`,
    `| Requirements | ${c(r.requirementIds.map(id => req(id)).filter(Boolean).map(x => `${x.code} ${x.titel}`).join("; ")) || "–"} |`,
    ...(r.voorbeeld ? ["", `**${t("Voorbeeld", "Example")}:** ${c(r.voorbeeld)}`] : []), "",
  ].join("\n"));
  return `# Business rules — ${data.__projectNaam || ""}\n\n${regels.join("\n")}`;
}

function BaRuleKaart({ r, data, lang, open, onToggle, onWijzig, onVerwijder, acties }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const w = (veld, waarde) => onWijzig({ ...r, [veld]: waarde }, ["naam", "regel", "voorbeeld", "type"].includes(veld));
  const type = BA_RULE_TYPES.find(x => x.id === r.type);
  const markeringen = baRuleMarkeringen(r, data, lang);
  const vormOk = baRuleVormOk(r);
  const kan = baRuleKanBevestigen(r, data, lang);
  const [datum, setDatum] = useState(new Date().toISOString().slice(0, 10));
  const eigenaar = (data.stakeholders || []).find(s => s.id === r.eigenaarId);
  return (
    <div className={`ba-kaart ${r.status === "vervallen" ? "ba-vervallen" : ""}`}>
      <div className="ba-kaart-kop" style={{ cursor: "pointer" }} onClick={onToggle}>
        <span>{open ? "▾" : "▸"}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong><span className="ba-req-code">{r.code}</span> {r.naam || r.regel || t("(nieuwe regel)", "(new rule)")}</strong>
          <div className="session-meta">{type[lang]} · {BA_RULE_STATUSSEN.find(x => x.id === r.status)[lang]}{r.versie > 1 ? ` · v${r.versie}` : ""} · {r.requirementIds.length} req.{!vormOk ? " · ⚠️" : ""}</div>
        </div>
      </div>
      {open && (
        <div className="ba-kaart-body">
          <label className="ba-label">{t("Naam", "Name")}</label>
          <input className="input" value={r.naam} onChange={e => w("naam", e.target.value.slice(0, 200))} />
          <div className="ba-drie">
            <div><label className="ba-label">{t("Type", "Type")}</label><BaKeuze waarde={r.type} opties={BA_RULE_TYPES} lang={lang} onChange={v => w("type", v)} /></div>
            <div><label className="ba-label">{t("Eigenaar", "Owner")}</label>
              <BaKeuze waarde={r.eigenaarId} opties={(data.stakeholders || []).map(s => ({ id: s.id, nl: baShNaam(s), en: baShNaam(s) }))} lang={lang} leeg="–" onChange={v => w("eigenaarId", v)} /></div>
          </div>
          <label className="ba-label">{t("Regel", "Rule")} — {type.uitleg[lang]}</label>
          <AutoGrow className="input-edit ba-regel" value={r.regel} placeholder={type.vb[lang]} onChange={e => w("regel", e.target.value.slice(0, 3000))} />
          {!vormOk && r.regel && <div className="ba-hint" style={{ color: "#ffcf70" }}>{r.type === "berekening" ? t("Schrijf een berekening als 'waarde = formule'.", "Write as 'value = formula'.") : t("Schrijf de regel als 'Als … dan …'.", "Write the rule as 'If … then …'.")}</div>}
          <label className="ba-label">{t("Bron (wet, beleid of stakeholder)", "Source (law, policy or stakeholder)")}</label>
          <input className="input" value={r.bron} onChange={e => w("bron", e.target.value.slice(0, 300))} />
          <label className="ba-label">{t("Voorbeeld", "Example")}</label>
          <AutoGrow className="input-edit" value={r.voorbeeld} onChange={e => w("voorbeeld", e.target.value.slice(0, 2000))} />
          <label className="ba-label">{t("Geldt voor requirements", "Applies to requirements")}</label>
          <div className="ba-bronnen">
            {(data.requirements || []).length === 0 && <span className="ba-hint" style={{ marginTop: 0 }}>{t("Nog geen requirements.", "No requirements yet.")}</span>}
            {(data.requirements || []).map(q => (
              <label key={q.id} className="ba-check" style={{ marginTop: 0 }}>
                <input type="checkbox" checked={r.requirementIds.includes(q.id)} onChange={e => w("requirementIds", e.target.checked ? [...r.requirementIds, q.id] : r.requirementIds.filter(x => x !== q.id))} />
                <span className="ba-req-code">{q.code}</span> {q.titel}
              </label>
            ))}
          </div>

          {markeringen.length > 0 && (
            <div className="ba-taal">
              <div className="ba-label">{t("Taal- en begrippencheck", "Language and term check")} ({markeringen.length})</div>
              {markeringen.map((m, i) => (
                <div key={i} className={`ba-markering ${m.kandidaat ? "kandidaat" : ""}`}>
                  <div><span className="ba-bevinding-soort">{m.soort}</span> <mark>{m.tekst}</mark> — {m.advies}</div>
                  <div className="comment-actions">
                    {m.vervang && <button className="btn btn-ghost btn-sm" onClick={() => acties.vervang(r, m.tekst, m.vervang)}>{t("Vervang door", "Replace with")} '{m.vervang}'</button>}
                    {m.kandidaat && <button className="btn btn-ghost btn-sm" onClick={() => acties.begrip(m.tekst)}>+ {t("Aan begrippenlijst", "Add to glossary")}</button>}
                    <button className="btn btn-ghost btn-sm" onClick={() => acties.accepteer(r, m)}>{m.kandidaat ? t("Negeren", "Ignore") : t("Accepteren met reden", "Accept with reason")}</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="ba-goedkeuring">
            {r.status === "concept" && <>
              <div className="ba-label">{t("Bevestigen namens de eigenaar", "Confirm on behalf of the owner")}</div>
              <div className="ba-drie"><div><label className="ba-label">{t("Datum", "Date")}</label><input className="input" type="date" value={datum} onChange={e => setDatum(e.target.value)} /></div></div>
              {!kan && <p className="ba-hint" style={{ marginTop: ".2rem" }}>{t("Bevestigen kan als de regel de juiste vorm heeft, er een eigenaar is en er geen open taalmarkeringen zijn.", "Confirm needs the right form, an owner and no open language markings.")}</p>}
              <div className="comment-actions">
                <button className="btn btn-primary btn-sm" disabled={!kan || !datum} onClick={() => acties.bevestig(r, datum)}>✓ {t("Bevestigd door", "Confirmed by")} {eigenaar ? baShNaam(eigenaar) : t("eigenaar", "owner")}</button>
                <button className="btn btn-ghost btn-sm" onClick={() => acties.status(r, "vervallen")}>{t("Laten vervallen", "Withdraw")}</button>
              </div>
            </>}
            {r.status === "bevestigd" && <>
              <div className="ba-goedkeuring-uitkomst">✓ {t("Bevestigd door", "Confirmed by")} {r.bevestiging?.doorNaam} {t("op", "on")} {r.bevestiging?.datum} (v{r.bevestiging?.versie})</div>
              <div className="comment-actions"><button className="btn btn-ghost btn-sm" onClick={() => acties.status(r, "vervallen")}>{t("Laten vervallen", "Withdraw")}</button></div>
            </>}
            {r.status === "vervallen" && <div className="comment-actions"><span className="ba-hint" style={{ marginTop: 0 }}>{t("Vervallen.", "Withdrawn.")}</span><button className="btn btn-ghost btn-sm" onClick={() => acties.status(r, "concept")}>{t("Terug naar Concept", "Back to Draft")}</button></div>}
          </div>

          <details className="ba-historie">
            <summary>{t("Historie", "History")}</summary>
            {(data.activiteit || []).filter(a => a.object === r.code).slice().reverse().map(a => (
              <div key={a.id} className="ba-historie-regel">{new Date(a.datum).toLocaleString(lang === "nl" ? "nl-NL" : "en-GB")} · {a.wie} · {a.wat}</div>
            ))}
            {!(data.activiteit || []).some(a => a.object === r.code) && <div className="ba-hint">{t("Nog geen activiteit.", "No activity yet.")}</div>}
          </details>
          <div className="input-row"><button className="btn btn-ghost btn-sm" onClick={onVerwijder}>🗑️ {t("Regel verwijderen", "Delete rule")}</button></div>
        </div>
      )}
    </div>
  );
}

function BaRulesStap({ project, lang, model, wijzigData, onGebruik, user }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const data = project.data;
  const rules = data.rules || [];
  const [openId, setOpenId] = useState(null);
  const [snel, setSnel] = useState("");
  const [plaktekst, setPlaktekst] = useState("");
  const [voorstellen, setVoorstellen] = useState([]);
  const [bezig, setBezig] = useState(null);
  const [fout, setFout] = useState(null);
  const [ai, setAi] = useState({ open: false, focus: null });
  const vraagAi = tekst => setAi(a => ({ open: true, focus: tekst ? { tekst, n: Date.now() } : a.focus }));
  const naamStatus = id => BA_RULE_STATUSSEN.find(x => x.id === id)?.[lang] || id;

  const voegToe = v => wijzigData(d => ({ ...d, rules: [...(d.rules || []), baNieuweRule(d.rules || [], v)].slice(0, 500) }));
  // Inhoudelijke wijziging van een bevestigde regel: terug naar Concept, nieuwe versie.
  const zet = (nieuw, inhoudelijk = false) => wijzigData(d => {
    const oud = (d.rules || []).find(x => x.id === nieuw.id);
    let r = nieuw, d2 = d;
    if (inhoudelijk && oud?.status === "bevestigd") {
      r = { ...nieuw, status: "concept", versie: (oud.versie || 1) + 1, bevestiging: null };
      d2 = baAudit(d, user, r.code, t(`Inhoud gewijzigd na bevestiging: terug naar Concept, nieuwe versie v${r.versie}`, `Content changed after confirmation: back to Draft, new version v${r.versie}`));
    }
    return { ...d2, rules: d2.rules.map(x => x.id === r.id ? r : x) };
  });
  const wijzigRule = (id, fn, audit) => wijzigData(d => {
    const r = (d.rules || []).find(x => x.id === id);
    if (!r) return d;
    const nieuw = fn(r);
    const d2 = { ...d, rules: d.rules.map(x => x.id === id ? nieuw : x) };
    return audit ? baAudit(d2, user, r.code, audit(r, nieuw)) : d2;
  });
  const verwijder = id => {
    if (!confirm(t("Deze regel verwijderen? Laten vervallen bewaart hem wel.", "Delete this rule? Withdrawing keeps it."))) return;
    wijzigData(d => { const r = d.rules.find(x => x.id === id); return baAudit({ ...d, rules: d.rules.filter(x => x.id !== id) }, user, r?.code || "?", t(`Verwijderd: ${r?.naam || ""}`, `Deleted: ${r?.naam || ""}`)); });
  };
  const acties = {
    status: (r, status) => wijzigRule(r.id, x => ({ ...x, status, bevestiging: status === "bevestigd" ? x.bevestiging : null }), x => t(`Status: ${naamStatus(x.status)} → ${naamStatus(status)}`, `Status: ${x.status} → ${status}`)),
    bevestig: (r, datum) => {
      const s = (data.stakeholders || []).find(x => x.id === r.eigenaarId);
      const b = { door: r.eigenaarId, doorNaam: s ? baShNaam(s) : "", datum, versie: r.versie || 1, vastgelegdDoor: user?.email || "lokaal" };
      wijzigRule(r.id, x => ({ ...x, status: "bevestigd", bevestiging: b }), () => t(`Bevestigd door ${b.doorNaam} op ${datum} (v${b.versie})`, `Confirmed by ${b.doorNaam} on ${datum} (v${b.versie})`));
    },
    accepteer: (r, m) => {
      let reden = "";
      if (!m.kandidaat) { reden = prompt(t(`Waarom accepteer je '${m.tekst}'? (bv. letterlijk uit de wet)`, `Why do you accept '${m.tekst}'?`), "") || ""; if (!reden.trim()) return; }
      wijzigRule(r.id, x => ({ ...x, taalGeaccepteerd: [...(x.taalGeaccepteerd || []), { sleutel: m.sleutel, reden: reden.trim().slice(0, 500) }].slice(0, 100) }),
        () => m.kandidaat ? t(`Kandidaat-begrip '${m.tekst}' genegeerd`, `Candidate term '${m.tekst}' ignored`) : t(`'${m.tekst}' geaccepteerd: ${reden.trim()}`, `'${m.tekst}' accepted: ${reden.trim()}`));
    },
    vervang: (r, van, naar) => {
      const re = new RegExp(`(?<![${BA_LETTER}])${baEscape(van)}(?![${BA_LETTER}])`, "giu");
      const pas = v => (v || "").replace(re, naar);
      zet({ ...r, naam: pas(r.naam).slice(0, 200), regel: pas(r.regel).slice(0, 3000), voorbeeld: pas(r.voorbeeld).slice(0, 2000) }, true);
    },
    begrip: term => wijzigData(d => (d.begrippen || []).some(b => b.term.toLowerCase() === term.toLowerCase()) ? d
      : baAudit({ ...d, begrippen: [...(d.begrippen || []), baNieuwBegrip({ term })] }, user, t("Begrippenlijst", "Glossary"), t(`Begrip '${term}' toegevoegd`, `Term '${term}' added`))),
  };

  const snelToevoegen = () => { if (!snel.trim()) return; voegToe({ naam: snel.trim().slice(0, 200) }); setSnel(""); };

  // AI-voorstellen: requirements worden gekoppeld via hun code, de bron via een stakeholder als die genoemd wordt.
  const ontvangVoorstellen = json => {
    const s = v => (typeof v === "string" ? v.trim() : "");
    const codes = new Map((data.requirements || []).map(q => [q.code, q.id]));
    const bestaand = new Set(rules.map(r => (r.regel || "").trim().toLowerCase()).filter(Boolean));
    const lijst = (Array.isArray(json.rules) ? json.rules : []).slice(0, 40).map(v => ({
      id: crypto.randomUUID(),
      waarde: {
        naam: s(v?.naam).slice(0, 200), regel: s(v?.regel).slice(0, 3000),
        type: BA_RULE_TYPES.some(x => x.id === v?.type) ? v.type : "beperking",
        bron: s(v?.bron).slice(0, 300), voorbeeld: s(v?.voorbeeld).slice(0, 2000),
        requirementIds: (Array.isArray(v?.requirements) ? v.requirements : []).map(c => codes.get(c)).filter(Boolean).slice(0, 50),
      },
    })).filter(v => v.waarde.regel && !bestaand.has(v.waarde.regel.toLowerCase()));
    setVoorstellen(lijst);
    if (lijst.length === 0) setFout(t("AI vond geen nieuwe business rules.", "AI found no new business rules."));
  };
  const reqLijst = () => (data.requirements || []).map(q => `${q.code} ${q.titel}${q.beschrijving ? " — " + q.beschrijving : ""}`).join("\n");
  const haalRegels = async bron => {
    setBezig(bron); setFout(null);
    try {
      const uitleg = BA_RULE_TYPES.map(x => `${x.id}: ${x.uitleg.nl} Bv. ${x.vb.nl}`).join("\n");
      const sys = lang === "nl"
        ? `Je bent een ervaren business analist. Haal business rules uit ${bron === "tekst" ? "de tekst van de gebruiker (beleid, werkinstructies, notities)" : "de requirements van dit project"}. Een business rule is een regel die geldt ongeacht de oplossing. Types:\n${uitleg}\nSchrijf actievoorwaarden en afleidingen als 'Als … dan …' en berekeningen als 'waarde = formule'. Gebruik geen vage woorden. Neem alleen op wat in de bron staat; verzin niets. Koppel requirements via hun code. Antwoord uitsluitend met geldige JSON volgens dit schema:\n${BA_RULE_SCHEMA}\n\nProjectcontext:\n${baContext(project)}\n\nRequirements:\n${reqLijst() || "-"}`
        : `You are an experienced business analyst. Extract business rules from ${bron === "tekst" ? "the user's text" : "this project's requirements"}. Types:\n${uitleg}\nWrite triggers and inferences as 'If … then …' and computations as 'value = formula'. Invent nothing. Link requirements by code. Reply only with valid JSON:\n${BA_RULE_SCHEMA}\n\nProject context:\n${baContext(project)}\n\nRequirements:\n${reqLijst() || "-"}`;
      const inhoud = bron === "tekst" ? plaktekst.slice(0, 30000) : t("Haal de business rules uit de requirements hierboven.", "Extract the business rules from the requirements above.");
      const { text, gebruik } = await callClaude({ model, system: sys, messages: [{ role: "user", content: inhoud }], max_tokens: 8000 });
      onGebruik(gebruik, "rules");
      ontvangVoorstellen(baParseJson(text));
    } catch (e) { setFout(e.message); }
    setBezig(null);
  };
  const conflictCheck = async () => {
    setBezig("conflict"); setFout(null);
    try {
      const lijst = rules.filter(r => r.status !== "vervallen").map(r => `${r.code} [${r.type}] ${r.naam}: ${r.regel}`).join("\n");
      const sys = lang === "nl"
        ? `Je bent een ervaren business analist. Controleer deze business rules van dit project op tegenstrijdigheden (twee regels die niet tegelijk kunnen gelden), overlap (twee regels die hetzelfde zeggen) en gaten (een situatie waarvoor geen regel is terwijl de andere regels die doen verwachten). Noem alleen echte bevindingen, maximaal 15, elk in één zin. Antwoord uitsluitend met geldige JSON: {"bevindingen": [{"soort": "tegenstrijdigheid|overlap|gat|overig", "tekst": "één zin", "rules": ["BR-001"]}]}\n\nProjectcontext:\n${baContext(project)}`
        : `You are an experienced business analyst. Check these business rules for contradictions, overlap and gaps. Only real findings, max 15, one sentence each. Reply only with valid JSON: {"bevindingen": [{"soort": "tegenstrijdigheid|overlap|gat|overig", "tekst": "one sentence", "rules": ["BR-001"]}]}\n\nProject context:\n${baContext(project)}`;
      const { text, gebruik } = await callClaude({ model, system: sys, messages: [{ role: "user", content: lijst.slice(0, 30000) }], max_tokens: 8000 });
      onGebruik(gebruik, "rules");
      const json = baParseJson(text);
      wijzigData(d => ({ ...d, rulesAnalyse: baNormaliseerData({ ...d, rulesAnalyse: { datum: new Date().toISOString(), bevindingen: Array.isArray(json.bevindingen) ? json.bevindingen : [] } }).rulesAnalyse }));
    } catch (e) { setFout(e.message); }
    setBezig(null);
  };
  const exporteer = () => baDownloadTekst(baRulesMarkdown({ ...data, __projectNaam: project.naam }, lang), `business-rules-${slugifyName(project.naam) || "project"}.md`, "text/markdown;charset=utf-8");

  const voorstellenKaarten = voorstellen.length > 0 && (
    <div className="ba-ai-voorstellen">
      <div className="doc-section-title">✨ {t("Voorgestelde business rules", "Proposed business rules")} ({voorstellen.length})</div>
      {voorstellen.length > 1 && <button className="btn btn-ghost btn-sm" style={{ marginBottom: ".6rem" }} onClick={() => { voorstellen.forEach(v => voegToe(v.waarde)); setVoorstellen([]); }}>{t("Alles overnemen", "Accept all")}</button>}
      {voorstellen.map(v => (
        <BaVoorstelKaart key={v.id} lang={lang} titel={v.waarde.naam || v.waarde.regel}
          inhoud={`${BA_RULE_TYPES.find(x => x.id === v.waarde.type)[lang]}: ${v.waarde.regel}${v.waarde.bron ? "\n" + t("Bron", "Source") + ": " + v.waarde.bron : ""}${v.waarde.requirementIds.length ? "\nRequirements: " + v.waarde.requirementIds.map(id => data.requirements.find(q => q.id === id)?.code).join(", ") : ""}`}
          onOvernemen={() => { voegToe(v.waarde); setVoorstellen(l => l.filter(x => x.id !== v.id)); }}
          onNegeren={() => setVoorstellen(l => l.filter(x => x.id !== v.id))} />
      ))}
    </div>
  );
  const controles = baRuleControles(data, lang);

  return (
    <div>
      <BaAiBalk lang={lang} project={project} onOpen={() => setAi(a => ({ ...a, open: true }))} />

      <div className="doc-section">
        <div className="doc-section-title">📐 {t("Vastleggen", "Record")}</div>
        <p className="ba-hint" style={{ marginTop: 0 }}>{t("Een business rule geldt los van de oplossing en vaak voor meerdere requirements: wat mag niet, wat moet altijd, wat volgt op een gebeurtenis, en hoe wordt iets berekend of afgeleid.", "A business rule applies regardless of the solution and often to several requirements.")}</p>
        <div className="ba-rule-types">
          {BA_RULE_TYPES.map(x => <div key={x.id}><strong>{x[lang]}</strong> — {x.uitleg[lang]} <span className="ba-hint">{x.vb[lang]}</span></div>)}
        </div>
        <label className="ba-label">{t("Snel invoeren: typ de naam van een regel.", "Quick entry: type a rule name.")}</label>
        <div className="ba-ai-invoer">
          <input className="input" value={snel} placeholder={t("bv. Melding afsluiten vraagt een oorzaak", "e.g. Closing a report requires a cause")} onChange={e => setSnel(e.target.value)} onKeyDown={e => e.key === "Enter" && snelToevoegen()} />
          <button className="btn btn-primary btn-sm" onClick={snelToevoegen} disabled={!snel.trim()}>+ {t("Toevoegen", "Add")}</button>
        </div>
        {!project.vertrouwelijk && (
          <>
            <label className="ba-label ba-label-ai"><span>{t("Uit tekst halen: plak beleid, een werkinstructie of notities.", "From text: paste a policy, work instruction or notes.")}</span><BaVraagAi lang={lang} project={project} onClick={() => vraagAi(BA_RULE_VRAGEN[lang][0])} /></label>
            <AutoGrow className="input-edit" value={plaktekst} onChange={e => setPlaktekst(e.target.value.slice(0, 30000))} placeholder={t("Plak hier de tekst...", "Paste the text here...")} />
            <div className="input-row">
              <button className="btn btn-ghost btn-sm" disabled={!!bezig || !plaktekst.trim()} onClick={() => haalRegels("tekst")}>{bezig === "tekst" ? "⏳" : "✨"} {t("Haal regels uit de tekst", "Extract rules from the text")}</button>
              <button className="btn btn-ghost btn-sm" disabled={!!bezig || (data.requirements || []).length === 0} onClick={() => haalRegels("requirements")}>{bezig === "requirements" ? "⏳" : "✨"} {t("Haal regels uit de requirements", "Extract rules from requirements")}</button>
            </div>
          </>
        )}
        {fout && <div className="ba-fout">{fout}</div>}
      </div>

      {!ai.open && voorstellenKaarten && <div className="doc-section">{voorstellenKaarten}</div>}

      <div className="doc-section">
        <div className="doc-section-title ba-label-ai">
          <span>📏 {t("Business rules", "Business rules")} ({rules.length})</span>
          <button className="btn btn-ghost btn-sm" disabled={rules.length === 0} onClick={exporteer}>⬇️ Markdown</button>
        </div>
        {rules.length === 0 && <p className="ba-hint" style={{ marginTop: 0 }}>{t("Nog geen business rules.", "No business rules yet.")}</p>}
        {rules.map(r => <BaRuleKaart key={r.id} r={r} data={data} lang={lang} open={openId === r.id} onToggle={() => setOpenId(openId === r.id ? null : r.id)} onWijzig={zet} onVerwijder={() => verwijder(r.id)} acties={acties} />)}
      </div>

      <div className="doc-section">
        <div className="doc-section-title ba-label-ai">
          <span>🔍 {t("Controle", "Check")}</span>
          {!project.vertrouwelijk && <button className="btn btn-ghost btn-sm" disabled={!!bezig || rules.filter(r => r.status !== "vervallen").length < 2} onClick={conflictCheck}>{bezig === "conflict" ? "⏳" : "✨"} {t("Conflicten zoeken", "Find conflicts")}</button>}
        </div>
        {controles.length === 0
          ? <p className="ba-ok">✓ {t("Geen open punten: elke regel heeft de juiste vorm, een eigenaar, een bron en een requirement, en is bevestigd.", "No open items.")}</p>
          : controles.map((c, i) => <div key={i} className={`ba-controle ${c.soort}`}>{c.soort === "fout" ? "⚠️" : "○"} {c.tekst}</div>)}
        {data.rulesAnalyse && (
          <div className="ba-analyse">
            <div className="ba-label">{t("Conflictcheck van", "Conflict check of")} {new Date(data.rulesAnalyse.datum).toLocaleString(lang === "nl" ? "nl-NL" : "en-GB")}</div>
            {data.rulesAnalyse.bevindingen.length === 0
              ? <p className="ba-ok">✓ {t("Geen tegenstrijdige of overlappende regels gevonden.", "No contradicting or overlapping rules found.")}</p>
              : data.rulesAnalyse.bevindingen.map((b, i) => <div key={i} className="ba-controle open"><span className="ba-bevinding-soort">{b.soort}</span> {b.tekst}{b.rules.length ? ` (${b.rules.join(", ")})` : ""}</div>)}
          </div>
        )}
      </div>

      <BaAiGesprek
        stap={{ id: "rules", naam: { nl: "Business rules", en: "Business rules" } }}
        vragen={BA_RULE_VRAGEN[lang]}
        schema={BA_RULE_SCHEMA}
        project={project} model={model} lang={lang}
        berichten={data.gesprekken.rules || []}
        setBerichten={fn => wijzigData(d => ({ ...d, gesprekken: { ...d.gesprekken, rules: fn(d.gesprekken.rules || []) } }))}
        onGebruik={g => onGebruik(g, "rules")}
        onVoorstellen={ontvangVoorstellen}
        open={ai.open} focus={ai.focus} onSluit={() => setAi({ open: false, focus: null })}
      >
        {voorstellenKaarten}
      </BaAiGesprek>
    </div>
  );
}
