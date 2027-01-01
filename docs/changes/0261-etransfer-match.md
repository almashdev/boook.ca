# 0261: an e-Transfer finds its stay

- The bank's email about an e-Transfer to our payment address is paired with the stay or damage claim it pays: by code first, then the website's AI names one and the database checks it, then Finance gets a To do (the finance agent reads the stay and leaves a note, it never records money), then a person decides. Rules and their tests: kit 0.116.0 `sql/bank-receipts.sql.tmpl`.
- Recording by itself is OFF until an owner switches it on under Payments. Until then each one waits with the likely stay chosen.
- A payment recorded this way goes through the same steps as one Finance types in: the stay is confirmed, the guest gets the receipt, the bank reference stays on the payment.
- Payments (website and app) lists what waits. Payments also shows why something was refused.
- Migrations 0261 (this) and 0263 (the staff guide).
- Test: db/tests/99_zz_etransfer_match.sql

REQ-136. Requested by the owner.
