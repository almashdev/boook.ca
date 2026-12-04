# 0061: drawn e-signatures (REQ-186, REQ-671, REQ-118 in part)

Ported from CarmaCars `5420_req186_drawn_signatures.sql` (commits cf122abc, ab761556, 265bd8d6, a48720ca) and the signing fix f7ceb063, ba7d1b3f, 234ea490 (REQ-671).

- A guest signs the stay agreement (offer page) and an owner signs the management agreement by drawing their signature (`src/features/site/SignaturePad.tsx`) beside their typed full name. A typed name alone is refused: "Draw your signature in the box to sign." (`app.offer_sign`, `app.owner_agreement_sign`, new `p_drawn`; `app.drawn_ok`). Paper signatures recorded by staff are unchanged.
- The drawing is a PNG kept in the signature row (`app.signature.drawn_png`, method `drawn`) or the owner agreement (`app.party_agreement.drawn_png`), at most about 100 KB. The signature row stays unchangeable.
- The owner's signed copy shows the drawing with the name and date (`app.owner_agreement` returns `drawn_png`), and **Print or save as PDF** gives the signed PDF.
- REQ-671: the name and the drawing go in one form post, so nothing waits for a field to be left and no step waits for an ID comparison.

## Not ported, and why

- The ID comparison of the drawing with the photo ID (vision model, `signature_id_review` To do): BOOOK has no vision integration.
- The place from the IP address on the certificate: BOOOK keeps only a salted hash of the address (spec: never the address).
- A stored signed PDF per agreement made by a job (`job_signed_copies`): BOOOK makes the signed copy on request from the stored text and drawing; a stored file waits for a storage job.
- The partner agreement keeps the typed name: the partner signing page is not changed in this pass.

## Tests

`db/tests/09_r2_stays.sql` and `db/tests/12_r4_owners.sql` (a typed name alone is refused, the drawing is kept), the smoke run signs with a drawing.
