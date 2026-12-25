# Search pages of places with the same name no longer share a title (REQ-028, REQ-071)

Measured over 14 kinds of page and every indexed place (33,718 pages): 587 shared a title before, 16 do now.

- 25 names are used twice or more in one province (three towns are called Saint-Isidore in Quebec). The title and the heading now say which one: "Ford Escape rentals in Sainte-Catherine near Trois-Rivières". The city is the nearest larger one within 80 km, and tells one place apart only.
- With no room for the whole province name, the title uses its short name (BC, NL).
- A town the source lists twice, less than 10 km apart (Red Lake, Sioux Lookout): only the larger entry is indexed.
- Every address stays; no migration. Rules: `src/lib/seo-grid/places.ts`, `src/lib/seo-grid/engine.ts`. Test: `src/lib/seo-grid/grid.test.ts`.
