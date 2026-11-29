# Rio Store

Online store for **riostore.net**: website, company dashboard and API on your own VPS.
Built in phases. This is **phase 1 (foundation)**: the shop, checkout, mobile money and card payments, delivery with a one-time code, customer accounts, reviews, and the dashboard.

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

### Next phases
2. Partner portal: links per product, lifetime referrals, tiers (3% / 5% / 7%), wallet, weekly withdrawals ≥ $10, in-store POS with promo codes.
3. 3D showroom (Three.js) · 4. AI Your Fit (MediaPipe + Claude) · 5. Live chat · 6. iPhone and Android apps (Capacitor) · 7. riostore.ltd integration, Google/Instagram/TikTok feeds.
