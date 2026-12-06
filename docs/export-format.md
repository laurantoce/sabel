# Sabel export format, version 1 (shared spec)

One file: `sabel-YYYY-MM-DD.zip`, containing:

```
sabel.json
photos/<sha256-hex>.<ext>     ext: webp | png | jpg  (Sabel's own exports: always webp)
```

The photo file name is the lowercase hex SHA-256 of the file bytes, plus the extension.
JSON links to photos only by that file name.

`sabel.json` (camelCase, ISO 8601 strings, null for missing values, never omitted keys):

```json
{
  "format": "sabel",
  "version": 1,
  "exportedAt": "2026-12-06T21:30:00.000Z",
  "profile": { "name": "string|null", "language": "en|it|null", "gender": "string|null", "skinTone": "string|null", "age": "number|null" },
  "garments": [{
    "id": "uuid string",
    "name": "string|null",
    "category": "string (required)",
    "subType": "string|null",
    "color": { "hex": "#rrggbb", "name": "string|null" } | null,
    "materials": [{ "name": "string", "pct": "number|null" }],
    "brand": "string|null",
    "purchase": { "date": "YYYY-MM-DD|null", "price": "number|null" } | null,
    "photo": "<sha256>.<ext>|null",
    "sourceUrl": "string|null",
    "notes": "string|null",
    "occasion": "string|null",
    "place": "wardrobe|trying|home|gone",
    "gone": { "on": "YYYY-MM-DD|null", "how": "sold|donated|gifted|thrown|null" } | null,
    "favorite": false,
    "createdAt": "ISO datetime",
    "updatedAt": "ISO datetime"
  }],
  "outfits": [{
    "id": "uuid string",
    "name": "string",
    "season": "string|null",
    "occasion": "string|null",
    "notes": "string|null",
    "photo": "<sha256>.<ext>|null",
    "garmentIds": ["uuid"],
    "favorite": false,
    "createdAt": "ISO datetime",
    "updatedAt": "ISO datetime"
  }]
}
```

Readers ignore unknown keys. A reader refuses `format != "sabel"` or a `version` higher than it knows.
