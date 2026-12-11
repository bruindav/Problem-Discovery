# Problem-Discovery
Helping bussinessowner with getting clear a request/ problem

## Tests (fix-33)
De Playwright-tests (end-to-end) staan in de map `e2e/`. Firebase, de AI en de CDN's worden daarin nagebootst, dus er is geen inlog of API-tegoed nodig.

```
cd e2e
npm install
npx playwright install chromium
npx playwright test
```

In de app zie je per fix welke tests erbij horen: open het menu (☰) en houd het fixnummer onderaan lang ingedrukt. De lijst staat in `config/tests.json`.

## AI-account (fix-42)

Iedere gebruiker kiest in het menu bij **AI-account** wie de AI-vragen betaalt. De keuze en een eventuele sleutel staan alleen op dat apparaat (localStorage), nooit in Firestore.

| Keuze | Hoe het loopt |
| --- | --- |
| Claude via de app | Via de Worker (`/api/claude`) met het secret `ANTHROPIC_API_KEY`. Alleen voor de adressen in het secret `OWNER_EMAILS`. |
| Claude met eigen sleutel | Rechtstreeks van de browser naar Anthropic. |
| OpenAI | Via het doorgeefluik `/api/relay?doel=openai`; de sleutel gaat mee in de header `X-AI-Key` en wordt niet bewaard. |
| Azure OpenAI | Via `/api/relay?doel=azure&host=<naam>.openai.azure.com`; alleen Azure OpenAI-adressen zijn toegestaan. |
| Microsoft 365 Copilot | Rechtstreeks naar Microsoft Graph (`/beta/copilot`, preview) na aanmelden met MSAL. |

**Secret OWNER_EMAILS** (Cloudflare > Workers & Pages > problem-discovery > Settings > Variables and Secrets): komma-gescheiden e-mailadressen die het account van de app mogen gebruiken. Zonder dit secret geldt `ALLOWED_EMAILS`, zoals vóór fix-42.

**Copilot** vraagt per organisatie een app-registratie in Microsoft Entra: type Single-page application, redirect-URI `https://<app-adres>/msal-redirect.html`, gedelegeerde Graph-rechten `Sites.Read.All`, `Mail.Read`, `People.Read.All`, `OnlineMeetingTranscript.Read.All`, `Chat.Read`, `ChannelMessage.Read.All`, `ExternalItem.Read.All`, met toestemming van de beheerder. De gebruiker heeft een Microsoft 365 Copilot-licentie nodig. Client-ID en tenant vul je in bij AI-account.
