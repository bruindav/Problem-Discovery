// fix-32: AI-gesprek per stap en AI-voorstellen (B7 van het ontwerp).
// - AI stelt de vragen uit de vragenset van de stap, één voor één, en vraagt door bij vage antwoorden.
// - 'Voorstellen maken' zet het gesprek om in voorstellen per veld; niets wordt opgeslagen zonder 'Overnemen'.
// - Bij elk AI-antwoord staan model, tokens en kosten (REQ-006).
// - Bij een vertrouwelijk project is het AI-gesprek uitgeschakeld (REQ-005).
// fix-33: ruimere max_tokens, omdat het denkwerk van het model meetelt (anders bleef er geen tekst over).

const BA_MAX_BERICHTEN = 60;

// Korte samenvatting van het project tot nu toe, zodat AI niet opnieuw vraagt wat al bekend is.
function baContext(project) {
  const d = project.data || {};
  const doel = d.doel || {};
  const regels = [
    `Project: ${project.naam}`,
    project.omschrijving ? `Omschrijving: ${project.omschrijving}` : "",
    doel.waarom ? `Waarom goedgekeurd: ${doel.waarom}` : "",
    doel.doelenEnRendement ? `Doelen en rendement: ${doel.doelenEnRendement}` : "",
    doel.succesVraag ? `Wanneer een succes: ${doel.succesVraag}` : "",
    ...(doel.kerndoelen || []).map((k, i) => `Kerndoel ${i + 1}: ${k.omschrijving} (succesmaat: ${k.succesmaat || "-"}, nulmeting: ${k.nulmeting || "-"}, streefwaarde: ${k.streefwaarde || "-"})`),
    ...(d.stakeholders || []).map(s => `Stakeholder: ${s.naam || s.rol} (${s.soort}, ${s.categorie || "-"})`),
  ].filter(Boolean);
  return regels.join("\n").slice(0, 6000);
}

function baSchatKosten(model, tekst) {
  const inTok = Math.ceil((tekst || "").length / 4) + 400;
  return calcCostEur(model, inTok, 300);
}

function baParseJson(tekst) {
  const start = tekst.indexOf("{");
  const eind = tekst.lastIndexOf("}");
  if (start < 0 || eind < start) throw new Error("De AI gaf geen JSON terug.");
  return JSON.parse(sanitizeJsonText(tekst.slice(start, eind + 1)));
}

function BaGebruikRegel({ gebruik }) {
  if (!gebruik) return null;
  const naam = gebruik.model.includes("sonnet") ? "Sonnet" : "Haiku";
  return <div className="ba-gebruik">{naam} · {(gebruik.inputTokens + gebruik.outputTokens).toLocaleString("nl-NL")} tokens · {formatEuro(gebruik.kostenEur)}</div>;
}

// Algemeen AI-gesprek voor één stap.
// props: stap {id, naam}, vragen [tekst], schema (tekst), project, model, lang,
//        berichten, setBerichten(fn), onGebruik(gebruik), onVoorstellen(obj)
function BaAiGesprek({ stap, vragen, schema, project, model, lang, berichten, setBerichten, onGebruik, onVoorstellen }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const [open, setOpen] = useState(false);
  const [invoer, setInvoer] = useState("");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState(null);
  const eindRef = useRef(null);

  useEffect(() => { if (open) eindRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [berichten.length, open]);

  if (project.vertrouwelijk) {
    return <div className="ba-ai-uit">🔒 {t("Vertrouwelijk project: het AI-gesprek staat uit. Er gaat geen tekst naar de AI.", "Confidential project: the AI conversation is off. No text is sent to the AI.")}</div>;
  }

  const systeem = (lang === "nl"
    ? `Je bent een ervaren business analist. Je helpt bij de stap "${stap.naam.nl}" van een business analyse.
Projectcontext tot nu toe:
${baContext(project)}

Stel de volgende vragen één voor één, in je eigen woorden en in logische volgorde:
${vragen.map((v, i) => `${i + 1}. ${v}`).join("\n")}

Regels:
- Elk bericht is kort: maximaal 3 zinnen en precies één vraag.
- Vraag niet opnieuw wat al in de projectcontext staat.
- Is een antwoord vaag (woorden als snel, veel, tijdig, zou, misschien, goed), vraag dan door naar een getal, termijn of concreet voorbeeld.
- Verzin geen feiten of getallen.
- Zijn alle vragen beantwoord, zeg dan dat de gebruiker op 'Voorstellen maken' kan klikken.
- Schrijf in het Nederlands.`
    : `You are an experienced business analyst helping with the step "${stap.naam.en}" of a business analysis.
Project context so far:
${baContext(project)}

Ask the following questions one at a time, in your own words:
${vragen.map((v, i) => `${i + 1}. ${v}`).join("\n")}

Rules: keep each message short (max 3 sentences, exactly one question); do not ask what is already in the context; if an answer is vague, ask for a number, deadline or concrete example; do not invent facts; when all questions are answered, tell the user to click 'Make proposals'. Write in English.`);

  const naarApi = lijst => {
    const m = lijst.map(b => ({ role: b.rol === "ai" ? "assistant" : "user", content: b.tekst }));
    return [{ role: "user", content: t("Start het gesprek.", "Start the conversation.") }, ...m];
  };

  const vraagAi = async lijst => {
    setBezig(true); setFout(null);
    try {
      const { text, gebruik } = await callClaude({ model, system: systeem, messages: naarApi(lijst), max_tokens: 4000 });
      onGebruik(gebruik);
      setBerichten(() => [...lijst, { rol: "ai", tekst: text, gebruik }].slice(-BA_MAX_BERICHTEN));
    } catch (e) { setFout(e.message); }
    setBezig(false);
  };

  const start = () => { setOpen(true); if (berichten.length === 0) vraagAi([]); };
  const verstuur = () => {
    const tekst = invoer.trim();
    if (!tekst) return;
    const lijst = [...berichten, { rol: "gebruiker", tekst: tekst.slice(0, 4000) }];
    setBerichten(() => lijst);
    setInvoer("");
    vraagAi(lijst);
  };

  const maakVoorstellen = async () => {
    setBezig(true); setFout(null);
    try {
      const transcript = berichten.map(b => `${b.rol === "ai" ? "Analist" : "Gebruiker"}: ${b.tekst}`).join("\n");
      const sys = (lang === "nl"
        ? `Zet het gesprek om in voorstellen voor de stap "${stap.naam.nl}". Antwoord uitsluitend met geldige JSON volgens dit schema, zonder toelichting:\n${schema}\nGebruik alleen informatie uit het gesprek. Laat een veld leeg ("") als het niet besproken is. Verzin geen getallen.`
        : `Turn the conversation into proposals for the step "${stap.naam.en}". Reply only with valid JSON following this schema, without explanation:\n${schema}\nOnly use information from the conversation. Leave a field empty ("") if not discussed. Do not invent numbers.`);
      const { text, gebruik } = await callClaude({ model, system: sys, messages: [{ role: "user", content: transcript.slice(0, 30000) }], max_tokens: 8000 });
      onGebruik(gebruik);
      onVoorstellen(baParseJson(text), gebruik);
    } catch (e) { setFout(e.message); }
    setBezig(false);
  };

  return (
    <div className="ba-ai">
      <div className="ba-ai-kop">
        <span className="ba-ai-label">AI</span>
        <div style={{ flex: 1 }}>
          <strong>{t("AI-gesprek voor deze stap", "AI conversation for this step")}</strong>
          <div className="ba-hint" style={{ marginTop: ".15rem" }}>{t("AI stelt de vragen van deze stap, denkt mee en doet voorstellen. Geschatte kosten per AI-antwoord:", "AI asks this step's questions, thinks along and makes proposals. Estimated cost per AI answer:")} ± {formatEuro(baSchatKosten(model, systeem))}</div>
        </div>
        {!open
          ? <button className="btn btn-primary btn-sm" onClick={start}>{berichten.length ? t("Gesprek tonen", "Show conversation") : t("AI-gesprek starten", "Start AI conversation")}</button>
          : <button className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>{t("Inklappen", "Collapse")}</button>}
      </div>
      {open && (
        <div className="ba-ai-body">
          {berichten.map((b, i) => (
            <div key={i} className={`msg ${b.rol === "ai" ? "assistant" : "user"}`}>
              <div className="msg-group">
                <div className="msg-bubble ba-bubble">{b.tekst}</div>
                {b.rol === "ai" && <BaGebruikRegel gebruik={b.gebruik} />}
              </div>
            </div>
          ))}
          {bezig && <div className="msg assistant"><div className="msg-bubble ba-bubble"><div className="typing"><div className="dot" /><div className="dot" /><div className="dot" /></div></div></div>}
          {fout && <div className="ba-fout">{t("Er ging iets mis:", "Something went wrong:")} {fout}</div>}
          <div className="inline-input-row" style={{ marginTop: ".4rem" }}>
            <textarea className="chat-textarea" rows={2} value={invoer} disabled={bezig} placeholder={t("Typ je antwoord...", "Type your answer...")} onChange={e => setInvoer(e.target.value)} />
            <button className="send-btn" onClick={verstuur} disabled={bezig || !invoer.trim()} title={t("Versturen", "Send")}>↑</button>
          </div>
          <div className="input-row">
            <button className="btn btn-primary btn-sm" onClick={maakVoorstellen} disabled={bezig || berichten.filter(b => b.rol === "gebruiker").length === 0}>✨ {t("Voorstellen maken", "Make proposals")}</button>
            {berichten.length > 0 && <button className="btn btn-ghost btn-sm" disabled={bezig} onClick={() => { if (confirm(t("Gesprek wissen en opnieuw beginnen?", "Clear conversation and start again?"))) { setBerichten(() => []); vraagAi([]); } }}>↺ {t("Opnieuw beginnen", "Start again")}</button>}
          </div>
          <div ref={eindRef} />
        </div>
      )}
    </div>
  );
}

// Voorstelkaart: Overnemen of Negeren. 'Aanpassen' = overnemen en daarna in het veld bewerken.
function BaVoorstelKaart({ titel, inhoud, lang, onOvernemen, onNegeren }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  return (
    <div className="ba-voorstel">
      <div className="ba-voorstel-titel">✨ {titel}</div>
      <div className="ba-voorstel-inhoud">{inhoud}</div>
      <div className="comment-actions">
        <button className="btn btn-primary btn-sm" onClick={onOvernemen}>{t("Overnemen", "Accept")}</button>
        <button className="btn btn-ghost btn-sm" onClick={onNegeren}>{t("Negeren", "Ignore")}</button>
      </div>
    </div>
  );
}
