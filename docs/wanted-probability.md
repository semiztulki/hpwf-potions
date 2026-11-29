# Wanted probability model

This note is for maintainers; it is not UI copy.

Duration weights use 2,982 included sequences from a frozen calibration of 2,986 distinct recorded sequences from
hpwf-potions-data commit 2365ee429115babee90a16a3148c43f181a7632f. Ordinary new-style
potions and renamed single-positive-effect potions are pooled. Old-style, mana,
custom/multiple-effect and explicitly scripted records are excluded from calibration.
Special levels come from their recorded level or, when absent, recipe ingredients.
Counts are stored in value.discoveryDurationModel in data/mechanics.json. A Jeffreys
half-count is applied only to supported durations. Level III supports one week, one month,
and two months; the unconfirmed five-hour category is excluded from planning,
calibration normalization, calculator/cauldron choices and toxicity references until
an actual precedent is recorded.
Planning policy also excludes one-hour level-II results. Their four sequences are
removed from active calibration counts (retained as excludedCounts for provenance).
Remaining level-II counts are 85 five-hour, 184 one-week and 809 one-month sequences.
The exclusion is a user-selected planning assumption, not a claim that historical
hourly records do not exist. Those potion records and all known sequence blockers
remain intact. Historical value/toxicity references remain available outside the
Wanted and target-effect planners. planningDurationExclusions is applied to both
planners, their duration controls, direct targets and probability normalization.
Weights are normalized across all supported durations before applying result filters.
Effect types retain equal thirds. Actions change sequence identity, not ingredient
value; this Wanted model does not shift duration weights by action level.

Known ordinary effects are keyed by potion level, duration, effect type and magnitude.
Single-effect named cards participate regardless of name/image/description or recipe
availability. Mana/custom/multiple-effect/explicitly scripted cards do not close an
ordinary effect. Their sequences still participate in the common sequence index.

For a grouped composition, count concrete ordered ingredient choices (repetition is
allowed), optional ordinary actions after ingredient slots, and an optional Moon.
With n < 11 ingredients there are n action slots without Moon, and n+1 possible
Moon gaps, each providing one additional action slot. With 11 ingredients brewing
ends immediately on the last ingredient: only 10 action slots and 11 Moon gaps
remain. Moon may be first/last or have actions on either side; adjacent ordinary
actions and an initial ordinary action are not part of this grammar.

Deduplicate all known sequences by ordered (type, ref) pairs, across all categories.
Only valid, fully recognized sequences count. Build a group-count/Moon index so
candidate evaluation does not enumerate the enormous sequence space. A fully used
composition is excluded. For partial coverage, multiply the empirical effect-novelty
estimate by the remaining fraction of sequences. This is an approximation for a
uniform random choice from the composition's entire sequence space, with known
sequences assigned zero chance of a new discovery. It is NOT a measured probability
conditional on deliberately selecting an untried sequence. Neither uniform sampling
of sequences nor independence between sequence novelty and outcome novelty is
established. Percentages keep the existing approximation mark; do not claim exact
or statistically calibrated per-brew odds.

Value ranges retain the existing rarity and Moon assumptions; Moon bonus is 0..450.
Those assumptions, selection bias of the recipe catalogue, and incomplete knowledge
of scripted recipes remain limitations. Calibration is not recomputed on page load:
new recipes update known effects and occupied sequences, without moving the prior
from a small deliberately selected batch.

Validation includes exhaustive enumeration for small compositions, Moon/action
positions, the 11th-ingredient boundary, duplicate recipes, all-category blockers,
partial/full exhaustion, duration weights and named/scripted effect identity.

Sequence corrections below 0.01 percentage point of final discovery probability are
omitted (strict inequality). A per-composition lower bound on sequence count,
ignoring permutations between different ingredient groups, allows skipping the full
count whenever the resulting upper error bound is already below that threshold.
Otherwise compute the exact count and apply the same threshold to the actual change.
Fully exhausted compositions are always excluded, even if their uncorrected score
was below the tolerance. The detailed availability API still returns exact counts.
The bound and exact-count reuse live only within the existing single calculation;
there is no new cache across filter changes or page visits, and no Worker.

## Effect-target planner

The effect-target planner displays a per-composition estimate for the exact requested
level/duration/type/magnitude. Its weight is empirical duration probability times
1/3 for the selected effect type times the probability of value in ((v-1)d, vd].
Duration weights and the half-count match Wanted. There is no normalization after
choosing a duration, so the number is unconditional on that duration occurring.
Known/novel effects do not change this target probability; this is a target-potion
estimate, not a discovery estimate, and is not a promise about replaying a known
fixed recipe. Rarity/Moon filters only change which compositions are displayed.

Ingredient value is assumed uniform inside the existing estimated ingredient range.
Moon adds an independent continuous uniform bonus in [0,450], never a negative
bonus. Integrate the convolution of these two uniforms (a trapezoid/triangle), with
exact handling of fixed ingredient values and open/closed target boundaries.
This probability model is an assumption, not a measured Moon/ingredient density.
It only changes target-planner estimates, not Wanted scoring or value bounds.
