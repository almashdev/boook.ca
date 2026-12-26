# 0227 Holiday greetings are on (almash REQ-132)

- Guests who agreed to our emails get one greeting on each holiday, with a small code and points. The next one is January 1, 2027.
- Nothing goes out while our mailing address in Settings is empty. Nobody who texted STOP is greeted. An Admin stops all greetings with one switch.
- An account that is deleted leaves the list of who was greeted.
- The Admin guide says that greetings are on (0228).
- Test: `db/tests/15_rewards.sql`.
- Rollback: an Admin unticks Send a greeting on each holiday.
