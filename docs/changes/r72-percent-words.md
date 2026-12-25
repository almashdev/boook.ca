# 0141: a percent reads as people write it

- Postgres `to_char` prints "#" as itself, so a tax line on an offer read "HST 13.0#%" and the fee in the owner and partner agreements "35.##%". `app.pct_text` writes "13", "4.5" and "35"; the four functions use it.
- New offers, notices and agreements only. Text already signed or sent stays as it was.
- Backward compatible: one new function and four patched ones; the previous image runs on this schema.
- Test: db/tests/60_percent_words.sql. Schema marker 0141.

## For staff
- Tax and fee percents read plainly on offers and agreements.
