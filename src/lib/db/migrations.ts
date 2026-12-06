/** Minimal synchronous view of a SQLite connection; rows come back as objects. */
export interface Db {
  exec(sql: string, bind?: unknown[]): Record<string, unknown>[];
}

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;

// Sync bookkeeping (docs/sync.md). Triggers queue every change in sync_outbox unless
// sync_flags.applying is set (sync applying pulled changes). A delete leaves a tombstone.
const NOT_APPLYING = `(SELECT applying FROM sync_flags) = 0`;

function entityTriggers(table: string, kind: string): string {
  const queue = `INSERT OR IGNORE INTO sync_outbox (kind, id) SELECT '${kind}', %ID% WHERE ${NOT_APPLYING};`;
  return `
  CREATE TRIGGER ${table}_sync_insert AFTER INSERT ON ${table} BEGIN
    DELETE FROM tombstones WHERE kind = '${kind}' AND id = NEW.id;
    ${queue.replace('%ID%', 'NEW.id')}
  END;
  CREATE TRIGGER ${table}_sync_update AFTER UPDATE ON ${table} BEGIN
    ${queue.replace('%ID%', 'NEW.id')}
  END;
  CREATE TRIGGER ${table}_sync_delete AFTER DELETE ON ${table} BEGIN
    ${queue.replace('%ID%', 'OLD.id')}
    INSERT OR REPLACE INTO tombstones (kind, id, updated_at)
      SELECT '${kind}', OLD.id, MAX(OLD.updated_at, ${NOW}) WHERE ${NOT_APPLYING};
  END;`;
}

const PROFILE_KEYS_SQL = `('name', 'gender', 'skinTone', 'age')`;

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
  `,
  // Sync: outbox, tombstones, the "applying" flag and the triggers that fill them.
  `
  CREATE TABLE sync_outbox (
    kind TEXT NOT NULL,
    id TEXT NOT NULL,
    PRIMARY KEY (kind, id)
  );
  CREATE TABLE tombstones (
    kind TEXT NOT NULL,
    id TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (kind, id)
  );
  CREATE TABLE sync_flags (applying INTEGER NOT NULL DEFAULT 0);
  INSERT INTO sync_flags (applying) VALUES (0);
  ${entityTriggers('garments', 'garment')}
  ${entityTriggers('outfits', 'outfit')}
  ${entityTriggers('suggestions', 'suggestion')}
  CREATE TRIGGER outfit_garments_sync_insert AFTER INSERT ON outfit_garments BEGIN
    INSERT OR IGNORE INTO sync_outbox (kind, id) SELECT 'outfit', NEW.outfit_id WHERE ${NOT_APPLYING};
  END;
  CREATE TRIGGER outfit_garments_sync_delete AFTER DELETE ON outfit_garments BEGIN
    INSERT OR IGNORE INTO sync_outbox (kind, id) SELECT 'outfit', OLD.outfit_id WHERE ${NOT_APPLYING};
  END;
  CREATE TRIGGER settings_sync_insert AFTER INSERT ON settings
  WHEN NEW.key IN ${PROFILE_KEYS_SQL} BEGIN
    INSERT OR IGNORE INTO sync_outbox (kind, id) SELECT 'profile', 'profile' WHERE ${NOT_APPLYING};
  END;
  CREATE TRIGGER settings_sync_update AFTER UPDATE ON settings
  WHEN NEW.key IN ${PROFILE_KEYS_SQL} BEGIN
    INSERT OR IGNORE INTO sync_outbox (kind, id) SELECT 'profile', 'profile' WHERE ${NOT_APPLYING};
  END;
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
