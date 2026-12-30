import {PoolClient} from 'pg';
import {pool} from '../../config/db.js';
import {HttpError} from '../../middleware/requireRole.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';

export interface InventorySizeRow {
  id: string;
  itemId: string;
  sizeLabel: string;
  stockQty: number;
  sortOrder: number;
}

let sizeTablesEnsured = false;

export async function ensureInventorySizeTables(
  runner?: Pick<PoolClient, 'query'>,
): Promise<void> {
  if (sizeTablesEnsured && !runner) return;
  const q = runner ?? pool;
  await q.query(`
    ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS has_sizes BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE TABLE IF NOT EXISTS inventory_item_sizes (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
      item_id VARCHAR(64) NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
      size_label VARCHAR(40) NOT NULL,
      stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_item_sizes_label
      ON inventory_item_sizes(item_id, LOWER(TRIM(size_label)));
    CREATE INDEX IF NOT EXISTS idx_inventory_item_sizes_item
      ON inventory_item_sizes(item_id, sort_order ASC, size_label ASC);

    ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS size_label VARCHAR(40) NOT NULL DEFAULT '';
    ALTER TABLE inventory_transfers ADD COLUMN IF NOT EXISTS size_label VARCHAR(40) NOT NULL DEFAULT '';
    ALTER TABLE inventory_student_issues ADD COLUMN IF NOT EXISTS size_label VARCHAR(40) NOT NULL DEFAULT '';
  `);
  if (!runner) {
    sizeTablesEnsured = true;
  }
}

export function normalizeSizesInput(
  rawSizes: Array<{sizeLabel: string; stockQty: number}>,
): Array<{sizeLabel: string; stockQty: number; sortOrder: number}> {
  const seen = new Set<string>();
  const normalized: Array<{sizeLabel: string; stockQty: number; sortOrder: number}> = [];
  rawSizes.forEach((row, idx) => {
    const label = clampStr((row.sizeLabel || '').trim(), 40);
    if (!label) {
      throw new HttpError(400, 'Every size row must have a size name (e.g., S, M, L, 22).');
    }
    const key = label.toLowerCase();
    if (seen.has(key)) {
      throw new HttpError(400, `Duplicate size "${label}" found. Use unique size names.`);
    }
    const qty = Math.max(0, Math.floor(Number(row.stockQty) || 0));
    seen.add(key);
    normalized.push({sizeLabel: label, stockQty: qty, sortOrder: idx});
  });
  if (normalized.length === 0) {
    throw new HttpError(400, 'Add at least one size when "Sizes Available" is enabled.');
  }
  return normalized;
}

export async function attachInventorySizes<
  T extends {id: string; hasSizes?: boolean},
>(
  runner: Pick<PoolClient, 'query'>,
  items: T[],
): Promise<Array<T & {hasSizes: boolean; sizes: InventorySizeRow[]}>> {
  if (items.length === 0) return [];
  const ids = items.map((i) => i.id);
  const res = await runner.query<InventorySizeRow>(
    `SELECT
       id,
       item_id AS "itemId",
       size_label AS "sizeLabel",
       stock_qty AS "stockQty",
       sort_order AS "sortOrder"
     FROM inventory_item_sizes
     WHERE item_id = ANY($1::text[])
     ORDER BY sort_order ASC, size_label ASC`,
    [ids],
  );
  const map = new Map<string, InventorySizeRow[]>();
  for (const row of res.rows) {
    const list = map.get(row.itemId) || [];
    list.push(row);
    map.set(row.itemId, list);
  }
  return items.map((item) => {
    const sizes = map.get(item.id) || [];
    return {
      ...item,
      hasSizes: Boolean(item.hasSizes || sizes.length > 0),
      sizes,
    };
  });
}

export async function loadItemSizesMap(
  runner: Pick<PoolClient, 'query'>,
  itemIds: string[],
): Promise<Map<string, InventorySizeRow[]>> {
  const map = new Map<string, InventorySizeRow[]>();
  if (itemIds.length === 0) return map;
  const res = await runner.query<InventorySizeRow>(
    `SELECT
       id,
       item_id AS "itemId",
       size_label AS "sizeLabel",
       stock_qty AS "stockQty",
       sort_order AS "sortOrder"
     FROM inventory_item_sizes
     WHERE item_id = ANY($1::text[])
     ORDER BY sort_order ASC, size_label ASC`,
    [itemIds],
  );
  for (const row of res.rows) {
    const list = map.get(row.itemId) || [];
    list.push(row);
    map.set(row.itemId, list);
  }
  return map;
}

export async function syncParentStockFromSizes(
  client: PoolClient,
  itemId: string,
): Promise<number> {
  const sumRes = await client.query<{total: string}>(
    `SELECT COALESCE(SUM(stock_qty), 0)::text AS total
     FROM inventory_item_sizes
     WHERE item_id = $1`,
    [itemId],
  );
  const total = Number(sumRes.rows[0]?.total || 0);
  await client.query(
    `UPDATE inventory_items SET stock_qty = $1, has_sizes = TRUE WHERE id = $2`,
    [total, itemId],
  );
  return total;
}

export async function upsertItemSizeDelta(
  client: PoolClient,
  params: {
    itemId: string;
    sizeLabel: string;
    delta: number;
    allowCreate?: boolean;
    itemLabel?: string;
    storeLabel?: string;
  },
): Promise<{sizeRow: InventorySizeRow; newItemTotal: number}> {
  const cleanLabel = clampStr((params.sizeLabel || '').trim(), 40);
  if (!cleanLabel) {
    throw new HttpError(400, 'Please select or enter a size.');
  }
  const existingRes = await client.query<{
    id: string;
    item_id: string;
    size_label: string;
    stock_qty: number;
    sort_order: number;
  }>(
    `SELECT id, item_id, size_label, stock_qty, sort_order
     FROM inventory_item_sizes
     WHERE item_id = $1 AND LOWER(TRIM(size_label)) = LOWER(TRIM($2))
     LIMIT 1
     FOR UPDATE`,
    [params.itemId, cleanLabel],
  );

  let sizeRow: InventorySizeRow;
  if (existingRes.rows[0]) {
    const cur = existingRes.rows[0];
    const nextSizeQty = cur.stock_qty + params.delta;
    if (nextSizeQty < 0) {
      throw new HttpError(
        400,
        `Insufficient stock for ${params.itemLabel || 'item'} (Size ${cur.size_label})${params.storeLabel ? ` in ${params.storeLabel}` : ''}. Available: ${cur.stock_qty}.`,
      );
    }
    const updRes = await client.query<InventorySizeRow>(
      `UPDATE inventory_item_sizes
       SET stock_qty = $1
       WHERE id = $2
       RETURNING id, item_id AS "itemId", size_label AS "sizeLabel", stock_qty AS "stockQty", sort_order AS "sortOrder"`,
      [nextSizeQty, cur.id],
    );
    sizeRow = updRes.rows[0];
  } else {
    if (!params.allowCreate || params.delta < 0) {
      throw new HttpError(
        400,
        `Size "${cleanLabel}" is not available${params.storeLabel ? ` in ${params.storeLabel}` : ''}.`,
      );
    }
    const maxSortRes = await client.query<{max_sort: string}>(
      `SELECT COALESCE(MAX(sort_order), -1)::text AS max_sort FROM inventory_item_sizes WHERE item_id = $1`,
      [params.itemId],
    );
    const nextSort = (Number(maxSortRes.rows[0]?.max_sort ?? -1) || 0) + 1;
    const sizeId = sanitizeId(`isz-${Date.now()}-${Math.floor(Math.random() * 100000)}`);
    const insRes = await client.query<InventorySizeRow>(
      `INSERT INTO inventory_item_sizes (id, owner_id, item_id, size_label, stock_qty, sort_order)
       VALUES ($1, 'demo-owner', $2, $3, $4, $5)
       RETURNING id, item_id AS "itemId", size_label AS "sizeLabel", stock_qty AS "stockQty", sort_order AS "sortOrder"`,
      [sizeId, params.itemId, cleanLabel, params.delta, nextSort],
    );
    sizeRow = insRes.rows[0];
  }

  const newItemTotal = await syncParentStockFromSizes(client, params.itemId);
  return {sizeRow, newItemTotal};
}
