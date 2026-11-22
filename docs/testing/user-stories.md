# Snack Overflow — User stories and test plan

What a household should be able to do with the app, written as user stories with checks that
say when each one works. Each story has an ID so test runs can refer to it
(`docs/testing/test-run-*.md`). The spec (`docs/SPEC.md`) is still the source of truth; these
stories are how we check the built app against it, end to end, in the local test copy.

**Where to test:** the local test copy (`start-test-env.bat`, http://localhost:3080, settings in
`.env.test`, `TEST_MODE=true`, Open Food Facts on). Settings → General → Reset test data gives a
known starting point.

**How:** stories marked **API** are checked by a script against the REST API (fast, exact
numbers); **UI** by driving the web app in a browser (desktop width and phone width, 375px);
**Both** by both. Real barcodes from Open Food Facts are in `docs/testing/test-barcodes.md`.

**People:** Tester (admin), Sam and Jo (members, made by Reset test data).

---

## 1. Getting started and accounts

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| ACC-1 | As the first person on a new install, I want to create the admin account so I can set up the household. | Setup page only when no users; admin created; signed in afterwards. | API |
| ACC-2 | As an admin, I want to sign in and out. | Wrong password refused with a friendly message; sign out ends the session. | UI |
| ACC-3 | As an admin, I want to invite someone, so they can join the household. | Invite link made; joining with it makes a member; member can't see admin settings. | API |
| ACC-4 | As a member, I want to set my daily calorie target in my profile. | Saved; Today and Dashboard use it. | Both |
| ACC-5 | As an admin, I want to add, rename and order locations (fridge, freezer, cupboard). | New location appears in the scanner's buttons and the stock filters. | Both |
| ACC-6 | As an admin of a test copy, I want Reset test data, so I can start from known demo data. | Confirmation first; food data replaced; people, locations and settings kept. | Both |

## 2. Scanning shopping in (barcodes and Open Food Facts)

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| SCN-1 | As a shopper putting food away, I want to scan a barcode and have it added to stock straight away. | One pack added at the chosen location; a stock event `add`; card shows name, where, best-before with year, Undo. | Both |
| SCN-2 | As a shopper, I want a product I scan for the first time to be filled in from Open Food Facts. | Name, brand, image, pack size and unit, serving size and nutrition per 100g all match Open Food Facts for that barcode (see the barcode table). | API |
| SCN-3 | As a shopper, I want the pack size to come across correctly whatever way Open Food Facts writes it ("500 g", "1 L", "4 x 125 g", "6 x 330 ml", "2 pints", "12 eggs", "125g x 4"). | Pack amount in grams or ml matches the label total; liquids show in ml; counted food (eggs) shows a count. | API |
| SCN-4 | As a shopper, I want the product's type (food group) to come from what it is, so crisps are Snacks and cola is Drinks. | Food group set from the linked ingredient, else from Open Food Facts categories; never left empty when Open Food Facts has categories. | API |
| SCN-5 | As a shopper, I want a scanned product linked to the right generic food (ingredient) when there is one, and to none when it's a branded snack. | Milk → Milk, cheddar → Cheddar, baked beans → Baked beans; "Cheese & Onion crisps" not linked to Onion or Cheese; ketchup not linked to Tomatoes. | API |
| SCN-6 | As a shopper, I want the name tidied: no all-capitals, brand in front only when the name is just a variety. | "WALKERS READY SALTED" → "Walkers Ready Salted"; "Original" + Pringles → "Pringles Original"; "Semi Skimmed Milk" stays without the shop's name. | API |
| SCN-7 | As a shopper, I want a sensible best-before estimated from shelf life, with the year shown. | Date = today + the category/ingredient's closed days; frozen location uses frozen days. | API |
| SCN-8 | As a shopper, I want scanning the same barcode three times to give three packs. | Three stock items, three add events; stock row says 3 packs. | API |
| SCN-9 | As a shopper, I want to set how many packs on the card (− / +) and Save, for six of the same tin. | Extra packs added with the same place and date. | UI |
| SCN-10 | As a shopper, I want Undo on every scan. | Undo removes that pack and its event; stock as before. | Both |
| SCN-11 | As a shopper, I want an unknown barcode to ask me what it is, and to be remembered by the household after. | Unknown → amber sheet; naming it saves name, pack size, ingredient; next scan of that barcode is known. | Both |
| SCN-12 | As a shopper with an unknown barcode, I want to find the same food on Open Food Facts by name and copy its details. | "Find it on Open Food Facts" lists matches; picking one fills name, brand, pack size, serving, nutrition; scanned barcode kept. | Both |
| SCN-13 | As a shopper, I want a product Open Food Facts had no pack size for to be filled in later when it learns it, and Set size on the card meanwhile. | Product with no pack size is looked up again on the next scan; only missing fields filled. | API |
| SCN-14 | As a shopper, I want a non-food barcode (shampoo) found in Open Beauty / Products Facts. | Named from the sister database. | API |
| SCN-15 | As a shopper, I want the scanner to keep working when Open Food Facts is slow or down. | Scan still adds a pack as unknown; no error page. | API |
| SCN-16 | As a shopper, I want the scanner to remember the last location I used. | Next scan with no location goes to the last one. | API |
| SCN-17 | As a shopper, I want the Done summary to list what I scanned, where any date or place can be fixed. | Summary lists the session; changing a date there saves it and teaches the product. | UI |
| SCN-18 | As a shopper, I want changing a product's date to teach the app, so next time it guesses right. | After changing a pack's date to N days, the next scan of that product estimates N days. | API |

## 3. Adding by hand

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| ADD-1 | As a cook, I want to add several foods without barcodes at once (Add items). | Type, Enter, suggestions; packs, place, optional date; all added with events. | Both |
| ADD-2 | As a cook, I want a food I've bought before to use the product I last bought. | Adding "Milk" uses the last milk product and its pack size. | API |
| ADD-3 | As a cook, I want a name never seen before to become a simple product, remembered next time. | New product made; appears in suggestions next time. | API |
| ADD-4 | As a cook, I want generic foods (Bananas, Onions) to be added with a sensible amount and count. | Bananas added as a count with a weight per item; shows "6 bananas". | Both |

## 4. Seeing what's in stock

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| STK-1 | As anyone in the house, I want one row per food per place showing packs, amount, state and earliest best-before. | Two scans of one product = one row, 2 packs, earliest date. | Both |
| STK-2 | As anyone, I want quick filters (All / Fridge / Freezer / Cupboard), grouping (Location / Freshness / Category), search and sort. | Each changes the table as named. | UI |
| STK-3 | As anyone, I want the category column filled for every food. | No blank Category for scanned branded foods that Open Food Facts categorises. | Both |
| STK-4 | As anyone, I want freshness colours: green, amber (soon), red (past), and frozen with a snowflake. | Dates within 3 days amber; past red; freezer items frozen colour. | UI |
| STK-5 | As anyone, I want amounts in the food's own unit: ml for liquids, counts for eggs and apples, g for the rest. | Milk "2.27L", eggs "12 eggs", cheese "400g". | Both |
| STK-6 | As anyone, I want the side panel for a food with its packs, history and product details. | Side panel opens with packs and events; Product details link works. | UI |
| STK-7 | As anyone on a phone, I want stock as one-line rows that never scroll sideways. | At 375px no horizontal page scroll; Use and ⋯ on each row. | UI |
| STK-8 | As anyone, I want changes made on another phone to show without refreshing. | A scan via the API appears in an open browser's stock table. | UI |

## 5. Using, eating, binning and correcting stock

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| USE-1 | As a cook, I want to use an amount of a food (Just use it), taken from the open pack first, then the earliest. | Grams taken from the right pack; event `use`; one line says what will happen first. | Both |
| USE-2 | As a cook, I want using part of a closed pack to open it and shorten its date. | State opened; date = earlier of current and today + opened days. | API |
| USE-3 | As a cook, I want an amount bigger than the open pack to carry on into the next pack, with one Undo. | Two packs touched; Undo restores both. | API |
| USE-4 | As someone eating, I want I ate it to take it out of stock and into my diary with its calories. | Diary line for me, today, the meal chosen, kcal = grams × kcal/100g. | Both |
| USE-5 | As a cook, I want counted food (apples, eggs) used by the item and not opening the rest. | Using 2 eggs leaves 10 eggs; pack not opened. | API |
| USE-6 | As a cook, I want "That finished the open pack" to empty it whatever the numbers say. | Pack emptied; event recorded. | API |
| USE-7 | As a cook, I want Bin to count as waste, and to warn me if a planned meal needs it. | Event `discard`; waste stats go up; warning when planned. | Both |
| USE-8 | As anyone, I want to change the amount left (− / +, None / ¼ / ½ / ¾ / Full) without logging a use. | Event `adjust`; one Undo; steps scale with the pack. | Both |
| USE-9 | As anyone, I want Remove to correct a mistake without counting it as waste. | Pack gone; not in waste stats. | API |
| USE-10 | As anyone, I want Merge into one for packs of the same food in the same place. | Amounts added; earliest date kept; shortest-lived state kept; never frozen with unfrozen. | API |
| USE-11 | As anyone, I want Undo on every stock change. | Each change has an event that can be undone back to exactly the previous state. | API |

## 6. Opening, freezing, defrosting and moving (food-safety rules)

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| FRZ-1 | As a cook, I want Move to freezer to set the frozen date (raw chicken 3 months, bread 3 months). | State frozen; date from frozen shelf life. | API |
| FRZ-2 | As a cook, I want Defrost to move it to the fridge and give it 24 hours. | State defrosted; best-before = tomorrow (hard rule). | API |
| FRZ-3 | As a cook, I want Mark as opened to never extend a date. | Opened date is the earlier of the current date and opened shelf life. | API |
| FRZ-4 | As a cook, I want leftovers to last 2 days. | Leftover stock best-before = today + 2. | API |
| FRZ-5 | As a cook, I want Move between fridge and cupboard without changing the date (unless the rules say so). | Location changed; event `move`. | API |
| FRZ-6 | As anyone, I want "Freeze it" offered on food about to go off. | Use-soon strip on Today has Freeze for freezable food. | UI |

## 7. Products, barcodes and ingredients

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| PRD-1 | As an admin, I want to see every product with its barcodes, pack size, serving, nutrition, ingredient and category. | Products & barcodes lists scanned products with all fields filled from Open Food Facts. | Both |
| PRD-2 | As an admin, I want to rename a product, change its pack size, link it to an ingredient, set its category. | Saved; stock rows follow. | Both |
| PRD-3 | As an admin, I want to add a second barcode to a product (multipack sleeve vs single). | Both barcodes resolve to one product. | API |
| PRD-4 | As an admin, I want ingredients with units, density and weight per item, so recipes and stock convert. | Changing weight per item recalculates recipe grams. | API |
| PRD-5 | As an admin, I want shelf-life defaults I can change per category. | Change applies to the next estimate. | API |

## 8. Logging food and tracking calories

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| CAL-1 | As someone eating, I want Log food to open on the current meal and today. | Meal picked by time of day. | UI |
| CAL-2 | As someone eating, I want to search my kitchen, recipes, foods and takeaways in one box. | Grouped results; a food is listed once. | Both |
| CAL-3 | As someone eating, I want to scan a barcode in Log food and log it with the right calories per serving. | Known barcode → How much? starting at 1 serving (label serving); kcal = serving g × kcal/100g. | Both |
| CAL-4 | As someone eating, I want to log food from stock and have it taken out (Log and take it) or not (Log only). | Stock changes only with Log and take it. | Both |
| CAL-5 | As someone eating, I want a diary line to own the food it took: changing the amount, unticking or removing it puts food back. | Stock follows the line exactly; undo restores. | API |
| CAL-6 | As someone eating, I want "Just add calories" for things that match nothing. | Line with name and kcal; counts in the day. | Both |
| CAL-7 | As someone eating, I want eaten and planned calories shown apart ("1,240 eaten · 600 planned"). | Never added together on Today, Calendar, Dashboard. | UI |
| CAL-8 | As someone eating, I want protein, carbs and fat for the day. | Macros = sum over eaten lines. | Both |
| CAL-9 | As someone eating, I want favourites and saved meals ("My usual breakfast") in one tap. | Star saves; saved meal logs all its foods. | Both |
| CAL-10 | As someone eating, I want a takeaway (chain menu item) logged with its published calories. | Menu item kcal copied to the line. | Both |
| CAL-11 | As someone eating, I want to search Open Food Facts by name for something I haven't bought. | Results with calories per serving; logging one makes it a product. | Both |
| CAL-12 | As an admin, I want to log for someone else, and see their calendar. | Line belongs to that person; counts for them only. | API |
| CAL-13 | As someone eating, I want my day's total against my target, "left" or "over". | Today shows target, eaten, left/over. | UI |

## 9. Recipes

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| RCP-1 | As a cook, I want to type in a recipe with servings, ingredients and steps. | Saved; lines matched to ingredients; grams worked out. | Both |
| RCP-2 | As a cook, I want to import a recipe from a URL (schema.org JSON-LD). | Title, servings, ingredient lines, steps, image imported. | API |
| RCP-3 | As a cook, I want calories and macros per serving worked out from the ingredients. | kcal/serving = Σ(grams × kcal/100g)/servings, within rounding. | API |
| RCP-4 | As a cook, I want lines the app can't match listed under Unmatched ingredients, and one fix to cover them all. | Unmatched groups; linking fixes every recipe using it. | Both |
| RCP-5 | As a cook, I want Ready to cook / Missing a few / Use it up views. | Recipe with all in stock = ready; 1–3 missing listed. | Both |
| RCP-6 | As a cook, I want swaps (broccoli for tenderstem) offered when short. | Close swap in yellow, loose in orange; ✕ excludes the pair. | UI |
| RCP-7 | As a cook, I want to scale servings when cooking or planning. | Amounts scale. | API |
| RCP-8 | As a cook, I want to delete or edit a recipe. | Edits saved; planned meals follow. | API |

## 10. Cooking, leftovers and batch cooks

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| COK-1 | As a cook, I want Cook to prefill every deduction from stock, open pack first. | Confirm screen lines match the recipe × servings; in-stock shown. | Both |
| COK-2 | As a cook, I want cooking to take the ingredients out of stock. | Use events linked to the cook; stock drops by the amounts. | API |
| COK-3 | As a cook, I want to keep leftovers in the fridge as portions with a 2-day date. | Leftover stock item, N portions, date today + 2. | API |
| COK-4 | As a cook, I want a batch cook of 12 portions split between fridge and freezer. | Two groups with their own dates; counts for nobody's calories. | Both |
| COK-5 | As a cook, I want cooking a planned meal to tick everyone on it as eaten. | Each person's portion ticked; calories counted. | API |
| COK-6 | As a cook, I want when not everything is in stock, to cook anyway and have the app take what's there. | Note shown; missing lines skipped. | UI |

## 11. Meal planning (Calendar)

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| PLN-1 | As a planner, I want a week view with breakfast, lunch, dinner and snack per person. | My calendar shows my portions and free ones. | UI |
| PLN-2 | As a planner, I want to add a recipe, a product, leftovers or a note to a day and meal. | Entry saved with servings; shows calories. | Both |
| PLN-3 | As a planner, I want to drag a recipe onto a day and move planned meals. | Drag adds; drag moves; Undo. | UI |
| PLN-4 | As a planner, I want to give portions to people and mark a batch cook. | Portions per person; batch counts for nobody. | API |
| PLN-5 | As a planner, I want stock earmarked by planned meals and a warning when using would leave a meal short. | Earmarks match; Use sheet warns. | Both |
| PLN-6 | As a planner, I want Suggest meals and Plan my week to use food going off. | Suggestions give a reason; Plan my week fills empty slots for review. | Both |
| PLN-7 | As a planner, I want Skip and Not done yet on a planned meal. | Status skipped; ticks cleared. | API |
| PLN-8 | As a planner, I want a planned product amount by item or weight, taken exactly when eaten. | 1 bar of a 4-pack takes one bar. | API |

## 12. Shopping list

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| SHP-1 | As a shopper, I want the list to add what my planned meals need minus stock, in whole packs. | Plan fish pie needing potatoes with none in stock → "1 × 2.5kg" under For your plan. | Both |
| SHP-2 | As a shopper, I want plan items to go when the plan is covered (stocked, cooked or removed). | Scanning potatoes in removes the plan line. | API |
| SHP-3 | As a shopper, I want to add things by hand, free text too, and remove them. | Added under Added by hand; delete works. | Both |
| SHP-4 | As a shopper, I want to tick items off as I shop, and ticked counts as bought. | Ticked item not re-added by the plan. | API |
| SHP-5 | As a shopper, I want staples (milk, bread) to add themselves when below the level. | Below level → on list once; not doubled. | API |
| SHP-6 | As a shopper, I want to put away ticked items in one tap (Put away). | Ticked items become stock with estimated dates; come off the list. | Both |
| SHP-7 | As a shopper, I want to group the list by category and set an item's category. | Groups appear; category saved. | UI |
| SHP-8 | As a shopper, I want the Add to shopping list cart on a stock row. | Item on the list; cart shows a tick. | Both |

## 13. Receipts

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| RCT-1 | As a shopper, I want to paste or forward an online-order email and have its lines matched. | Lines parsed with quantity and price; matched to products. | API |
| RCT-2 | As a shopper, I want to review matches and Add to stock. | Stock added; list ticked; prices saved. | Both |
| RCT-3 | As a shopper, I want abbreviations learned once. | Second receipt with the same text auto-matches. | API |

## 14. Dashboard, waste and notifications

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| DSH-1 | As anyone, I want calories per day with 7/30-day averages against my target. | Averages leave out today and empty days. | Both |
| DSH-2 | As anyone, I want waste by week/month, by item and category. | Binned grams match discard events. | Both |
| NTF-1 | As anyone, I want an inbox of notifications (expiring tomorrow, weekly summary). | Bell shows messages; mark read. | Both |
| NTF-2 | As anyone, I want to choose channels per notification type and quiet hours. | Saved per user. | API |

## 15. Across the app

| ID | Story | Checks | How |
| --- | --- | --- | --- |
| GEN-1 | As anyone, I want every API input validated with a friendly error. | Bad input → 400 with a message, never 500. | API |
| GEN-2 | As anyone on a phone, I want no page to scroll sideways and touch targets ≥ 44px. | Checked at 375px on Today, Stock, Calendar, Shop, Recipes. | UI |
| GEN-3 | As anyone, I want light, dark and match-device themes and the palettes. | Theme switch works; text readable. | UI |
| GEN-4 | As anyone, I want the app to keep working when Open Food Facts can't be reached. | Search still finds own foods; scans add as unknown. | API |
| GEN-5 | As anyone, I want every page to load without console errors. | No errors in the console on each main page. | UI |
