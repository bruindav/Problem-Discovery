// fix-33: verborgen testoverzicht. Lang drukken (of Enter ingedrukt houden) op het
// fixnummer in het menu toont per fix de tests die zijn gemaakt of aangepast.
// Bron: config/tests.json. De tests zelf staan in de map e2e/ (Playwright).

// Geeft props voor een element dat na 700 ms indrukken onLang() aanroept.
function useLangDrukken(onLang, ms = 700) {
  const timer = useRef(null);
  const stop = () => { clearTimeout(timer.current); timer.current = null; };
  return {
    onPointerDown: () => { stop(); timer.current = setTimeout(() => { timer.current = null; onLang(); }, ms); },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
    onContextMenu: e => e.preventDefault(),
    onKeyDown: e => { if (e.key === "Enter" && e.repeat) { e.preventDefault(); stop(); onLang(); } },
  };
}

function Testoverzicht({ onSluit, lang }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const [overzicht, setOverzicht] = useState(null);
  const [fout, setFout] = useState(null);
  const huidig = APP_BUILD.split(" ")[0];
  useEffect(() => {
    fetch("config/tests.json", { cache: "no-store" }).then(r => r.json()).then(setOverzicht).catch(e => setFout(e.message));
  }, []);
  return (
    <div className="ba-modal-backdrop" onClick={onSluit}>
      <div className="to-modal" onClick={e => e.stopPropagation()}>
        <button className="btn-icon to-sluit" onClick={onSluit} title={t("Sluiten", "Close")}>✕</button>
        <h2 className="to-titel">🧪 {t("Testoverzicht", "Test overview")}</h2>
        <p className="to-intro">{t("Per fix de tests die zijn gemaakt of aangepast. Je bekijkt nu", "Per fix the tests that were added or changed. You are viewing")} <strong>{huidig}</strong>.</p>
        {fout && <div className="ba-fout">{fout}</div>}
        {!overzicht && !fout && <p className="ba-hint"><span className="spinner" />{t("Laden...", "Loading...")}</p>}
        {overzicht?.fixes.map(f => (
          <div key={f.fix} className={`to-fix ${f.fix === huidig ? "huidig" : ""}`}>
            <div className="to-fix-kop">
              <span className="to-fix-nr">{f.fix}</span>
              <span className="to-datum">{f.datum}</span>
              {f.fix === huidig && <span className="to-deze">{t("deze versie", "this version")}</span>}
            </div>
            <div className="to-omschrijving">{f.omschrijving}</div>
            {f.groepen.map(g => (
              <div key={g.bestand} className="to-groep">
                <span className="to-type">{g.type}</span>
                <div className="to-bestand">
                  <a href={overzicht.repo + g.bestand} target="_blank" rel="noopener noreferrer">{g.bestand} ↗</a>
                  <span className="to-status">{g.status}</span>
                </div>
                <ul>{g.tests.map(tt => <li key={tt}>{tt}</li>)}</ul>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
