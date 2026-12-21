-- Libdex Ltd — database schema (SQLite)

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',          -- admin | staff
  active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  totp_secret TEXT NOT NULL DEFAULT '',       -- two-step sign-in (authenticator app); encrypted
  totp_on INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  email TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS throttle (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_throttle_key ON throttle(key);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  tax_id TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  portal INTEGER NOT NULL DEFAULT 0,           -- 1 = may sign in to the customer portal
  portal_last_login TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tracking_no TEXT NOT NULL UNIQUE,
  entity TEXT NOT NULL DEFAULT 'libdex',
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  direction TEXT NOT NULL DEFAULT 'import',    -- import | export | transit | local
  mode TEXT NOT NULL DEFAULT 'sea',            -- sea | air | road | rail | multimodal
  origin TEXT NOT NULL DEFAULT '',
  destination TEXT NOT NULL DEFAULT '',
  cargo TEXT NOT NULL DEFAULT '',
  packages INTEGER,
  weight_kg REAL,
  container_no TEXT NOT NULL DEFAULT '',
  bl_awb TEXT NOT NULL DEFAULT '',
  vehicle TEXT NOT NULL DEFAULT '',
  value REAL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'booked',
  eta TEXT,
  delivered_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_by INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments(status);

CREATE TABLE IF NOT EXISTS shipment_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  is_public INTEGER NOT NULL DEFAULT 1,
  happened_at TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_events_shipment ON shipment_events(shipment_id);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'invoice',        -- invoice | proforma | quotation
  entity TEXT NOT NULL DEFAULT 'libdex',
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  shipment_id INTEGER REFERENCES shipments(id) ON DELETE SET NULL,
  issue_date TEXT NOT NULL,
  due_date TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  items TEXT NOT NULL DEFAULT '[]',            -- JSON [{description, qty, price}]
  tax_rate REAL NOT NULL DEFAULT 0,
  subtotal REAL NOT NULL DEFAULT 0,
  tax REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  paid REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'unpaid',       -- draft | unpaid | partial | paid | cancelled
  notes TEXT NOT NULL DEFAULT '',
  signer_name TEXT NOT NULL DEFAULT '',
  signer_title TEXT NOT NULL DEFAULT '',
  share_token TEXT,                            -- secret link /doc/invoice/{token}, set when emailed
  sent_at TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Mr.',
  position TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  entity TEXT NOT NULL DEFAULT 'libdex',
  staff_no TEXT NOT NULL DEFAULT '',
  id_number TEXT NOT NULL DEFAULT '',
  nationality TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  start_date TEXT,
  end_date TEXT,
  leave_days_per_year INTEGER NOT NULL DEFAULT 21,
  salary REAL NOT NULL DEFAULT 0,              -- gross monthly basic salary, used for new payslips
  salary_currency TEXT NOT NULL DEFAULT 'USD',
  pay_method TEXT NOT NULL DEFAULT 'Bank transfer',
  bank_name TEXT NOT NULL DEFAULT '',
  bank_account TEXT NOT NULL DEFAULT '',
  tax_no TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',       -- active | on_leave | left
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leave_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  person_name TEXT NOT NULL,
  position TEXT NOT NULL DEFAULT '',
  leave_type TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  days INTEGER NOT NULL DEFAULT 0,
  acting_name TEXT NOT NULL DEFAULT '',
  letter_id INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS letters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,
  verify_code TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  entity TEXT NOT NULL DEFAULT 'libdex',
  letter_date TEXT NOT NULL,
  staff_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  recipient_name TEXT NOT NULL DEFAULT '',
  recipient_block TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  fields TEXT NOT NULL DEFAULT '{}',           -- JSON of the form answers
  signer_name TEXT NOT NULL DEFAULT '',
  signer_title TEXT NOT NULL DEFAULT '',
  second_signer_name TEXT NOT NULL DEFAULT '',
  second_signer_title TEXT NOT NULL DEFAULT '',
  cc TEXT NOT NULL DEFAULT '',
  confidential INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',        -- draft | issued | revoked
  issued_at TEXT,
  revoked_at TEXT,
  revoke_reason TEXT NOT NULL DEFAULT '',
  created_by INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_letters_type ON letters(type);

CREATE TABLE IF NOT EXISTS enquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'contact',        -- contact | quote | partnership | application
  name TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  service TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL DEFAULT '',
  destination TEXT NOT NULL DEFAULT '',
  cargo TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',          -- new | in_progress | closed
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  extra TEXT NOT NULL DEFAULT '',              -- JSON: extra form fields (partnership type, website, job …)
  country TEXT NOT NULL DEFAULT '',
  replied_at TEXT
);

CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  user_name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS counters (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL DEFAULT 0
);

-- v2: website content — news & guides, careers, media library
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'news',       -- news | guide | announcement
  excerpt TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  cover TEXT NOT NULL DEFAULT '',
  cover_alt TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',             -- leader key (hassan, liban, ahmed) or a name
  meta_title TEXT NOT NULL DEFAULT '',
  meta_description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',        -- draft | published
  published_at TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status, published_at);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  entity TEXT NOT NULL DEFAULT 'libdex',
  department TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'Kenya',
  employment_type TEXT NOT NULL DEFAULT 'FULL_TIME',
  summary TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  requirements TEXT NOT NULL DEFAULT '',
  how_to_apply TEXT NOT NULL DEFAULT '',
  salary_min REAL,
  salary_max REAL,
  salary_currency TEXT NOT NULL DEFAULT 'KES',
  salary_unit TEXT NOT NULL DEFAULT 'MONTH',
  status TEXT NOT NULL DEFAULT 'draft',        -- draft | open | closed
  posted_at TEXT,
  closes_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  alt TEXT NOT NULL DEFAULT '',
  credit TEXT NOT NULL DEFAULT '',
  width INTEGER,
  height INTEGER,
  bytes INTEGER,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

-- Emails sent from the admin in reply to an enquiry (and the original message, for the thread)
CREATE TABLE IF NOT EXISTS enquiry_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  enquiry_id INTEGER NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  direction TEXT NOT NULL DEFAULT 'out',       -- out (our reply) | note (internal note)
  to_email TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  sent_ok INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  user_id INTEGER,
  user_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_enq_msg ON enquiry_messages(enquiry_id);

-- v1.2: customer portal (sign-in links by email) and shipment documents
CREATE TABLE IF NOT EXISTS portal_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipment_docs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  path TEXT NOT NULL,                          -- file name inside app/storage/docs (not web-reachable)
  mime TEXT NOT NULL DEFAULT '',
  bytes INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1,          -- 1 = the client sees it in the portal
  uploaded_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_docs_shipment ON shipment_docs(shipment_id);

CREATE TABLE IF NOT EXISTS payslips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  entity TEXT NOT NULL DEFAULT 'libdex',
  ref TEXT NOT NULL,
  verify_code TEXT NOT NULL,
  period TEXT NOT NULL,                        -- YYYY-MM
  pay_date TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  employee_name TEXT NOT NULL DEFAULT '',      -- copied from the staff record when saved
  employee_title TEXT NOT NULL DEFAULT '',
  employee_no TEXT NOT NULL DEFAULT '',
  position TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  id_number TEXT NOT NULL DEFAULT '',
  start_date TEXT,
  earnings TEXT NOT NULL DEFAULT '[]',         -- [{"label":"Basic salary","amount":1500}]
  deductions TEXT NOT NULL DEFAULT '[]',
  gross REAL NOT NULL DEFAULT 0,
  total_deductions REAL NOT NULL DEFAULT 0,
  net REAL NOT NULL DEFAULT 0,
  pay_method TEXT NOT NULL DEFAULT 'Bank transfer',
  bank_name TEXT NOT NULL DEFAULT '',
  bank_account TEXT NOT NULL DEFAULT '',
  tax_no TEXT NOT NULL DEFAULT '',
  days_worked TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  signer_name TEXT NOT NULL DEFAULT '',
  signer_title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',        -- draft | issued | revoked
  share_token TEXT,                            -- personal link emailed to the employee
  sent_at TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  issued_at TEXT,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_payslips_staff ON payslips(staff_id, period);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payslips_code ON payslips(verify_code);
