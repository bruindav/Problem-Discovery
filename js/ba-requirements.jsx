// fix-36: stap Requirements — verzamelen en analyseren (B5 stap 1 en 2).
// Snel invoeren, requirements uit geplakte tekst halen (AI), indelen (functioneel/niet-functioneel),
// MoSCoW-prioriteit, koppelen aan bron-stakeholders en een kerndoel, controles op de set
// en een AI-analyse op dubbelingen, tegenstrijdigheden en gaten.
// fix-44: de kaart toont welke business rules voor de requirement gelden.
// fix-43: requirements importeren uit een CSV-bestand, met voorbeeld en keuze per rij.
// fix-41: SMART-check per requirement (regels + AI), taalcheck en begrippencheck met accepteren of vervangen,
//         acceptatiecriteria, statussen tot en met goedkeuring, auditspoor, versie na wijziging,
//         begrippenlijst en CSV-export voor Jira. Hulpfuncties staan in ba-smart.jsx.

const BA_MOSCOW = ["Must", "Should", "Could", "Won't"];
const BA_REQ_SOORTEN = [{ id: "functioneel", nl: "Functioneel", en: "Functional" }, { id: "niet-functioneel", nl: "Niet-functioneel", en: "Non-functional" }];
const BA_REQ_STATUSSEN = [
  { id: "verzameld", nl: "Verzameld", en: "Gathered" }, { id: "in analyse", nl: "In analyse", en: "In analysis" },
  { id: "gespecificeerd", nl: "Gespecificeerd", en: "Specified", smart: true }, { id: "ter goedkeuring", nl: "Ter goedkeuring", en: "Awaiting approval", smart: true },
  { id: "goedgekeurd", nl: "Goedgekeurd", en: "Approved", formulier: true }, { id: "afgewezen", nl: "Afgewezen", en: "Rejected", formulier: true },
]; // fix-41
const BA_REQ_VRAGEN = {
  nl: [
    "Wat moet de oplossing doen, en voor wie?",
    "Wanneer is het goed genoeg? Waaraan zie je dat?",
    "Welke eisen gelden er voor snelheid, beschikbaarheid, beveiliging of privacy?",
    "Welke stakeholder heeft deze wens, en bij welk kerndoel hoort hij?",
    "Hoe belangrijk is het: moet het (Must), zou het moeten (Should), kan het (Could), of nu niet (Won't)?",
  ],
  en: [
    "What must the solution do, and for whom?",
    "When is it good enough? How can you tell?",
    "Which requirements apply to speed, availability, security or privacy?",
    "Which stakeholder has this wish, and which key goal does it belong to?",
    "How important is it: Must, Should, Could or Won't?",
  ],
};
const BA_REQ_SCHEMA = `{"requirements": [{"titel": "korte titel", "beschrijving": "tekst", "soort": "functioneel|niet-functioneel", "prioriteit": "Must|Should|Could|Won't|", "bron": "naam of rol van de stakeholder van wie de wens komt, of leeg"}]}`;

function baVolgendeReqCode(lijst) {
  const max = lijst.reduce((m, r) => Math.max(m, Number((r.code || "").slice(4)) || 0), 0);
  return "REQ-" + String(max + 1).padStart(3, "0");
}
function baNieuweRequirement(lijst, v = {}) {
  return { id: crypto.randomUUID(), code: baVolgendeReqCode(lijst), titel: "", beschrijving: "", soort: "functioneel", prioriteit: "", status: "verzameld", bronStakeholders: [], kerndoelId: "", bron: "", aangemaakt: new Date().toISOString(),
    acceptatiecriteria: "", smart: {}, taalGeaccepteerd: [], versie: 1, goedkeuring: null, ...v }; // fix-41
}

// Controles op de set zonder AI (werken ook bij vertrouwelijke projecten).
function baRequirementControles(data, lang) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const reqs = data.requirements || [];
  const uit = [];
  if (reqs.length === 0) return [{ soort: "open", tekst: t("Er zijn nog geen requirements vastgelegd.", "No requirements recorded yet.") }];
  reqs.forEach(r => {
    const naam = `${r.code} ${r.titel || t("(zonder titel)", "(untitled)")}`;
    if (!r.prioriteit) uit.push({ soort: "open", tekst: `${naam}: ${t("nog geen prioriteit (MoSCoW)", "no priority yet (MoSCoW)")}` });
    if (r.bronStakeholders.length === 0) uit.push({ soort: "open", tekst: `${naam}: ${t("geen bron-stakeholder", "no source stakeholder")}` });
    if (!r.kerndoelId && r.prioriteit !== "Won't") uit.push({ soort: "open", tekst: `${naam}: ${t("niet gekoppeld aan een kerndoel", "not linked to a key goal")}` });
  });
  (data.doel?.kerndoelen || []).forEach((k, i) => {
    if (!reqs.some(r => r.kerndoelId === k.id && r.prioriteit === "Must")) uit.push({ soort: "fout", tekst: `${t("Kerndoel", "Key goal")} ${i + 1} (${k.omschrijving || "–"}): ${t("heeft nog geen Must-requirement", "has no Must requirement yet")}` });
  });
  (data.stakeholders || []).filter(s => s.soort !== "stakeholder").forEach(s => {
    if (!reqs.some(r => r.bronStakeholders.includes(s.id))) uit.push({ soort: "open", tekst: `${baShNaam(s)}: ${t("nog geen requirement van deze klant of gebruiker", "no requirement from this customer or user yet")}` });
  });
  // fix-41: SMART, status en goedkeuring
  reqs.forEach(r => {
    if (r.prioriteit === "Won't" || r.status === "afgewezen") return;
    const naam = `${r.code} ${r.titel || t("(zonder titel)", "(untitled)")}`;
    const smart = baSmart(r, data, lang);
    const nietGroen = BA_SMART_LETTERS.filter(l => smart[l.id].kleur !== "groen").map(l => l.id);
    if (nietGroen.length && ["gespecificeerd", "ter goedkeuring", "goedgekeurd"].includes(r.status)) uit.push({ soort: "fout", tekst: `${naam}: ${t(`staat op '${BA_REQ_STATUSSEN.find(x => x.id === r.status).nl}', maar is niet SMART-groen`, `is '${r.status}' but not SMART-green`)} (${nietGroen.join(", ")})` });
    else if (nietGroen.length) uit.push({ soort: "open", tekst: `${naam}: ${t("nog niet SMART-groen", "not SMART-green yet")} (${nietGroen.join(", ")})` });
    if (r.status === "ter goedkeuring") uit.push({ soort: "open", tekst: `${naam}: ${t("wacht op goedkeuring", "awaiting approval")}` });
  });
  const titels = {};
  reqs.forEach(r => { const k = r.titel.trim().toLowerCase(); if (k) (titels[k] = titels[k] || []).push(r.code); });
  Object.values(titels).filter(c => c.length > 1).forEach(c => uit.push({ soort: "fout", tekst: `${t("Zelfde titel", "Same title")}: ${c.join(", ")}` }));
  return uit;
}

// fix-41: kaart met acceptatiecriteria, SMART-meter, taalmarkeringen, status en goedkeuring.
function BaRequirementKaart({ r, data, lang, open, onToggle, onWijzig, onVerwijder, acties, aiAan, aiBezig, aiResultaat }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const w = (veld, waarde) => onWijzig({ ...r, [veld]: waarde }, ["titel", "beschrijving", "acceptatiecriteria"].includes(veld));
  const kerndoel = (data.doel.kerndoelen || []).find(k => k.id === r.kerndoelId);
  const smart = baSmart(r, data, lang);
  const groen = Object.values(smart).every(x => x.kleur === "groen");
  const markeringen = baReqMarkeringen(r, data, lang);
  const [letter, setLetter] = useState(null);
  const raciA = (data.stakeholders || []).find(x => ["A", "RA"].includes(x.raci?.reqGoedkeuren));
  const [gk, setGk] = useState({ door: raciA?.id || "", datum: new Date().toISOString().slice(0, 10), opmerking: "" });
  const status = BA_REQ_STATUSSEN.find(x => x.id === r.status);
  return (
    <div className="ba-kaart">
      <div className="ba-kaart-kop" style={{ cursor: "pointer" }} onClick={onToggle}>
        <span>{open ? "▾" : "▸"}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong><span className="ba-req-code">{r.code}</span> {r.titel || t("(zonder titel)", "(untitled)")}</strong>
          <div className="session-meta"><BaSmartMeter smart={smart} klein /> {BA_REQ_SOORTEN.find(x => x.id === r.soort)[lang]} · {status[lang]}{r.versie > 1 ? ` · v${r.versie}` : ""}{kerndoel ? ` · 🎯 ${kerndoel.omschrijving}` : ""}</div>
        </div>
        <span className={`ba-prio prio-${(r.prioriteit || "geen").replace("'", "")}`}>{r.prioriteit || t("geen prio", "no prio")}</span>
      </div>
      {open && (
        <div className="ba-kaart-body">
          <label className="ba-label">{t("Titel", "Title")}</label>
          <input className="input" value={r.titel} onChange={e => w("titel", e.target.value.slice(0, 300))} />
          <label className="ba-label">{t("Beschrijving", "Description")}</label>
          <AutoGrow className="input-edit" value={r.beschrijving} onChange={e => w("beschrijving", e.target.value.slice(0, 5000))} />
          <label className="ba-label">{t("Acceptatiecriteria (Gegeven / Als / Dan)", "Acceptance criteria (Given / When / Then)")}</label>
          <AutoGrow className="input-edit ba-acceptatie" value={r.acceptatiecriteria} placeholder={t("Gegeven een klant met een open vraag\nAls hij de app opent\nDan ziet hij de status binnen 2 seconden", "Given a customer with an open request\nWhen they open the app\nThen they see the status within 2 seconds")} onChange={e => w("acceptatiecriteria", e.target.value.slice(0, 5000))} />
          <div className="ba-drie">
            <div><label className="ba-label">{t("Soort", "Type")}</label><BaKeuze waarde={r.soort} opties={BA_REQ_SOORTEN} lang={lang} onChange={v => w("soort", v)} /></div>
            <div><label className="ba-label">{t("Prioriteit (MoSCoW)", "Priority (MoSCoW)")}</label><BaKeuze waarde={r.prioriteit} opties={BA_MOSCOW} lang={lang} leeg="–" onChange={v => w("prioriteit", v)} /></div>
            <div><label className="ba-label">{t("Status", "Status")}</label>
              <select className="model-select ba-select" value={r.status} onChange={e => acties.status(r, e.target.value)}>
                {BA_REQ_STATUSSEN.map(x => <option key={x.id} value={x.id} disabled={x.formulier || (x.smart && !groen) || (x.id === "ter goedkeuring" && r.status !== "gespecificeerd" && r.status !== "ter goedkeuring")}>{x[lang]}</option>)}
              </select>
            </div>
          </div>
          <label className="ba-label">{t("Kerndoel", "Key goal")}</label>
          <BaKeuze waarde={r.kerndoelId} opties={(data.doel.kerndoelen || []).map((k, i) => ({ id: k.id, nl: `${i + 1}. ${k.omschrijving || "–"}`, en: `${i + 1}. ${k.omschrijving || "–"}` }))} lang={lang} leeg="–" onChange={v => w("kerndoelId", v)} />
          <label className="ba-label">{t("Bron-stakeholders (van wie komt deze wens?)", "Source stakeholders (whose wish is this?)")}</label>
          <div className="ba-bronnen">
            {(data.stakeholders || []).length === 0 && <span className="ba-hint" style={{ marginTop: 0 }}>{t("Nog geen stakeholders.", "No stakeholders yet.")}</span>}
            {(data.stakeholders || []).map(s => (
              <label key={s.id} className="ba-check" style={{ marginTop: 0 }}>
                <input type="checkbox" checked={r.bronStakeholders.includes(s.id)} onChange={e => w("bronStakeholders", e.target.checked ? [...r.bronStakeholders, s.id] : r.bronStakeholders.filter(x => x !== s.id))} />
                {baShNaam(s)}
              </label>
            ))}
          </div>
          {r.bron && <p className="ba-hint">{t("Bron volgens AI:", "Source according to AI:")} {r.bron}</p>}
          {(data.rules || []).some(b => b.requirementIds.includes(r.id)) && <p className="ba-hint">📏 {t("Business rules", "Business rules")}: {(data.rules || []).filter(b => b.requirementIds.includes(r.id)).map(b => `${b.code} ${b.naam}`).join(" · ")}</p>/* fix-44 */}

          <div className="ba-smart-blok">
            <div className="ba-label ba-label-ai">
              <span>SMART {groen ? "✓" : ""}</span>
              {aiAan && <button className="btn btn-ghost btn-sm" disabled={!!aiBezig} onClick={() => acties.smartCheck(r)}>{aiBezig === r.id ? "⏳" : "✨"} {t("SMART-check", "SMART check")}</button>}
            </div>
            <BaSmartMeter smart={smart} actief={letter} onKies={l => setLetter(letter === l ? null : l)} />
            {letter && (() => {
              const def = BA_SMART_LETTERS.find(x => x.id === letter), o = smart[letter];
              return (
                <div className="ba-smart-detail">
                  <div><strong>{letter} – {def[lang]}</strong>: {def.vraag[lang]}</div>
                  <div className={`ba-smart-oordeel k-${o.kleur}`}>{o.toelichting}{o.bron === "ai" ? ` (${t("AI", "AI")})` : o.bron === "handmatig" ? ` (${t("jouw oordeel", "your judgement")})` : ""}</div>
                  {o.bron !== "regel" && (
                    <div className="comment-actions">
                      <button className="btn btn-ghost btn-sm" onClick={() => acties.smartHandmatig(r, letter, "groen")}>🟢 {t("Voldoet", "Meets")}</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => acties.smartHandmatig(r, letter, "oranje")}>🟠 {t("Voldoet niet", "Does not meet")}</button>
                    </div>
                  )}
                  {o.bron === "regel" && <div className="ba-hint" style={{ marginTop: ".3rem" }}>{{
                    S: t("Pas de tekst aan, of accepteer de markering hieronder met een reden.", "Edit the text, or accept the marking below with a reason."),
                    M: t("Voeg een norm of grenswaarde toe, bv. 'binnen 2 seconden' of '99,5% beschikbaar'.", "Add a norm or limit."),
                    T: t("Vul de acceptatiecriteria hierboven in.", "Fill in the acceptance criteria above."),
                  }[letter]}</div>}
                </div>
              );
            })()}
          </div>

          {markeringen.length > 0 && (
            <div className="ba-taal">
              <div className="ba-label">{t("Taal- en begrippencheck", "Language and term check")} ({markeringen.length})</div>
              {markeringen.map((m, i) => (
                <div key={i} className={`ba-markering ${m.kandidaat ? "kandidaat" : ""}`}>
                  <div><span className="ba-bevinding-soort">{m.soort}</span> <mark>{m.tekst}</mark> — {m.advies}</div>
                  <div className="comment-actions">
                    {m.vervang && <button className="btn btn-ghost btn-sm" onClick={() => acties.vervang(r, m.tekst, m.vervang)}>{t("Vervang door", "Replace with")} '{m.vervang}'</button>}
                    {m.kandidaat && <button className="btn btn-ghost btn-sm" onClick={() => acties.begrip(m.tekst, "")}>+ {t("Aan begrippenlijst", "Add to glossary")}</button>}
                    <button className="btn btn-ghost btn-sm" onClick={() => acties.accepteer(r, m)}>{m.kandidaat ? t("Negeren", "Ignore") : t("Accepteren met reden", "Accept with reason")}</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {(r.taalGeaccepteerd || []).length > 0 && <p className="ba-hint">{t("Geaccepteerd", "Accepted")}: {r.taalGeaccepteerd.map(a => `'${a.sleutel}'${a.reden ? ` (${a.reden})` : ""}`).join(", ")}</p>}

          {aiResultaat && (
            <div className="ba-ai-voorstellen">
              {aiResultaat.voorstel && <BaVoorstelKaart lang={lang} titel={t("Herschrijfvoorstel", "Rewrite proposal")}
                inhoud={[aiResultaat.voorstel.titel, aiResultaat.voorstel.beschrijving, aiResultaat.voorstel.acceptatiecriteria && `${t("Acceptatiecriteria", "Acceptance criteria")}:\n${aiResultaat.voorstel.acceptatiecriteria}`].filter(Boolean).join("\n\n")}
                onOvernemen={() => acties.herschrijf(r, aiResultaat.voorstel)} onNegeren={() => acties.wisAi(r, "voorstel")} />}
              {aiResultaat.taal.map((x, i) => <BaVoorstelKaart key={"t" + i} lang={lang} titel={t("Taal", "Language")} inhoud={`'${x.tekst}' → '${x.voorstel}'`}
                onOvernemen={() => acties.vervang(r, x.tekst, x.voorstel, i)} onNegeren={() => acties.wisAi(r, "taal", i)} />)}
              {aiResultaat.begrippen.map((x, i) => <BaVoorstelKaart key={"b" + i} lang={lang} titel={`${t("Begrip", "Term")}: ${x.term}`} inhoud={x.definitie}
                onOvernemen={() => { acties.begrip(x.term, x.definitie); acties.wisAi(r, "begrippen", i); }} onNegeren={() => acties.wisAi(r, "begrippen", i)} />)}
            </div>
          )}

          {r.status === "ter goedkeuring" && (
            <div className="ba-goedkeuring">
              <div className="ba-label">{t("Goedkeuring vastleggen (namens de stakeholder)", "Record approval (on behalf of the stakeholder)")}</div>
              <div className="ba-drie">
                <div><label className="ba-label">{t("Goedkeurder", "Approver")}</label>
                  <BaKeuze waarde={gk.door} opties={(data.stakeholders || []).map(s => ({ id: s.id, nl: baShNaam(s), en: baShNaam(s) }))} lang={lang} leeg="–" onChange={v => setGk({ ...gk, door: v })} /></div>
                <div><label className="ba-label">{t("Datum", "Date")}</label><input className="input" type="date" value={gk.datum} onChange={e => setGk({ ...gk, datum: e.target.value })} /></div>
              </div>
              {raciA && <p className="ba-hint" style={{ marginTop: ".2rem" }}>{t(`Standaard de A uit de RACI-matrix bij 'Requirements goedkeuren': ${baShNaam(raciA)}.`, `Default is the A for 'Approve requirements' in the RACI matrix: ${baShNaam(raciA)}.`)}</p>}
              <label className="ba-label">{t("Opmerking (verplicht bij afwijzen)", "Comment (required when rejecting)")}</label>
              <AutoGrow className="input-edit" value={gk.opmerking} onChange={e => setGk({ ...gk, opmerking: e.target.value.slice(0, 2000) })} />
              <div className="comment-actions">
                <button className="btn btn-primary btn-sm" disabled={!gk.door || !gk.datum} onClick={() => acties.goedkeuring(r, { ...gk, uitkomst: "goedgekeurd" })}>✓ {t("Goedkeuren", "Approve")}</button>
                <button className="btn btn-ghost btn-sm" disabled={!gk.door || !gk.datum || !gk.opmerking.trim()} onClick={() => acties.goedkeuring(r, { ...gk, uitkomst: "afgewezen" })}>✗ {t("Afwijzen", "Reject")}</button>
              </div>
            </div>
          )}
          {r.goedkeuring && (
            <div className={`ba-goedkeuring-uitkomst ${r.goedkeuring.uitkomst}`}>
              {r.goedkeuring.uitkomst === "goedgekeurd" ? "✓ " + t("Goedgekeurd", "Approved") : "✗ " + t("Afgewezen", "Rejected")} {t("door", "by")} {r.goedkeuring.doorNaam} {t("op", "on")} {r.goedkeuring.datum} (v{r.goedkeuring.versie}){r.goedkeuring.opmerking ? ` — ${r.goedkeuring.opmerking}` : ""}
            </div>
          )}

          <details className="ba-historie">
            <summary>{t("Historie", "History")}</summary>
            {(data.activiteit || []).filter(a => a.object === r.code).slice().reverse().map(a => (
              <div key={a.id} className="ba-historie-regel">{new Date(a.datum).toLocaleString(lang === "nl" ? "nl-NL" : "en-GB")} · {a.wie} · {a.wat}</div>
            ))}
            {!(data.activiteit || []).some(a => a.object === r.code) && <div className="ba-hint">{t("Nog geen activiteit.", "No activity yet.")}</div>}
          </details>

          <div className="input-row"><button className="btn btn-ghost btn-sm" onClick={onVerwijder}>🗑️ {t("Requirement verwijderen", "Delete requirement")}</button></div>
        </div>
      )}
    </div>
  );
}

function BaRequirementsStap({ project, lang, model, wijzigData, onGebruik, user }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const data = project.data;
  const reqs = data.requirements;
  const [openId, setOpenId] = useState(null);
  const [snel, setSnel] = useState("");
  const [plaktekst, setPlaktekst] = useState("");
  const [voorstellen, setVoorstellen] = useState([]);
  const [bezig, setBezig] = useState(null);
  const [fout, setFout] = useState(null);
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState(""); // fix-41
  const [smartAi, setSmartAi] = useState({});          // fix-41: AI-resultaat per requirement-id
  const [smartBezig, setSmartBezig] = useState(null);
  const [ai, setAi] = useState({ open: false, focus: null });
  const vraagAi = tekst => setAi(a => ({ open: true, focus: tekst ? { tekst, n: Date.now() } : a.focus }));

  const voegToe = v => wijzigData(d => ({ ...d, requirements: [...d.requirements, baNieuweRequirement(d.requirements, v)].slice(0, 1000) }));
  // fix-41: een inhoudelijke wijziging van een goedgekeurde requirement zet hem terug naar 'Gespecificeerd', met een nieuwe versie.
  const zet = (nieuw, inhoudelijk = false) => wijzigData(d => {
    const oud = d.requirements.find(x => x.id === nieuw.id);
    let r = nieuw, d2 = d;
    if (inhoudelijk && oud?.status === "goedgekeurd") {
      r = { ...nieuw, status: "gespecificeerd", versie: (oud.versie || 1) + 1, goedkeuring: null };
      d2 = baAudit(d, user, r.code, t(`Inhoud gewijzigd na goedkeuring: terug naar Gespecificeerd, nieuwe versie v${r.versie}`, `Content changed after approval: back to Specified, new version v${r.versie}`));
    }
    return { ...d2, requirements: d2.requirements.map(x => x.id === r.id ? r : x) };
  });
  const verwijder = id => {
    if (!confirm(t("Deze requirement verwijderen?", "Delete this requirement?"))) return;
    wijzigData(d => { const r = d.requirements.find(x => x.id === id); return baAudit({ ...d, requirements: d.requirements.filter(x => x.id !== id) }, user, r?.code || "?", t(`Verwijderd: ${r?.titel || ""}`, `Deleted: ${r?.titel || ""}`)); });
  };
  const naamStatus = id => BA_REQ_STATUSSEN.find(x => x.id === id)?.[lang] || id;
  const wijzigReq = (id, fn, audit) => wijzigData(d => {
    const r = d.requirements.find(x => x.id === id);
    if (!r) return d;
    const nieuw = fn(r);
    const d2 = { ...d, requirements: d.requirements.map(x => x.id === id ? nieuw : x) };
    return audit ? baAudit(d2, user, r.code, audit(r, nieuw)) : d2;
  });

  // fix-41: SMART-check met AI voor één requirement.
  const smartCheck = async r => {
    setSmartBezig(r.id); setFout(null);
    try {
      const begrippen = (data.begrippen || []).map(b => `${b.term}: ${b.definitie}${b.synoniemen.length ? ` (niet: ${b.synoniemen.join(", ")})` : ""}`).join("\n") || "-";
      const letters = BA_SMART_LETTERS.map(l => `${l.id} – ${l.nl}: ${l.vraag.nl}`).join("\n");
      const schema = `{${BA_SMART_LETTERS.map(l => `"${l.id}": {"oordeel": "groen|oranje", "toelichting": "één zin"}`).join(", ")}, "voorstel": {"titel": "", "beschrijving": "", "acceptatiecriteria": "Gegeven ... Als ... Dan ..."}, "taal": [{"tekst": "fout fragment letterlijk uit de tekst", "voorstel": "verbeterd fragment"}], "kandidaatBegrippen": [{"term": "", "definitie": ""}]}`;
      const sys = lang === "nl"
        ? `Je bent een ervaren business analist. Beoordeel één requirement van dit project op SMART:\n${letters}\nOranje als de letter niet voldoet, groen als hij wel voldoet. Vage woorden (zou, misschien, veel, snel, tijdig, gebruiksvriendelijk, en/of, etc.) maken S oranje. Geef een herschrijfvoorstel dat wel SMART is, met acceptatiecriteria in Gegeven/Als/Dan-vorm; verzin geen getallen die niet uit het project volgen, maar schrijf dan [norm invullen]. Laat 'voorstel' leeg als de requirement al SMART is. Noem spel- en grammaticafouten in 'taal' en vaktermen die nog niet in de begrippenlijst staan in 'kandidaatBegrippen'. Baseer je alleen op dit project. Antwoord uitsluitend met geldige JSON:\n${schema}\n\nProjectcontext:\n${baContext(project)}\n\nBegrippenlijst:\n${begrippen}`
        : `You are an experienced business analyst. Assess one requirement of this project on SMART:\n${letters}\nOrange if a letter is not met, green if it is. Give a SMART rewrite with Given/When/Then acceptance criteria; do not invent numbers, write [fill in norm]. Leave 'voorstel' empty if already SMART. List language errors in 'taal' and terms missing from the glossary in 'kandidaatBegrippen'. Reply only with valid JSON:\n${schema}\n\nProject context:\n${baContext(project)}\n\nGlossary:\n${begrippen}`;
      const inhoud = `${r.code} [${r.soort}, ${r.prioriteit || "geen prio"}]\nTitel: ${r.titel}\nBeschrijving: ${r.beschrijving || "-"}\nAcceptatiecriteria: ${r.acceptatiecriteria || "-"}`;
      const { text, gebruik } = await callClaude({ model, system: sys, messages: [{ role: "user", content: inhoud }], max_tokens: 6000 });
      onGebruik(gebruik, "requirements");
      const json = baParseJson(text);
      const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
      const hash = baHash(baReqTekst(r));
      const oordelen = {};
      BA_SMART_LETTERS.forEach(l => { const o = json?.[l.id]; if (o && ["groen", "oranje"].includes(o.oordeel)) oordelen[l.id] = { kleur: o.oordeel, toelichting: str(o.toelichting, 1000), bron: "ai", hash }; });
      const v = json?.voorstel || {};
      const voorstel = { titel: str(v.titel, 300), beschrijving: str(v.beschrijving, 5000), acceptatiecriteria: str(v.acceptatiecriteria, 5000) };
      const bekend = new Set((data.begrippen || []).map(b => b.term.toLowerCase()));
      setSmartAi(a => ({ ...a, [r.id]: {
        voorstel: voorstel.titel || voorstel.beschrijving || voorstel.acceptatiecriteria ? voorstel : null,
        taal: (Array.isArray(json?.taal) ? json.taal : []).slice(0, 10).map(x => ({ tekst: str(x?.tekst, 200), voorstel: str(x?.voorstel, 200) })).filter(x => x.tekst && x.voorstel && baReqTekst(r).includes(x.tekst)),
        begrippen: (Array.isArray(json?.kandidaatBegrippen) ? json.kandidaatBegrippen : []).slice(0, 10).map(x => ({ term: str(x?.term, 100), definitie: str(x?.definitie, 2000) })).filter(x => x.term && !bekend.has(x.term.toLowerCase())),
      } }));
      wijzigReq(r.id, x => ({ ...x, smart: { ...x.smart, ...oordelen } }), () => t(`SMART-check door AI: ${BA_SMART_LETTERS.map(l => `${l.id} ${oordelen[l.id]?.kleur || "–"}`).join(", ")}`, `SMART check by AI`));
    } catch (e) { setFout(e.message); }
    setSmartBezig(null);
  };
  const wisAi = (r, veld, i) => setSmartAi(a => {
    const x = a[r.id]; if (!x) return a;
    return { ...a, [r.id]: { ...x, [veld]: veld === "voorstel" ? null : x[veld].filter((_, j) => j !== i) } };
  });
  const acties = {
    smartCheck,
    wisAi,
    status: (r, status) => wijzigReq(r.id, x => ({ ...x, status }), x => t(`Status: ${naamStatus(x.status)} → ${naamStatus(status)}`, `Status: ${x.status} → ${status}`)),
    smartHandmatig: (r, letter, kleur) => wijzigReq(r.id, x => ({ ...x, smart: { ...x.smart, [letter]: { kleur, toelichting: kleur === "groen" ? t("Voldoet volgens jouw beoordeling.", "Meets according to your judgement.") : t("Voldoet niet volgens jouw beoordeling.", "Does not meet according to your judgement."), bron: "handmatig", hash: baHash(baReqTekst(x)) } } }),
      () => t(`SMART ${letter} handmatig op ${kleur}`, `SMART ${letter} set to ${kleur} manually`)),
    accepteer: (r, m) => {
      let reden = "";
      if (!m.kandidaat) { reden = prompt(t(`Waarom accepteer je '${m.tekst}'? (bv. een citaat van een stakeholder)`, `Why do you accept '${m.tekst}'?`), "") || ""; if (!reden.trim()) return; }
      wijzigReq(r.id, x => ({ ...x, taalGeaccepteerd: [...(x.taalGeaccepteerd || []), { sleutel: m.sleutel, reden: reden.trim().slice(0, 500) }].slice(0, 100) }),
        () => m.kandidaat ? t(`Kandidaat-begrip '${m.tekst}' genegeerd`, `Candidate term '${m.tekst}' ignored`) : t(`'${m.tekst}' geaccepteerd: ${reden.trim()}`, `'${m.tekst}' accepted: ${reden.trim()}`));
    },
    vervang: (r, van, naar, aiIndex) => {
      const re = new RegExp(`(?<![${BA_LETTER}])${baEscape(van)}(?![${BA_LETTER}])`, "giu");
      const pas = v => (v || "").replace(re, naar);
      zet({ ...r, titel: pas(r.titel).slice(0, 300), beschrijving: pas(r.beschrijving).slice(0, 5000), acceptatiecriteria: pas(r.acceptatiecriteria).slice(0, 5000) }, true);
      if (aiIndex !== undefined) wisAi(r, "taal", aiIndex);
    },
    herschrijf: (r, v) => {
      zet({ ...r, titel: v.titel || r.titel, beschrijving: v.beschrijving || r.beschrijving, acceptatiecriteria: v.acceptatiecriteria || r.acceptatiecriteria }, true);
      wijzigData(d => baAudit(d, user, r.code, t("Herschrijfvoorstel van AI overgenomen", "AI rewrite accepted")));
      wisAi(r, "voorstel");
    },
    begrip: (term, definitie) => wijzigData(d => (d.begrippen || []).some(b => b.term.toLowerCase() === term.toLowerCase()) ? d
      : baAudit({ ...d, begrippen: [...(d.begrippen || []), baNieuwBegrip({ term, definitie })] }, user, t("Begrippenlijst", "Glossary"), t(`Begrip '${term}' toegevoegd`, `Term '${term}' added`))),
    goedkeuring: (r, g) => {
      const sh = (data.stakeholders || []).find(x => x.id === g.door);
      const gk = { uitkomst: g.uitkomst, door: g.door, doorNaam: sh ? baShNaam(sh) : "", datum: g.datum, opmerking: g.opmerking.trim(), versie: r.versie || 1, vastgelegdDoor: user?.email || "lokaal" };
      wijzigReq(r.id, x => ({ ...x, status: g.uitkomst, goedkeuring: gk }),
        () => `${g.uitkomst === "goedgekeurd" ? t("Goedgekeurd", "Approved") : t("Afgewezen", "Rejected")} ${t("door", "by")} ${gk.doorNaam} ${t("op", "on")} ${gk.datum} (v${gk.versie})${gk.opmerking ? ": " + gk.opmerking : ""}`);
    },
  };
  // fix-43: importeren. Eerst een voorbeeld; pas na 'Importeren' komen ze in het project, als nieuw verzameld.
  const [importVoorbeeld, setImportVoorbeeld] = useState(null); // { bestand, rijen: [{..., mee}] }
  const leesImport = async e => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setFout(null);
    try {
      if (f.size > 2_000_000) throw new Error(t("Het bestand is groter dan 2 MB.", "The file is larger than 2 MB."));
      if (!/\.(csv|txt|tsv)$/i.test(f.name)) throw new Error(t("Kies een CSV-bestand. Een Excel-bestand sla je eerst op als CSV.", "Choose a CSV file. Save an Excel file as CSV first."));
      const rijen = baCsvNaarRequirements(await f.text(), reqs.map(r => r.titel), lang).map(r => ({ ...r, mee: !r.dubbel && !r.leeg }));
      setImportVoorbeeld({ bestand: f.name.slice(0, 120), rijen });
    } catch (err) { setFout(t("Importeren mislukt: ", "Import failed: ") + err.message); }
  };
  const importeer = () => {
    const gekozen = importVoorbeeld.rijen.filter(r => r.mee && !r.leeg);
    wijzigData(d => {
      let lijst = [...d.requirements];
      gekozen.forEach(r => {
        if (lijst.length >= 1000) return;
        lijst.push(baNieuweRequirement(lijst, { titel: r.titel, beschrijving: r.beschrijving, acceptatiecriteria: r.acceptatiecriteria, prioriteit: r.prioriteit, soort: r.soort,
          bron: `${t("Import", "Import")}: ${importVoorbeeld.bestand}${r.code ? ` (${r.code})` : ""}`.slice(0, 200) }));
      });
      return baAudit({ ...d, requirements: lijst }, user, t("Requirements", "Requirements"), t(`${gekozen.length} requirements geïmporteerd uit ${importVoorbeeld.bestand}`, `${gekozen.length} requirements imported from ${importVoorbeeld.bestand}`));
    });
    setImportVoorbeeld(null);
  };
  const exporteerCsv = () => baDownloadTekst(baRequirementsCsv(data, lang), `requirements-${slugifyName(project.naam) || "project"}.csv`, "text/csv;charset=utf-8");
  const snelToevoegen = () => { const tekst = snel.trim(); if (!tekst) return; voegToe({ titel: tekst.slice(0, 300) }); setSnel(""); };

  // Koppel de door AI genoemde bron (naam of rol) aan een bestaande stakeholder.
  const zoekBron = bron => {
    const b = (bron || "").trim().toLowerCase();
    if (!b) return [];
    const s = (data.stakeholders || []).find(x => [x.naam, x.rol].some(v => v && (v.toLowerCase().includes(b) || b.includes(v.toLowerCase()))));
    return s ? [s.id] : [];
  };
  const ontvangVoorstellen = json => {
    const s = v => (typeof v === "string" ? v.trim() : "");
    const lijst = (Array.isArray(json.requirements) ? json.requirements : []).slice(0, 40).map(v => ({
      id: crypto.randomUUID(),
      waarde: {
        titel: s(v?.titel).slice(0, 300), beschrijving: s(v?.beschrijving).slice(0, 5000),
        soort: v?.soort === "niet-functioneel" ? "niet-functioneel" : "functioneel",
        prioriteit: BA_MOSCOW.includes(v?.prioriteit) ? v.prioriteit : "",
        bron: s(v?.bron).slice(0, 200), bronStakeholders: zoekBron(v?.bron),
      },
    })).filter(v => v.waarde.titel);
    setVoorstellen(lijst);
    if (lijst.length === 0) setFout(t("AI vond geen requirements.", "AI found no requirements."));
  };

  const uitTekst = async () => {
    if (!plaktekst.trim()) return;
    setBezig("tekst"); setFout(null);
    try {
      const sys = lang === "nl"
        ? `Je bent een ervaren business analist. Haal uit de tekst van de gebruiker kandidaat-requirements voor dit project. Eén wens per requirement. Neem alleen op wat in de tekst staat; verzin niets. Antwoord uitsluitend met geldige JSON volgens dit schema:\n${BA_REQ_SCHEMA}\n\nProjectcontext:\n${baContext(project)}`
        : `You are an experienced business analyst. Extract candidate requirements for this project from the user's text. One wish per requirement. Only include what is in the text; invent nothing. Reply only with valid JSON:\n${BA_REQ_SCHEMA}\n\nProject context:\n${baContext(project)}`;
      const { text, gebruik } = await callClaude({ model, system: sys, messages: [{ role: "user", content: plaktekst.slice(0, 30000) }], max_tokens: 8000 });
      onGebruik(gebruik, "requirements");
      ontvangVoorstellen(baParseJson(text));
    } catch (e) { setFout(e.message); }
    setBezig(null);
  };

  const aiAnalyse = async () => {
    setBezig("analyse"); setFout(null);
    try {
      const lijst = reqs.map(r => {
        const bronnen = r.bronStakeholders.map(id => baShNaam(data.stakeholders.find(s => s.id === id) || {})).join(", ");
        const kd = data.doel.kerndoelen.find(k => k.id === r.kerndoelId);
        return `${r.code} [${r.prioriteit || "geen prio"}, ${r.soort}] ${r.titel}${r.beschrijving ? " — " + r.beschrijving : ""} (bron: ${bronnen || "-"}; kerndoel: ${kd?.omschrijving || "-"})`;
      }).join("\n");
      const sys = lang === "nl"
        ? `Je bent een ervaren business analist. Analyseer de set requirements van dit project. Zoek: dubbelingen, tegenstrijdigheden, requirements die niet bij een kerndoel passen, en gaten (kerndoelen of stakeholders waarvoor iets ontbreekt). Noem alleen echte bevindingen, maximaal 15, elk in één zin. Antwoord uitsluitend met geldige JSON: {"bevindingen": [{"soort": "dubbeling|tegenstrijdigheid|gat|overig", "tekst": "één zin", "requirements": ["REQ-001"]}]}\n\nProjectcontext:\n${baContext(project)}`
        : `You are an experienced business analyst. Analyse this project's requirements: duplicates, contradictions, requirements not fitting a key goal, and gaps. Only real findings, max 15, one sentence each. Reply only with valid JSON: {"bevindingen": [{"soort": "dubbeling|tegenstrijdigheid|gat|overig", "tekst": "one sentence", "requirements": ["REQ-001"]}]}\n\nProject context:\n${baContext(project)}`;
      const { text, gebruik } = await callClaude({ model, system: sys, messages: [{ role: "user", content: lijst.slice(0, 30000) }], max_tokens: 8000 });
      onGebruik(gebruik, "requirements");
      const json = baParseJson(text);
      const bevindingen = (Array.isArray(json.bevindingen) ? json.bevindingen : []).slice(0, 15);
      wijzigData(d => ({ ...d, reqAnalyse: baNormaliseerData({ ...d, reqAnalyse: { datum: new Date().toISOString(), bevindingen } }).reqAnalyse }));
    } catch (e) { setFout(e.message); }
    setBezig(null);
  };

  const voorstellenKaarten = voorstellen.length > 0 && (
    <div className="ba-ai-voorstellen">
      <div className="doc-section-title">✨ {t("Voorgestelde requirements", "Proposed requirements")} ({voorstellen.length})</div>
      {voorstellen.length > 1 && <button className="btn btn-ghost btn-sm" style={{ marginBottom: ".6rem" }} onClick={() => { voorstellen.forEach(v => voegToe(v.waarde)); setVoorstellen([]); }}>{t("Alles overnemen", "Accept all")}</button>}
      {voorstellen.map(v => (
        <BaVoorstelKaart key={v.id} lang={lang} titel={v.waarde.titel}
          inhoud={`${BA_REQ_SOORTEN.find(x => x.id === v.waarde.soort)[lang]}${v.waarde.prioriteit ? " · " + v.waarde.prioriteit : ""}${v.waarde.bron ? " · " + t("bron", "source") + ": " + v.waarde.bron : ""}${v.waarde.beschrijving ? "\n" + v.waarde.beschrijving : ""}`}
          onOvernemen={() => { voegToe(v.waarde); setVoorstellen(l => l.filter(x => x.id !== v.id)); }}
          onNegeren={() => setVoorstellen(l => l.filter(x => x.id !== v.id))} />
      ))}
    </div>
  );

  const controles = baRequirementControles(data, lang);
  const zichtbaar = reqs.filter(r => !filter || (filter === "geen" ? !r.prioriteit : r.prioriteit === filter))
    .filter(r => !statusFilter || (statusFilter === "nietsmart" ? !baSmartGroen(r, data, lang) : r.status === statusFilter)); // fix-41

  return (
    <div>
      <BaAiBalk lang={lang} project={project} onOpen={() => setAi(a => ({ ...a, open: true }))} />

      <div className="doc-section">
        <div className="doc-section-title">📥 {t("Verzamelen", "Gather")}</div>
        <label className="ba-label">{t("Snel invoeren: typ een wens en druk op Toevoegen. Alleen de titel is verplicht.", "Quick entry: type a wish and press Add. Only the title is required.")}</label>
        <div className="ba-ai-invoer">
          <input className="input" value={snel} placeholder={t("bv. Klant ziet de status van zijn vraag", "e.g. Customer sees the status of their request")} onChange={e => setSnel(e.target.value)} onKeyDown={e => e.key === "Enter" && snelToevoegen()} />
          <button className="btn btn-primary btn-sm" onClick={snelToevoegen} disabled={!snel.trim()}>+ {t("Toevoegen", "Add")}</button>
        </div>
        {!project.vertrouwelijk && (
          <>
            <label className="ba-label ba-label-ai"><span>{t("Uit tekst halen: plak interviewnotities, een mail of een verslag.", "From text: paste interview notes, an e-mail or minutes.")}</span><BaVraagAi lang={lang} project={project} onClick={() => vraagAi(BA_REQ_VRAGEN[lang][0])} /></label>
            <AutoGrow className="input-edit" value={plaktekst} onChange={e => setPlaktekst(e.target.value.slice(0, 30000))} placeholder={t("Plak hier de tekst...", "Paste the text here...")} />
            <div className="input-row"><button className="btn btn-ghost btn-sm" disabled={!!bezig || !plaktekst.trim()} onClick={uitTekst}>{bezig === "tekst" ? "⏳" : "✨"} {t("Haal requirements uit de tekst", "Extract requirements from the text")}</button></div>
          </>
        )}
        {fout && <div className="ba-fout">{fout}</div>}
      </div>

      {!ai.open && voorstellenKaarten && <div className="doc-section">{voorstellenKaarten}</div>}

      <div className="doc-section">
        <div className="doc-section-title ba-label-ai">
          <span>📋 {t("Requirements", "Requirements")} ({reqs.length})</span>
          <select className="model-select ba-select" style={{ width: "auto" }} value={filter} onChange={e => setFilter(e.target.value)} aria-label={t("Filter op prioriteit", "Filter by priority")}>
            <option value="">{t("Alle prioriteiten", "All priorities")}</option>
            {BA_MOSCOW.map(m => <option key={m} value={m}>{m}</option>)}
            <option value="geen">{t("Zonder prioriteit", "No priority")}</option>
          </select>
        </div>
        <div className="input-row ba-req-balk">
          <select className="model-select ba-select" style={{ width: "auto" }} value={statusFilter} onChange={e => setStatusFilter(e.target.value)} aria-label={t("Filter op status", "Filter by status")}>
            <option value="">{t("Alle statussen", "All statuses")}</option>
            {BA_REQ_STATUSSEN.map(x => <option key={x.id} value={x.id}>{x[lang]}</option>)}
            <option value="nietsmart">{t("Nog niet SMART-groen", "Not SMART-green yet")}</option>
          </select>
          <button className="btn btn-ghost btn-sm" disabled={reqs.length === 0} onClick={exporteerCsv}>⬇️ {t("CSV voor Jira", "CSV for Jira")}</button>
          <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>⬆️ {t("Importeren (CSV)", "Import (CSV)")}<input type="file" accept=".csv,.tsv,.txt,text/csv" hidden onChange={leesImport} /></label>
        </div>
        {importVoorbeeld && (
          <div className="ba-import">
            <div className="ba-label">{t(`Voorbeeld van de import uit ${importVoorbeeld.bestand}`, `Import preview from ${importVoorbeeld.bestand}`)}</div>
            <p className="ba-hint" style={{ marginTop: 0 }}>{t("Vink aan wat je wilt overnemen. Ze komen erbij als 'Verzameld', met nieuwe codes; status, goedkeuring en SMART-oordelen uit het bestand worden niet overgenomen. Dubbele titels staan uit.", "Tick what to import. They are added as 'Gathered' with new codes; status, approval and SMART judgements are not imported. Duplicate titles are unticked.")}</p>
            <div className="ba-import-lijst">
              {importVoorbeeld.rijen.map((r, i) => (
                <label key={i} className={`ba-check ba-import-rij ${r.leeg ? "leeg" : ""}`}>
                  <input type="checkbox" disabled={r.leeg} checked={r.mee} onChange={e => setImportVoorbeeld(v => ({ ...v, rijen: v.rijen.map((x, j) => j === i ? { ...x, mee: e.target.checked } : x) }))} />
                  <span><strong>{r.titel || t(`(rij ${r.rij} heeft geen titel)`, `(row ${r.rij} has no title)`)}</strong>
                    <span className="session-meta"> {[r.code, r.prioriteit, r.soort === "niet-functioneel" ? t("niet-functioneel", "non-functional") : "", r.acceptatiecriteria ? t("met acceptatiecriteria", "with acceptance criteria") : "", r.dubbel ? t("bestaat al", "already exists") : ""].filter(Boolean).join(" · ")}</span></span>
                </label>
              ))}
            </div>
            <div className="comment-actions">
              <button className="btn btn-primary btn-sm" disabled={!importVoorbeeld.rijen.some(r => r.mee)} onClick={importeer}>{t(`Importeren (${importVoorbeeld.rijen.filter(r => r.mee).length})`, `Import (${importVoorbeeld.rijen.filter(r => r.mee).length})`)}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setImportVoorbeeld(null)}>{t("Annuleren", "Cancel")}</button>
            </div>
          </div>
        )}
        {reqs.length === 0 && <p className="ba-hint" style={{ marginTop: 0 }}>{t("Nog geen requirements. Voer ze snel in, haal ze uit een tekst, of gebruik de AI-assistent.", "No requirements yet. Enter them quickly, extract them from text, or use the AI assistant.")}</p>}
        {zichtbaar.map(r => <BaRequirementKaart key={r.id} r={r} data={data} lang={lang} open={openId === r.id} onToggle={() => setOpenId(openId === r.id ? null : r.id)} onWijzig={zet} onVerwijder={() => verwijder(r.id)}
          acties={acties} aiAan={!project.vertrouwelijk} aiBezig={smartBezig} aiResultaat={smartAi[r.id]} />)}
        <p className="ba-hint">{t("Klik op een letter van de SMART-meter voor uitleg. Statussen: Verzameld → In analyse → Gespecificeerd (alleen als SMART groen is) → Ter goedkeuring → Goedgekeurd of Afgewezen.", "Click a SMART letter for details. Statuses: Gathered → In analysis → Specified (only when SMART-green) → Awaiting approval → Approved or Rejected.")}</p>
      </div>

      <div className="doc-section">
        <div className="doc-section-title ba-label-ai">
          <span>🔍 {t("Analyse van de set", "Analysis of the set")}</span>
          {!project.vertrouwelijk && <button className="btn btn-ghost btn-sm" disabled={!!bezig || reqs.length < 2} onClick={aiAnalyse}>{bezig === "analyse" ? "⏳" : "✨"} {t("AI-analyse", "AI analysis")}</button>}
        </div>
        {controles.length === 0
          ? <p className="ba-ok">✓ {t("Geen open punten: elke requirement heeft een prioriteit, bron en kerndoel, en elk kerndoel heeft een Must.", "No open items.")}</p>
          : controles.map((c, i) => <div key={i} className={`ba-controle ${c.soort}`}>{c.soort === "fout" ? "⚠️" : "○"} {c.tekst}</div>)}
        {data.reqAnalyse && (
          <div className="ba-analyse">
            <div className="ba-label">{t("AI-analyse van", "AI analysis of")} {new Date(data.reqAnalyse.datum).toLocaleString(lang === "nl" ? "nl-NL" : "en-GB")}</div>
            {data.reqAnalyse.bevindingen.length === 0
              ? <p className="ba-ok">✓ {t("Geen dubbelingen, tegenstrijdigheden of gaten gevonden.", "No duplicates, contradictions or gaps found.")}</p>
              : data.reqAnalyse.bevindingen.map((b, i) => <div key={i} className="ba-controle open"><span className="ba-bevinding-soort">{b.soort}</span> {b.tekst}{b.requirements.length ? ` (${b.requirements.join(", ")})` : ""}</div>)}
          </div>
        )}
      </div>

      <BaBegrippenlijst project={project} lang={lang} wijzigData={wijzigData} user={user} />

      <BaAiGesprek
        stap={{ id: "requirements", naam: { nl: "Requirements", en: "Requirements" } }}
        vragen={BA_REQ_VRAGEN[lang]}
        schema={BA_REQ_SCHEMA}
        project={project} model={model} lang={lang}
        berichten={data.gesprekken.requirements || []}
        setBerichten={fn => wijzigData(d => ({ ...d, gesprekken: { ...d.gesprekken, requirements: fn(d.gesprekken.requirements || []) } }))}
        onGebruik={g => onGebruik(g, "requirements")}
        onVoorstellen={ontvangVoorstellen}
        open={ai.open} focus={ai.focus} onSluit={() => setAi({ open: false, focus: null })}
      >
        {voorstellenKaarten}
      </BaAiGesprek>
    </div>
  );
}
