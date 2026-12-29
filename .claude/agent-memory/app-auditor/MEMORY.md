# App auditor: lessons

- Money Planner: a separate-ledger simulation (a person's days, weekly statement imports, the bank's true balance compared after each) finds more than single tests; vary late and early card payments across a month end.
- A "regular" debt payment only replaces the scheduled one of its own calendar month: check every path that logs one (Paid, import, payment log, match) on both sides of a month end.
- Anything recorded today against a balance typed today moves the balance itself (`addToTodaysBalance`): check every edit, delete, undo and re-link path for the reverse move.
- Compare the same card on every part of its screen (next payment, statement, owed): the walkthrough passes while they disagree.
- Web build: restoring a backup and phone notifications don't work there; load years of data with a big CSV import instead. Screenshots taken mid-animation show see-through sheets; that is not a bug.
- expo-doctor needs exp.host (blocked), so 2 of its 20 checks always fail in the cloud session.
