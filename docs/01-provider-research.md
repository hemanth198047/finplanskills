# Provider research (as of 12 Dec 2026)

Everything here comes from public pages found during research. Anything I could not confirm is marked **unverified**. Check with each provider before committing.

## India — Account Aggregator (AA) framework

- **What it is:** an RBI-regulated, consent-based way to share financial data. The user approves in an AA app; data flows from the bank (FIP) through the AA to the requester (FIU), encrypted for the FIU. Sahamati describes the onboarding path for FIUs and FIPs.
  - https://sahamati.org.in/?p=3007
- **Who can be an FIU:** entities regulated by RBI, SEBI, IRDAI or PFRDA.
  - https://sahamati.org.in/?p=3007 · https://docs.setu.co/data/account-aggregator/licenses-and-go-live/licenses
- **Consequence for this app:** a household app without such a licence cannot simply sign up as an FIU. Options: obtain a licence, or partner with a regulated FIU (described in a secondary source, https://ecorpit.com/account-aggregator-integration-fintech-builders-2026/ — **unverified**, confirm with Sahamati or a TSP).
- **TSPs that supply FIU modules:** Setu, Finvu, Anumati (Perfios), Onemoney / MoneyOne, Protean, FinBox.
  - Sandboxes: Finvu https://finvu.github.io/sandbox · Setu https://docs.setu.co/data/account-aggregator/v1 · Anumati and Onemoney via Sahamati's list.
- **Data types:** RBI directions list deposits (savings, fixed, recurring, current), mutual funds, equities, ETFs, bonds, and similar.
  - https://rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=12936
  - Which institutions share which fields (loans, credit cards, EMI schedules) is **unverified** and must be checked per institution.
- **Scale:** government data cites 989 FIUs live and about 284.6 million linked accounts (Mar 2026). https://financialservices.gov.in/account-aggregator-framework
- **Costs and approval time:** not publicly published. **Unverified.** Request quotes.
- **Privacy law:** one report says the DPDP regime is slated to go live in May 2027 (https://india.entrepreneur.com/?p=101740, **unverified**). Get legal review for minors' data and consent records.
- **Fallback in the app:** CSV/OFX/QIF statement import, then manual entry.

## US / Canada / UK / EU

| Provider | Notes | Source |
|---|---|---|
| Plaid | Strong in US/Canada; also UK/EU; usage-based, production pricing sales-led | https://www.openbankingtracker.com/api-aggregators/compare |
| TrueLayer | UK/EU, PSD2-native | https://dev.to/johnfrandsen/plaid-alternatives-in-europe-a-psd2-developers-comparison-for-2026-3gak |
| Tink | EU, Visa-owned | same |
| Yapily, Salt Edge, Enable Banking | broad European / multi-region coverage | https://openbankingtracker.com/blog/best-open-banking-api-providers-developers-2026 |
| GoCardless Bank Account Data | reported **closed to new customers** (**unverified**; check before planning around it) | same tracker |

## Rules we follow regardless of provider

No scraping, no browser automation, no collection of bank passwords, PINs, card codes or OTPs. Authentication always happens at the provider or bank. We store only provider-issued, encrypted, short-lived tokens, and only for the data types the user approved.
