/** Minimal synchronous view of a SQLite connection; rows come back as objects. */
export interface Db {
  exec(sql: string, bind?: unknown[]): Record<string, unknown>[];
}

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;

/** Index + 1 is the schema version, stored in PRAGMA user_version. Only ever append. */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE garments (
    id TEXT PRIMARY KEY,
    name TEXT,
    category TEXT NOT NULL,
    color_hex TEXT,
    color_name TEXT,
    brand TEXT,
    purchase_date TEXT,
    purchase_price REAL,
    image_path TEXT,
    source_url TEXT,
    notes TEXT,
    occasion TEXT,
    material TEXT,
    sub_type TEXT,
    -- wardrobe; trying = tried on, not bought; home = worn only at home; gone = no longer owned
    place TEXT NOT NULL DEFAULT 'wardrobe'
      CHECK (place IN ('wardrobe', 'trying', 'home', 'gone')),
    gone_on TEXT,
    gone_how TEXT CHECK (gone_how IN ('sold', 'donated', 'gifted', 'thrown')),
    favorite INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (${NOW}),
    updated_at TEXT NOT NULL DEFAULT (${NOW})
  );
  CREATE TABLE outfits (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    season TEXT,
    occasion TEXT,
    notes TEXT,
    image_path TEXT,
    favorite INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (${NOW}),
    updated_at TEXT NOT NULL DEFAULT (${NOW})
  );
  CREATE TABLE outfit_garments (
    outfit_id TEXT NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
    garment_id TEXT NOT NULL REFERENCES garments(id) ON DELETE CASCADE,
    updated_at TEXT NOT NULL DEFAULT (${NOW}),
    PRIMARY KEY (outfit_id, garment_id)
  );
  CREATE INDEX outfit_garments_garment ON outfit_garments(garment_id);
  `,
  // Profile fields as key/value (name, gender, skinTone, age). Language stays in localStorage.
  `
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TEXT NOT NULL DEFAULT (${NOW})
  );
  `,
  // Past stylist suggestions: what was asked and the answer (a JSON array), kept on the device.
  `
  CREATE TABLE suggestions (
    id TEXT PRIMARY KEY,
    question TEXT,
    result TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (${NOW}),
    updated_at TEXT NOT NULL DEFAULT (${NOW})
  );
  `
];

// ponytail: material is a JSON array of {name, pct} in a TEXT column, parse in the app.
// updated_at has a default for inserts only; writers must set it on every update.

export function migrate(db: Db): void {
  const current = Number(db.exec('PRAGMA user_version')[0].user_version);
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
}
