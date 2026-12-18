# UI/UX, Responsive Accessibility & Localization Audit

**Routes Audited:** `/`, `/prices`, `/compare`, `/crops`, `/more`, `/complaints`, `/settings`, `/privacy`, `/terms`, `/disclosures`  
**Viewports Verified (Headless Chromium):** Mobile (`360x800`), Tablet (`768x1024`), Desktop (`1440x900`)

## 1. Key Remediation Changes

- **Zero Tablet Overflow**: Playwright audit caught a `35px` horizontal overflow across all routes at `768px` (`md` breakpoint) caused by wide navigation labels + icons + utility controls in `Header.tsx`. Compacted `md` header spacing and deferred nav icons to `lg:` (`1024px+`), reducing `overflowPx` to **0** across all 30 viewport/route checks.
- **Unconditional Farmer Return Calculator**: Decoupled `<section data-testid="selling-return-calculator">` in `MandiComparison.tsx` from comparison row availability so farmers can calculate gross selling amount, freight, handling, APMC fees, and net selling returns even when local market rates are not yet ingested.
- **Opt-In Personal Watchlists**: Watchlists initialize empty (`savedCrops: []`, `savedMandis: []`), never auto-enabling notifications unless browser permission (`Notification.permission === 'granted'`) and explicit user consent exist, with one-click Unsubscribe.
- **Voice Cancellation & Clarification**: Added visible active-request cancellation (`cancelActiveRequest`), clear `clarificationNeeded` guidance prompts, and automatic cleanup of Web Audio tracks and microphone streams on stop, cancel, error, or navigation.
- **Legal & Safety Surfaces**: Added `/privacy`, `/terms`, and `/disclosures` (`LegalDisclosures.tsx`) covering Privacy Policy, independent platform notice (not GOI/Agmarknet/CPGRAMS), 365-day grievance retention & deletion, mic usage, chemical safety (KVK / CIB&RC), and support (`7009allthings@gmail.com`).

## 2. Language Support Honesty Matrix

Exposed dynamically via `GET /api/v1/languages/support` and rendered per language card in `Settings.tsx`:

| Coverage Tier | Languages | Capabilities |
| :--- | :--- | :--- |
| **Complete (`COMPLETE`)** | Hindi (`hi`), Punjabi (`pa`), English (`en`) | Full UI translation, voice responses, crop/mandi names, calculator, schemes, and grievance copy. |
| **Core + STT (`CORE_LOCALIZED`)** | Marathi (`mr`), Gujarati (`gu`), Bengali (`bn`), Telugu (`te`), Tamil (`ta`), Kannada (`kn`), Malayalam (`ml`) | Localized voice greetings, voice price answers, clarification prompts, and speech recognition (`Gnani STT`); secondary UI labels transparently fall back where untranslated. |

## 3. Verified Headless Browser Results

- **Total Viewport × Route Checks:** `30 / 30` passed (`10 routes × 3 viewports`)
- **Horizontal Overflow (`scrollWidth - innerWidth`):** `0px` across mobile (`360px`), tablet (`768px`), desktop (`1440px`)
- **Landmark & Semantic Structure:** `hasH1: true`, `mainPresent: true`, `hasWebCmd: true` on `30 / 30` checks
- **Runtime Stability:** `0` console errors, `0` uncaught `pageerror` exceptions, `0` HTTP `5xx` responses across all visits
