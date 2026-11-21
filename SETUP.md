# Cloud sync setup (fixes the "dataset doesn't move between devices" problem)

## What was actually wrong
Your dataset was only ever written to the browser's IndexedDB (`js/db.js`). Every
other device — a phone, a teammate's laptop, the examiner's machine — was loading
either the static `dataset.json` committed to the repo or the hardcoded sample in
`js/dataset.js`, never your admin's real edits. Manually exporting/importing a
`.json` file was the only way to move it, and that's easy to forget mid-project.

Two more things were fixed while in here:
- `navigate.html` called `syncDatasetToDB()` — that function turned out to live in
  `js/database.js`, which does exist, but it's worth knowing it's a 3-(now
  4-)phase loader so you can extend it later.
- `README.md` had an unresolved Git merge conflict (`<<<<<<<`/`=======`/`>>>>>>>`
  markers) — cleaned up.

## The fix
`js/cloud.js` adds a Firebase Firestore sync layer. Your dataset gets a short
**Building Code**; any device that enters that code pulls the same live data down
into its own IndexedDB. Nothing about your existing IndexedDB/export/import flow
was removed — cloud sync is additive and optional.

## One-time setup (~10 minutes)
1. Go to **console.firebase.google.com → Add project** (the free "Spark" plan is enough).
2. **Build → Firestore Database → Create database → Start in test mode.**
3. **Project settings (gear icon) → General → Your apps → `</>` (Web)** → register
   an app (skip Hosting) → copy the `firebaseConfig` object it shows you.
4. Open `js/cloud.js` and paste your values into the `FIREBASE_CONFIG` object near
   the top (replacing the six `"PASTE_ME"` placeholders).
5. Once it's working, go to **Firestore Database → Rules** and paste in the
   contents of `firestore.rules.txt` from this delivery, replacing the default
   test-mode rules — this stops strangers from browsing/wiping every building.
6. Commit `js/cloud.js` (with your real config) and redeploy to GitHub Pages.

## How to use it
**In Admin:** scroll to "6 · Cloud sync", click **☁ Save to cloud**. You'll get a
Building Code like `7F3K9Q`. Re-clicking Save with that same code in the box
updates the same building instead of creating a new one.

**In Navigate (any device):** enter that code under "Cloud building" and click
**☁ Load building**. The device remembers the code, so next time you open
Navigate there it silently re-syncs automatically.

## Files changed/added in this delivery
- `js/cloud.js` — new: the Firestore sync module (needs your config pasted in)
- `js/database.js` — patched: tries the cloud building code first, same fallbacks as before
- `admin.html` / `js/admin.js` — added the "Cloud sync" card and its wiring
- `navigate.html` / `js/navigate.js` — added the "Cloud building" card and its wiring
- `navigate.html` / `ar.html` — removed a duplicate `<script src="js/jsQR.min.js">` tag
- `README.md` — merge-conflict markers resolved, cloud sync section added
- `firestore.rules.txt` — paste into the Firebase console once you're ready to lock it down
