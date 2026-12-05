// fix-32: stap Stakeholders (B4): identificeren in drie rondes, typeren,
// invloed/belang-matrix en RACI-matrix met controles.
// fix-35: matrix en kaarten passen op een telefoonscherm.
// fix-40: geen dubbele of niet-genoemde stakeholders meer uit het AI-gesprek: varianten van dezelfde rol
//         worden herkend (ook t.o.v. bestaande stakeholders) en elk voorstel moet een citaat van de gebruiker
//         uit het gesprek hebben.
// fix-39: RACI beter ondersteund: letters als vraag uitgelegd, per activiteit wat R en A daar betekenen (ⓘ),
//         nieuwe keuze R+A (doet het werk én besluit), open punt als iemand zijn eigen werk goedkeurt,
//         en '✨' per activiteit: AI stelt de RACI-verdeling voor op basis van de stakeholders van dit project.
// fix-37: 'Voorstellen maken' in het AI-gesprek vult ook de antwoorden op de zes vragen van ronde 1
//         (voorstellen per vraag; aanvullen, niet overschrijven). 'Alles overnemen' voor alle voorstellen.
// fix-34: AI-assistent per vraag ('✨ Vraag AI') en via de balk bovenaan; voorstellen in het assistentpaneel.

const BA_SH_SOORTEN = [
  { id: "stakeholder", nl: "Stakeholder", en: "Stakeholder", uitleg: { nl: "heeft belang of invloed", en: "has interest or influence" } },
  { id: "klant", nl: "Klant", en: "Customer", uitleg: { nl: "opdrachtgever of afnemer, betaalt of besluit", en: "sponsor or buyer, pays or decides" } },
  { id: "gebruiker", nl: "Gebruiker", en: "User", uitleg: { nl: "werkt met de oplossing", en: "works with the solution" } },
];
const BA_SH_CATEGORIEEN = ["Opdrachtgever", "Beslisser", "Budgethouder", "Projectteamlid", "Eindgebruiker", "Indirecte gebruiker van gegevens", "Beheerder", "Ondersteuning na oplevering", "Architect", "Expert", "Leverancier", "Toezichthouder of overheid", "Belangenorganisatie (vakbond, ondernemingsraad)", "Omgeving of gemeenschap", "Individueel geraakte", "Overig"];
const BA_NIVEAUS = [{ id: "laag", nl: "Laag", en: "Low" }, { id: "midden", nl: "Midden", en: "Medium" }, { id: "hoog", nl: "Hoog", en: "High" }];
const BA_HOUDINGEN = [{ id: "onbekend", nl: "Onbekend", en: "Unknown" }, { id: "voorstander", nl: "Voorstander", en: "Supporter" }, { id: "neutraal", nl: "Neutraal", en: "Neutral" }, { id: "tegenstander", nl: "Tegenstander", en: "Opponent" }];
const BA_RONDE1 = [
  { id: "baat", nl: "Wie heeft baat bij het resultaat?", en: "Who benefits from the result?", vb: "Gebruikers, klanten, burgers" },
  // fix-38: vraag 'direct' duidelijker geformuleerd.
  { id: "direct", nl: "Wie heeft dagelijks contact met de mensen die er baat bij hebben, of helpt hen?", en: "Who is in daily contact with the people who benefit, or helps them?", vb: "hun leidinggevenden, collega's van de helpdesk, ketenpartners die met hen samenwerken" },
  { id: "verandert", nl: "Wiens werk, proces of werkplek verandert?", en: "Whose work, process or workplace changes?", vb: "Medewerkers, beheer, ondersteuning" },
  { id: "overheid", nl: "Welke overheid of toezichthouder speelt mee?", en: "Which government body or regulator is involved?", vb: "Ministerie, toezichthouder, gemeente" },
  { id: "beslist", nl: "Wie beslist en financiert?", en: "Who decides and funds?", vb: "Directie, opdrachtgever, budgethouder" },
  { id: "belang", nl: "Wie heeft belang bij de uitkomst?", en: "Who has an interest in the outcome?", vb: "Omgeving, belangenorganisaties" },
];
// fix-39: per activiteit wat R en A betekenen; toets = goedkeuring of besluit (R+A is dan een open punt).
const BA_RACI_ACTIVITEITEN = [
  { id: "analyse", nl: "Analyse", en: "Analysis",
    r: { nl: "voert de analyse uit (meestal de business analist)", en: "carries out the analysis (usually the business analyst)" },
    a: { nl: "is eigenaar van de analyse en accepteert het resultaat (meestal opdrachtgever of epic owner)", en: "owns the analysis and accepts the result (usually sponsor or epic owner)" } },
  { id: "oplossingen", nl: "Oplossingen kiezen", en: "Choose solutions",
    r: { nl: "werkt de opties uit en zet ze naast elkaar (analist, architect)", en: "works out the options and compares them (analyst, architect)" },
    a: { nl: "kiest de oplossing (opdrachtgever of epic owner)", en: "chooses the solution (sponsor or epic owner)" } },
  { id: "reqOpstellen", nl: "Requirements opstellen", en: "Write requirements",
    r: { nl: "schrijft de requirements (meestal de analist)", en: "writes the requirements (usually the analyst)" },
    a: { nl: "is eigenaar van de set requirements (product owner of epic owner)", en: "owns the set of requirements (product or epic owner)" } },
  { id: "reqGoedkeuren", nl: "Requirements goedkeuren", en: "Approve requirements", toets: true,
    r: { nl: "haalt de goedkeuring op: organiseert de ronde, verwerkt commentaar en legt de goedkeuring vast (meestal de analist)", en: "obtains approval: organises the round, processes comments and records the approval (usually the analyst)" },
    a: { nl: "geeft de goedkeuring (opdrachtgever of epic owner)", en: "gives the approval (sponsor or epic owner)" } },
  { id: "rules", nl: "Business rules bevestigen", en: "Confirm business rules", toets: true,
    r: { nl: "legt de regels vast en laat ze bevestigen (meestal de analist)", en: "records the rules and has them confirmed (usually the analyst)" },
    a: { nl: "bevestigt dat de regels kloppen (eigenaar van het proces of het beleid)", en: "confirms the rules are correct (owner of the process or policy)" } },
  { id: "review", nl: "Review business case", en: "Business case review", toets: true,
    r: { nl: "organiseert de review en verwerkt de opmerkingen (meestal de analist)", en: "organises the review and processes the comments (usually the analyst)" },
    a: { nl: "accepteert de business case na de review (opdrachtgever)", en: "accepts the business case after review (sponsor)" } },
  { id: "besluit", nl: "Besluit", en: "Decision", toets: true,
    r: { nl: "bereidt het besluit voor en presenteert (analist of projectleider)", en: "prepares and presents the decision (analyst or project lead)" },
    a: { nl: "neemt het go/no-go-besluit (opdrachtgever of budgethouder)", en: "takes the go/no-go decision (sponsor or budget holder)" } },
];
// fix-39: betekenis van de letters, als vraag.
const BA_RACI_LETTERS = [
  { id: "R", nl: "Wie doet het werk?", en: "Who does the work?" },
  { id: "A", nl: "Wie besluit of tekent af? Precies één per activiteit.", en: "Who decides or signs off? Exactly one per activity." },
  { id: "RA", label: "R+A", nl: "Doet het werk én besluit zelf.", en: "Does the work and decides." },
  { id: "C", nl: "Wie moet vooraf meedenken?", en: "Who must be consulted beforehand?" },
  { id: "I", nl: "Wie hoort het achteraf?", en: "Who is informed afterwards?" },
];
const baIsA = l => l === "A" || l === "RA";
const baIsR = l => l === "R" || l === "RA";
// fix-37: schema voor het gesprek: antwoorden op ronde 1 én stakeholders. fix-40: citaat per stakeholder.
const BA_SH_GESPREK_SCHEMA = () => `{"ronde1": {${BA_RONDE1.map(v => `"${v.id}": "antwoord op '${v.nl}' in een of twee zinnen, of \"\" als niet besproken"`).join(", ")}}, "stakeholders": [{"citaat": "de letterlijke woorden van de gebruiker waarin deze stakeholder genoemd wordt", "naam": "tekst (mag leeg; rol is genoeg)", "rol": "tekst", "organisatie": "tekst", "soort": "stakeholder|klant|gebruiker", "categorie": "${BA_SH_CATEGORIEEN.join("|")}", "invloed": "laag|midden|hoog", "belang": "laag|midden|hoog", "behoeften": "tekst"}]}`;
const BA_SH_SCHEMA = `{"stakeholders": [{"naam": "tekst (mag leeg; rol is genoeg)", "rol": "tekst", "organisatie": "tekst", "soort": "stakeholder|klant|gebruiker", "categorie": "${BA_SH_CATEGORIEEN.join("|")}", "invloed": "laag|midden|hoog", "belang": "laag|midden|hoog", "behoeften": "tekst"}]}`;

// fix-40: herkent varianten van dezelfde stakeholder ("Initiatiefnemer" / "De initiatiefnemer (Dave)",
// "Collega die test" / "Testende collega", "Ontwikkelteam" / "het ontwikkelteam").
const BA_STOPWOORDEN = new Set(["de", "het", "een", "die", "dat", "van", "voor", "en", "of", "met", "in", "op", "bij", "the", "a", "an", "of", "for", "and", "who", "that"]);
function baShWoorden(tekst) {
  return (tekst || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9à-ÿ]+/g, " ").split(" ").filter(w => w && !BA_STOPWOORDEN.has(w));
}
function baWoordGelijk(a, b) { return a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))); }
function baShLijktOp(a, b) {
  const sleutels = x => [x.naam, x.rol].map(baShWoorden).filter(w => w.length > 0);
  return sleutels(a).some(wa => sleutels(b).some(wb => {
    const [klein, groot] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
    if (klein.join(" ") === groot.join(" ")) return true;
    if (klein.join("").length >= 5 && groot.join("").includes(klein.join(""))) return true;
    return klein.every(w => groot.some(g => baWoordGelijk(w, g)));
  }));
}
// fix-40: komt het citaat (grotendeels) voor in wat de gebruiker zei?
function baCitaatKlopt(citaat, gebruikersTekst) {
  const woorden = baShWoorden(citaat).filter(w => w.length > 2);
  if (woorden.length === 0) return false;
  const tekst = baShWoorden(gebruikersTekst);
  return woorden.filter(w => tekst.some(t => baWoordGelijk(w, t))).length >= Math.ceil(woorden.length * 0.6);
}

function baShNaam(s) { return (s.naam || "").trim() || (s.rol || "").trim() || "(zonder naam)"; }

function baNieuweStakeholder(v = {}) {
  return { id: crypto.randomUUID(), naam: "", rol: "", organisatie: "", soort: "stakeholder", categorie: "", invloed: "midden", belang: "midden", houding: "onbekend", behoeften: "", communicatie: "", raci: {}, laatstGeraadpleegd: "", sneeuwbalGesteld: false, sneeuwbalResultaat: "", ondersteuner: false, ronde: 1, ...v };
}

function baKwadrant(s) {
  const hoogInv = s.invloed !== "laag", hoogBel = s.belang !== "laag";
  if (hoogInv && hoogBel) return "nauw";
  if (hoogInv) return "tevreden";
  if (hoogBel) return "informeren";
  return "monitoren";
}
const BA_KWADRANT_NAAM = { nauw: { nl: "nauw betrekken", en: "manage closely" }, tevreden: { nl: "tevreden houden", en: "keep satisfied" }, informeren: { nl: "informeren", en: "keep informed" }, monitoren: { nl: "monitoren", en: "monitor" } };

// Controles op stakeholders en RACI-matrix. soort: "fout" (moet opgelost) of "open" (open punt).
function baStakeholderControles(data, lang) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const sh = data.stakeholders || [];
  const uit = [];
  if (sh.length === 0) return [{ soort: "open", tekst: t("Er zijn nog geen stakeholders vastgelegd.", "No stakeholders recorded yet.") }];
  BA_RACI_ACTIVITEITEN.forEach(a => {
    const letters = sh.map(s => s.raci?.[a.id] || "");
    const aantalA = letters.filter(baIsA).length;
    const aantalR = letters.filter(baIsR).length;
    if (aantalA !== 1) uit.push({ soort: "fout", tekst: `${a[lang]}: ${t(`precies één A nodig (nu ${aantalA})`, `exactly one A needed (now ${aantalA})`)}` });
    if (aantalR < 1) uit.push({ soort: "fout", tekst: `${a[lang]}: ${t("minstens één R nodig", "at least one R needed")}` });
    // fix-39: wie zijn eigen werk goedkeurt, is een open punt (soms bewust, bv. als één persoon alle rollen heeft).
    if (a.toets) sh.filter(s => s.raci?.[a.id] === "RA").forEach(s => uit.push({ soort: "open", tekst: `${a[lang]}: ${t(`${baShNaam(s)} doet het werk én keurt het zelf goed (R+A). Is dat bewust? Liever laat iemand anders besluiten.`, `${baShNaam(s)} does the work and approves it (R+A). Intentional? Preferably someone else decides.`)}` }));
  });
  sh.forEach(s => {
    if (!BA_RACI_ACTIVITEITEN.some(a => s.raci?.[a.id])) uit.push({ soort: "fout", tekst: `${baShNaam(s)}: ${t("heeft nog geen rol in de RACI-matrix", "has no role in the RACI matrix yet")}` });
    if (Object.values(s.raci || {}).includes("C") && !s.laatstGeraadpleegd) uit.push({ soort: "open", tekst: `${baShNaam(s)}: ${t("is C maar nog niet geraadpleegd", "is C but not yet consulted")}` });
    if (!s.sneeuwbalGesteld) uit.push({ soort: "open", tekst: `${baShNaam(s)}: ${t("sneeuwbalvraag nog niet gesteld", "snowball question not yet asked")}` });
  });
  if (!data.identificatie?.ronde2Gedaan) uit.push({ soort: "open", tekst: t("Ronde 2 (brainstorm met het projectteam) is nog niet gedaan.", "Round 2 (team brainstorm) not done yet.") });
  return uit;
}

function BaKeuze({ waarde, opties, lang, onChange, leeg }) {
  return (
    <select className="model-select ba-select" value={waarde} onChange={e => onChange(e.target.value)}>
      {leeg && <option value="">{leeg}</option>}
      {opties.map(o => typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.id} value={o.id}>{o[lang]}</option>)}
    </select>
  );
}

function BaStakeholderKaart({ s, lang, open, onToggle, onWijzig, onVerwijder, onNieuweReq }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const w = (veld, waarde) => onWijzig({ ...s, [veld]: waarde });
  return (
    <div className="ba-kaart">
      <div className="ba-kaart-kop" style={{ cursor: "pointer" }} onClick={onToggle}>
        <span>{open ? "▾" : "▸"}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong>{baShNaam(s)}</strong>
          <div className="session-meta">{BA_SH_SOORTEN.find(x => x.id === s.soort)?.[lang]}{s.categorie ? ` · ${s.categorie}` : ""} · {BA_KWADRANT_NAAM[baKwadrant(s)][lang]}</div>
        </div>
        {s.ondersteuner && <span className="session-badge">👍 {t("ondersteuner", "backer")}</span>}
        {s.sneeuwbalGesteld && <span className="session-badge">❄️ ✓</span>}
      </div>
      {open && (
        <div className="ba-kaart-body">
          <div className="ba-twee">
            <div><label className="ba-label">{t("Naam (optioneel, een rol is genoeg)", "Name (optional, a role is enough)")}</label><input className="input" value={s.naam} onChange={e => w("naam", e.target.value.slice(0, 200))} /></div>
            <div><label className="ba-label">{t("Rol", "Role")}</label><input className="input" value={s.rol} onChange={e => w("rol", e.target.value.slice(0, 200))} /></div>
          </div>
          <label className="ba-label">{t("Organisatie of afdeling", "Organisation or department")}</label>
          <input className="input" value={s.organisatie} onChange={e => w("organisatie", e.target.value.slice(0, 200))} />
          <div className="ba-twee">
            <div><label className="ba-label">{t("Soort", "Type")}</label><BaKeuze waarde={s.soort} opties={BA_SH_SOORTEN} lang={lang} onChange={v => w("soort", v)} /></div>
            <div><label className="ba-label">{t("Categorie", "Category")}</label><BaKeuze waarde={s.categorie} opties={BA_SH_CATEGORIEEN} lang={lang} leeg="–" onChange={v => w("categorie", v)} /></div>
          </div>
          <div className="ba-drie">
            <div><label className="ba-label">{t("Invloed", "Influence")}</label><BaKeuze waarde={s.invloed} opties={BA_NIVEAUS} lang={lang} onChange={v => w("invloed", v)} /></div>
            <div><label className="ba-label">{t("Belang", "Interest")}</label><BaKeuze waarde={s.belang} opties={BA_NIVEAUS} lang={lang} onChange={v => w("belang", v)} /></div>
            <div><label className="ba-label">{t("Houding", "Attitude")}</label><BaKeuze waarde={s.houding} opties={BA_HOUDINGEN} lang={lang} onChange={v => w("houding", v)} /></div>
          </div>
          <label className="ba-label">{t("Behoeften en zorgen (hieruit ontstaan requirements)", "Needs and concerns (requirements come from these)")}</label>
          <AutoGrow className="input-edit" value={s.behoeften} onChange={e => w("behoeften", e.target.value.slice(0, 5000))} />
          <label className="ba-label">{t("Communicatie: hoe en hoe vaak betrek je deze stakeholder?", "Communication: how and how often do you involve this stakeholder?")}</label>
          <AutoGrow className="input-edit" value={s.communicatie} onChange={e => w("communicatie", e.target.value.slice(0, 2000))} />
          <div className="ba-twee">
            <div>
              <label className="ba-label">{t("Laatst geraadpleegd op", "Last consulted on")}</label>
              <input className="input" type="date" value={s.laatstGeraadpleegd} onChange={e => w("laatstGeraadpleegd", e.target.value)} />
            </div>
            <div>
              <label className="ba-label">{t("Gevonden in ronde", "Found in round")}</label>
              <BaKeuze waarde={String(s.ronde)} opties={[{ id: "1", nl: "1 – eigen verkenning", en: "1 – own walkthrough" }, { id: "2", nl: "2 – brainstorm team", en: "2 – team brainstorm" }, { id: "3", nl: "3 – sneeuwbal", en: "3 – snowball" }]} lang={lang} onChange={v => w("ronde", Number(v))} />
            </div>
          </div>
          <label className="ba-check"><input type="checkbox" checked={s.sneeuwbalGesteld} onChange={e => w("sneeuwbalGesteld", e.target.checked)} />{t("Sneeuwbalvraag gesteld: 'Wie hoort hier nog meer bij?'", "Snowball question asked: 'Who else should be involved?'")}</label>
          {s.sneeuwbalGesteld && <><label className="ba-label">{t("Wat leverde die vraag op?", "What did it yield?")}</label><AutoGrow className="input-edit" value={s.sneeuwbalResultaat} onChange={e => w("sneeuwbalResultaat", e.target.value.slice(0, 2000))} /></>}
          <label className="ba-check"><input type="checkbox" checked={s.ondersteuner} onChange={e => w("ondersteuner", e.target.checked)} />{t("Ondersteuner: heeft de business case vooraf onderschreven", "Backer: has endorsed the business case in advance")}</label>
          <div className="input-row">
            {/* fix-36: requirement direct vanuit deze stakeholder, met deze stakeholder als bron */}
            <button className="btn btn-ghost btn-sm" onClick={onNieuweReq}>+ {t("Requirement van deze stakeholder", "Requirement from this stakeholder")}</button>
            <button className="btn btn-ghost btn-sm" onClick={onVerwijder}>🗑️ {t("Stakeholder verwijderen", "Delete stakeholder")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function BaMatrix({ stakeholders, lang }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const rijen = ["hoog", "midden", "laag"], kolommen = ["laag", "midden", "hoog"];
  const naam = id => BA_NIVEAUS.find(n => n.id === id)[lang];
  return (
    <div className="ba-matrix-wrap">
      <div className="ba-matrix-as-y">{t("Invloed", "Influence")} ↑</div>
      <div className="ba-matrix">
        {rijen.map(r => kolommen.map(k => {
          const kw = baKwadrant({ invloed: r, belang: k });
          return (
            <div key={r + k} className={`ba-matrix-cel kw-${kw}`}>
              <div className="ba-matrix-label">{t("Invloed", "Influence")} {naam(r).toLowerCase()} / {t("belang", "interest")} {naam(k).toLowerCase()} · {BA_KWADRANT_NAAM[kw][lang]}</div>
              {stakeholders.filter(s => s.invloed === r && s.belang === k).map(s => <span key={s.id} className="ba-chip">{baShNaam(s)}</span>)}
            </div>
          );
        }))}
      </div>
      <div className="ba-matrix-as-x">{t("Belang", "Interest")} →</div>
    </div>
  );
}

function BaRaci({ stakeholders, lang, onZet, aiAan, aiBezig, onVraagAi }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const [uitlegId, setUitlegId] = useState(null); // fix-39
  if (stakeholders.length === 0) return <p className="ba-hint">{t("Voeg eerst stakeholders toe.", "Add stakeholders first.")}</p>;
  return (
    <>
    <div className="ba-raci-legenda">
      {BA_RACI_LETTERS.map(l => <div key={l.id}><span className={`ba-raci-letter l-${l.id}`}>{l.label || l.id}</span> {l[lang]}</div>)}
    </div>
    <div className="ba-raci-scroll">
      <table className="oq-table ba-raci">
        <thead><tr><th>{t("Activiteit", "Activity")}</th>{stakeholders.map(s => <th key={s.id}>{baShNaam(s)}</th>)}</tr></thead>
        <tbody>
          {BA_RACI_ACTIVITEITEN.map(a => {
            const letters = stakeholders.map(s => s.raci?.[a.id] || "");
            const ok = letters.filter(baIsA).length === 1 && letters.some(baIsR);
            return (
              <tr key={a.id}>
                <td className={`ba-raci-act ${ok ? "" : "ba-raci-fout"}`}>
                  <div className="ba-raci-actkop">
                    <span>{ok ? "✓" : "⚠️"} {a[lang]}</span>
                    <button className="ba-raci-info" title={t("Wat betekenen R en A hier?", "What do R and A mean here?")} aria-expanded={uitlegId === a.id} onClick={() => setUitlegId(uitlegId === a.id ? null : a.id)}>ⓘ</button>
                    {aiAan && <button className="ba-raci-info" title={t("AI stelt de RACI-verdeling voor", "AI suggests the RACI assignment")} disabled={aiBezig} onClick={() => onVraagAi(a)}>{aiBezig === a.id ? "⏳" : "✨"}</button>}
                  </div>
                  {uitlegId === a.id && <div className="ba-raci-uitleg"><div><strong>R</strong> {a.r[lang]}</div><div><strong>A</strong> {a.a[lang]}</div></div>}
                </td>
                {stakeholders.map(s => (
                  <td key={s.id}>
                    <select className={`ba-raci-select l-${s.raci?.[a.id] || "leeg"}`} value={s.raci?.[a.id] || ""} onChange={e => onZet(s.id, a.id, e.target.value)}
                      title={(BA_RACI_LETTERS.find(l => l.id === s.raci?.[a.id]) || {})[lang] || ""}>
                      <option value="">–</option>
                      {BA_RACI_LETTERS.map(l => <option key={l.id} value={l.id} title={l[lang]}>{l.label || l.id}</option>)}
                    </select>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="ba-hint">R = Responsible · A = Accountable · C = Consulted · I = Informed. {t("Twijfel je wie R of A is? Klik op ⓘ bij de activiteit.", "Unsure who is R or A? Click ⓘ next to the activity.")}</p>
    </div>
    </>
  );
}

function BaStakeholdersStap({ project, lang, model, wijzigData, onGebruik }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const data = project.data;
  const sh = data.stakeholders;
  const [openId, setOpenId] = useState(null);
  const [voorstellen, setVoorstellen] = useState([]);
  const [antwoordVoorstellen, setAntwoordVoorstellen] = useState([]); // fix-37
  const [ai, setAi] = useState({ open: false, focus: null });
  const vraagAi = tekst => setAi(a => ({ open: true, focus: tekst ? { tekst, n: Date.now() } : a.focus }));
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState(null);

  const zetSh = nieuw => wijzigData(d => ({ ...d, stakeholders: d.stakeholders.map(x => x.id === nieuw.id ? nieuw : x) }));
  const voegToe = v => {
    const s = baNieuweStakeholder(v);
    wijzigData(d => ({ ...d, stakeholders: [...d.stakeholders, s].slice(0, 200) }));
    return s.id;
  };
  const verwijder = id => {
    if (!confirm(t("Deze stakeholder verwijderen, inclusief de RACI-letters?", "Delete this stakeholder, including its RACI letters?"))) return;
    wijzigData(d => ({ ...d, stakeholders: d.stakeholders.filter(x => x.id !== id) }));
  };
  const [reqMelding, setReqMelding] = useState(null);
  const nieuweReq = sh => {
    const titel = prompt(t(`Nieuwe requirement van ${baShNaam(sh)} — titel:`, `New requirement from ${baShNaam(sh)} — title:`), "");
    if (!titel || !titel.trim()) return;
    wijzigData(d => ({ ...d, requirements: [...d.requirements, baNieuweRequirement(d.requirements, { titel: titel.trim().slice(0, 300), bronStakeholders: [sh.id] })] }));
    setReqMelding(t(`Requirement toegevoegd met ${baShNaam(sh)} als bron. Je vindt hem bij de stap Requirements.`, `Requirement added with ${baShNaam(sh)} as source. Find it in the Requirements step.`));
    setTimeout(() => setReqMelding(null), 6000);
  };
  // fix-39: AI stelt per activiteit een RACI-verdeling voor.
  const [raciBezig, setRaciBezig] = useState(null);
  const [raciVoorstel, setRaciVoorstel] = useState(null);
  const vraagRaci = async a => {
    setRaciBezig(a.id); setFout(null); setRaciVoorstel(null);
    try {
      const lijst = sh.map((x, i) => `${i + 1}. ${baShNaam(x)}${x.categorie ? " (" + x.categorie + ")" : ""}${x.soort !== "stakeholder" ? " — " + x.soort : ""}`).join("\n");
      const sys = lang === "nl"
        ? `Je bent een ervaren business analist. Stel voor de activiteit "${a.nl}" een RACI-verdeling voor over de stakeholders van dit project. R = doet het werk: ${a.r.nl}. A = besluit of tekent af: ${a.a.nl}. Precies één A (of RA als dezelfde persoon het werk doet én besluit; alleen als er niemand anders is). Minstens één R. C = vooraf raadplegen, I = achteraf informeren, "" = geen rol. Gebruik alleen de genummerde stakeholders hieronder en baseer je uitsluitend op dit project. Antwoord uitsluitend met geldige JSON: {"toewijzing": [{"nr": 1, "letter": "R|A|RA|C|I|"}], "uitleg": "één of twee zinnen waarom"}`
        : `You are an experienced business analyst. Suggest a RACI assignment for the activity "${a.en}" over this project's stakeholders. R = does the work: ${a.r.en}. A = decides or signs off: ${a.a.en}. Exactly one A (or RA if the same person does the work and decides; only if nobody else can). At least one R. C = consulted, I = informed, "" = no role. Only use the numbered stakeholders below. Reply only with valid JSON: {"toewijzing": [{"nr": 1, "letter": "R|A|RA|C|I|"}], "uitleg": "one or two sentences why"}`;
      const { text, gebruik } = await callClaude({ model, system: sys, messages: [{ role: "user", content: `${baContext(project)}\n${t("Stakeholders", "Stakeholders")}:\n${lijst}` }], max_tokens: 4000 });
      onGebruik(gebruik, "stakeholders");
      const json = baParseJson(text);
      const letters = {};
      (Array.isArray(json.toewijzing) ? json.toewijzing : []).forEach(v => {
        const x = sh[Number(v?.nr) - 1];
        if (x && ["", "R", "A", "RA", "C", "I"].includes(v?.letter)) letters[x.id] = v.letter;
      });
      if (Object.keys(letters).length === 0) throw new Error(t("AI gaf geen bruikbare verdeling.", "AI gave no usable assignment."));
      setRaciVoorstel({ act: a, letters, uitleg: s(json.uitleg).slice(0, 1000) });
    } catch (e) { setFout(e.message); }
    setRaciBezig(null);
  };
  const neemRaciOver = () => {
    const { act, letters } = raciVoorstel;
    wijzigData(d => ({ ...d, stakeholders: d.stakeholders.map(x => (x.id in letters ? { ...x, raci: { ...x.raci, [act.id]: letters[x.id] } } : x)) }));
    setRaciVoorstel(null);
  };
  const zetRaci = (shId, actId, letter) => wijzigData(d => ({ ...d, stakeholders: d.stakeholders.map(x => x.id === shId ? { ...x, raci: { ...x.raci, [actId]: letter } } : x) }));
  const zetIdent = (veld, waarde) => wijzigData(d => ({ ...d, identificatie: { ...d.identificatie, [veld]: waarde } }));
  const zetRonde1 = (id, waarde) => wijzigData(d => ({ ...d, identificatie: { ...d.identificatie, ronde1: { ...d.identificatie.ronde1, [id]: waarde } } }));

  const s = v => (typeof v === "string" ? v.trim() : "");
  const ontvangVoorstellen = (json, uitGesprek = false) => {
    const gebruikersTekst = (data.gesprekken.stakeholders || []).filter(b => b.rol !== "ai").map(b => b.tekst).join("\n");
    const ruw = (Array.isArray(json.stakeholders) ? json.stakeholders : []).slice(0, 25);
    const lijst = ruw.filter(v => !uitGesprek || baCitaatKlopt(s(v?.citaat), gebruikersTekst)).map(v => ({
      id: crypto.randomUUID(),
      waarde: {
        naam: s(v?.naam).slice(0, 200), rol: s(v?.rol).slice(0, 200), organisatie: s(v?.organisatie).slice(0, 200),
        soort: BA_SH_SOORTEN.some(x => x.id === v?.soort) ? v.soort : "stakeholder",
        categorie: BA_SH_CATEGORIEEN.includes(v?.categorie) ? v.categorie : "",
        invloed: BA_NIVEAUS.some(x => x.id === v?.invloed) ? v.invloed : "midden",
        belang: BA_NIVEAUS.some(x => x.id === v?.belang) ? v.belang : "midden",
        behoeften: s(v?.behoeften).slice(0, 5000),
      },
      citaat: s(v?.citaat).slice(0, 300),
    })).filter(v => (v.waarde.naam || v.waarde.rol) && !sh.some(x => baShLijktOp(x, v.waarde)))
      .filter((v, i, alle) => !alle.slice(0, i).some(w => baShLijktOp(w.waarde, v.waarde)));
    // fix-37: antwoorden op de vragen van ronde 1 (alleen als het voorstel iets toevoegt)
    const r1 = json && typeof json.ronde1 === "object" && json.ronde1 ? json.ronde1 : {};
    const antwoorden = BA_RONDE1.map(v => ({ id: crypto.randomUUID(), vraag: v, tekst: s(r1[v.id]).slice(0, 2000) }))
      .filter(a => a.tekst && !(data.identificatie.ronde1[a.vraag.id] || "").toLowerCase().includes(a.tekst.toLowerCase()));
    if (json && json.ronde1) setAntwoordVoorstellen(antwoorden);
    setVoorstellen(lijst);
    if (lijst.length === 0 && (!json?.ronde1 || antwoorden.length === 0)) setFout(t("AI vond geen nieuwe stakeholders of antwoorden.", "AI found no new stakeholders or answers."));
  };
  // fix-37: een antwoord overnemen vult het veld aan; bestaande tekst blijft staan.
  const neemAntwoordOver = a => {
    wijzigData(d => {
      const oud = (d.identificatie.ronde1[a.vraag.id] || "").trim();
      const nieuw = (oud ? `${oud}\n${a.tekst}` : a.tekst).slice(0, 2000);
      return { ...d, identificatie: { ...d.identificatie, ronde1: { ...d.identificatie.ronde1, [a.vraag.id]: nieuw } } };
    });
    setAntwoordVoorstellen(l => l.filter(x => x.id !== a.id));
  };
  const neemAllesOver = () => {
    antwoordVoorstellen.forEach(neemAntwoordOver);
    voorstellen.forEach(v => voegToe({ ...v.waarde, ronde: 1 }));
    setVoorstellen([]); setAntwoordVoorstellen([]);
  };

  const vergeten = async () => {
    setBezig(true); setFout(null);
    try {
      const sys = lang === "nl"
        ? `Je bent een ervaren business analist. Stel stakeholders voor die bij dit project vaak vergeten worden, zoals beheer, security officer, privacy officer, ketenpartners, leveranciers, de ondernemingsraad en mensen die de gegevens indirect gebruiken. Stel alleen rollen voor die nog niet in de lijst staan en die bij dit project passen. Baseer je uitsluitend op dit project; ervaringen uit andere projecten in de tekst zijn geen stakeholders van dit project. Geef per stakeholder een rol; een naam is niet nodig. Antwoord uitsluitend met geldige JSON volgens dit schema:\n${BA_SH_SCHEMA}`
        : `You are an experienced business analyst. Suggest stakeholders often forgotten in this project (operations, security officer, privacy officer, chain partners, suppliers, works council, indirect data users). Only roles not yet listed and fitting this project. Reply only with valid JSON:\n${BA_SH_SCHEMA}`;
      const notities = BA_RONDE1.map(v => data.identificatie.ronde1[v.id] ? `${v.nl}: ${data.identificatie.ronde1[v.id]}` : "").filter(Boolean).join("\n");
      const { text, gebruik } = await callClaude({ model, system: sys, messages: [{ role: "user", content: `${baContext(project)}\n${notities}` }], max_tokens: 6000 });
      onGebruik(gebruik, "stakeholders");
      ontvangVoorstellen(baParseJson(text));
    } catch (e) { setFout(e.message); }
    setBezig(false);
  };

  const aantalVoorstellen = voorstellen.length + antwoordVoorstellen.length;
  const voorstellenKaarten = (
    <div className="ba-ai-voorstellen">
      <div className="doc-section-title">✨ {t("Voorstellen van AI", "AI proposals")} ({aantalVoorstellen})</div>
      {aantalVoorstellen > 1 && <button className="btn btn-ghost btn-sm" style={{ marginBottom: ".6rem" }} onClick={neemAllesOver}>{t("Alles overnemen", "Accept all")}</button>}
      {antwoordVoorstellen.map(a => (
        <BaVoorstelKaart key={a.id} lang={lang} titel={a.vraag[lang]} inhoud={a.tekst}
          onOvernemen={() => neemAntwoordOver(a)}
          onNegeren={() => setAntwoordVoorstellen(l => l.filter(x => x.id !== a.id))} />
      ))}
      {voorstellen.map(v => (
        <BaVoorstelKaart key={v.id} lang={lang} titel={baShNaam(v.waarde)}
          inhoud={`${BA_SH_SOORTEN.find(x => x.id === v.waarde.soort)[lang]}${v.waarde.categorie ? " · " + v.waarde.categorie : ""} · ${t("invloed", "influence")} ${v.waarde.invloed} · ${t("belang", "interest")} ${v.waarde.belang}${v.waarde.behoeften ? "\n" + v.waarde.behoeften : ""}${v.citaat ? "\n" + t("Jij zei", "You said") + ": “" + v.citaat + "”" : ""}`}
          onOvernemen={() => { voegToe({ ...v.waarde, ronde: 1 }); setVoorstellen(l => l.filter(x => x.id !== v.id)); }}
          onNegeren={() => setVoorstellen(l => l.filter(x => x.id !== v.id))} />
      ))}
    </div>
  );

  const controles = baStakeholderControles(data, lang);
  const fouten = controles.filter(c => c.soort === "fout"), open = controles.filter(c => c.soort === "open");

  return (
    <div>
      <BaAiBalk lang={lang} project={project} onOpen={() => setAi(a => ({ ...a, open: true }))} />
      <div className="doc-section">
        <div className="doc-section-title">🔎 {t("Identificeren in drie rondes", "Identify in three rounds")}</div>
        <p className="ba-hint" style={{ marginTop: 0 }}><strong>{t("Ronde 1", "Round 1")}</strong> — {t("loop zelf de scope en het proces door met deze zes vragen. Noteer wie er bij je opkomt.", "walk through the scope and process yourself with these six questions. Note who comes to mind.")}</p>
        {BA_RONDE1.map(v => (
          <div key={v.id}>
            <label className="ba-label ba-label-ai"><span>{v[lang]} <span className="ba-vb">({t("bv.", "e.g.")} {v.vb})</span></span><BaVraagAi lang={lang} project={project} onClick={() => vraagAi(v[lang])} /></label>
            <AutoGrow className="input-edit" value={data.identificatie.ronde1[v.id] || ""} onChange={e => zetRonde1(v.id, e.target.value.slice(0, 2000))} />
          </div>
        ))}
        <p className="ba-hint"><strong>{t("Ronde 2", "Round 2")}</strong> — {t("brainstorm met het projectteam.", "brainstorm with the project team.")}</p>
        <label className="ba-check"><input type="checkbox" checked={!!data.identificatie.ronde2Gedaan} onChange={e => zetIdent("ronde2Gedaan", e.target.checked)} />{t("Brainstorm met het projectteam gedaan", "Team brainstorm done")}</label>
        {data.identificatie.ronde2Gedaan && <AutoGrow className="input-edit" placeholder={t("Wat leverde de brainstorm op?", "What did the brainstorm yield?")} value={data.identificatie.ronde2Notities || ""} onChange={e => zetIdent("ronde2Notities", e.target.value.slice(0, 4000))} />}
        <p className="ba-hint"><strong>{t("Ronde 3", "Round 3")}</strong> — {t("vraag elke stakeholder: 'Wie hoort hier nog meer bij?'. Vink dat per stakeholder af; het projectdashboard toont bij wie het nog openstaat.", "ask each stakeholder: 'Who else should be involved?'. Tick it per stakeholder; the dashboard shows where it is still open.")}</p>
      </div>

      <BaAiGesprek
        stap={{ id: "stakeholders", naam: { nl: "Stakeholders", en: "Stakeholders" } }}
        vragen={[...BA_RONDE1.map(v => v[lang]), t("Wie heb je nog niet genoemd die wel geraakt wordt of mee beslist?", "Who have you not mentioned yet who is affected or co-decides?")]}
        schema={BA_SH_GESPREK_SCHEMA()}
        instructie={t("Stakeholders: neem alleen stakeholders op die de gebruiker zelf in dit gesprek noemt voor dit project. Niet uit voorbeelden, niet uit vragen van de analist en niet uit andere projecten. Elke rol of persoon maar één keer: voeg varianten samen (bv. 'initiatiefnemer' en 'de initiatiefnemer (Dave)'). Sla stakeholders over die al in de projectcontext staan. Zet bij elke stakeholder in 'citaat' de letterlijke woorden van de gebruiker; kun je die niet vinden, laat de stakeholder dan weg.", "Stakeholders: only include stakeholders the user mentions in this conversation for this project. Not from examples, the analyst's questions or other projects. Each role or person once: merge variants. Skip stakeholders already in the project context. Put the user's literal words in 'citaat'; if you cannot find them, leave the stakeholder out.")}
        project={project} model={model} lang={lang}
        berichten={data.gesprekken.stakeholders || []}
        setBerichten={fn => wijzigData(d => ({ ...d, gesprekken: { ...d.gesprekken, stakeholders: fn(d.gesprekken.stakeholders || []) } }))}
        onGebruik={g => onGebruik(g, "stakeholders")}
        onVoorstellen={json => ontvangVoorstellen(json, true)}
        open={ai.open} focus={ai.focus} onSluit={() => setAi({ open: false, focus: null })}
      >
        {aantalVoorstellen > 0 && voorstellenKaarten}
      </BaAiGesprek>

      <div className="doc-section">
        <div className="doc-section-title">👥 {t("Stakeholders", "Stakeholders")} ({sh.length})</div>
        {sh.length === 0 && <p className="ba-hint" style={{ marginTop: 0 }}>{t("Nog geen stakeholders. Voeg ze toe, of gebruik het AI-gesprek.", "No stakeholders yet. Add them, or use the AI conversation.")}</p>}
        {sh.map(x => <BaStakeholderKaart key={x.id} s={x} lang={lang} open={openId === x.id} onToggle={() => setOpenId(openId === x.id ? null : x.id)} onWijzig={zetSh} onVerwijder={() => verwijder(x.id)} onNieuweReq={() => nieuweReq(x)} />)}
        <div className="input-row">
          <button className="add-row-btn" style={{ marginTop: 0 }} onClick={() => setOpenId(voegToe())}>+ {t("Stakeholder toevoegen", "Add stakeholder")}</button>
          {!project.vertrouwelijk && <button className="btn btn-ghost btn-sm" disabled={bezig} onClick={vergeten}>{bezig ? "⏳" : "✨"} {t("Stel vergeten stakeholders voor", "Suggest forgotten stakeholders")}</button>}
        </div>
        {fout && <div className="ba-fout">{fout}</div>}
        {reqMelding && <div className="ba-melding" style={{ marginTop: ".6rem" }}>{reqMelding}</div>}
      </div>

      {!ai.open && aantalVoorstellen > 0 && <div className="doc-section">{voorstellenKaarten}</div>}

      <div className="doc-section">
        <div className="doc-section-title">🧭 {t("Invloed/belang-matrix", "Influence/interest grid")}</div>
        <BaMatrix stakeholders={sh} lang={lang} />
        <p className="ba-hint">{t("Pas invloed en belang aan op de kaart van een stakeholder.", "Change influence and interest on a stakeholder's card.")}</p>
      </div>

      <div className="doc-section">
        <div className="doc-section-title">📋 {t("RACI-matrix", "RACI matrix")}</div>
        <BaRaci stakeholders={sh} lang={lang} onZet={zetRaci} aiAan={!project.vertrouwelijk} aiBezig={raciBezig} onVraagAi={vraagRaci} />
        {raciVoorstel && (
          <BaVoorstelKaart lang={lang} titel={`${t("RACI voor", "RACI for")} ${raciVoorstel.act[lang]}`}
            inhoud={`${sh.filter(x => raciVoorstel.letters[x.id]).map(x => `${baShNaam(x)}: ${raciVoorstel.letters[x.id] === "RA" ? "R+A" : raciVoorstel.letters[x.id]}`).join("\n")}${raciVoorstel.uitleg ? "\n\n" + raciVoorstel.uitleg : ""}`}
            onOvernemen={neemRaciOver} onNegeren={() => setRaciVoorstel(null)} />
        )}
      </div>

      <div className="doc-section">
        <div className="doc-section-title">✅ {t("Controles", "Checks")}</div>
        {controles.length === 0
          ? <p className="ba-ok">✓ {t("Alles in orde: elke activiteit heeft één A en minstens één R, iedereen heeft een rol, en alle C's en sneeuwbalvragen zijn afgerond.", "All good.")}</p>
          : <>
              {fouten.map((c, i) => <div key={"f" + i} className="ba-controle fout">⚠️ {c.tekst}</div>)}
              {open.map((c, i) => <div key={"o" + i} className="ba-controle open">○ {c.tekst}</div>)}
            </>}
      </div>
    </div>
  );
}
