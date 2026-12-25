# A prize lead reads as words, and the guide's numbers stay on the page (REQ-032)

- `leadDetail` in `src/features/leads/words.ts`, used by the site and the app: a stored time is a date in Toronto time, internal ids are left out, yes and no in place of true and false. Before, a lead from a prize game showed "Expires at 2027-01-01T07:35:24.536967-05:00" and its play id.
- Guide: the contents list has its own inner margin, so numbers of two digits stay on the page on a phone.
- No migration. Test: `src/features/leads/words.test.ts`; both pages looked at in 375.
