# Personal inventory

Inventory is a browser-local editor tool. Both the database session and the second
editor password are required by navigation and render handlers. Inputs and results
are held in memory, cleared on logout, and never uploaded or placed in web storage.
The static JavaScript is public; this is not a separate user-account permission system.

The parser recognizes integer amounts and exact catalogue names after normalization
of case, whitespace and ё/е. Duplicate rows are summed and reported. Unknown entries
and malformed quantities are reported and excluded, rather than guessed.
The same field accepts both cauldron lists and ingredient tables. Markdown and
tab-separated tables are mapped by the headers «Название» and «У вас», so numbers
in descriptions, levels, image URLs or assimilation times never become quantities.
Zero quantities are retained. Rich browser clipboard tables are converted locally
from detached template cells to tab-separated text; no clipboard HTML is inserted
into the page. A pasted table replaces the previous snapshot in the field.
Plain browser copies with lost column separators are also supported: the standard
table heading identifies this format, and each row's level and assimilation time
anchor the following stock amount. Repeated image-alt/name labels are counted once.
Missing or invalid amounts are reported instead of borrowing a neighboring row's
quantity or using the level/seconds as stock.
Three quest ingredients are overlaid only for this tool: Тыквенное семечко (I),
Паучий шёлк (II), Призрачная роса (III). They inherit the same-level seasonal
group power; the shared catalogue, saved potions and recipes remain unchanged.

Enumeration uses the existing value ranges and empirical duration/effect priors.
Group quantities are capped by stock and candidate recipes are checked against
concrete per-ingredient amounts. Each card is a separate alternative, not a batch
plan. Cards show required group counts, chance, value bounds and possible outcomes.
The recognized-stock disclosure retains individual names and amounts. Cards do not
prescribe a sequence and have no copy-recipe action or explanatory choice list. An internal witness sequence must be absent from every loaded
recipe category, proving that the group composition is not exhausted. This does
not mean every possible substitution is unrecorded. The recipe finder explores
legal ingredient/action/Moon sequences, including the end of
brewing on ingredient eleven. Fully exhausted stock-specific compositions are skipped.

Ranking uses Wanted effect-novelty coverage, excluding known ordinary and named
single-effect outcomes. Unlike random choice from an entire group composition,
the estimate is for deliberately choosing an unrecorded variant, so no fraction
for already recorded sequences is multiplied into it. The result remains a working
model, not a measured chance of earning a personal name. Action-based changes in
duration priors are not modeled, consistently with the current Wanted model.

`eachComposition` accepts optional group `capacities`; existing callers retain
unrestricted enumeration. Inventory never stores a user's actual stock in source.
