# The reason is shown when an investor is added twice (almash REQ-149)

Before: adding an investor whose email is already there said "Something went wrong on our side".
Now it says "That email already belongs to an investor." Every refusal our own functions write with that code is shown; PostgreSQL's own words about a duplicate key stay hidden. Found by the simulation of every build.

Tests: `src/lib/db/postgrest.test.ts`. No migration.
