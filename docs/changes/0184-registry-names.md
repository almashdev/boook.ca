# 0184: a new registry name reaches the listing title (REQ-124)

- When the tourism registry gives a business a new name, its listing title follows. A title that somebody changed stays.
- Used at once: names that the registry writes in capitals are now written as people write them.

Migration: db/migrations/0184_registry_names.sql. Test: db/tests/73_supply_registry.sql. Schema marker 0184. Rollback: the older site keeps working on this schema.
