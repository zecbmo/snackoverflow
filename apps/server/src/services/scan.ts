/** Turning a scanned barcode into a product: this household's products first, then Open Food Facts, else an unknown product to name later. */
import { and, eq, isNull, notInArray } from 'drizzle-orm';
import { expandReceiptText, isFoodGroup, normaliseUnit, type OffMatchDto, type OffMatchSearchDto, type ScanNewInput, type ParsedQuantity, parsePackQuantity, scannedProductName, tidyCapitals, toGrams } from '@snackoverflow/shared';
import type { AppContext, Auth } from '../context';
import type { Db } from '../db/client';
import type { OffProduct } from './off';
import { lookupLocalOff, searchLocalOff } from './offDump';
import { barcodes, products } from '../db/schema';
import { ingredientAliases } from '../db/seed';
import { findProductByBarcode, loadCatalog, measuresFor, offFoodGroups, packFields, type ProductRow, suggestCategory, suggestOffIngredient } from './catalog';

export interface ResolvedProduct {
  /** Null when nobody knows the barcode: nothing is saved until someone names it. */
  product: ProductRow | null;
  known: boolean;
  created: boolean;
  /** For an unknown barcode, what Open Food Facts has without a name (brand, size, nutrition). */
  prefill: OffMatchDto | null;
}

export async function resolveBarcode(ctx: AppContext, auth: Auth, code: string): Promise<ResolvedProduct> {
  const existing = await findProductByBarcode(ctx.db, auth.household.id, code);
  if (existing && existing.name !== null) {
    // Made from Open Food Facts when it had no pack size, serving size or category: it may have learned them since.
    // Only then, so a product that's complete is never looked up again.
    if (incompleteFromOff(existing, ctx.now())) {
      const filled = await fillFromOff(ctx, auth, existing, code);
      if (filled) return { product: filled, known: true, created: false, prefill: null };
    }
    return { product: existing, known: true, created: false, prefill: null };
  }

  const off = await offFor(ctx, code);
  const catalog = await loadCatalog(ctx.db, auth.household.id);
  // Nobody has a name for it: nothing is saved (no product, no pack) until someone names it.
  if (!off?.name) return { product: null, known: false, created: false, prefill: off ? matchDto(offValues(ctx, auth, { ...off, name: '' }, catalog), off) : null };
  const values = offValues(ctx, auth, off, catalog);

  // Bought on a receipt but never scanned: link this barcode to that product rather than making a duplicate.
  const linked = await linkReceiptProduct(ctx, auth, code, off.name, values.ingredientId ?? null, values.packGrams ?? null);
  if (linked) return { product: linked, known: true, created: false, prefill: null };

  const result = await ctx.db.transaction(async (tx) => {
    const [p] = await tx.insert(products).values(values).returning();
    if (!p) throw new Error('Could not save the product');
    const inserted = await tx
      .insert(barcodes)
      .values({ householdId: auth.household.id, code, productId: p.id })
      .onConflictDoNothing()
      .returning();
    if (inserted.length === 0) {
      // Someone else scanned the same new barcode at the same moment; use theirs.
      await tx.delete(products).where(eq(products.id, p.id));
      return null;
    }
    return p;
  });
  if (!result) {
    const theirs = await findProductByBarcode(ctx.db, auth.household.id, code);
    if (!theirs) throw new Error('Barcode vanished');
    return { product: theirs, known: true, created: false, prefill: null };
  }
  ctx.live.publish(auth.household.id, 'products');
  return { product: result, known: true, created: true, prefill: null };
}

/**
 * A barcode nobody knew, now named: the product and its barcode, made in the caller's transaction.
 * If someone else named the same barcode meanwhile, theirs is used.
 */
export async function createScannedProduct(
  ctx: AppContext,
  db: Db,
  auth: Auth,
  input: Omit<ScanNewInput, 'locationId' | 'count' | 'scannedAt'>,
): Promise<ProductRow> {
  const theirs = await findProductByBarcode(db, auth.household.id, input.barcode);
  if (theirs?.name) return theirs;
  // An unnamed one from before unknown barcodes stopped being saved: it's replaced.
  if (theirs) await db.delete(products).where(eq(products.id, theirs.id));
  const catalog = await loadCatalog(db, auth.household.id);
  const pack = packFields(input.packAmount, input.packUnit, ctx.seed.units, measuresFor(input.ingredientId ?? null, catalog));
  const [p] = await db
    .insert(products)
    .values({
      householdId: auth.household.id,
      name: input.name,
      brand: input.brand ?? null,
      imageUrl: input.imageUrl ?? null,
      ingredientId: input.ingredientId ?? null,
      shelfLifeCategoryId: input.shelfLifeCategoryId ?? null,
      nutritionPer100g: input.nutritionPer100g ?? null,
      servingGrams: input.servingGrams ?? null,
      portionGrams: input.portionGrams ?? null,
      foodGroup: input.foodGroup ?? null,
      source: 'scan',
      ...pack,
    })
    .returning();
  if (!p) throw new Error('Could not save the product');
  await db.insert(barcodes).values({ householdId: auth.household.id, code: input.barcode, productId: p.id });
  ctx.live.publish(auth.household.id, 'products');
  return p;
}

/**
 * What Open Food Facts knows about a barcode. Their API is asked whenever it's switched on: it's
 * up to date and has what the local copy may not (the label's serving size, the English name, the
 * pack size as a number). The local copy fills any gaps, and answers alone when the API can't be
 * reached, so scanning keeps working with Open Food Facts down. A new product is only looked up
 * once per household, so the wait is worth it for complete data.
 */
async function offFor(ctx: AppContext, code: string): Promise<LookedUp | null> {
  const local = ctx.config.OFF_DUMP_ENABLED ? await lookupLocalOff(ctx.db, code) : null;
  const live = ctx.config.OFF_ENABLED ? await ctx.off.lookup(code) : null;
  if (!live) return local ? { ...local, live: false } : null;
  return { ...(local ? mergeOff(live, local) : live), live: true };
}

/** What Open Food Facts knows, and whether their API answered (rather than only the local copy). */
type LookedUp = OffProduct & { live: boolean };

/** Open Food Facts' live answer, with any gaps filled from the local copy. */
export function mergeOff(live: OffProduct, local: OffProduct): OffProduct {
  return {
    barcode: live.barcode,
    name: live.name ?? local.name,
    brand: live.brand ?? local.brand,
    quantity: live.quantity ?? local.quantity,
    productQuantity: live.productQuantity ?? local.productQuantity ?? null,
    imageUrl: live.imageUrl ?? local.imageUrl,
    categories: live.categories.length ? live.categories : local.categories,
    nutritionPer100g: live.nutritionPer100g ?? local.nutritionPer100g,
    servingGrams: live.servingGrams ?? local.servingGrams ?? null,
  };
}

/**
 * Fill in what a product made from Open Food Facts is missing (pack size, serving size, the weight
 * of one item of a multipack, its category) when Open Food Facts has it now. Only what's missing:
 * anything the household has set is left alone. Null when there's nothing new.
 */
async function fillFromOff(ctx: AppContext, auth: Auth, existing: ProductRow, code: string): Promise<ProductRow | null> {
  const off = await offFor(ctx, code).catch(() => null);
  if (!off?.name) return null;
  const values = offValues(ctx, auth, off, await loadCatalog(ctx.db, auth.household.id));
  // Open Food Facts answered: what it still hasn't got isn't asked for again for a while.
  const patch: Partial<typeof products.$inferInsert> = off.live ? { offCheckedAt: ctx.now() } : {};
  if (existing.packGrams === null && values.packGrams) {
    patch.packGrams = values.packGrams;
    patch.packAmount = values.packAmount;
    patch.packUnit = values.packUnit;
    patch.displayUnit = values.displayUnit;
  }
  const pack = patch.packGrams ?? existing.packGrams;
  if (existing.servingGrams === null && off.servingGrams && (!pack || off.servingGrams < pack * 0.95)) patch.servingGrams = off.servingGrams;
  if (existing.portionGrams === null && values.portionGrams) patch.portionGrams = values.portionGrams;
  const group = offFoodGroups(off.categories, ctx.seed.offCategoryGroups)[0];
  if (existing.foodGroup === null && existing.ingredientId === null && isFoodGroup(group)) patch.foodGroup = group;
  const learned = Object.keys(patch).some((k) => k !== 'offCheckedAt');
  if (!Object.keys(patch).length) return null;
  const [updated] = await ctx.db.update(products).set(patch).where(eq(products.id, existing.id)).returning();
  if (!learned) return null;
  ctx.live.publish(auth.household.id, 'products');
  return updated ?? null;
}

/** How long before asking Open Food Facts again about a serving size or category it didn't have. */
const RECHECK_DAYS = 30;

/**
 * Whether a product made from Open Food Facts is missing something it may have learned since. With
 * no pack size its amount can't be shown, so that's asked about on every scan; a missing serving
 * size or category (many foods have none) at most once a month.
 */
function incompleteFromOff(p: ProductRow, now: Date): boolean {
  if (p.source !== 'off') return false;
  if (p.packGrams === null) return true;
  const missing = p.servingGrams === null || (p.foodGroup === null && p.ingredientId === null);
  return missing && (!p.offCheckedAt || now.getTime() - p.offCheckedAt.getTime() > RECHECK_DAYS * 86_400_000);
}

/** The pack size from Open Food Facts: the label's wording, unless that's only a count and there's a number. */
function offPack(off: OffProduct): ParsedQuantity | null {
  const text = parsePackQuantity(off.quantity);
  const number = off.productQuantity ? { amount: off.productQuantity.amount, unit: normaliseUnit(off.productQuantity.unit) } : null;
  if (text && (text.unit !== 'count' || !number)) return text;
  return number ?? text;
}

/** A product's fields from Open Food Facts, linked to the household's ingredient or shelf-life category when one fits. */
function offValues(ctx: AppContext, auth: Auth, off: OffProduct & { live?: boolean }, catalog: Awaited<ReturnType<typeof loadCatalog>>): typeof products.$inferInsert {
  const ingredient = suggestOffIngredient(off.name!, off.categories, [...catalog.ingredients.values()], ingredientAliases(ctx.seed), ctx.seed.offCategoryGroups);
  // Capitals tidied, and the brand in front of a branded thing whose name alone doesn't say what it is (Pringles "Original").
  const name = scannedProductName(off.name!, off.brand, { generic: Boolean(ingredient) });
  const category = ingredient ? null : suggestCategory(off.name!, off.categories, [...catalog.categories.values()]);
  // With no ingredient, the category (food group) comes from Open Food Facts' own categories.
  const foodGroup = ingredient ? null : (offFoodGroups(off.categories, ctx.seed.offCategoryGroups)[0] ?? null);
  const qty = offPack(off);
  const measures = measuresFor(ingredient?.id ?? null, catalog);
  const pack = packFields(qty?.amount, qty?.unit, ctx.seed.units, measures);
  // One item of a multipack ("21 x 20.7g bars"), so one can be planned or eaten at a time.
  const item = qty?.items && qty.items > 1 && qty.itemAmount ? toGrams(qty.itemAmount, qty.unit, ctx.seed.units, measures) : null;
  // The label's serving ("30g"), unless it's the whole pack or more: then the pack is the serving already.
  const serving = off.servingGrams && (!pack.packGrams || off.servingGrams < pack.packGrams * 0.95) ? off.servingGrams : null;
  return {
    householdId: auth.household.id,
    name,
    brand: off.brand ? tidyCapitals(off.brand) : null,
    imageUrl: off.imageUrl,
    ingredientId: ingredient?.id ?? null,
    shelfLifeCategoryId: category?.id ?? null,
    foodGroup: isFoodGroup(foodGroup) ? foodGroup : null,
    nutritionPer100g: off.nutritionPer100g,
    source: 'off',
    servingGrams: serving,
    portionGrams: item ? Math.round(item * 10) / 10 : null,
    // Made from the local copy alone (the API didn't answer): ask the API on the next scan.
    offCheckedAt: off.live ? ctx.now() : null,
    ...pack,
  };
}

/**
 * Open Food Facts products by name, for a scanned barcode it doesn't have: the same food under
 * another barcode, whose details can be copied. The local copy first (no network), else their search.
 */
export async function offMatches(ctx: AppContext, auth: Auth, q: string): Promise<OffMatchSearchDto> {
  if (!q.trim()) return { status: 'ok', results: [] };
  let found: OffProduct[] = ctx.config.OFF_DUMP_ENABLED ? await searchLocalOff(ctx.db, q, 12) : [];
  if (!found.length) {
    if (!ctx.config.OFF_ENABLED) return { status: ctx.config.OFF_DUMP_ENABLED ? 'ok' : 'unavailable', results: [] };
    const r = await ctx.off.search(q);
    if (r.status === 'busy') return { status: 'busy', results: [] };
    if (r.status === 'failed') return { status: 'unavailable', results: [] };
    found = r.products.slice(0, 12);
  }
  const catalog = await loadCatalog(ctx.db, auth.household.id);
  return {
    status: 'ok',
    results: found
      .filter((p) => p.name)
      .map((p) => matchDto(offValues(ctx, auth, p, catalog), p)),
  };
}

/** An Open Food Facts product as the "What is it?" form uses it. */
function matchDto(v: typeof products.$inferInsert, p: OffProduct): OffMatchDto {
  return {
    barcode: p.barcode,
    name: v.name ?? '',
    brand: v.brand ?? null,
    quantity: p.quantity,
    packAmount: v.packGrams ? (v.packAmount ?? null) : null,
    packUnit: v.packGrams ? (v.packUnit ?? null) : null,
    ingredientId: v.ingredientId ?? null,
    nutritionPer100g: p.nutritionPer100g,
    kcalPer100g: p.nutritionPer100g?.kcal != null ? Math.round(p.nutritionPer100g.kcal) : null,
    servingGrams: v.servingGrams ?? null,
    portionGrams: v.portionGrams ?? null,
    foodGroup: v.foodGroup ?? null,
    imageUrl: p.imageUrl,
  };
}

export async function productById(ctx: AppContext, auth: Auth, id: string): Promise<ProductRow | null> {
  const [p] = await ctx.db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.householdId, auth.household.id)));
  return p ?? null;
}

function nameWords(s: string): Set<string> {
  return new Set(expandReceiptText(s).split(' ').filter((w) => w.length > 2 && !/^\d/.test(w)).map((w) => w.replace(/s$/, '')));
}

async function linkReceiptProduct(ctx: AppContext, auth: Auth, code: string, name: string, ingredientId: string | null, packGrams: number | null): Promise<ProductRow | null> {
  const withCodes = ctx.db.select({ id: barcodes.productId }).from(barcodes).where(eq(barcodes.householdId, auth.household.id));
  const candidates = await ctx.db
    .select()
    .from(products)
    .where(and(eq(products.householdId, auth.household.id), eq(products.source, 'receipt'), isNull(products.recipeId), notInArray(products.id, withCodes)));
  const want = nameWords(name);
  let best: { p: ProductRow; score: number } | null = null;
  for (const p of candidates) {
    if (ingredientId && p.ingredientId && p.ingredientId !== ingredientId) continue;
    // A different pack size is a different product (2 pints vs 4 pints).
    if (packGrams && p.packGrams && Math.abs(packGrams - p.packGrams) / Math.max(packGrams, p.packGrams) > 0.1) continue;
    const have = nameWords(p.name ?? '');
    let common = 0;
    for (const w of want) if (have.has(w)) common++;
    const score = want.size && have.size ? common / Math.min(want.size, have.size) : 0;
    if (score > (best?.score ?? 0)) best = { p, score };
  }
  if (!best || best.score < 0.6) return null;
  const inserted = await ctx.db.insert(barcodes).values({ householdId: auth.household.id, code, productId: best.p.id }).onConflictDoNothing().returning();
  if (!inserted.length) return null;
  ctx.live.publish(auth.household.id, 'products');
  return best.p;
}
