# 0107: crew plan and supplies

- Crew plan: each day's check-outs, who has them, the time they should take and how full each person's day is (`turnover_default_minutes`, `crew_day_minutes`). The time comes from past jobs once there are three.
- Supplies for each place: count, low level, and a To do to reorder that closes when the count is back up.
- Crew can now open Check-ins and My pay, which the menu showed and the database refused.
- Crew open only turnover and check-in photos.
- Test: db/tests/62_crew_supplies.sql, 63_ownership.sql. Schema marker 0107.

## For staff
- **Crew plan** shows the week. **Supplies** is where you count stock.
