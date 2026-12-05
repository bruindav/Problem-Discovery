// fix-36: stap Requirements — verzamelen en analyseren (B5 stap 1 en 2).
// Snel invoeren, requirements uit geplakte tekst halen (AI), indelen (functioneel/niet-functioneel),
// MoSCoW-prioriteit, koppelen aan bron-stakeholders en een kerndoel, controles op de set
// en een AI-analyse op dubbelingen, tegenstrijdigheden en gaten.
// SMART-check en goedkeuring volgen in fix-37.

const BA_MOSCOW = ["Must", "Should", "Could", "Won't"];
const BA_REQ_SOORTEN = [{ id: "functioneel", nl: "Functioneel", en: "Functional" }, { id: "niet-functioneel", nl: "Niet-functioneel", en: "Non-functional" }];
const BA_REQ_STATUSSEN = [{ id: "verzameld", nl: "Verzameld", en: "Gathered" }, { id: "in analyse", nl: "In analyse", en: "In analysis" }];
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
  return { id: crypto.randomUUID(), code: baVolgendeReqCode(lijst), titel: "", beschrijving: "", soort: "functioneel", prioriteit: "", status: "verzameld", bronStakeholders: [], kerndoelId: "", bron: "", aangemaakt: new Date().toISOString(), ...v };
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
  const titels = {};
  reqs.forEach(r => { const k = r.titel.trim().toLowerCase(); if (k) (titels[k] = titels[k] || []).push(r.code); });
  Object.values(titels).filter(c => c.length > 1).forEach(c => uit.push({ soort: "fout", tekst: `${t("Zelfde titel", "Same title")}: ${c.join(", ")}` }));
  return uit;
}

function BaRequirementKaart({ r, data, lang, open, onToggle, onWijzig, onVerwijder }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const w = (veld, waarde) => onWijzig({ ...r, [veld]: waarde });
  const kerndoel = (data.doel.kerndoelen || []).find(k => k.id === r.kerndoelId);
  return (
    <div className="ba-kaart">
      <div className="ba-kaart-kop" style={{ cursor: "pointer" }} onClick={onToggle}>
        <span>{open ? "▾" : "▸"}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong><span className="ba-req-code">{r.code}</span> {r.titel || t("(zonder titel)", "(untitled)")}</strong>
          <div className="session-meta">{BA_REQ_SOORTEN.find(x => x.id === r.soort)[lang]} · {BA_REQ_STATUSSEN.find(x => x.id === r.status)[lang]}{kerndoel ? ` · 🎯 ${kerndoel.omschrijving}` : ""}</div>
        </div>
        <span className={`ba-prio prio-${(r.prioriteit || "geen").replace("'", "")}`}>{r.prioriteit || t("geen prio", "no prio")}</span>
      </div>
      {open && (
        <div className="ba-kaart-body">
          <label className="ba-label">{t("Titel", "Title")}</label>
          <input className="input" value={r.titel} onChange={e => w("titel", e.target.value.slice(0, 300))} />
          <label className="ba-label">{t("Beschrijving", "Description")}</label>
          <AutoGrow className="input-edit" value={r.beschrijving} onChange={e => w("beschrijving", e.target.value.slice(0, 5000))} />
          <div className="ba-drie">
            <div><label className="ba-label">{t("Soort", "Type")}</label><BaKeuze waarde={r.soort} opties={BA_REQ_SOORTEN} lang={lang} onChange={v => w("soort", v)} /></div>
            <div><label className="ba-label">{t("Prioriteit (MoSCoW)", "Priority (MoSCoW)")}</label><BaKeuze waarde={r.prioriteit} opties={BA_MOSCOW} lang={lang} leeg="–" onChange={v => w("prioriteit", v)} /></div>
            <div><label className="ba-label">{t("Status", "Status")}</label><BaKeuze waarde={r.status} opties={BA_REQ_STATUSSEN} lang={lang} onChange={v => w("status", v)} /></div>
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
          <div className="input-row"><button className="btn btn-ghost btn-sm" onClick={onVerwijder}>🗑️ {t("Requirement verwijderen", "Delete requirement")}</button></div>
        </div>
      )}
    </div>
  );
}

function BaRequirementsStap({ project, lang, model, wijzigData, onGebruik }) {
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
  const [ai, setAi] = useState({ open: false, focus: null });
  const vraagAi = tekst => setAi(a => ({ open: true, focus: tekst ? { tekst, n: Date.now() } : a.focus }));

  const voegToe = v => wijzigData(d => ({ ...d, requirements: [...d.requirements, baNieuweRequirement(d.requirements, v)].slice(0, 1000) }));
  const zet = nieuw => wijzigData(d => ({ ...d, requirements: d.requirements.map(x => x.id === nieuw.id ? nieuw : x) }));
  const verwijder = id => {
    if (!confirm(t("Deze requirement verwijderen?", "Delete this requirement?"))) return;
    wijzigData(d => ({ ...d, requirements: d.requirements.filter(x => x.id !== id) }));
  };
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
  const zichtbaar = reqs.filter(r => !filter || (filter === "geen" ? !r.prioriteit : r.prioriteit === filter));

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
        {reqs.length === 0 && <p className="ba-hint" style={{ marginTop: 0 }}>{t("Nog geen requirements. Voer ze snel in, haal ze uit een tekst, of gebruik de AI-assistent.", "No requirements yet. Enter them quickly, extract them from text, or use the AI assistant.")}</p>}
        {zichtbaar.map(r => <BaRequirementKaart key={r.id} r={r} data={data} lang={lang} open={openId === r.id} onToggle={() => setOpenId(openId === r.id ? null : r.id)} onWijzig={zet} onVerwijder={() => verwijder(r.id)} />)}
        <p className="ba-hint">{t("De SMART-check per requirement en de goedkeuring komen in fix-37.", "The SMART check per requirement and approval come in fix-37.")}</p>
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
