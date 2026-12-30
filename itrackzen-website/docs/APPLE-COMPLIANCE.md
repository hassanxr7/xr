# Apple App Store review: website and platform changes (B2B model)

Prepared 30 December 2026 in response to Apple's request to clarify ITrackZen's business model and paid service plans.

## What ITrackZen is (as now stated across the website)

ITrackZen is a **business-to-business (B2B) GPS tracking and fleet management service** for companies and organisations, sold directly by LibDex Ltd. Individual self-service subscriptions are not available. A company asks for a quotation, receives a written quote, is invoiced, and **our authorised team** configures the devices, provisions the company account and activates the service. The mobile app is a **companion tool for authorised users of corporate accounts** to monitor and manage the vehicles connected to their company's account. Vehicle data comes from physical GPS devices fitted to the vehicles.

## Changes made on itrackzen.net (request item by item)

| # | Request | What changed |
|---|---|---|
| 1 | Business model | B2B statement in a box on Home, About, Pricing and the Quote page, in the footer of every page, in the FAQ, in the Terms and in the structured data (audience: businesses and organisations). Text lives in `includes/b2b.php` (overridable in `site.json` -> `b2b`). |
| 2 | Pricing | Starter is now "For small businesses and commercial fleets" (the old "individual owners" wording is gone everywhere). Starter, Business and Enterprise kept. New section "How ITrackZen plans work": compatible GPS equipment, configuration and service activation are required for all plans. Every plan keeps **Contact Sales** and **Request a Quote** buttons. The statement "All service plans require compatible physical GPS tracking devices installed in company vehicles, configured and activated by our authorized team. The mobile application is a companion tool for authorized corporate users to monitor their connected vehicles." is shown in a highlighted box directly above the plans, and repeated in the FAQ ("What do all ITrackZen service plans require?") and in the Terms (sections "Equipment, configuration and service activation" and "Mobile application"). Page heading changed to "Plans for Businesses and Commercial Fleets". |
| 3 | Registration | **Company Name is mandatory** on the quotation form (browser `required` and server-side check in `api/contact.php`; a quote without it is rejected). The form and Quote page say that submitting a request does not create an account or activate a subscription, and that accounts are provisioned by the authorised team. The "Register on the platform" button (Quote page) and the footer "Register" link were removed. |
| 4 | Hardware | New "How the GPS devices and the platform work together" section on Supported GPS Trackers, plus the same message in the Pricing section, FAQ and Terms. Customers with existing compatible devices need configuration and activation. The "Android/iOS smartphone tracking app" entries and the "Personal" filter/tags were removed from the tracker catalogue, "personal tracker" descriptions reworded, and the "Personal Vehicle Tracking" solution removed. |
| 5 | Terms and FAQ | Terms: eligibility (organisations only), accounts (provisioned by the authorised team, forms do not create accounts), new sections "Equipment, configuration and service activation" and "Mobile application", fees (quoted and invoiced to the organisation; no payments or purchases in the app). FAQ: updated answers and three new questions (can an individual sign up, how a company gets an account, how devices and the platform work together). Privacy: "company or individual" changed to "company or organisation". |
| 6 | App and platform | The website has no sign-up, payment, upgrade or purchase function and no link to one in the app. The Odoo management system is internal and invitation-only (`auth_signup.invitation_scope = b2b`). **Not verifiable from this repository:** the iOS app itself and the itrackzen.com tracking platform (see checklist below). |
| 7 | Guidelines | See the mapping below. |

Content already saved in the website database would not pick up the new defaults, so a one-time, versioned update (`includes/b2b.php`, `content_patches_apply`) applies the new text to the saved copies on first load. Each change is stored as a normal content version made by `system`, so it can be reverted in the admin version history.

## Guideline mapping

- **3.1.3(c) Enterprise Services:** the app is sold directly by us to organisations for their employees. The website now says so everywhere, states that consumer, single-user and family sales are not offered, and that organisations access the service they have purchased.
- **3.1.3(e) Goods and Services Outside of the App:** the paid service is a physical-device-based tracking service (equipment, installation, configuration, activation, per-vehicle plan) consumed outside the app, quoted and invoiced to the organisation. The app contains no purchase flow.
- **3.1.4 Hardware-Specific Content:** the platform and app only work with physical GPS devices fitted to the vehicles; the website explains this and that every plan needs compatible equipment.
- **3.1.1 / 3.1.3 (external purchase calls to action):** the website's quote form is a sales enquiry, not a purchase. Make sure the **app** itself does not link to pricing, quote, contact-sales or sign-up pages (see checklist).
- **5.1.1(v) account deletion:** if the app lets users create accounts it must offer in-app deletion. Accounts here are created by our team; the website already has a deletion request page (/delete-account).
- **2.1(a):** give Apple a working demo/reviewer account with live data in App Review Notes.

## Checklist for the iOS app and tracking platform (cannot be checked from this repository)

1. In the app: no Register / Sign up button, no pricing, upgrade, subscribe or payment screens, and no links or text that send users to a website to buy or subscribe.
2. On the platform (itrackzen.com): public registration disabled or limited to invited users; no online payment or subscription purchase for individuals; login page wording says it is for corporate customers.
3. App Store description and screenshots use the same B2B wording (companion app for authorised corporate customers).
4. App Review Notes: explain the B2B model, supply a demo reviewer account, and mention that accounts are provisioned by the team after a written agreement.
5. Set `register_url` in the website's `site.json` only if the platform has an invitation-only page; the website no longer shows a Register link.
