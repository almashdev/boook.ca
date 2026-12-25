# 0156: price ranges on the local business pages

- `app.supply_prices(kind, region, town)`: the lowest and highest price and the number of listings they come from, for each price unit (night, hour, day, week, trip).
- Only live listings of listed businesses count. Fewer than three prices give nothing, so a page never shows a range from one or two places.
- Read by /find/<kind>, /find/<kind>/<province> and /find/<kind>/<province>/<town>. Server only: no browser role may call it.
- Test: db/tests/65_supply_prices.sql. Schema marker 0156 (0151 to 0155 belong to other work of the same release).
