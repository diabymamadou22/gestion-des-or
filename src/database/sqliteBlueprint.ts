export const SQLITE_SCHEMA_DDL = `-- SanuGold Mali — Schéma SQLite Offline-First (Expo SQLite / React Native)
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  owner_id TEXT NOT NULL,
  default_currency TEXT NOT NULL DEFAULT 'XOF',
  default_unit TEXT NOT NULL DEFAULT 'g',
  loss_percent REAL NOT NULL DEFAULT 1.5,
  buy_price_24k_xof REAL NOT NULL,
  sell_price_24k_xof REAL NOT NULL,
  world_gold_usd_oz REAL DEFAULT 2650,
  usd_to_xof REAL NOT NULL DEFAULT 608,
  eur_to_xof REAL NOT NULL DEFAULT 655.957,
  margin_percent REAL DEFAULT 3.5,
  alert_threshold_xof REAL DEFAULT 0,
  next_receipt_seq INTEGER NOT NULL DEFAULT 1,
  local_updated_at INTEGER NOT NULL,
  synced_at INTEGER
);

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  kind TEXT CHECK(kind IN ('seller','buyer','both')) NOT NULL,
  id_number TEXT,
  id_photo_uri TEXT,
  balance_xof REAL NOT NULL DEFAULT 0,
  notes TEXT,
  local_updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_clients_shop ON clients(shop_id, name);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  receipt_number TEXT NOT NULL UNIQUE,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  created_by_uid TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  type TEXT CHECK(type IN ('buy','sell')) NOT NULL,
  status TEXT CHECK(status IN ('active','cancelled')) NOT NULL DEFAULT 'active',
  client_id TEXT REFERENCES clients(id),
  client_name TEXT NOT NULL,
  gold_form TEXT CHECK(gold_form IN ('nuggets','powder','ingot','jewelry')) NOT NULL,
  gross_weight_grams REAL NOT NULL,
  purity_thousandths REAL NOT NULL,
  pure_weight_grams REAL NOT NULL,
  loss_percent REAL NOT NULL,
  net_pure_weight_grams REAL NOT NULL,
  unit_price_xof REAL NOT NULL,
  total_xof REAL NOT NULL,
  paid_xof REAL NOT NULL,
  remaining_xof REAL NOT NULL,
  payment_method TEXT CHECK(payment_method IN ('cash','orange_money','moov_money','bank')) NOT NULL,
  tx_date TEXT NOT NULL,
  notes TEXT,
  photo_uri TEXT,
  local_updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tx_shop_date ON transactions(shop_id, tx_date DESC);
CREATE INDEX IF NOT EXISTS idx_tx_client ON transactions(client_id);

CREATE TABLE IF NOT EXISTS stock_movements (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  gold_form TEXT CHECK(gold_form IN ('nuggets','powder','ingot','jewelry')) NOT NULL,
  movement_type TEXT CHECK(movement_type IN ('purchase','sale','adjustment','smelting')) NOT NULL,
  gross_delta_grams REAL NOT NULL,
  pure_delta_grams REAL NOT NULL,
  reason TEXT NOT NULL,
  reference_tx_id TEXT,
  created_by_uid TEXT NOT NULL,
  local_updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_stock_shop_form ON stock_movements(shop_id, gold_form);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  category TEXT CHECK(category IN ('transport','salary','rent','security','equipment','other')) NOT NULL,
  amount_xof REAL NOT NULL,
  payment_method TEXT CHECK(payment_method IN ('cash','orange_money','moov_money','bank')) NOT NULL,
  description TEXT NOT NULL,
  expense_date TEXT NOT NULL,
  created_by_uid TEXT NOT NULL,
  local_updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_queue (
  id TEXT PRIMARY KEY,
  collection_name TEXT NOT NULL,
  doc_id TEXT NOT NULL,
  operation TEXT CHECK(operation IN ('upsert','delete')) NOT NULL,
  payload_json TEXT NOT NULL,
  local_updated_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  status TEXT CHECK(status IN ('pending','syncing','error')) NOT NULL DEFAULT 'pending',
  last_error TEXT
);
CREATE INDEX IF NOT EXISTS idx_sync_status ON sync_queue(status, local_updated_at ASC);`;

export const SYNC_PROTOCOL_EXPLANATION = `Architecture de synchronisation Offline-First (SQLite / IndexedDB ⇄ Firestore) :
1. Écriture locale immédiate (0 ms) : chaque opération (achat, vente, client, dépense, mouvement de stock) est écrite immédiatement dans le stockage local et enregistrée dans la file d'attente (sync_queue) avec un horodatage localUpdatedAt.
2. File d'attente FIFO : dès que la connexion réseau revient (NetInfo / navigator.onLine + testConnection Firestore), le moteur dépile la queue par ordre chronologique.
3. Résolution de conflits (Dernière modification gagne) : lors du pull depuis Firestore, chaque document compare son champ localUpdatedAt distant avec la copie locale. La version avec l'horodatage le plus récent l'emporte de façon déterministe, tout en conservant un journal d'audit complet.`;
