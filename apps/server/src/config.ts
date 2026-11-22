import { z } from 'zod';

const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : undefined));
const bool = (fallback: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === '' ? fallback : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase())));

const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  APP_URL: z.string().default('http://localhost:5173'),
  PORT: z.coerce.number().int().default(3000),
  TZ: z.string().default('Europe/London'),
  SESSION_SECRET: z.string().min(16, 'SESSION_SECRET must be at least 16 characters').default('dev-only-session-secret-change-me'),
  DATABASE_URL: z.string().default('postgres://snackoverflow:snackoverflow@localhost:5432/snackoverflow'),
  ADMIN_EMAIL: optional,
  ADMIN_PASSWORD: optional,
  ADMIN_NAME: optional,
  HOUSEHOLD_NAME: optional,
  OIDC_ISSUER_URL: optional,
  OIDC_CLIENT_ID: optional,
  OIDC_CLIENT_SECRET: optional,
  OIDC_DISPLAY_NAME: z.string().default('Single sign-on'),
  OIDC_ALLOW_PASSWORD_LOGIN: bool(true),
  OFF_USER_AGENT: z.string().default('SnackOverflow/0.1 (self-hosted)'),
  OFF_BASE_URL: z.string().default('https://world.openfoodfacts.org'),
  OFF_ENABLED: bool(true),
  /** Sister databases asked when Open Food Facts doesn't know a barcode (comma-separated; empty for none). */
  OFF_SISTER_URLS: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? 'https://world.openproductsfacts.org,https://world.openpetfoodfacts.org,https://world.openbeautyfacts.org')
        .split(',')
        .map((u) => u.trim())
        .filter(Boolean),
    ),
  /** An Open Food Facts account (user name, not email) for adding products people name; unset hides the option. */
  OFF_CONTRIBUTE_USER_ID: optional,
  OFF_CONTRIBUTE_PASSWORD: optional,
  /**
   * The app's own copy of Open Food Facts' products sold in OFF_COUNTRY, refreshed every
   * OFF_DUMP_REFRESH_DAYS from their data export: search as you type, and barcodes and name
   * searches that work offline and without their rate limits. Part of the app (on unless turned
   * off, which only makes sense for a tiny development box): the export is a 1.5GB download, and
   * the copy takes a few hundred MB in the database.
   */
  OFF_DUMP_ENABLED: bool(true),
  OFF_DUMP_URL: z.string().default('https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz'),
  OFF_DUMP_REFRESH_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  /** Where products added to Open Food Facts are sold; empty to leave it out. */
  OFF_COUNTRY: z
    .string()
    .optional()
    .transform((v) => (v === undefined ? 'en:united-kingdom' : v.trim() || undefined)),
  SMTP_HOST: optional,
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: optional,
  SMTP_PASSWORD: optional,
  SMTP_FROM: z.string().default('Snack Overflow <snacks@example.com>'),
  VAPID_PUBLIC_KEY: optional,
  VAPID_PRIVATE_KEY: optional,
  VAPID_SUBJECT: z.string().default('mailto:admin@example.com'),
  BACKUP_DIR: optional,
  BACKUP_KEEP_DAYS: z.coerce.number().int().min(1).default(14),
  BACKUP_TIME: z.string().regex(/^\d{2}:\d{2}$/).default('03:30'),
  AI_PROVIDER: z.string().default('anthropic'),
  AI_API_KEY: optional,
  AI_MODEL: optional,
  MCP_TOKEN: optional,
  RECEIPT_IMAP_HOST: optional,
  RECEIPT_IMAP_PORT: z.coerce.number().int().default(993),
  RECEIPT_IMAP_USER: optional,
  RECEIPT_IMAP_PASSWORD: optional,
  RECEIPT_ALLOWED_SENDERS: optional,
  /** An Android APK file to offer as a download at /apk (and in Settings); nothing is offered when empty or missing. */
  APK_PATH: optional,
  SEED_DATA_DIR: optional,
  WEB_DIST_DIR: optional,
  SCHEDULER_ENABLED: bool(true),
  /**
   * A test copy, not a real household: Settings gets "Reset test data", which deletes the
   * household's food data and fills it with made-up demo data. Never set it on a real install.
   */
  TEST_MODE: bool(false),
  /** Starting value of the household's pricing switch (changeable in Settings). */
  PRICING_ENABLED: bool(false),
  OPEN_PRICES_BASE_URL: z.string().default('https://prices.openfoodfacts.org'),
});

export type Config = z.infer<typeof envSchema> & {
  isProduction: boolean;
  secureCookies: boolean;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid configuration:\n${issues}`);
  }
  const c = parsed.data;
  const isProduction = c.NODE_ENV === 'production';
  const placeholders = ['dev-only-session-secret-change-me', 'change-me-to-a-long-random-string'];
  if (isProduction && placeholders.includes(c.SESSION_SECRET)) {
    throw new Error('Set SESSION_SECRET to a long random string in production.');
  }
  return { ...c, isProduction, secureCookies: c.APP_URL.startsWith('https://') };
}

export function testConfig(overrides: Partial<Config> = {}): Config {
  return { ...loadConfig({ NODE_ENV: 'test', OFF_ENABLED: 'false', OFF_DUMP_ENABLED: 'false', SCHEDULER_ENABLED: 'false' }), ...overrides };
}
