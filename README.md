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
