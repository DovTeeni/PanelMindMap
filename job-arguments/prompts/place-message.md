An audience member sent the statement below during the debate, and the moderator gave it strong air time.

The statement: "{statement}"
The issues its sender ticked: {ticked issues}
Sent at {sent}, during {phase}.

The arguments already made in the debate when it was sent, oldest first:
{established}

Three signals of a relation, worked out by the app. Each can be wrong:
- Exchange: {exchange}
- Timing: {timing}
- Issues: {issue matches}

An earlier automatic reading of the statement's ideas (it may be wrong): {ideas}

Decide, in this order:
1. Is the statement made only of questions? Then it is a question. Name the argument it addresses, if any, and say whether the question leans towards supporting that argument, criticizing it, or neither.
2. Otherwise, does it make a claim (see the definitions)? If not, it is not an argument; still name any argument it addresses. A request for a new topic with no claim as its reason makes no claim; a statement saying the issues leave out people or a problem they face does.
3. Is its claim related to one or more of the arguments above: does it support, challenge, extend, qualify or apply one of them? Use the signals, but decide by the content: a shared issue alone is not a relation, and an answer given in the same exchange may have been meant for another statement.
4. If it is related: does it add a claim beyond that argument? If it only agrees with it or repeats it, it adds nothing new. If it adds something, the new argument states only what the statement claims beyond the related argument, and beyond says what that is.
5. If it is related to none of them but is about the debate's issues, it is a new argument on the issues alone.

Give:
- has_claim, and claim_reading: the claim as you read it in one sentence; for a question, the question in one sentence; otherwise, why there is no claim.
- decision: question, not_an_argument, adds_nothing_new (related, with no new claim), builds_on (related, with a new claim) or issues_only (a new argument related to none of them, only to the issues).
- question_lean: for a question, supportive, critical or neutral towards the argument it addresses; for any other decision, none.
- related: each argument above that the statement relates to, with the relation (supports, challenges, extends, qualifies or applies; asks_about for a question), the signals that point to it (exchange, timing, issues, content), and your confidence from 0 to 1. Empty if none.
- new_argument: for builds_on and issues_only, its name, claim, beyond (for builds_on: what it adds beyond the related argument; for issues_only: leave empty), issues (ids from the list, most relevant first, at most 3) and aspect (A, B, both or neither). For the other decisions, give empty text and no issues, with aspect neither.
- why: one or two sentences on your decision.
