# NameMe (formerly יש שם!)

Live at https://yairsultan.github.io/name-me/

A Tinder-style baby-name picking app for couples. Both parents swipe right/left
on Hebrew boy and unisex names from the Israeli CBS name pool; when both like the
same name - it lands on the shared matches list.

- Frontend: React + Vite, static, hosted on GitHub Pages, installable PWA.
- Backend: Firebase Spark (free tier) - Google sign-in + Firestore. No server code.
- Admin: the admin screen (discreet gear icon) appears only for the account listed as admin in the Firestore rules (currently yair.sultanv@gmail.com). Read-only list of rooms, members, matches and likes.
- Name pool: `public/names.json` - 350 boy/unisex names from Israeli CBS
  (למ"ס) birth data 1949-2024, Jewish sector, recency-weighted 2020-2024,
  via [babynamesIL](https://aviezerl.github.io/babynamesIL/) (open license).

## Data model

```
rooms/{code}                         code = the 6-char pairing code (e.g. TQ-4827)
  parentUids: string[]
  parents: { uid: { name } }
  filters: { tiers: number[], gender: 'all' | 'M' | 'U' }
rooms/{code}/swipes/{uid}_{nameId}   one doc per parent per name
  uid, nameId, decision: 'like' | 'pass', at
rooms/{code}/matches/{nameId}        deterministic id: reciprocal likes race safely
  nameId, at, by: [uid, uid]
```

Swipes are keyed by stable `nameId`, never by position: extending the name pool
never invalidates past swipes - new names just appear as unseen in the deck.

## Local development

```
npm ci
npm run dev
```

Without a filled `public/firebase-config.json` the app runs in local demo mode
(single device, no pairing).

## Firebase setup (one time, ~5 minutes)

1. [console.firebase.google.com](https://console.firebase.google.com) → Add project → name it `yesh-shem` (disable Analytics).
2. Build → Authentication → Sign-in method → enable **Google**.
   Also: Authentication → Settings → Authorized domains → add `yairsultan.github.io`.
   If the Google Cloud OAuth consent screen is in Testing mode, add both parents' Gmail addresses as test users (Google Cloud console → APIs & Services → OAuth consent screen → Audience → Test users).
3. Build → Firestore Database → Create database → production mode → region `eur3 (europe-west)`.
4. Project settings → Your apps → Web app (`</>`) → register → copy the config values into `public/firebase-config.json` (apiKey, authDomain, projectId, appId).
5. Firestore → Rules → paste:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    // Admin: only this Google account (email is verified by Google in the ID
    // token) may read every room's swipes and matches, for the admin screen.
    function isAdmin() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.token.email == 'yair.sultanv@gmail.com';
    }
    match /rooms/{roomId} {
      // The room code is the join secret: any signed-in user may read a room
      // shell to join it; content collections stay member-only.
      allow read: if request.auth != null;
      allow create: if request.auth != null
        && request.resource.data.parentUids == [request.auth.uid];
      allow update: if request.auth != null
        && (request.auth.uid in resource.data.parentUids
            || (request.resource.data.parentUids.hasAll(resource.data.parentUids)
                && request.resource.data.parentUids.hasAll([request.auth.uid])
                && request.resource.data.parentUids.size() <= 2));
      match /swipes/{sid} {
        allow read: if isAdmin() || (request.auth != null
          && request.auth.uid in get(/databases/$(db)/documents/rooms/$(roomId)).data.parentUids);
        allow create: if request.auth != null
          && request.resource.data.uid == request.auth.uid;
      }
      match /matches/{mid} {
        allow read: if isAdmin() || (request.auth != null
          && request.auth.uid in get(/databases/$(db)/documents/rooms/$(roomId)).data.parentUids);
        allow create: if request.auth != null
          && request.auth.uid in get(/databases/$(db)/documents/rooms/$(roomId)).data.parentUids;
      }
    }
  }
}
```

6. Commit the filled `firebase-config.json` - the web API key is meant to be
   public; access is enforced by the rules above.

## Deploy

Every push to `main` builds and deploys to GitHub Pages via Actions
(`.github/workflows/deploy.yml`). Pages source: GitHub Actions.

## Adding names to the pool later

Append entries to `public/names.json` with a new unique `id` (the Hebrew name
itself), recompute or hand-assign `popularityRank`/`popularityTier`, merge.
Nobody re-swipes: existing swipe docs are keyed by the stable `id`.
