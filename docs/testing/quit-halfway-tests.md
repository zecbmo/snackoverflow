# Unknown items and quitting halfway — test plan

What should happen when someone starts something and doesn't finish it: closes a sheet, presses
back, goes to another page, reloads, closes the app, loses signal, or another phone changes the same
thing meanwhile. It complements `user-stories.md` (which tests each flow done properly) and covers
the whole app. IDs are referred to from test runs (`test-run-*.md`).

## The rules everything is tested against

1. **Nothing half-made is saved.** If a flow isn't finished, nothing it would have made exists:
   no product, no pack, no barcode, no diary line, no plan entry, no recipe.
2. **Unknown food never reaches stock or the product lists.** A barcode nobody can name is not
   saved anywhere; it exists only on the scan card until it's named or skipped.
3. **What was finished stays finished.** Each step that says it saved (a toast, a tick) has really
   saved, whatever happens next, and has an Undo or another way back.
4. **No duplicates.** Doing a step twice (double tap, retry after an error, two phones at once)
   never makes two of anything.
5. **Leaving is always safe.** No step traps you: every sheet closes, every page can be left.

## Ways to quit (used in the tables)

| Code | How |
| --- | --- |
| X | The sheet's close button (✕) |
| C | The sheet's own Cancel / Don't add it / Skip / Back button |
| O | Tap outside the sheet (backdrop) |
| E | Escape key (desktop) |
| B | Phone back button (Android app) or browser Back |
| N | Go to another page (sidebar, bottom tabs, the + menu) |
| R | Reload the page, or close and reopen the app |
| S | Lose signal at that step (airplane mode / DevTools offline) |
| 2 | Another phone does the same or a conflicting thing meanwhile |

"How" in the tables: **API** checked by script against the test copy, **UI** in a browser
(desktop and 375px), **Both**.

## 1. Scanning an unknown barcode

| ID | Story / step | Quit | Expected | How |
| --- | --- | --- | --- | --- |
| UNK-1 | Scan a barcode nobody knows (not this household, not Open Food Facts) | — | Amber flash, "What is it?" opens. **Nothing** saved: stock, products and barcodes unchanged | Both |
| UNK-2 | "What is it?" open, nothing typed | X, C ("Don't add it"), O, E, B | Sheet closes; card says "New barcode: not added yet" with Name it and Skip; nothing saved; counter doesn't count it | Both |
| UNK-3 | Name typed, not saved | X, C, O, E, B | Nothing saved. Reopening with Name it from the card shows the sheet again | Both |
| UNK-4 | Name typed, then scan the next barcode instead | — | The unknown is dropped from the session ("not added: nobody named it" in the summary); nothing saved | UI |
| UNK-5 | Name typed, then go to another page | N, R | Nothing saved; no "Unnamed product" anywhere afterwards | Both |
| UNK-6 | Saved ("Add it") | — | Product, barcode and pack(s) made together; card shows the name, best-before **with a date** (estimated from the food chosen) and calories; Undo works | Both |
| UNK-7 | "Add it" with no signal | S | Error toast; sheet stays open with what was typed; nothing half-saved (no product without a pack, or the reverse) | Both |
| UNK-8 | "Add it" tapped twice quickly / retried after an error | — | One product, one pack per tap that succeeded, never two products for one barcode | API |
| UNK-9 | Two phones scan the same new barcode and both name it | 2 | One product (the first name); the second phone's pack is added to it | API |
| UNK-10 | Open Food Facts has the barcode but **no name** (brand, size, calories only) | — | Still unknown; nothing saved; the sheet starts filled with brand, size and calories; only the name is needed | Both |
| UNK-11 | "Find it on Open Food Facts", pick a match, then quit | X, C, N | Nothing saved (picking a match is only filling the form) | Both |
| UNK-12 | Pick a match, then Add it | — | Match's size, serving, calories, category, one-item weight saved; ingredient as the match says (no guessing from the name); the scanned barcode, not the match's | Both |
| UNK-13 | Take a photo of the pack (AI), then quit | X, C | Nothing saved (reading the photo saves nothing) | Both |
| UNK-14 | Unknown scanned with no signal, synced later | S | Queued; on sync it is **not** added; a toast says it wasn't recognised and to scan it again | Both |
| UNK-15 | Unknown scanned while Open Food Facts is down | — | Treated as unknown; nothing saved; scanning it again later (OFF up) finds it | API |
| UNK-16 | Skip on the card | C | Card goes; nothing saved; counter unchanged | UI |
| UNK-17 | Close the scanner with an unnamed one on the card | X, Done | Summary lists it as "not added"; stock has nothing for it | UI |
| UNK-18 | Calories typed on the sheet | — | Saved per 100g (or ml); Log food shows calories for it straight away; over 900 per 100g is refused | Both |
| UNK-19 | Category chosen when no ingredient | — | Saved as the product's category; Stock shows it | Both |
| UNK-20 | Old data: products with no name from before this change | — | Removed when the server starts (migration), with their packs | API |
| UNK-21 | Log food: scan an unknown barcode, then Back / close | C, X, N | Nothing saved (no product, no diary line) | Both |
| UNK-22 | Log food: name it ("Save and continue"), then close How much? | X | The named product stays (it's a real food now); no diary line | Both |
| UNK-23 | Log food: name it with calories for the whole pack | — | Stored per 100g; How much? shows the right calories | Both |
| UNK-24 | Pick an Open Food Facts search result in Log food, then close How much? | X | A named product exists but stays under Open Food Facts results until logged, stocked or starred; no diary line | Both |

## 2. Scanning known food

| ID | Story / step | Quit | Expected | How |
| --- | --- | --- | --- | --- |
| SQ-1 | Known barcode scanned | — | Pack saved straight away (till style); card with Undo | Both |
| SQ-2 | Card: change packs (− / +) or brand, then leave without Save | X, N, next scan | Only the first pack exists; name unchanged | Both |
| SQ-3 | Card: Save packs and brand | — | Name changed and extra packs added; if one part fails, the error says so and nothing is doubled on retry | Both |
| SQ-4 | Card: Undo after Save (extra packs) | — | Every pack from that scan goes, not just the first | Both |
| SQ-5 | Change date sheet, then quit | X, C | Date unchanged; nothing learned | Both |
| SQ-6 | Undo after changing the date | — | Pack removed (or a clear message why not) | Both |
| SQ-7 | "Set size" sheet, then quit | X, C | Size unchanged | UI |
| SQ-8 | Leave the scanner mid-session | N, R, B | Every pack already added stays; nothing else happens | Both |
| SQ-9 | Undo a scan that was queued offline after it has synced | S | Either the pack is removed, or the card says it can't be undone here (never "Removed." when it wasn't) | UI |
| SQ-10 | Scan with the location just deleted on another phone | 2 | Clear error; nothing saved | API |

## 3. Adding by hand

| ID | Story / step | Quit | Expected | How |
| --- | --- | --- | --- | --- |
| ADQ-1 | Rows typed in Add items, sheet closed | X, O, E | Nothing saved. (Rows are kept while the Stock page is open, so reopening carries on) | UI |
| ADQ-2 | Rows typed, go to another page | N, R | Nothing saved; rows gone | UI |
| ADQ-3 | Add them all, then Undo | — | Packs removed. New products made for typed names: removed too, if nothing else uses them | Both |
| ADQ-4 | Add them all with no signal | S | Error; rows kept to try again; nothing half-added | UI |

## 4. Using, changing and binning stock

| ID | Story / step | Quit | Expected | How |
| --- | --- | --- | --- | --- |
| USQ-1 | Use sheet: amount picked, not committed | X, O, E, B, N | Stock unchanged | Both |
| USQ-2 | Use: "Just use it" / "I ate it" | — | One change, one Undo; diary line for I ate it | Both |
| USQ-3 | Use + "Add to shopping list" ticked, list part fails | S | The use stands; the toast says the list part failed | UI |
| USQ-4 | Change amount sheet: edits made, not saved | X, C, O, E | Nothing changed | Both |
| USQ-5 | Change amount: Save across several packs, one fails | S | Error says so; Undo puts back the ones that saved | UI |
| USQ-6 | Merge into one, then quit before it finishes | S | Either merged or not; never packs lost | API |
| USQ-7 | Bin a food a planned meal needs: warning, then quit | X, C | Nothing binned | Both |
| USQ-8 | Freeze warning, then quit | X, C | Not frozen | Both |
| USQ-9 | Move sheet, then quit | X, O | Not moved | Both |
| USQ-10 | Bulk action on ticked rows, one fails mid-way | S | Says which failed; the others can be undone | UI |
| USQ-11 | Undo after someone else changed the same pack | 2 | Clear message; nothing broken | API |

## 5. Logging food and the diary

| ID | Story / step | Quit | Expected | How |
| --- | --- | --- | --- | --- |
| LGQ-1 | Log food open, search typed, closed | X, O, E, B | Nothing saved | Both |
| LGQ-2 | How much? chosen, closed before Log | X, B | No diary line, no stock taken | Both |
| LGQ-3 | Star a food on How much?, then close | X | Favourite kept (starring is its own action) | Both |
| LGQ-4 | Log and take it with no signal | S | Queued and sent later; once only | Both |
| LGQ-5 | Log, then Undo | — | Line gone, food back in stock | Both |
| LGQ-6 | Diary line sheet: change amount, close | X | The change saved as you stepped (stock follows); closing doesn't undo it | Both |
| LGQ-7 | Diary line: Move date/slot picked, not confirmed | X | Not moved | UI |
| LGQ-8 | Saved meal logged, then Undo | — | Every line gone, food back | Both |
| LGQ-9 | "Just add calories" typed, closed | X | Nothing saved | UI |

## 6. Recipes

| ID | Story / step | Quit | Expected | How |
| --- | --- | --- | --- | --- |
| RCQ-1 | Import from URL, review screen, leave | N, B, R | Nothing saved | Both |
| RCQ-2 | New recipe typed, leave without Save | N, B, R | Nothing saved (ideally a "leave without saving?" prompt) | UI |
| RCQ-3 | Edit recipe, leave without Save | N, B | Recipe unchanged | UI |
| RCQ-4 | Edit recipe while another phone saves it | 2 | Your edits aren't silently thrown away | UI |
| RCQ-5 | Use it up (AI) draft, leave | N | Nothing saved | UI |
| RCQ-6 | Recipe photos uploaded, Read all, close the app while reading | R | Photos still waiting; reading resumes; no half-saved recipe | API |
| RCQ-7 | Unmatched: suggestions shown, leave | N | Nothing changed | UI |
| RCQ-8 | Unmatched: Apply, the "ignore" part fails | S | The fixes stand; the error says the rest didn't | UI |

## 7. Cooking and batch cooks

| ID | Story / step | Quit | Expected | How |
| --- | --- | --- | --- | --- |
| CKQ-1 | Cook: "What you used" edited, leave | B, N | Nothing taken from stock | Both |
| CKQ-2 | Cook: leftovers step, leave | B, N | Nothing taken | Both |
| CKQ-3 | Cook confirmed, then leave at "Add it to your calendar?" | N, R | Cook stands and can be undone (Batch cooks & leftovers page) | Both |
| CKQ-4 | Cook confirmed, then leave on the last screen before Done | N | Cook stands; Undo still reachable | Both |
| CKQ-5 | Undo a cook that also added a calendar entry | — | The calendar entry goes too | API |
| CKQ-6 | Confirm tapped twice | — | One cook | API |

## 8. Calendar and planning

| ID | Story / step | Quit | Expected | How |
| --- | --- | --- | --- | --- |
| PLQ-1 | Add to plan sheet, closed | X | Nothing planned | Both |
| PLQ-2 | Plan my week: proposal shown, closed | X | Nothing planned | Both |
| PLQ-3 | Plan my week: Save fails part way | S | Says how many were added; saving again doesn't duplicate | UI |
| PLQ-4 | Suggest meals: add one, then close | — | That one planned, can be removed | UI |
| PLQ-5 | Drag a meal, drop it outside any day | — | Nothing changed | UI |
| PLQ-6 | Planner + on a past day ("log"), closed | X | Nothing logged; when saved, stock is only taken if asked | UI |
| PLQ-7 | Meal sheet: portions changed, closed | X | Changes saved as tapped | UI |

## 9. Shopping and receipts

| ID | Story / step | Quit | Expected | How |
| --- | --- | --- | --- | --- |
| SHQ-1 | Add item typed, not added | N | Nothing added | UI |
| SHQ-2 | Put away, then leave the result sheet | X | Put-away items in stock and off the list; items that need scanning stay ticked | Both |
| SHQ-3 | Put away twice quickly | — | Added once | API |
| RTQ-1 | Receipt uploaded, leave while it's read | N, R | Receipt in the list; reading finishes or can be retried (never stuck on "Reading") | Both |
| RTQ-2 | Receipt review: lines fixed, leave without Add to stock | N | Fixes kept on the receipt; nothing in stock | Both |
| RTQ-3 | Add to stock tapped twice | — | Added once | API |
| RTQ-4 | Delete a confirmed receipt | — | Stock stays (it says so) | UI |

## 10. Settings and people

| ID | Story / step | Quit | Expected | How |
| --- | --- | --- | --- | --- |
| STQ-1 | Invite made, sheet closed before copying the link | X | The invite can be deleted and a new one made (the link isn't shown again) | UI |
| STQ-2 | New MCP token made, page left before copying | N | Old token already replaced: the page says so before making a new one | UI |
| STQ-3 | AI key typed, not saved | N | Nothing saved | UI |
| STQ-4 | Reset test data, close the browser mid-way | R | Either the old data or the new demo data, not a mix; running it again finishes | API |
| STQ-5 | Location deleted while it holds stock | — | Refused with a message | API |
| STQ-6 | Open Food Facts: Update now, then leave or restart the server | N, R | Copy still usable; the update finishes or says it failed; Update now works again | API |

## 11. Signed out, slow, offline

| ID | Story / step | Quit | Expected | How |
| --- | --- | --- | --- | --- |
| GNQ-1 | Session expires mid-flow | — | Sent to sign in; queued scans and logs kept and sent after | Both |
| GNQ-2 | Any save on a very slow connection | — | Button shows it's working and can't be pressed twice | UI |
| GNQ-3 | App closed with queued scans | R | Sent next time the app opens | Both |
