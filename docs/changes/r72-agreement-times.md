# 0146: times in the agreement the way people read them

- The stay agreement says "from 4:00 p.m." and "by 11:00 a.m.", with an earlier or later time agreed with this guest when there is one. Signed agreements keep the words they were signed with.
- The check-out time in the "you are checked in" update reads the same way.
- A management agreement for all of an owner's properties, or for one without price limits, no longer says "never set below $0.00 or above $0.00": it names the limits the owner sets in the account. Agreements already sent keep their words: send a new one where it matters.
- New: `app.clock_words` (the SQL twin of `clock12` in src/lib/dates.ts).
- Backward compatible: functions only. Test: db/tests/64_agreement_times.sql. Schema marker 0146.
