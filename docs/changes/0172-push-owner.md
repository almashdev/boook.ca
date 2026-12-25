# 0172: a phone that changes hands shows no alerts of the person before (platform REQ-120)

- Fault: phone alerts wait for a phone. When another person signed in on it, `app.push_register` changed the owner of the phone and left the waiting alerts, so the next person got them.
- Fix: the waiting alerts of a phone are deleted when its owner changes. The same person opening the app again loses nothing.
- Backward compatible: one function patched, the previous image runs on this schema.
- Test: db/tests/71_push_owner.sql. Schema marker 0172.
