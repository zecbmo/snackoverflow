/** API input schemas, shared by the server (validation) and the web app (forms and types). */
import { z } from 'zod';
import { isCalendarDate } from './dates';
import { LOCATION_TYPES, STOCK_STATES } from './shelfLife';
import { MEAL_SLOTS } from './shopping';
import { FOOD_GROUPS } from './foodGroups';

export const calendarDate = z.string().refine(isCalendarDate, { message: 'Must be a date (YYYY-MM-DD)' });
export const id = z.uuid();
const name = z.string().trim().min(1, 'Required').max(120);
const optionalText = z.string().trim().max(500).nullish();
const password = z.string().min(8, 'At least 8 characters').max(200);
const email = z.email().trim().toLowerCase();
const days = z.number().int().min(0).max(3650).nullable();

export const ROLES = ['admin', 'member'] as const;
export type Role = (typeof ROLES)[number];

export const locationType = z.enum(LOCATION_TYPES);
export const stockState = z.enum(STOCK_STATES);
export const displayUnit = z.enum(['g', 'ml', 'count']);

// --- Auth and users -----------------------------------------------------------

/** A phone signing in gets its own token instead of a cookie. */
export const deviceInput = z.object({ name: z.string().trim().min(1).max(80), platform: z.enum(['android', 'web']).default('android') });
export const loginInput = z.object({ email, password: z.string().min(1), device: deviceInput.optional() });
export const appCodeInput = z.object({ code: z.string().min(16).max(200), device: deviceInput });
export const setupInput = z.object({ householdName: name, name, email, password });
export const acceptInviteInput = z.object({ name, email, password });
export const createInviteInput = z.object({ email: email.nullish(), role: z.enum(ROLES).default('member') });
/** A daily calorie target; null clears it. */
const kcalTarget = z.number().int().min(500).max(10000).nullable();
export const updateUserInput = z.object({ name: name.optional(), role: z.enum(ROLES).optional(), kcalTarget: kcalTarget.optional() });
export const updateMeInput = z.object({
  name: name.optional(),
  email: email.optional(),
  currentPassword: z.string().optional(),
  newPassword: password.optional(),
  kcalTarget: kcalTarget.optional(),
});

/** Household-wide choices for the optimiser and pricing. */
export const householdSettingsInput = z.object({
  pricingEnabled: z.boolean(),
  /** Don't suggest a recipe cooked or planned within this many days. */
  noRepeatDays: z.number().int().min(0).max(60),
  /** Tags the optimiser never suggests (e.g. "dessert"). */
  excludedTags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(30),
  /** Most extra ingredients a suggestion may need buying. */
  maxExtraIngredients: z.number().int().min(0).max(10),
  /** Unmatched recipe foods (by foodKey) the household chose not to link, e.g. "water". */
  ignoredFoods: z.array(z.string().trim().min(1).max(200)).max(1000),
});
export type HouseholdSettings = z.infer<typeof householdSettingsInput>;
export const DEFAULT_HOUSEHOLD_SETTINGS: HouseholdSettings = { pricingEnabled: false, noRepeatDays: 7, excludedTags: [], maxExtraIngredients: 3, ignoredFoods: [] };

export const updateHouseholdInput = z.object({
  settings: householdSettingsInput.partial().optional(),
  name: name.optional(),
  timeZone: z
    .string()
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat('en-GB', { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, 'Unknown time zone')
    .optional(),
});

// --- Locations, ingredients, products -----------------------------------------

export const locationInput = z.object({
  name,
  type: locationType,
  icon: z.string().trim().max(40).nullish(),
});

export const shelfLifeInput = z.object({
  closedDays: days.optional(),
  openedDays: days.optional(),
  frozenDays: days.optional(),
  defrostedDays: days.optional(),
});

export const nutritionInput = z
  .object({
    // Per 100g: nothing is over 900 (pure fat).
    kcal: z.number().min(0).max(900, "That's too high: nothing is over 900 kcal per 100g.").nullish(),
    protein: z.number().min(0).nullish(),
    carbs: z.number().min(0).nullish(),
    sugars: z.number().min(0).nullish(),
    fat: z.number().min(0).nullish(),
    saturates: z.number().min(0).nullish(),
    fibre: z.number().min(0).nullish(),
    salt: z.number().min(0).nullish(),
  })
  .partial();
export type Nutrition = z.infer<typeof nutritionInput>;

export const ingredientInput = z.object({
  name,
  aisle: z.string().trim().max(60).nullish(),
  shelfLifeCategoryId: id.nullish(),
  densityGPerMl: z.number().positive().max(5).nullish(),
  gramsPerCount: z.number().positive().max(100_000).nullish(),
  countUnit: z.string().trim().max(30).nullish(),
  trackRunningLow: z.boolean().optional(),
  shelfLife: shelfLifeInput.optional(),
  foodGroup: z.enum(FOOD_GROUPS).nullish(),
  /** Typical nutrition per 100g, for recipes' calories when no product says. */
  nutritionPer100g: nutritionInput.nullish(),
  /** Its swap group: foods that can stand in for each other in a recipe. */
  swapGroupId: id.nullish(),
});


export const productInput = z.object({
  name,
  brand: optionalText,
  imageUrl: z.url().nullish(),
  ingredientId: id.nullish(),
  shelfLifeCategoryId: id.nullish(),
  /** Pack size as sold, e.g. 2.27 + "l"; stored in grams. */
  packAmount: z.number().positive().max(1_000_000).nullish(),
  packUnit: z.string().trim().max(20).nullish(),
  nutritionPer100g: nutritionInput.nullish(),
  /** One serving as the label gives it, in grams (or ml). */
  servingGrams: z.number().min(1).max(2000).nullish(),
  /** One item of a multipack (a single bar of four), in grams: lets people plan and eat one at a time. */
  portionGrams: z.number().positive().max(100_000).nullish(),
  /** Overrides the ingredient's food group; null means "from its ingredient". */
  foodGroup: z.enum(FOOD_GROUPS).nullish(),
  barcodes: z.array(z.string().trim().regex(/^[0-9A-Za-z-]{4,64}$/, 'Not a valid barcode')).optional(),
});
export const updateProductInput = productInput.partial();

/** A barcode nobody knew, named: the product and its packs are made together, or not at all. */
export const scanNewInput = productInput.omit({ barcodes: true }).extend({
  barcode: z.string().trim().regex(/^[0-9A-Za-z-]{4,64}$/, 'Not a valid barcode'),
  locationId: id.optional(),
  count: z.number().int().min(1).max(24).default(1),
  /** When the scan really happened, for scans queued offline. */
  scannedAt: z.iso.datetime({ offset: true }).optional(),
});
export type ScanNewInput = z.infer<typeof scanNewInput>;

// --- Stock ----------------------------------------------------------------------

export const useAmountInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('all') }),
  z.object({ kind: z.literal('fraction'), fraction: z.number().gt(0).max(1) }),
  z.object({ kind: z.literal('grams'), grams: z.number().gt(0).max(1_000_000) }),
]);

export const useStockInput = z.object({
  amount: useAmountInput,
  /** Also log it as eaten by you (default: today, the meal for the time of day). */
  log: z.object({ date: calendarDate.optional(), slot: z.enum(MEAL_SLOTS).optional() }).optional(),
  /** With `all`: everything on the stock row (every pack of this food in this place), not just this pack. */
  wholeRow: z.boolean().optional(),
  /** The pack being used is finished now, whatever the numbers say ("that's the bread done"). */
  finishOpen: z.boolean().optional(),
});
export const discardStockInput = z.object({ amount: useAmountInput.default({ kind: 'all' }) });
export const moveStockInput = z.object({ locationId: id });
export const freezeStockInput = z.object({ locationId: id.optional() });
export const defrostStockInput = z.object({ locationId: id.optional() });
export const stillSomeInput = z.object({ answer: z.enum(['yes', 'nearly-gone', 'none']) });

export const adjustStockInput = z
  .object({
    bestBefore: calendarDate.nullable().optional(),
    locationId: id.optional(),
    /** Set the amount left as a fraction of the pack (0-1). */
    fractionLeft: z.number().min(0).max(1).optional(),
    remainingGrams: z.number().min(0).max(1_000_000).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), 'Nothing to change');

/** Merge packs of the same food in the same place into one. */
export const mergeStockInput = z.object({ ids: z.array(id).min(2).max(50) });

export const addStockInput = z.object({
  productId: id,
  locationId: id,
  count: z.number().int().min(1).max(50).default(1),
  bestBefore: calendarDate.nullish(),
});

export const scanInput = z.object({
  barcode: z.string().trim().regex(/^[0-9A-Za-z-]{4,64}$/, 'Not a valid barcode'),
  locationId: id.optional(),
  /** When the scan really happened, for scans queued offline and synced later. */
  scannedAt: z.iso.datetime({ offset: true }).optional(),
  /** Eat mode: which meal to log it to (defaults to the meal for the time of day). */
  slot: z.enum(MEAL_SLOTS).optional(),
});

// --- Notifications ----------------------------------------------------------------

export const NOTIFICATION_TYPES = ['weeklySummary', 'expiresTomorrow', 'mealTime', 'runningLow', 'listChanged', 'receiptReady'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
/** app = the in-app inbox (the bell) and the Android app's notifications. */
export const CHANNELS = ['app', 'push', 'email'] as const;
export type Channel = (typeof CHANNELS)[number];

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

export const notificationPrefsInput = z.object({
  // Partial: types added later fall back to their defaults.
  channels: z.partialRecord(z.enum(NOTIFICATION_TYPES), z.array(z.enum(CHANNELS))),
  quietStart: timeOfDay.nullable(),
  quietEnd: timeOfDay.nullable(),
});
export type NotificationPrefs = z.infer<typeof notificationPrefsInput>;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  channels: { weeklySummary: ['app', 'push', 'email'], expiresTomorrow: ['app', 'push'], mealTime: ['app', 'push'], runningLow: ['app'], listChanged: [], receiptReady: ['app'] },
  quietStart: '22:00',
  quietEnd: '07:00',
};

export const pushSubscriptionInput = z.object({
  endpoint: z.url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

export type LocationInput = z.infer<typeof locationInput>;
export type IngredientInput = z.infer<typeof ingredientInput>;

/**
 * Fix unmatched recipe lines: link them to an ingredient (or a new one), and optionally give
 * that ingredient the measure its lines need (grams per item for counted things).
 */
export const unmatchedFix = z
  .object({
    lineIds: z.array(id).min(1).max(500),
    ingredientId: id.nullish(),
    newIngredient: ingredientInput.nullish(),
    gramsPerCount: z.number().positive().max(100_000).nullish(),
    /** Nutrition per 100g for the ingredient (new or existing). */
    nutritionPer100g: nutritionInput.nullish(),
  })
  .refine((f) => Boolean(f.ingredientId) !== Boolean(f.newIngredient), 'Give either ingredientId or newIngredient.');
export const unmatchedFixInput = z.object({ fixes: z.array(unmatchedFix).min(1).max(200) });
/** Settings → AI: a key and model (null removes). The environment wins over these. */
export const aiSettingsInput = z.object({
  apiKey: z.string().trim().min(20, "That doesn't look like a whole key.").max(500).nullish(),
  model: z.string().trim().max(100).nullish(),
});
export const aiKeyTestInput = z.object({ apiKey: z.string().trim().min(20).max(500).nullish(), model: z.string().trim().max(100).nullish() });

/** Photos sent as base64 in JSON (so the app needs nothing extra to upload them). */
export const photoInput = z.object({ data: z.string().min(1).max(12_000_000), type: z.string().trim().max(40) });
export const photosInput = z.object({ photos: z.array(photoInput).min(1).max(6) });
/** Recipe photos for the bank: all one recipe (front and back of a card), or one recipe each. */
export const recipeScansInput = z.object({ photos: z.array(photoInput).min(1).max(20), separate: z.boolean().default(false) });
/** Make up a recipe that uses food going off. */
export const useItUpInput = z.object({ serves: z.number().int().min(1).max(20).default(2), request: z.string().trim().max(300).nullish() });

export const unmatchedIgnoreInput = z.object({ keys: z.array(z.string().trim().min(1).max(200)).min(1).max(200), ignored: z.boolean().default(true) });
export type UnmatchedFix = z.infer<typeof unmatchedFix>;
export type ProductInput = z.infer<typeof productInput>;
export type UseAmountInput = z.infer<typeof useAmountInput>;
export type AdjustStockInput = z.infer<typeof adjustStockInput>;
export type MergeStockInput = z.infer<typeof mergeStockInput>;

// --- Recipes and cooking ------------------------------------------------------------

export const recipeIngredientInput = z.object({
  /** The line as written in the recipe ("2 large Maris Pipers, peeled"). */
  text: z.string().trim().min(1).max(300),
  amount: z.number().positive().max(100_000).nullish(),
  unit: z.string().trim().max(30).nullish(),
  ingredientId: id.nullish(),
  productId: id.nullish(),
  note: z.string().trim().max(200).nullish(),
  optional: z.boolean().default(false),
});

export const recipeInput = z.object({
  title: z.string().trim().min(1, 'Required').max(200),
  serves: z.number().int().min(1).max(100).default(4),
  steps: z.array(z.string().trim().min(1).max(4000)).max(100).default([]),
  imageUrl: z.url().nullish(),
  sourceUrl: z.url().nullish(),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(30).default([]),
  prepMinutes: z.number().int().min(0).max(10_000).nullish(),
  cookMinutes: z.number().int().min(0).max(10_000).nullish(),
  ingredients: z.array(recipeIngredientInput).max(100).default([]),
});
export type RecipeInput = z.infer<typeof recipeInput>;
export type RecipeIngredientInput = z.infer<typeof recipeIngredientInput>;

export const importRecipeInput = z.object({ url: z.url() });

/** What was really used for one recipe line when cooking. */
export const cookLineInput = z.object({
  /** Packs to take from, with grams (or a share of the pack when its size isn't known). */
  takes: z
    .array(
      z.object({
        stockItemId: id,
        grams: z.number().positive().max(1_000_000).optional(),
        fraction: z.number().gt(0).max(1).optional(),
      }),
    )
    .max(20),
});

export const cookInput = z.object({
  servings: z.number().positive().max(500),
  /** The planned meal being cooked, which is then marked as cooked. */
  mealPlanEntryId: id.optional(),
  /** Who on the planned meal is eating it now, so it's logged to their day. Left out: everyone with a portion. */
  eaters: z.array(id).max(20).optional(),
  lines: z.array(cookLineInput).max(200).default([]),
  /** Servings to keep, per location (halves allowed): leftovers, or the whole batch for a batch cook. */
  leftovers: z
    .array(
      z.object({
        locationId: id,
        portions: z
          .number()
          .min(0.5)
          .max(200)
          .refine((n) => Number.isInteger(n * 2), 'Whole or half portions'),
      }),
    )
    .max(10)
    .default([]),
  /** Split each kept serving into this many smaller portions (each with that share of the calories). */
  split: z.number().int().min(1).max(4).default(1),
});
export type CookInput = z.infer<typeof cookInput>;

// --- Planner ---------------------------------------------------------------------------

export const mealSlot = z.enum(MEAL_SLOTS);
const people = z.array(z.object({ userId: id, portions: z.number().positive().max(50) })).max(20);

/** Swaps for a planned recipe: recipe line id -> the ingredient used instead. */
export const swapsInput = z.record(id, id).refine((r) => Object.keys(r).length <= 50, 'Too many swaps.');

/** A swap group: foods that can stand in for each other (broccoli and tenderstem). */
export const swapGroupInput = z.object({ name: z.string().trim().min(1, 'Required').max(60), ingredientIds: z.array(id).max(200).optional() });
/**
 * Several swap groups at once (reviewed suggestions, or an assistant). With an id, the foods are
 * added to that group (`replace`: it becomes exactly these); without, a group is made, or merged
 * into one of the same name.
 */
/** Two foods that aren't a good swap for each other (either way round). */
export const swapExclusionInput = z
  .object({ ingredientId: id, otherIngredientId: id })
  .refine((v) => v.ingredientId !== v.otherIngredientId, 'Pick two different foods.');

export const swapGroupsSaveInput = z.object({
  groups: z
    .array(
      z.object({
        id: id.nullish(),
        name: z.string().trim().min(1).max(60),
        ingredientIds: z.array(id).max(200),
        replace: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(100),
});

export const planEntryInput = z
  .object({
    date: calendarDate,
    slot: mealSlot,
    kind: z.enum(['recipe', 'product', 'stock', 'text', 'ingredient', 'chain']),
    recipeId: id.nullish(),
    productId: id.nullish(),
    stockItemId: id.nullish(),
    ingredientId: id.nullish(),
    chainItemId: id.nullish(),
    text: z.string().trim().max(200).nullish(),
    servings: z.number().positive().max(100).default(1),
    kcalPerServing: z.number().min(0).max(10_000).nullish(),
    /** Who's eating it and how many portions each; servings nobody has are free (no one's calories). */
    people: people.default([]),
    /** A batch cook for the freezer: nobody eats it now. */
    batch: z.boolean().default(false),
    /** Log it as eaten straight away (e.g. adding a banana you just had). */
    eaten: z.boolean().default(false),
    /** When logged as eaten: take it from stock if it's there (the app asks first). */
    fromStock: z.boolean().default(true),
    /** When logged as eaten: add to the line for the same food at this meal, if you have one, rather than a new line. */
    merge: z.boolean().default(false),
    /** For recipes: food used instead of what the recipe says. */
    swaps: swapsInput.nullish(),
  })
  .refine(
    (v) =>
      (v.kind === 'recipe' && v.recipeId) ||
      (v.kind === 'product' && v.productId) ||
      (v.kind === 'stock' && v.stockItemId) ||
      (v.kind === 'ingredient' && v.ingredientId) ||
      (v.kind === 'chain' && v.chainItemId) ||
      (v.kind === 'text' && v.text),
    'Pick what to plan',
  );
export type PlanEntryInput = z.infer<typeof planEntryInput>;

export const updatePlanEntryInput = z.object({
  date: calendarDate.optional(),
  slot: mealSlot.optional(),
  servings: z.number().positive().max(100).optional(),
  status: z.enum(['planned', 'cooked', 'skipped']).optional(),
  people: people.optional(),
  batch: z.boolean().optional(),
  /** Food and leftovers: whether it comes out of stock. Switching it moves the food straight away. */
  fromStock: z.boolean().optional(),
  /** Replaces the meal's swaps; null clears them. */
  swaps: swapsInput.nullable().optional(),
});

/**
 * Tick people as having eaten a meal (anyone in the household can tick for anyone). Eating
 * planned food or leftovers takes their share out of stock unless `fromStock` is false.
 */
export const eatPlanEntryInput = z.object({
  /** Left out, the line keeps what it was told before (first time: from stock when there is some). */
  fromStock: z.boolean().optional(),
  /** Who ate it; default: you. */
  people: z.array(id).max(20).optional(),
});

/** Untick: they haven't eaten it after all. Stock isn't put back (use Undo for that). */
export const uneatPlanEntryInput = z.object({ people: z.array(id).max(20).optional() });

export const foodSearchQuery = z.object({ q: z.string().trim().max(100).default('') });
export const foodSuggestionsQuery = z.object({ slot: mealSlot.optional() });

/** Star or unstar a food for Log food. */
export const favouriteInput = z.object({
  kind: z.enum(['product', 'recipe', 'ingredient', 'chain']),
  id,
  on: z.boolean(),
});

/** Save what you ate at a meal as "My usual breakfast". */
export const savedMealInput = z.object({
  name: z.string().trim().min(1).max(80),
  entryIds: z.array(id).min(1).max(30),
});

/** Log a saved meal as eaten. */
export const logSavedMealInput = z.object({
  date: calendarDate,
  slot: mealSlot,
  fromStock: z.boolean().default(true),
});

// --- Shopping list ------------------------------------------------------------------------

export const shoppingItemInput = z
  .object({
    text: z.string().trim().max(200).optional(),
    ingredientId: id.nullish(),
    productId: id.nullish(),
    packs: z.number().int().min(1).max(99).default(1),
    reason: z.enum(['manual', 'running-low']).default('manual'),
  })
  .refine((v) => v.text || v.ingredientId || v.productId, 'Say what to get');

/** Make a food a shopping staple, or change its level (in the food's own unit). */
export const stapleInput = z
  .object({
    ingredientId: id.nullish(),
    productId: id.nullish(),
    min: z.number().positive().max(100_000),
  })
  .refine((v) => v.ingredientId || v.productId, 'Say which food');
export type StapleInput = z.infer<typeof stapleInput>;

export const updateShoppingItemInput = z.object({
  checked: z.boolean().optional(),
  packs: z.number().int().min(1).max(99).optional(),
  text: z.string().trim().min(1).max(200).optional(),
  /** This item's category on the list; null goes back to the food's own. */
  foodGroup: z.enum(FOOD_GROUPS).nullable().optional(),
});

/** Adding stock by hand, several lines at once: a product, a food, or just a name. */
export const manualAddLine = z
  .object({
    productId: id.optional(),
    ingredientId: id.optional(),
    text: z.string().trim().min(1).max(200).optional(),
    count: z.number().int().min(1).max(50).default(1),
    /** Leave out for the item's usual place. */
    locationId: id.optional(),
    /** Leave out to estimate it as usual. */
    bestBefore: calendarDate.optional(),
  })
  .refine((v) => v.productId || v.ingredientId || v.text, 'Say what to add');
export type ManualAddLine = z.infer<typeof manualAddLine>;
export const manualAddInput = z.object({ items: z.array(manualAddLine).min(1).max(100) });

export const buildListInput = z.object({ from: calendarDate, to: calendarDate });
export const putAwayInput = z.object({ itemIds: z.array(id).max(200).optional() });

// --- Receipts ---------------------------------------------------------------------------

export const receiptTextInput = z.object({ text: z.string().trim().min(3).max(50_000) });

/** Lines read from a receipt by an assistant (MCP) or AI. */
export const receiptLinesInput = z.object({
  store: z.string().trim().max(80).nullish(),
  date: calendarDate.nullish(),
  lines: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(200),
        quantity: z.number().int().min(1).max(99).default(1),
        pricePence: z.number().int().min(0).max(1_000_000).nullish(),
      }),
    )
    .max(300),
});
export type ReceiptLinesInput = z.infer<typeof receiptLinesInput>;

export const updateReceiptLineInput = z.object({
  productId: id.nullish(),
  ingredientId: id.nullish(),
  quantity: z.number().int().min(1).max(99).optional(),
  skip: z.boolean().optional(),
  locationId: id.optional(),
  bestBefore: calendarDate.nullish(),
});
