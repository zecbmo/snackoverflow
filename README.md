# Snack Overflow

A self-hosted household food app: scan your shopping in, see what's going off, plan meals around what you already have, and build a cheap shopping list that wastes as little as possible.

> Status: all six build phases are built: **stock**, the **Android app**, **recipes and cooking**, the **planner and shopping list**, the **waste-aware optimiser and prices**, and the **dashboard** (see [the build phases](docs/SPEC.md#build-phases)).

## What it does today

- **Fast barcode scanning.** Pick a location (fridge, freezer, cupboard) and scan item after item, supermarket-till style: a beep, a big tick, and the name and estimated best-before. Products are looked up in [Open Food Facts](https://world.openfoodfacts.org/) (and its sister databases for toiletries, cleaning and pet food), and a barcode nobody knows is added once you name it (with its calories and category; with AI on, take a photo of the pack and the name, pack size and nutrition are filled in for you). Until it's named nothing is saved, so unknown food never ends up in your stock or product list. The card after each scan shows the calories. If you set up an Open Food Facts account, naming a new product can also add it to Open Food Facts for everyone (tick the box, or use **Add to Open Food Facts** on the product); it only ever adds products Open Food Facts doesn't have yet. Names are tidied as they come in (no ALL CAPS, and "Original" becomes "Pringles Original"). Each new product keeps what Open Food Facts knows about it: pack size (however the label words it), the serving size on the label, nutrition, its category (Coke is Drinks, a KitKat is Sweets & Confectionery) and the weight of one bar of a multipack, and it is linked to the right generic food (orange juice is a drink, not lemons; Hula Hoops are crisps, not potatoes). Where each scan goes is a row of buttons at the bottom of the camera screen, and the card after each scan lets you drop the brand from the name or say how many packs before you carry on. No camera? Type the barcode.
- **Best-before tracking.** Dates are estimated from UK food-safety defaults and learned from your edits (change a product's date once and it's remembered). Opening never extends a date, frozen and defrosted food get new dates, and defrosted food can't be refrozen.
- **Stock.** A table with quick filters for fridge, freezer and cupboard, food categories (Dairy, Vegetables, Snacks…) to filter and group by, and columns for where it is, opened or frozen, packs, what's left (liquids in ml) and how much the planned meals need (red when you're short, marked when it's already on the shopping list). Use, freeze, defrost, move or bin from the row, with Undo on every change. **Use** asks one thing, how much, in the food's own unit (grams or ml, apples and eggs by the item, bread by the slice, leftovers by the portion): type it or tap a quick amount, and one line says what that will do ("Finishes the open pack and takes 50g from the next. 1.95kg left.") before you commit with **Just use it** (cooking, say) or **I ate it** (which also adds it to your food diary, with its calories). Food comes from the pack that's already open, then the next, and a part-used pack is marked opened for you. The table shows packs, items (for counted food) and the amount by weight separately; click the planned amount to see which meals it's for. Click an amount (or the packs or items) to correct it with − / + buttons (in grams, ml, portions, or a count for apples, eggs and other food sold by the item, with steps that suit the pack), remove a pack that isn't there, or merge several packs into one. **Add items** puts several things away by hand at once, without a barcode. Freezing food past its date asks first rather than refusing.
- **Notifications.** "Expires tomorrow" reminders with Use / Freeze / Binned buttons, and a Sunday "going off this week" summary. Everything lands in the in-app inbox (the bell), and each person picks extra channels (browser push, email) and quiet hours.
- **Android app.** Native ML Kit barcode scanning with tap to focus, phone notifications with action buttons, and an offline queue: scans made with no signal are kept and added when you're back online (the web app queues offline scans too). No Firebase: the app checks your server's inbox in the background about every 15 minutes.
- **Recipes and cooking.** Import recipes from a link (BBC Good Food, Hello Fresh, most blogs), type them in, or let your own Claude add them over MCP. Ingredient lines are matched to your food, with calories per serving. Lines that couldn't be matched (a new cut of meat, a sachet of spice) wait in **Settings → Unmatched ingredients**, grouped across recipes: link each to an ingredient or make a new one there, have the AI suggest fixes to review, or ask your own Claude over MCP to sort them out (ingredients missing nutrition are listed there too). Snap recipes into **Recipe photos** (a cookbook page, or both sides of a recipe card) and read them all into recipes later in one go. Short of something? **Swap groups** in Settings say what can stand in (broccoli and tenderstem): a recipe shows a yellow swap for those, an orange one for the same kind of food you have, and a swap picked when planning stays with the meal, its shopping and its cooking. The AI (or your Claude over MCP) can suggest the groups for you to check, and ✕ on a swap that's no good (pesto for stock) stops it being offered for that food again. Cook from stock in one go (earliest-expiring first): each line shows the amount for the servings you're cooking, what the recipe normally uses and what's in stock. Keep leftovers (in halves, starting at the servings nobody is having, and cut into smaller portions with their share of the calories if you like) with the right food-safety dates, see who's eating it now so it's logged to their day, or batch cook as many portions as you like into the fridge and freezer. Cooked something that wasn't planned? Put what was eaten on the calendar in the same flow. Every cook can be undone. Filter recipes by breakfast, lunch or dinner (from their tags), on the Recipes page and in the Calendar's pane.
- **Food diary and Log food.** Today is your day's diary: calories eaten against your target (planned meals shown apart, never added in), and each meal with what you've had and what's still planned, ticked off with one tap. **+ → Log food** searches your kitchen, recipes, foods ("banana") and takeaway menus at once; pick how much (one banana from the bag, a slice of the loaf, 100g of chicken, or the serving size from the label: never a whole pack) and who ate it, and if it's in stock the app asks whether to take it out. A diary line owns the food it took: change how much you had, untick it or remove it and stock follows, so nothing is counted twice. Tap any line on Today to change it there. Each person ticks their own portion of a shared meal, and anyone can tick it for someone else. Before you type, it shows your favourites, saved meals ("My usual breakfast", one tap), what you usually have at that meal (starting at your usual amount) and what you had lately. Scan a barcode right from the search box (naming new ones with their calories), or search Open Food Facts by name for anything you've never bought (the app keeps its own copy of Open Food Facts' UK products, so it finds them as you type, with no limits and no network; Settings → General has Update now). The diary shows protein, carbs and fat as well as calories, and Log food keeps working with no signal, sending what you log when you're back online.
- **Calendar.** Plan meals by dragging stock, recipes or leftovers from the side pane onto a day and meal, drag planned meals to move them, or drag them back to the pane to take them off. Each meal shows its calorie total. Plan food by the item (one bar from a multipack) or by weight (150g of chicken). On a phone, "+" on a meal opens the same stock, recipe and leftovers browser as the desktop pane, and a meal can be swiped away. Each person's week as breakfast, lunch, dinner and snack, with their own calories. Every meal shows a person icon per serving (yours, someone else's, or dashed when nobody has it yet): tap one to take a free portion or give yours back (admins can hand portions to anyone). Only your own portions count towards your calories, and a meal marked as a batch cook counts for nobody. Plan recipes, leftovers, food or a note; scan in **Eat** mode to log a snack to your current meal. "Cooking Fish pie tonight?" at meal times with Cooked it / Skip / Move. Planned meals don't lock stock, but using food a planned meal needs gets a warning first.
- **Use it up.** Recipes sorted into **Cook now** (everything's in stock), **Nearly there** (missing one to three things) and **Use it up** (ranked by how much soon-to-expire food they save, with "Uses spinach (tomorrow)"). In the planner, **Suggest meals** gives ideas with a reason for any day, and **Plan my week** fills the empty slots around what's going off (leftovers first, then freezer portions), for you to swap or remove before anything is planned (with AI on, tell it what you fancy). **Use it up** with AI makes up a recipe around what's going off, for you to check and save. Spare food left after the plan ("2.1kg potatoes spare after this plan") shows on the plan and the list, with recipes that would use it. No repeats within a week and excluded tags are set in Settings.
- **Shopping list.** One shared list in two parts: **For your plan**, which keeps itself up to date as you plan, cook and stock up (what the plan needs, minus stock, rounded up to real pack sizes, with what each thing is for and what's left over), and things added by hand: staples running low and anything typed in at the bottom. Set any item's category from its row menu. Tick things off in the shop, then put them away in one tap. **Shopping staples** (Settings, or the switch in a food's stock panel) are foods you always want in: set a level, and anything below it puts itself on the list. Every stock row has an add-to-list button too.
- **Receipts.** Photograph a receipt, upload or share a photo or PDF, paste one, or forward an online-order email: the whole shop is matched to your food (learning your shop's abbreviations as it goes), checked on one screen (with the photo beside the lines) and added to stock in one go, ticked off the list, with prices saved. Photos are read by AI if you set a key, or by your own assistant over MCP; a compressed copy of the photo stays with the receipt.
- **Prices (optional, off by default).** Turn prices on in Settings and the list shows an estimated total, each product shows its latest price, and meal suggestions favour cheaper extras. Prices come from receipts, what you type when scanning, and [Open Prices](https://prices.openfoodfacts.org/); no supermarket site is scraped.
- **Fast food and takeaways.** **Settings → Fast food & takeaways** has the menus of UK restaurant, takeaway, café and drink chains with the calories and nutrition each chain publishes, per item as sold: browse by chain and section, sort by calories or protein, open an item for its full nutrition, or search every menu at once ("nandos chips", "maccies big mac"). Each chain links to its own nutrition page and shows when it was checked. The data ships with the app in `docs/data`.
- **Dashboard and waste report.** Calories per day for each person over 7 or 30 days, with 7- and 30-day averages against a daily target you set in your profile (admins can see everyone's). What was binned this month and how it compares with last month at the same point, by item and category, with its value and your spending from receipts when prices are on. On a wide screen, Today shows the week's dinners, calories, waste, running low and the shopping list at a glance.
- **Household ready.** Several people and phones see the same stock live. Admin and member roles, invite links, and optional sign-in through a self-hosted identity provider (OpenID Connect).
- **Built for desktop and phone.** On a computer: a collapsible sidebar, tables with search, filter, sort and group, Use / Freeze / Move / Bin on every stock row, tick several rows to act on them at once, and details in a side panel. On a phone: the same lists, a bottom bar with a big + button (log food, scan shopping, plan a meal), installable to the home screen. Eight colour palettes and light or dark themes, picked per device in Settings.
- **Self-hosted.** Docker Compose (app + PostgreSQL), nightly database backups and a JSON export.

## What's next

Refinements from real use. The full design is in [`docs/SPEC.md`](docs/SPEC.md).

## Try it on Windows (one click)

With Docker Desktop installed, double-click **`start-test-env.bat`**. It builds and starts a separate test copy on <http://localhost:3080>, opens your browser and shows the admin login (stored in the git-ignored `.env.test`). **`stop-test-env.bat`** stops it and keeps the data; `scripts\test-env.ps1 reset` wipes it, and `scripts\test-env.ps1 logs` follows the logs. Phones on the same Wi-Fi can open the address it prints, but they only allow the camera over HTTPS, so type barcodes there.

The test copy runs with `TEST_MODE=true`, so **Settings → General → Reset test data** puts it back to a full house of made-up data whenever you like (three people, stock going off, recipes, two weeks of meals eaten, a plan for the week, a takeaway, a favourite and a saved breakfast, a shopping list and receipts). It deletes the food data and keeps people, locations and settings. `node --env-file=.env.test scripts/demo-data.mjs` does the same from the command line. A test copy made before this needs `TEST_MODE=true` added to its `.env.test`.

## Android app

Build the APK (needs a JDK 17+ and the Android SDK, not Android Studio; `winget install Microsoft.OpenJDK.21` gets the JDK on Windows):

```sh
pnpm install
pnpm android        # -> apps/android/android/app/build/outputs/apk/debug/app-debug.apk
```

Copy the APK to your phone and open it to install (allow installing from your file manager when asked). Or let the server hand it out: set `APK_PATH` to the file (mount a folder holding it into the container) and it downloads from `https://your-server/apk`, with a **Download the Android app** link in Settings. Replace the file to update it. On first launch, enter the address you use in the browser, for example `http://192.168.1.20:3000` or `https://snacks.example.com`, then sign in. Each phone gets its own sign-in token; you can sign a lost phone out from **Your profile → Phones**.

Notifications reach the phone without Firebase or any Google push service: the app checks the server's inbox in the background about every 15 minutes (Android may wait longer in battery saver), and instantly while it's open. Allow notifications when asked, and if a reminder seems late, turn off battery optimisation for Snack Overflow in Android settings.

## Run it with Docker

```sh
cp .env.example .env
# Edit .env: set POSTGRES_PASSWORD, SESSION_SECRET (openssl rand -hex 32), APP_URL and the first admin.
docker compose up -d
```

The app listens on port 3000 (change with `PORT`). Put it behind an HTTPS reverse proxy: the camera, push notifications and installing the app all need HTTPS. On first start the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` is created; without those, the first visitor sets up the household in the browser. Invite everyone else from **People & roles**.

Optional features switch on when configured in `.env` and stay hidden otherwise:

| Feature | Settings |
| --- | --- |
| Email (weekly summary, invites) | `SMTP_*` |
| Push notifications | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (`npx web-push generate-vapid-keys`) |
| Single sign-on | `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`; callback URL is `APP_URL/api/auth/oidc/callback` |
| Online barcode lookup | on by default; `OFF_ENABLED=false` to turn off |
| Adding products to Open Food Facts | `OFF_CONTRIBUTE_USER_ID`, `OFF_CONTRIBUTE_PASSWORD` (a free [Open Food Facts account](https://world.openfoodfacts.org/)) |
| AI recipe clean-up and receipt reading | `AI_API_KEY` (and optionally `AI_MODEL`) |
| Your own assistant over MCP (recipes, reading receipts) | `MCP_TOKEN`; the endpoint is `APP_URL/mcp` |
| Receipts by email | `RECEIPT_IMAP_*` and `RECEIPT_ALLOWED_SENDERS`: forward online-order emails to that mailbox (with no allowed senders set, only household members' own addresses are accepted) |

### Recipes: import, AI clean-up and Claude (MCP)

- **Import from a link:** paste a recipe page's address; most recipe sites embed structured recipe data, which gives an accurate first pass for you to review.
- **AI (optional):** add an Anthropic API key in **Settings → General → AI and assistants** (admins), or set `AI_API_KEY` (which wins over Settings). It powers "Tidy up" on imports, reading receipts, recipe photos and unknown packs, suggested fixes for unmatched ingredients, Use it up recipes and Plan it with AI. Each only runs when you tap it. `AI_MODEL` (or the Model field) overrides the model. Everything AI is hidden when no key is set.
- **Claude via MCP (optional):** turn it on in **Settings → General → AI and assistants**, which makes a token and shows the `claude mcp add` command for Claude Code (or set `MCP_TOKEN` to a long random string). Add `APP_URL/mcp` as a remote MCP server in your assistant, sending the token as a Bearer token. Claude can then list ingredients, create or fix recipes, read waiting recipe photos and receipts, fix unmatched ingredients and see what's going off, without an API key on the server.

### Backups

A `pg_dump` backup is written every night (`BACKUP_TIME`, default 03:30) to the `backups` volume and kept for `BACKUP_KEEP_DAYS`. Admins can also back up now, download backups and export everything as JSON from **Settings**. To restore a backup into a fresh install:

```sh
docker compose cp ./snackoverflow-YYYYMMDD-HHMMSS.dump db:/tmp/restore.dump
docker compose exec db pg_restore --clean --if-exists --no-owner -U snackoverflow -d snackoverflow /tmp/restore.dump
docker compose restart app
```

## Development

Needs Node.js 22+ and pnpm 10.

```sh
pnpm install
cp .env.example .env            # point DATABASE_URL at a local Postgres
pnpm dev                        # API on :3000, web app on :5173 (proxied)
pnpm check                      # lint, type-check and unit/API tests
pnpm build && pnpm test:e2e     # Playwright key flows (PW_CHANNEL=chrome to use installed Chrome)
```

API tests run against an in-memory Postgres (PGlite), so they need no database. See [`CLAUDE.md`](CLAUDE.md) for conventions.

## Configuration

Secrets and environment-specific settings live in `.env`, which is git-ignored. [`.env.example`](.env.example) documents every variable. Never commit real credentials.

## Licence

[MIT](LICENSE)
