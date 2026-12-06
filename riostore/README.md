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

### Next phases
6. iPhone and Android apps (Capacitor) · 7. riostore.ltd integration, Google/Instagram/TikTok feeds.
