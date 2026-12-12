In the Q&A, a panelist answered at the mic. Their words, as the speech service transcribed them:

{answer}

Everything said at the mic since the previous panelist spoke, in time order: each audience statement voiced at the mic, with how it was judged, and the chair's words (including anything the chair repeats from the floor or reads out from the screen). The answer is likely about one of these, often the latest, but it can be meant for an earlier one:
{on the floor}
Answered from {start} to {end}.

The arguments already made in the debate when the answer began, oldest first. Those marked "own statement" were made by the same panelist in their statement:
{established}

The arguments above that share an issue with the answer, worked out by the app from the automatic tags on its words (it can be wrong): {issue matches}

An answer is a new argument only when it goes beyond the claims already made: it makes a new claim that builds on the claims of one or more arguments above. For example, a statement argued that people will produce more papers, and therefore we will need more reviewers. An audience member asked how, when reviewers are few and have little time. The answer "we will need to use AI to help reviewers" is a new claim that builds on that argument, so it is a new argument.

Decide, in this order:
1. Does the answer make a claim (see the definitions)? If it only thanks, agrees or hands the floor back, it makes none.
2. Is its claim already made by one of the arguments above, the panelist's own statement included? Then it adds nothing new: name the argument it repeats, supports or defends.
3. Does it make a new claim that builds on one or more of the arguments above (it extends, qualifies, challenges or applies them, for example by answering a question or an objection about them)? Then it is a new argument: state only what is new, and say in beyond what it adds to the claims it builds on.
4. A claim that builds on none of the arguments above is not a new argument here: say so.
5. An answer gives at most one new argument: its main new claim.

Give:
- has_claim, and claim_reading: the answer's main claim in one sentence, or why there is none.
- decision: not_an_argument, adds_nothing_new (its claim is already made above), builds_on (a new claim that builds on arguments above) or unrelated_claim (a claim that builds on none of them).
- related: each argument above that the answer relates to, with the relation (repeats, supports, challenges, extends, qualifies or applies), the signals that point to it (floor, own statement, issues, content), and your confidence from 0 to 1. Empty if none.
- new_argument: for builds_on only, its name, claim, beyond (what it adds to the claims it builds on), issues (ids from the list, most relevant first, at most 3) and aspect (A, B, both or neither). For the other decisions, give empty text and no issues, with aspect neither.
- why: one or two sentences on your decision.
