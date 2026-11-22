# Test barcodes

Real UK products from [Open Food Facts](https://world.openfoodfacts.org/) (data under the Open
Database Licence), picked to cover every food type and the awkward ways labels word their pack
size. Type them into the scanner's **Type a barcode** box (the camera isn't needed), or post them
to `/api/scan/add`. "Expect" is what the app should store; check it against the product page at
`https://world.openfoodfacts.org/product/<barcode>` (Open Food Facts changes over time).

Collected 22 Nov 2026.

| Type | Barcode | Product | Label quantity | Expect |
| --- | --- | --- | --- | --- |
| Milk | 5000436589457 | Tesco Semi Skimmed Milk | 2.272l | Milk, Dairy, 2.272L in ml |
| Milk | 5017600022184 | Müller Semi Skimmed Milk | 2 litres | Milk, 2L |
| Cheese | 5057753909536 | Tesco Mature Cheddar | 400 g | Cheddar, Dairy, 30g serving |
| Yogurt | 5000462416772 | Tesco Greek Style Yogurt | 500g | Greek yogurt |
| Yogurt | 5054268267717 | Tesco Greek Style Yogurt | 4x100g | 400g, one pot 100g |
| Butter | 5740900404465 | Lurpak Spreadable | 400g | Butter, Dairy ("Lurpak Spreadable" if no ingredient) |
| Butter | 4088600041445 | Nordpak Slightly Salted Spreadable Butter | 500 g | Butter, 10g serving |
| Bread | 5010044001234 | Warburtons Medium Sliced White Bread | 400 g | Bread, Bread & Bakery |
| Bread | 4088600011820 | Aldi Medium Sliced White Bread | 800 g | Bread, 36g serving |
| Eggs | 5051140150471 | Tesco Free range British eggs | 12 x 55g | Eggs, 660g, shown as 12 eggs |
| Eggs | 4056489175209 | Woodcote Large Free Range Eggs | 12 large eggs | Eggs, 12 (count) |
| Eggs | 01217155 | Sainsbury's British Free Range Eggs | 6 | Eggs, 6 (count) |
| Bacon | 5050668011066 | Jolly Hog Unsmoked Rashers | 200g (6 rashers) | Bacon, Meat, 200g |
| Bacon | 5060055252293 | Finnebrogue 6 Smoked Back Bacon Rashers | 6 smoked rashers, 200g | Bacon, 200g (not "6 smoked") |
| Chicken | 5051898591489 | Tesco Roast Chicken Breasts | 245g | Chicken breasts, Meat |
| Chicken | 00286558 | Sainsbury's Chargrilled Chicken Breast Slices | 160g | Chicken breasts, 90g serving |
| Fish (frozen) | 5000116111978 | Birds Eye Omega 3 Fish Fingers | 280g | Frozen Food, 28g serving (one finger) |
| Tuna | 5000232005915 | Princes Tuna Chunks in Spring Water | 4 x 102 g | Tinned tuna, 408g, one tin 102g |
| Tuna | 4088600300207 | The Fishmonger Tuna Chunks | 145 g, Drained Weight 102g | Tinned tuna, 145g |
| Frozen veg | 4088600221267 | Aldi Garden Peas | 900 g | Frozen peas, Frozen Food |
| Baked beans | 5000157024671 | Heinz Beanz in a rich tomato sauce | 415g | Baked beans (not Tomatoes), 207g serving |
| Baked beans | 5000157024886 | Heinz Beanz 4 pack | 4x415 g | Baked beans, 1660g, one tin 415g |
| Tinned tomatoes | 5031021164032 | Tesco Italian Chopped Tomatoes | 400g | Chopped tomatoes |
| Pasta | 8076802085981 | Barilla Fusilli | 500 g | Pasta, Grains & Cereals |
| Rice | 5000119309235 | Tesco Basmati Rice | 1 kg | Rice |
| Rice | 5016805010156 | Veetee Basmati Rice | 2 x 125 g | Rice, 250g, one pouch 125g |
| Oats | 5000108022152 | Quaker Porridge Oats | 1kg | Oats, 40g serving |
| Cereal | 5059319030517 | Kellogg's Corn Flakes | 450g | Breakfast cereal, 30g serving |
| Bananas | 4056489697954 | Oaklands Bananas | 5 fingers | Bananas, 5 (count) |
| Bananas | 5010251953760 | Morrisons Bananas | 5 | Bananas, 5 (count) |
| Apples | 03249543 | Tesco Pink Lady Apples | 6 | Apples, 6 (count) |
| Crisps | 5060042641000 | Tyrrells Lightly Sea Salted | 150 g | Crisps, Snacks, 30g serving |
| Crisps | 5053990127726 | Pringles Original | 165 g | "Pringles Original", Snacks, 30g serving |
| Crisps | 5053990161669 | Pringles Paprika | 165 g | "Pringles Paprika" (OFF name has a stock code in front) |
| Crisps (multipack) | 5000237117446 | Hula Hoops Original 6 pack | 6X24g | Crisps (not Potatoes), 144g, one bag 24g |
| Chocolate | 7613035366749 | KitKat x10 | 415 g | Sweets & Confectionery |
| Chocolate | 7613035219489 | KitKat 2 Finger 21 pack | 21 x 20.7g bars / 434.7g net | Biscuits, 434.7g, one bar 20.7g |
| Chocolate | 3045140105502 | Milka Alpine Milk Chocolate Bar | 100 g | Chocolate |
| Biscuits | 5000168198491 | McVitie's Digestives | 400 g | Biscuits, 14.7g serving |
| Cola | 5449000054227 | Coca-Cola Original Taste | 1 L | Drinks, ml, 250ml serving |
| Cola | 5449000214799 | Coke Zero can | 330 mL | Drinks, ml |
| Juice | 5038862102704 | innocent Smooth Orange | 1.35L | Drinks (not Lemons), 150ml serving |
| Juice | 5052910759092 | Tesco Orange Juice With Bits | 1litre | Drinks (not Lemons), 1L |
| Ketchup | 87157215 | Heinz Tomato Ketchup | 250g | Ketchup, Sauces & Condiments |
| Ketchup | 50457236 | Heinz Tomato Ketchup | 800 ml | Ketchup, ml |
| Mayonnaise | 5000184321064 | Hellmann's Real Mayonnaise | 400 g | Sauces & Condiments (seed data links it to Ketchup, see test run) |
| Olive oil | 8002210500204 | Filippo Berio Extra Virgin Olive Oil | 500 ml | Olive oil, Oils & Fats |
| Noodles | 5000118203503 | Pot Noodle Chicken & Mushroom | 90 g | Grains & Cereals (not Mushrooms) |
| Not on OFF by name | 5012345678900 | (on OFF with a brand but no name) | | Unknown: asks for a name |
| Made up | 5099999999998 | nothing | | Unknown: asks for a name; Find it on Open Food Facts |
