# ITrackZen: Final pre-submission audit for Apple App Review

Audit date: 30 December 2026. Scope: website (itrackzen.net), tracking platform (itrackzen.com), management system (manage.itrackzen.net), iOS app.

**Result legend:** PASS = verified. FAIL = verified problem. NOT VERIFIED = could not be checked from this audit (reason given). N/A = does not apply.
Two builds were tested: the **new build** (this repository, tested locally against a copy of the site, including a database holding old saved content) and the **live** servers (read-only GET requests only).

## Headline

1. **The new build passes every check that can be run. The live website is NOT updated yet: it still shows the old text.** Upload `itrackzen-website-update-apple-v2.zip` before replying to Apple.
2. Observed on the live platform (itrackzen.com) and live management system (manage.itrackzen.net): no registration, no purchase, no payment page.
3. **The iOS app and its App Store listing were not inspected**; no access exists from this environment. Items 9, 10 and 12 therefore need the owner's check of the app (checklist at the end).
4. One open issue needs the platform administrator: the website's "Try the demo" link (`itrackzen.com/demo`) lands on the sign-in page.

## Requirement-by-requirement

| # | Requirement | New build | Live now | Evidence |
|---|---|---|---|---|
| 1 | All pages reflect the B2B model | PASS | **FAIL (not deployed)** | 46 pages crawled; B2B notice on Home, About, Pricing, Quote, every footer, FAQ, Terms, Privacy. Screenshots 01, 08, 09 |
| 2 | No misleading individual/consumer or personal-subscription references | PASS | **FAIL (not deployed)** | Crawler for "individual owner/user", "personal tracker/vehicle", "smartphone tracking", "sign up", "buy", "free trial", "checkout" etc. found only explicit denials ("individual self-service subscriptions are not available"). Removed: "individual owners", "Personal Vehicle Tracking", smartphone-app entries, Personal filter/tags. Remaining mentions of motorcycles are commercial fleets (boda-boda, motorcycle taxis) |
| 3 | Every plan explains the physical GPS hardware requirement | PASS | **FAIL (not deployed)** | Highlighted statement above the plans (exact wording supplied), "How ITrackZen plans work" section, FAQ, Terms. Screenshots 01, 02, 05, 06 |
| 4 | Customers cannot independently register, purchase or activate | PASS (website, Odoo) / PASS as observed (platform) / NOT VERIFIED (app) | PASS as observed | Website: only forms are enquiry, demo, partner, deletion; none creates an account (tested server-side). Odoo: `/web/signup` 404, `/shop` 404, `/my` and `/payment/pay` need sign-in; sign-up scope `b2b`; all 17 payment providers disabled (local DB and live probe). Platform: login page has only Sign in and Forgot password; `/register`, `/signup`, `/pricing`, `/subscribe`, `/payments`, `/billing` return 404. Platform administrator settings and the app were not inspected |
| 5 | Corporate accounts created and activated by the authorised team | PASS | PASS (Odoo) | Odoo accounts are invitation-only. Website quote request creates only an enquiry record: new automated test `test_00_onboarding_is_staff_only` proves no user, customer or subscription is created. Acknowledgement email now says so (test added) |
| 6 | Request a Quote requires company name | PASS | **FAIL (not deployed)** | Browser `required` (screenshot 12), server rejects empty, one-character and spaces-only names (tested), accepted with a real name |
| 7 | Pricing, Home, FAQ, Terms, Privacy and service pages consistent | PASS | **FAIL (not deployed)** | Same four statements (business model, account provisioning, hardware requirement, companion app) generated from one place (`includes/b2b.php`). Privacy now carries the B2B paragraph |
| 8 | Supported tracker descriptions match the service model | PASS | **FAIL (not deployed)** | "How the GPS devices and the platform work together" section; own devices need configuration and activation. Screenshot 04 |
| 9 | iOS app described as a companion for authorised corporate users | PASS (website wording) / NOT VERIFIED (App Store listing, in-app text) | n/a | Website pages, FAQ, Terms and Privacy use the exact wording. App listing and app screens not accessible |
| 10 | Purchase, payment, subscription, upgrade and external links comply | PASS (website, Odoo, platform as observed) / NOT VERIFIED (app) | PASS as observed | External links on all pages: itrackzen.com (login, base, demo) and Flickr photo credits only. No payment, subscription or checkout link anywhere |
| 11a | Website languages | N/A | N/A | The website is English only (single `hreflang=en`) |
| 11b | Mobile layouts | PASS | not tested live | 12 key pages at iPhone 13 and iPad Mini widths. **Found and fixed one defect**: Privacy Policy and Delete Account scrolled sideways on phones (contents list too wide). Screenshots 10, 11 |
| 11c | Metadata and SEO | PASS | **FAIL (not deployed)** | All 46 titles/descriptions reviewed; pricing/quote descriptions and keywords corrected ("GPS tracker subscription" removed); structured data audience set to businesses; Terms and Privacy dated 30 December 2026 |
| 12 | Apple Guidelines 3.1.1, 3.1.3(c), 3.1.3(e), 3.1.4 | PASS (website, platform as observed) / NOT VERIFIED (app) | n/a | See mapping below |
| 13 | All changes deployed to the live website | n/a | **FAIL** | Live pages fetched on 30 Dec: pricing, quote, home, FAQ, Terms, Privacy, trackers and solutions all still show the old text. Live Odoo is on the earlier update; the acknowledgement-email change is not deployed |

### Backend testing

| Test | Result |
|---|---|
| Odoo suite on a fresh Odoo 18 database, 12 ITrackZen modules | PASS: 115 tests, 0 failures, 0 errors (114 earlier + 1 new onboarding test; acknowledgement test extended) |
| Odoo over HTTP (local): `/web/signup`, `/shop`, `/my`, `/payment/pay`, `/website/info` | PASS: 404 / 404 / sign-in / sign-in / 404 |
| Odoo configuration (local DB): `invitation_scope`, payment providers, portal users | PASS: `b2b`; 17 disabled, 0 enabled; only the inactive built-in portal template |
| Odoo live probes | PASS: sign-up 404, shop 404, DB manager 404, API 401, portal/payment require login |
| Website API: wrong token, too-fast submit, honeypot, spaces-only company, rate limit logic | PASS |
| Website private folders on live server (`data`, `includes`, `pages`, `.secret`, database, local config) | PASS: all 403 |
| Content update for saved database content (old DB to new text; second run changes nothing; fresh install) | PASS |
| PHP lint on all files; JSON validity of all data files | PASS |

## Guideline mapping

- **3.1.1 (in-app purchase):** no feature or subscription is unlocked, bought or upgraded in the website or platform pages observed; no external-purchase calls to action. App: NOT VERIFIED.
- **3.1.3(c) Enterprise services:** the service is sold directly by LibDex Ltd to organisations for their staff; consumer, single-user and family sales are explicitly not offered. Website/Terms/Privacy/FAQ say so consistently.
- **3.1.3(e) Goods and services outside the app:** the paid service is physical-device-based tracking (equipment, installation, configuration, activation, per-vehicle plan) quoted and invoiced to the organisation outside the app.
- **3.1.4 Hardware-specific content:** the platform and app only work with physical GPS devices fitted to vehicles; stated on Pricing, Trackers, FAQ and Terms.

## Issues and actions

| # | Issue | Severity | Status / action |
|---|---|---|---|
| A | Live website not updated | Blocking | Upload `itrackzen-website-update-apple-v2.zip` (steps in the covering message) and re-run the checks; a script is included in the repo notes below |
| B | Live Odoo lacks the new acknowledgement-email wording | Low | Run `update.sh` with `itrackzen-server-update-v4.zip` (optional but recommended) |
| C | `itrackzen.com/demo` shows the sign-in page, so "Try the live demo, no quote needed" is inaccurate | Medium | Needs the platform administrator: enable the platform's demo auto-login, or provide demo credentials to Apple/visitors, or change the wording. Not changed here because it depends on a business decision |
| D | iOS app and App Store listing not inspected | Blocking for sign-off | Owner to check the app against the checklist |
| E | Platform administration settings not inspected (only public pages) | Medium | Platform administrator to confirm customer self-registration and online payment are switched off |
| F | Live probes were unauthenticated GET requests only | Info | Nothing behind sign-in was tested on the platform or Odoo live |

## Checklist for the owner (iOS app, App Store Connect, platform admin)

1. App: no Register / Sign up button, no pricing, upgrade, subscribe or payment screen, no link or text that sends users to buy or subscribe. Login only for accounts provided by the company.
2. App Store description and screenshots: "companion app for authorised corporate users to monitor their connected vehicles"; no wording about buying plans; no individual or personal-tracker claims.
3. App Review Notes: explain the B2B model (companies are quoted, invoiced and provisioned by our team; devices are installed and activated by our team), give a working reviewer account with live data, mention in-app account deletion or the deletion request page.
4. Platform admin (GPSWOX): customer self-registration off, no online payment or subscription purchase for end users; decide the demo access (issue C).
5. After uploading the zip, open /pricing, /request-quote, /faq, /terms-and-conditions on the live site; the pricing page must show the highlighted hardware statement above the plans.

## Screenshots

In `itrackzen-website/docs/audit-screenshots/`: 01 pricing statement above plans, 02 how plans work, 03 quote form, 04 devices and platform, 05 FAQ, 06 Terms, 07 Privacy, 08 footer notice, 09 home notice, 10 mobile pricing, 11 mobile quote form, 12 empty company blocked.
