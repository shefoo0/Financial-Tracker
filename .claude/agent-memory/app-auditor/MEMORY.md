# App auditor: lessons

- Money Planner: a separate-ledger simulation (a person's days, weekly statement imports, the bank's true balance compared after each) finds more than single tests; vary late and early card payments across a month end.
- A "regular" debt payment only replaces the scheduled one of its own calendar month: check every path that logs one (Paid, import, payment log, match) on both sides of a month end.
- Anything recorded today against a balance typed today moves the balance itself (`addToTodaysBalance`): check every edit, delete, undo and re-link path for the reverse move.
- Compare the same card on every part of its screen (next payment, statement, owed): the walkthrough passes while they disagree.
- Web build: restoring a backup and phone notifications don't work there; load years of data with a big CSV import instead. Screenshots taken mid-animation show see-through sheets; that is not a bug.
- expo-doctor needs exp.host (blocked), so 2 of its 20 checks always fail in the cloud session.
- Card payments: also test the import where purchases and payments arrive together or in the "wrong" order (bank first, card later), payments after the NEXT statement closed, a bill paid in two parts across a month end, and edits of the date.
- After a fix, run the new audit tests against the commit before it (`git archive` into the scratchpad, link node_modules): it shows which bugs the fix itself brought in.
- "Same shop" by words gives false matches: `merchantKey` keeps two words, so every "TRANSFER TO X" is one merchant.
- In simulations use a real generator (mulberry32) and first check that the harness catches a known bug; a poor one passed everything.
- Card statement: a refund after the statement closed leaves "left" above what is owed. Banks bill the same way; not a bug.
- Guessing which bill a payment is for: test habits (always early, always late, twice a month) with the SAME amount every month, and with one earlier bill never logged; equal amounts are where the guess fails. Compare each habit with the previous commit.
- A question the form asks only sometimes: test the days it is NOT asked too, and the month after it was answered (early loan payments were counted twice there).
- Property test for edits: add, edit a few times, then compare with logging the last version straight away; delete must give the starting state back.
- Card payments: also test PART payments of varying bills (AED 500 of 690) with the bill before not logged; whole payments alone hid a wrong guess. Compare every habit with the last version users have, not only with the commit before.
