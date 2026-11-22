/**
 * Scanning real-world Open Food Facts products: the product keeps everything Open Food Facts
 * knows (pack size, serving, category, one item of a multipack), is linked to the right
 * ingredient (or none), and is dated once it's named. The data here is taken from real UK
 * products (see docs/testing/test-barcodes.md).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FOOD_GROUPS, type LocationDto, type ScanAddResult, type ScanResult } from '@snackoverflow/shared';
import { offFoodGroups } from '../src/services/catalog';
import { type Client, FakeOff, makeTestApp, setupAdmin, type TestApp } from './helpers';

const PRODUCTS = {
  // Tropicana-style orange juice: "orange" is an alias of Lemons, but it's a drink.
  juice: { code: '5052910759092', name: 'Orange Juice With Bits Not From Concentrate', brand: 'Tesco', quantity: '1litre', servingGrams: 150, categories: ['en:beverages', 'en:fruit-based-beverages', 'en:juices-and-nectars', 'en:fruit-juices', 'en:orange-juices'] },
  beanz: { code: '5000157024671', name: 'Beanz in a rich tomato sauce', brand: 'Heinz', quantity: '415g', servingGrams: 207, categories: ['en:plant-based-foods-and-beverages', 'en:legumes', 'en:canned-foods', 'en:prepared-vegetables', 'en:baked-beans-in-tomato-sauce', 'en:canned-legumes', 'en:canned-common-beans'] },
  tomatoes: { code: '5031021164032', name: 'Italian Chopped Tomatoes', brand: 'TESCO', quantity: '400g', servingGrams: 200, categories: ['en:canned-foods', 'en:tomatoes-and-their-products', 'en:vegetables', 'en:canned-tomato-products', 'en:canned-vegetables', 'en:tomatoes', 'en:canned-tomatoes'] },
  hulaHoops: { code: '5000237117446', name: 'ORIGINAL SALTED POTATO RINGS', brand: 'Hula Hoops', quantity: '6X24g', servingGrams: 24, categories: ['en:snacks', 'en:salty-snacks', 'en:appetizers', 'en:crisps'] },
  cola: { code: '5449000214799', name: 'Coke Zero', brand: 'Coca-Cola', quantity: '330 mL', categories: ['en:beverages', 'en:carbonated-drinks', 'en:sodas', 'en:diet-sodas'] },
  potNoodle: { code: '5000118203503', name: 'Chicken & Mushroom Flavour', brand: 'POT noodle', quantity: '90 g', categories: ['en:dried-products-to-be-rehydrated', 'en:noodles', 'en:instant-noodles'] },
  bacon: { code: '5060055252293', name: '6 Smoked Back Bacon Rashers', brand: 'Finnebrogue', quantity: '6 smoked rashers, 200g', productQuantity: { amount: 200, unit: 'g' }, categories: ['en:meats', 'en:cured-pork-meats', 'en:bacon'] },
  eggs: { code: '4056489175209', name: 'Large Free Range Eggs', brand: 'Woodcote', quantity: '12 large eggs', servingGrams: 68, categories: ['en:farming-products', 'en:eggs', 'en:chicken-eggs'] },
  kitkat: { code: '7613035219489', name: 'Kat 2 Finger Milk Chocolate Biscuit Bar Pack', brand: 'KitKat', quantity: '21 x 20.7g bars / 434.7g net', servingGrams: 20.7, categories: ['en:snacks', 'en:sweet-snacks', 'en:biscuits-and-cakes', 'en:biscuits', 'en:chocolate-biscuits'] },
  pringles: { code: '5053990161669', name: '098381 Pringles Paprika', brand: 'Pringles', quantity: '165 g', servingGrams: 30, categories: ['en:snacks', 'en:salty-snacks', 'en:crisps'] },
};

let t: TestApp;
let api: Client;
let loc: Record<'fridge' | 'freezer' | 'cupboard', LocationDto>;

beforeEach(async () => {
  t = await makeTestApp({ off: new FakeOff(Object.fromEntries(Object.values(PRODUCTS).map(({ code, ...p }) => [code, p]))) });
  api = await setupAdmin(t.app);
  loc = Object.fromEntries((await api.get<LocationDto[]>('/api/locations')).map((l) => [l.type, l])) as typeof loc;
});
afterEach(async () => {
  await t.close();
});

const scan = (code: string, where: keyof typeof loc = 'cupboard') => api.post<ScanAddResult>('/api/scan/add', { barcode: code, locationId: loc[where].id });

describe('what a scanned product is', () => {
  it("never links a product to an ingredient from another food group (orange juice isn't Lemons)", async () => {
    const { product } = await scan(PRODUCTS.juice.code, 'fridge');
    expect(product).toMatchObject({ ingredientId: null, foodGroup: 'Drinks', packAmount: 1, packUnit: 'l', displayUnit: 'ml', servingGrams: 150 });
  });

  it('links by Open Food Facts category when one names an ingredient', async () => {
    expect((await scan(PRODUCTS.beanz.code)).product).toMatchObject({ ingredientName: 'Baked beans', foodGroup: 'Tinned & Canned Food', servingGrams: 207 });
    expect((await scan(PRODUCTS.tomatoes.code)).product).toMatchObject({ ingredientName: 'Chopped tomatoes', foodGroup: 'Tinned & Canned Food' });
    expect((await scan(PRODUCTS.hulaHoops.code)).product).toMatchObject({ name: 'Original Salted Potato Rings', ingredientName: 'Crisps', foodGroup: 'Snacks' });
    expect((await scan(PRODUCTS.bacon.code, 'fridge')).product).toMatchObject({ ingredientName: 'Bacon', foodGroup: 'Meat' });
  });

  it("gives a branded food with no ingredient its category from Open Food Facts", async () => {
    expect((await scan(PRODUCTS.cola.code)).product).toMatchObject({ ingredientId: null, foodGroup: 'Drinks' });
    // "Chicken & Mushroom" is a flavour: it isn't Mushrooms, it's instant noodles.
    expect((await scan(PRODUCTS.potNoodle.code)).product).toMatchObject({ ingredientName: 'Noodles', foodGroup: 'Grains & Cereals' });
  });

  it("reads pack sizes however they're written", async () => {
    // The wording's count ("6 smoked rashers") gives way to the weight.
    expect((await scan(PRODUCTS.bacon.code, 'fridge')).product).toMatchObject({ packAmount: 200, packUnit: 'g', packGrams: 200 });
    // A dozen eggs is a count, weighed by the egg.
    const eggs = await scan(PRODUCTS.eggs.code, 'fridge');
    expect(eggs.product).toMatchObject({ ingredientName: 'Eggs', packAmount: 12, packUnit: 'count' });
    expect(eggs.change.item.displayUnit).toBe('count');
    expect(eggs.product.packGrams).toBeGreaterThan(600);
  });

  it('knows one item of a multipack and the label serving', async () => {
    const { product } = await scan(PRODUCTS.kitkat.code);
    expect(product).toMatchObject({ packGrams: 434.7, portionGrams: 20.7, servingGrams: 20.7, foodGroup: 'Sweets & Confectionery', ingredientName: 'Biscuits' });
    expect((await scan(PRODUCTS.hulaHoops.code)).product).toMatchObject({ packGrams: 144, portionGrams: 24, servingGrams: 24 });
  });

  it('drops a stock code typed in front of the name', async () => {
    expect((await scan(PRODUCTS.pringles.code)).product.name).toBe('Pringles Paprika');
  });
});

describe('different foods are never one food', () => {
  it('matches recipe lines to their own food, not a lookalike', async () => {
    const lines = ['2 tbsp mayonnaise', '1 tbsp tomato ketchup', '1 tsp english mustard', '1 tsp black pepper', '1 red pepper', '2 tbsp natural yogurt', '150g greek yogurt', '1 tin kidney beans', '1 tin chickpeas', '2 limes', '1 orange', '1 pear', '200g cream cheese', '100g sweetcorn', '100g frozen peas', '2 wraps'];
    const drafts = await api.post<{ text: string; ingredientName: string | null }[]>('/api/recipes/parse-lines', { lines });
    expect(drafts.map((d) => d.ingredientName)).toEqual([
      'Mayonnaise', 'Ketchup', 'Mustard', 'Black pepper', 'Red peppers', 'Natural yogurt', 'Greek yogurt', 'Kidney beans', 'Chickpeas', 'Limes', 'Oranges', 'Pears', 'Cream cheese', 'Sweetcorn', 'Frozen peas', 'Wraps',
    ]);
  });

  it("links a jar of mayonnaise to Mayonnaise, not Ketchup", async () => {
    t.off.products['5000184321064'] = { name: 'REAL MAYONNAISE', brand: "Hellmann's", quantity: '400 g', categories: ['en:sauces', 'en:emulsified-sauces', 'en:mayonnaises'] };
    expect((await scan('5000184321064')).product).toMatchObject({ name: 'Real Mayonnaise', ingredientName: 'Mayonnaise', foodGroup: 'Sauces & Condiments' });
  });
});

describe('products made before Open Food Facts had everything', () => {
  it('fills in a missing serving size and category on a later scan, then waits a month before asking again', async () => {
    t.off.products[PRODUCTS.cola.code] = { name: 'Coke Zero', brand: 'Coca-Cola', quantity: '330 mL', categories: [] };
    const first = await scan(PRODUCTS.cola.code);
    expect(first.product).toMatchObject({ foodGroup: null, servingGrams: null });
    // Open Food Facts learns them.
    t.off.products[PRODUCTS.cola.code] = { name: 'Coke Zero', brand: 'Coca-Cola', quantity: '1.5 L', servingGrams: 250, categories: PRODUCTS.cola.categories };
    t.off.calls = [];
    await scan(PRODUCTS.cola.code);
    expect(t.off.calls).toEqual([]); // asked when it was made: not again straight away
    t.setNow('2026-12-20T12:00:00Z');
    const later = await scan(PRODUCTS.cola.code);
    expect(t.off.calls).toEqual([PRODUCTS.cola.code]);
    // Only what was missing: the pack size it already had stays.
    expect(later.product).toMatchObject({ foodGroup: 'Drinks', servingGrams: 250, packAmount: 330, packUnit: 'ml' });
  });
});

describe('naming an unknown barcode', () => {
  it('adds the pack only when it is named, dated from its shelf life', async () => {
    const r = await api.post<ScanResult>('/api/scan/add', { barcode: '5099999999981', locationId: loc.cupboard.id });
    expect(r.status).toBe('unknown');
    const milk = (await api.get<{ id: string; name: string }[]>('/api/ingredients?q=milk')).find((i) => i.name === 'Milk')!;
    const named = await api.post<ScanAddResult>('/api/scan/new', { barcode: '5099999999981', locationId: loc.fridge.id, name: 'Farm shop milk', ingredientId: milk.id, packAmount: 1, packUnit: 'l', nutritionPer100g: { kcal: 64 } });
    // Milk keeps 8 days from 12 November.
    expect(named.change.item).toMatchObject({ bestBefore: '2026-11-20', locationName: 'Fridge', productName: 'Farm shop milk' });
    expect(named.product).toMatchObject({ displayUnit: 'ml', nutritionPer100g: { kcal: 64 } });
  });
});

describe('docs/data/off-categories.csv', () => {
  it('names only real food groups', () => {
    const groups = new Set(t.ctx.seed.offCategoryGroups.values());
    expect([...groups].filter((g) => !(FOOD_GROUPS as readonly string[]).includes(g))).toEqual([]);
    expect(groups.size).toBe(FOOD_GROUPS.length);
  });

  it('picks the most specific category', () => {
    expect(offFoodGroups(['en:snacks', 'en:sweet-snacks', 'en:chocolates'], t.ctx.seed.offCategoryGroups)).toEqual(['Sweets & Confectionery', 'Snacks']);
  });
});
