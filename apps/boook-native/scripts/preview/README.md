# The phone app in a browser (dev only)

React Native draws the real app (App.tsx and every screen) with react-native-web. Nothing here ships, and nothing here is in the app's own package.json.
What it proves: every screen opens, has content, fits, and its workflows run against the real mobile API. What it cannot prove: native modules (camera, Face ID, push, the card sheet, the store build). Those need a phone: docs/apps/native-publish.md.

## Run it
1. Packages: `npm ci --ignore-scripts` in `apps/boook-native`, then the same in this folder. Playwright and a Chromium come from your machine (`NODE_PATH=$(npm root -g)`; `CHROMIUM=/path` when its own is missing).
2. A seeded local site, from the repo root: `npm run build`, then `SMOKE_HOLD=/tmp/hold.json SMOKE_DB=boook_app SMOKE_PORT=3246 npm run test:smoke`. It stops at "held at". Database settings are the usual PGHOST, PGPORT, PGUSER, PGPASSWORD.
3. `npm run preview:walk -- --hold /tmp/hold.json` opens every page of parity.json as each kind of person, takes a picture of each and fails on: a thrown error, the error screen, an empty screen, "undefined", "NaN", "[object Object]", a raw date, words off the side, words on top of other words, words too close in colour to what is behind them (under 3 to 1), a button or field under 44 points, a web page inside the app.
   `OFFLINE=1` skips pictures from outside the site (a sandbox that cannot reach them).
   Options: `--who crew,admin`, `--size small,iphone,ipad,landscape,ipadland,fold,duo,duoopen,duoland,duobeside,iphone14,ipadair` (small: 320 wide, duo: iPhone Duo folded, duoland: open, duoopen: open and turned, duobeside: beside another app), `--path /owner,/staff`, `--dark`, `--os android`, `--text 1.3` (larger text), `--out <folder>`.
4. `npm run preview:flows -- --hold /tmp/hold.json` does the real work of each person through the screens (request, offer, sign, photos, turnover, inbox, admin) and checks the database after each.
5. `npm run preview:scenes -- --hold /tmp/hold.json` opens what stands behind a button (filters, calendars, open menus, sheets, found results) with the same options and checks.
6. `npm run preview:roles -- --hold /tmp/hold.json` opens every staff page as every role and lists pages that refuse or fail and buttons a role may not press.
7. `npm run preview:fold -- --hold /tmp/hold.json` folds and opens an iPhone Duo while a form, a sheet or a long page is in use and checks that nothing is lost.
8. By hand: `npm run preview:open -- --hold /tmp/hold.json --who owner` prints an address to open in a browser.

## How it works
- `build.mjs` bundles with esbuild. `stubs/` stands in for modules a browser lacks (camera, secure storage, push, card sheet).
- `screens.mjs` names every screen of each person, from parity.json, the staff roles and the tabs. The Simulator look uses the same list.
- `server.mjs` serves the page and passes /api to the site. It sends no Origin and no cookie, as a phone does.
- `lib.mjs` signs a person in the way the app stores it: the same secure-storage keys, and session rows in the local database. It refuses any site that is not local.
- The bar at the top is the kit's drawn one, as on Android. An iPhone shows its own system bar with the same buttons (src/bar-map.ts): look at it on a Simulator.

## The real app on a Simulator
`.github/workflows/simulator-look.yml` (by hand, no secrets) builds the app for the Simulator and opens every screen of every role on an iPhone, an iPad and an iPhone Duo, against a demo site on the same Mac. The pictures are the look-<device> artifacts. The scripts are in `../sim`:
- `demo.mjs` starts the seeded site (the held smoke run, database boook_sim) and says who signs in and which screens they have. It also runs on Linux.
- `prepare.mjs` points a throwaway checkout at the demo site; `index.tsx` is the entry that signs the made-up person in.
- `look.mjs` opens each screen by its boook:// address, waits until the app asks nothing more, and takes the picture.
