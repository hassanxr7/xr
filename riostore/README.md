# Rio Store

Online store for **riostore.net**: website, company dashboard and API on your own VPS.
Built in phases. Done: **phase 1** (the shop, checkout, mobile money and card payments, delivery with a one-time code, customer accounts, reviews, the dashboard) **phase 2** (the partner programme: product links, lifetime referrals with tiers, walk-in sales at the till, wallets and weekly withdrawals), **phase 3** (the 3D showroom), **phase 4** (AI Your Fit) and **phase 5** (live chat with Claude and WhatsApp).

| Part | Technology |
|---|---|
| API (orders, money, stock) | Python 3.12 · FastAPI · SQLAlchemy · PostgreSQL 16 |
| Website + dashboard | Next.js 15 (TypeScript) |
| HTTPS, photos | Caddy (free automatic SSL) |
| Backups | daily database copy in `backups/`, kept 14 days |

---

## Hage Soomaali: rakibidda VPS-ka

**Shuruudaha:** VPS Ubuntu 24.04 oo Docker ku rakiban yahay (Hostinger: *Docker Manager*), iyo domain-ka `riostore.net` oo tilmaamaya IP-ga VPS-ka (A record `@` → IP).

1. hPanel → **VPS → Manage → Browser terminal**.
2. Ku dheji amarradan midba mar:

```bash
git clone --depth 1 --branch claude/laughing-lamport-69quj3 https://github.com/hassanxr7/xr.git /opt/xr
```

```bash
cd /opt/xr/riostore && ./install.sh
```

3. Wuxuu ku weydiinayaa **domain-ka** (Enter riix = riostore.net) iyo **email-kaaga**.
4. 3–6 daqiiqo kadib wuxuu kuu qorayaa **password-ka admin-ka**. Isla markiiba kaydi.
5. Fur `https://riostore.net/admin`, gal, kadib:
   - **Settings**: ku dar lambarrada EVC Plus / Zaad / Sahal / eDahab, taleefanka iyo WhatsApp-ka dukaanka, iyo Stripe (kaarka).
   - **Account-kayga**: beddel password-ka, shid galitaanka laba-tallaabo (2FA).
   - **Alaabta**: ku beddel alaabta tusaalaha ah alaabtaada iyo sawiradaada.

**Cusbooneysiin** (marka code cusub la soo diro):

```bash
cd /opt/xr/riostore && ./update.sh
```

**Backup-ka dib u soo celinta** (tusaale):

```bash
gunzip -c backups/rio-20261201-0300.sql.gz | docker compose exec -T db psql -U rio rio
```

### Sida dalabku u socdo
1. Macmiilku wuu dalbadaa → **Lacag sugaya**. Lacagta mobile-ka wuu diraa oo wuxuu galiyaa lambarka transaction-ka.
2. Shaqaaluhu wuxuu ka hubiyaa account-ka ganacsiga → **Lacagta waa la helay: xaqiiji** → *La bixiyay*. Kaarka (Stripe) si otomaatig ah ayuu u xaqiijismaa.
3. **Calaamadee la diray** → nidaamku wuxuu sameeyaa code 6 god ah oo macmiilka kaliya arko.
4. Qofka keenaya wuxuu code-ka ka helaa macmiilka → **Xaqiiji in la keenay**. Code la'aan dalab lama xiri karo (admin kaliya ayaa ka boodi kara, sabab qoran).
5. Joojinta dalab aan la dirin stock-ga si otomaatig ah ayay u celisaa.

### Doorarka shaqaalaha
- **Cashier**: dalabyada (hubi lacagta, dir, xaqiiji keenista).
- **Manager**: + alaabta, stock-ga, qiimaha, magaalooyinka, macaamiisha, faallooyinka.
- **Admin**: wax walba, oo ay ku jiraan shaqaalaha, settings-ka lacagta iyo diiwaanka falalka.

### Dukaanka: till-ka, khasnajiyada iyo Telerivet (phase 6)
1. **PIN-kaaga dhig**: Dashboard → *Khasnajiyada & till-ka* → PIN 4 god ah (password-kaaga ayaa la weydiinayaa).
2. **Kombiyuutarka dukaanka till ka dhig**: isla boggaas → *Kombiyuutarkan till ka dhig*. Halkaas ku dar khasnajiyada (magac + PIN). Khasnajigu email uma baahna.
3. Magacyada ayaa dhinaca shaashadda ka muuqda: khasnajigu magaciisa ayuu taabtaa oo PIN-kiisa geliyaa; wuxuu arkaa iibka oo kaliya. Maamuluhu magaciisa + PIN-kiisa ayuu ku soo noqdaa. *Xir* ayaa shaashadda xirta. 5 PIN oo khaldan → 5 daqiiqo ayuu xirmaa.
4. **Iibka mobile-ka**: alaabta scan garee → EVC/Zaad/Sahal/eDahab → *Sug lacagta*. Tigidhku dhinaca sare ayuu ku sugaa oo macmiilka xiga ayaad adeegsan kartaa. Marka lacagta la diro → **HUBI LACAGTA**: SMS-ka Telerivet ayaa la eegaa (lacag isku mid ah, wakhtiga tigidhka kadib, SMS kasta hal mar) → rasiidka si otomaatig ah ayuu u daabacmaa, lambarka macmiilkana *Macaamiisha* ayuu galaa.
5. **Telerivet**: app-ka Telerivet ku rakib taleefanka dukaanka (SIM-ka lacagta). telerivet.com → Services → *Webhook API* → URL: `https://riostore.net/api/payments/telerivet/webhook`, secret: ka samee mid dheer oo isla mid ku qor Settings → Telerivet. API key + Project ID (ikhtiyaari) waxay u oggolaanayaan *Hubi lacagta* in uu si toos ah u soo qaado SMS-ka. Dashboard → *SMS-ka lacagta* → *Tijaabi fariin* si aad u aragto in fariimahaaga si sax ah loo akhriyo. SMS ka yimid magac aan liiska ku jirin (EVCPlus, Zaad, …) lama aqbalo.
6. **Daabacaadda rasiidka (printer 80mm/58mm)**: Chrome ku fur `--kiosk-printing` (Windows: shortcut → Target → `"chrome.exe" --kiosk-printing https://riostore.net/admin/pos`) si rasiidku u daabacmo iyada oo aan sanduuq la soo bixin. Settings → Rasiidka: cabbirka warqadda, qoraalka hoose.
7. **Qiimaha**: maamuluhu wuxuu galiyaa qiimaha asalka, qiimaha iibka iyo *qiimaha ugu hooseeya*. Khasnajigu kama hoos dhigi karo. *Stock & faa'iido* (mulkiilaha kaliya): lacagta stock-ga ku jirta, faa'iidada, dhimista la oggol yahay.
8. **Alaabta demo-ga**: Settings → hoos → *Ka saar xogta demo-ga* (mulkiilaha, password + qor REMOVE).

### Istuudiyaha AI iyo dalacsiinta
- **Istuudiyaha AI**: sawir alaabta (hore/gadaal/dhinac, midab kasta) → AI-gu wuu kala saaraa, qoraalka ayuu qoraa, sawirada dukaanka iyo sawirada xayeysiiska (moodeel Soomaali iyo Yurub ah, dhammaan AI-gu sameeyay) ayuu sameeyaa → stock-ga cabbir kasta geli → *Samee alaabta*. Furayaasha: Anthropic (akhrinta/qoraalka) iyo Gemini (sawirada) → Settings.
- **Macaamiisha & dalacsiinta**: lambar kasta oo lacag ku iibsada si otomaatig ah ayuu u kaydsamaa. U dir SMS ama WhatsApp: dhammaan, kuwa lacagta ugu badan bixiyay, ama kuwa ugu badan wax iibsaday. Kuwa ku jawaaba JOOJI/STOP mar dambe looma diro.
- **Hormuud SMS**: Settings → *Dalacsiinta* → username, password, sender ID (Hormuud ayaa ku siinaya). Haddii Hormuud ku siiyo URL kale, URL-yada token/send ayaad halkaas ka beddeli kartaa. Ama dooro Telerivet si SMS-ka taleefanka dukaanka uga baxo.
- **WhatsApp dalacsiin**: Meta waxay u baahan tahay template la oggolaaday oo leh hal doorsoome `{{1}}`; magaciisa iyo luqadda Settings ku qor.

---

## English: install on the VPS

Requirements: Ubuntu 24.04 with Docker and the Compose plugin; `riostore.net` (and `www`) pointing at the VPS IP; ports 80 and 443 free.

```bash
git clone --depth 1 --branch claude/laughing-lamport-69quj3 https://github.com/hassanxr7/xr.git /opt/xr
```

```bash
cd /opt/xr/riostore && ./install.sh
```

`install.sh` writes `.env` with random database and app secrets, builds and starts the containers, loads a demo catalogue and prints the first admin password once. Later updates: `./update.sh` (pulls, rebuilds, runs database migrations on start).

### Layout

```
riostore/
├── docker-compose.yml   db · api · web · caddy · backup
├── Caddyfile            HTTPS, /api → API, /media → photos, everything else → website
├── install.sh, update.sh, backup.sh
└── apps/
    ├── api/             FastAPI app (rio/), Alembic migrations, pytest suite
    └── web/             Next.js storefront (app/(store)) and dashboard (app/admin)
```

### Develop locally

```bash
cd apps/api && pip install -r requirements-dev.txt
```

```bash
RIO_DATABASE_URL=postgresql+psycopg://rio@127.0.0.1:5432/rio alembic upgrade head && python -m rio.cli seed-demo && uvicorn rio.main:app --reload
```

```bash
cd apps/web && npm install && npm run dev
```

Tests (they reset the database named in `RIO_DATABASE_URL`, so point it at a test database):

```bash
cd apps/api && RIO_DATABASE_URL=postgresql+psycopg://rio@127.0.0.1:5432/rio_test python -m pytest
```

### Security notes
- Passwords are hashed with Argon2; staff can turn on TOTP two-step login.
- Every request that changes data must carry the `X-Rio: 1` header, which stops cross-site form attacks on logged-in customers and staff.
- Login, checkout and tracking are rate-limited. Staff logins and every dashboard change are written to the activity log.
- Uploaded photos are re-encoded to WebP. Stripe webhooks are verified with the signing secret, and the amount must match the order.

### Partner programme (phase 2)
- Partners join at `/partner`, get a promo code (e.g. `AHMED46`), a link for every product (`/p/<product>?r=AHMED46`) and a wallet.
- **Link**: the fixed amount set on each product, per piece bought through the link or with the code at checkout.
- **Referral**: customers who sign up with the code belong to that partner for life; the partner earns the tier percentage (Settings → Partner programme: 3% / 5% from 100 active / 7% from 500 active) on all their purchases.
- **Shop till (POS)**: walk-in sales with a promo code, or from a customer whose account a partner referred, earn the same percentage.
- One partner never earns twice on the same item (the larger amount wins) and never on their own purchase. Earnings wait the returns window (default 7 days) before reaching the wallet; cancelling or refunding an order takes them back.
- Withdrawals: from $10, once every 7 days, to EVC Plus / Zaad / Sahal / eDahab / bank / USDT. Staff pay them under **Payouts** and type the transaction ID. The `worker` container releases earnings every 5 minutes.

### 3D showroom (phase 3)
- `/showroom`: a daylit gallery with a portal for each department. Dressed mannequins stand on the left, a rail of hanging pieces on the right, and shoes and accessories on a table. Walk with the arrow buttons, the keyboard or the mouse wheel, turn with ↺ ↻ or by dragging, and tap any piece to see its photos, sizes and stock and add it to the bag.
- Each product's place is set in the dashboard (product → "In the 3D showroom": automatic, mannequin, rail, table or hidden).
- Phones without WebGL, or with 2 GB of memory or less, get a simple swipe view of the same departments.
- Dashboard → **What people look at**: showroom and product-page views next to sales, with pieces many people look at but few buy flagged.

### AI Your Fit (phase 4)
- `/fit`: the customer enters their height, props the phone up and steps back 2–3 m. MediaPipe's pose model runs **on the phone** (`public/mediapipe`, fetched at build time by `scripts/mediapipe.mjs`): it reads body width at the chest, waist and hips from the front, then depth from the side, and the height turns pixels into centimetres. The video never leaves the phone; only the numbers go to the server. A tape-measure form is the alternative.
- The API matches the numbers to size charts (`rio/fit.py`; men's and women's tops, dresses and abayas, trousers by number and by letter, skirts, kids by height) with the fit the customer likes (close, regular, loose), and only offers sizes the product has.
- Every product page and the showroom show "Your Fit: M" and pre-select that size. "Shop in my sizes" filters the shop (`/shop?sizes=M,32`).
- Profiles are saved on the phone, and on the account when signed in.
- Optional: in Settings → Your Fit, an Anthropic API key lets Claude add a two-sentence fitting note in Somali or English (it receives the numbers only). The same card takes your own size charts as JSON.
- Measurement maths tests: `cd apps/web && npm test`.

### Live chat (phase 5)
- A chat button on every shop page. Customers write without an account; the conversation stays on their phone, and signed-in customers get the same conversation on every device.
- Dashboard → **Inbox**: every website and WhatsApp conversation, live (WebSockets; each API process listens to Postgres `NOTIFY`, so it works with several workers). Waiting chats are counted in the menu, a sound plays on new messages, quick replies come from Settings, and signed-in customers show their recent orders.
- **Rio AI** (optional): with the Anthropic API key in Settings, Claude answers first, day and night, in Somali or English. It can search the catalogue and look up an order (order number plus the phone on the order), and it hands the chat to staff for refunds, payment problems, complaints, custom orders or whenever the customer asks for a person. A staff reply always takes over. Handoff notes are visible to staff only.
- **WhatsApp Business** (optional): Settings → WhatsApp Business. In Meta for Developers set the webhook to `https://riostore.net/api/whatsapp/webhook` with your verify token and subscribe to `messages`. Incoming messages are signature-checked with the app secret; replies from the Inbox go back to WhatsApp (Meta allows free replies within 24 hours of the customer's last message).
- Conversations with no activity for 14 days close themselves (the `worker` container).

### Shop till, cashiers and mobile money (phase 6)
- **Till**: a manager sets a 4-digit PIN (Dashboard → Cashiers & till), opens the till on the shop computer and adds cashiers (name + PIN, no email). Names sit in the sidebar; tap a name and enter the PIN to switch. Cashiers see the till and their own sales only. 5 wrong PINs lock that person for 5 minutes; the till device cookie lasts 16 hours.
- **Parked sales**: mobile-money sales wait as tickets while the next customer is served. *Check payment* matches a Telerivet SMS (sender allowlist, exact amount, received after the ticket opened, each SMS used once), then marks the sale paid and prints the receipt. Managers can confirm by hand with a reference.
- **Telerivet**: webhook `https://riostore.net/api/payments/telerivet/webhook` with the secret from Settings → Telerivet; the API key and project ID let the till fetch messages directly. Dashboard → *Payment SMS* lists every message and has a parser test.
- **Receipts**: `/admin/receipt/{id}`, 80 mm or 58 mm, with a QR to the order page. For silent printing run Chrome with `--kiosk-printing`.
- **Prices and profit**: cost, selling price and lowest allowed price per product; sales record list price and cost, so the owner's *Stock & profit* and *Sales log* show margins. Cashiers never see cost.
- **AI product studio**: photos → Claude reads the garment and writes copy (Anthropic key) → Gemini makes clean shop shots and advert shots on AI-generated, fictional models (Gemini key; the image model is a setting). One product per colour, linked as colour options in the shop; advert images carry an "AI" label.
- **Customers & offers**: every paid order saves the payer's number. Send SMS (Hormuud SMS API or Telerivet) or WhatsApp (approved template with `{{1}}`) to everyone, the top spenders or the most frequent buyers. STOP/JOOJI replies opt out. The Hormuud token and send URLs are settings in case Hormuud issues different ones.
- **Demo cleanup**: Settings → bottom → remove demo products, orders, chats and customers (owner, password and typing REMOVE).

### Built on the server, now merged
- **WaafiPay API**: EVC Plus, Zaad and Sahal checkout sends the PIN prompt straight to the customer's phone (Settings → WaafiPay API; sandbox switch for tests).
- **Phone codes by SMS**: customers sign in, create accounts and confirm their number before a WaafiPay request (Settings → Phone codes by SMS; uses the Hormuud/Telerivet account from Offers).
- **Partner requests**: companies, country agents and wholesale buyers apply at `/partners`; staff answer from Dashboard → Partner requests by branded email. Email needs `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` and optionally `PARTNERS_INBOX` in `.env`.
- **Product extras**: per-product size charts (shown in the size guide) and OpenAI photo edits on the product page (Settings → OpenAI key).
- **Runway, 3D store, Fit Room with live try-on**, SEO metadata, sitemap and robots.txt.
- The server's database was migrated by its own numbering; `migrations/env.py` recognises it and continues with the shared migrations, keeping its data.

### Scanner, QR labels and codes (phase 7)
- **Item codes**: a size can be known by its SKU, a maker's barcode, a handwritten number and a Rio QR label, all at once. A code belongs to one size only; codes that could be confused (O/0, I/1, S/5, Z/2, B/8, spaces, dashes) are matched only when they point at exactly one item, and a confusable new code is refused.
- **QR labels**: Dashboard → QR labels → choose items and copies → print on a 50 × 30 mm label printer or an A4 sheet. A customer who scans a label lands on the product (`/i/CODE`).
- **Phone scanner**: Shop till → Phone scanner shows a pairing QR. The phone (Android app, or `riostore.net/scan` in the browser) scans it once, then every scan lands in the sale open on that till, live; the till also collects any scan it missed every few seconds. Modes: Sell, Stock in (manager-paired phones), Check. "Read writing" photographs a handwritten number and the AI (Anthropic key) reads it.
- **New codes are confirmed at the till**: when a scanned code is unknown, the till shows "Is this the same item?"; the person there picks the item and confirms, and the code is linked for good.
- **Android app**: built by GitHub Actions (`.github/workflows/android-scanner.yml`) from `apps/android` and published as the release file behind `riostore.net/download/rio-scanner.apk`.
- **Auto-deploy**: every push to the branch updates the server (`.github/workflows/deploy-riostore.yml`, set up once with `setup-autodeploy.sh`).

### Next phases
7. iPhone and Android apps (Capacitor) · 8. riostore.ltd integration, Google/Instagram/TikTok feeds.
