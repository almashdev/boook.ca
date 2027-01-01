# 0260: a business photo that never comes is forgotten (REQ-129, REQ-140)

Two businesses held addresses of photos their website no longer has. Their cards said "photos coming soon" on the home page, /book and /boats, in the places kept for businesses with photos.

- The photo reader (kit 0.119.4) says what a website answered. It counts once a day. Gone (404, 410) on three days, or no picture for any other reason on five days, within two weeks: the address is left out of the business, and its card moves behind the ones with a photo by itself.
- It stays out for 90 days, also when the website is read again. One good answer before that starts the count again, so a website that is down for a day or two loses no photo. A business that is already claimed is not read again once it has no photo: its owner adds photos.
- One trigger on `app.supply_business` covers every way a photo address is stored.
- Ajar needs the same: take kit 0.119.4 and this migration's two functions.
