# Lift Tracker

A workout log hosted on GitHub Pages from a public repository. The site is static (Vite + React); the
database is a set of encrypted files on the `data` branch. Saving commits to that branch
only, so it does not redeploy the site or get in the way of code pushes.

## Users

Each user logs in with a username and password and sees only their own exercises and logs. The first
one, `von`, is the superuser: only they can add or remove users (in Settings) and replace the GitHub
token. There is no password reset: a user who forgets theirs has to be removed and added again,
which deletes their logs.

Reload other open tabs after updating the site.

## Training

- **Routines** (Routines tab): saved lists of exercises, started from the Log tab with last time's numbers.
- **Sets**: each set has its own weight and reps, an optional type (warm-up, drop, failure) and RPE.
  Warm-up sets are left out of totals and records.
- **Rest timer**: starts when a set is ticked off. Its length is chosen on each log and remembered for
  next time. A locked phone or a background tab may delay the sound.
- **Records**: beating your heaviest weight or best estimated one-rep max is celebrated.
- **Sounds** can be turned off per device in Settings.
- **Share** (History): writes a day's summary over a photo, sized for a story. The photo stays on the device.
- **Supersets**: link an exercise to the one above; the rest starts after the last of them.
- **Library**: under New exercise; choosing one fills in the form.

## Data files

- `accounts.enc.json`: the GitHub token and user list. Changes only when users or passwords do.
- `users/<id>/profile.enc.json`: a user's unit and exercises.
- `users/<id>/<year>.enc.json`: that user's logs for one year.

A save commits only the files that changed. The old single `lifts.enc.json` is converted at login; each
user's logs move to their own files the first time that user logs in.

## One-time setup

1. Turn on two-factor authentication for the GitHub account.
2. Check the owner and repository name in `src/config.ts`.
3. Create the public repository, then commit and push `main`.
4. Settings → Pages → Source: **GitHub Actions**. Run the workflow again if the first run failed.
5. Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new): only this
   repository, **Contents: Read and write**, nothing else.
6. Open the site, paste the token and choose a username and password. This creates the `data` branch.

When the token expires, create a new one and use Settings → Replace GitHub token.

## Development

    npm install
    npm run dev
    npm test
    npm run build

**Without GitHub:** open `http://localhost:5173/?demo` and log in as `von` or `guest` with the password `12345678`. The data
is made up and lives in memory, so a reload resets it. This exists only in the dev server.

**With your real data:** after the setup above, open `http://localhost:5173/` and log in as
yourself. Saving there changes your real logs.

## Security

- The data files are public. Apart from usernames it is encrypted with AES-256-GCM, and passwords are
  stretched with Argon2id (64 MiB, 3 passes).
- Anyone can download the files and try to guess passwords offline. Everyone needs a long one used
  nowhere else, and should change the one they were given.
- **Only give logins to people you trust.** Every user can read the GitHub token, and it has write
  access to the repository: they could wipe the data or change the site's code to capture passwords.
- For the same reason, superuser limits are enforced by the app only, not against someone using the
  token directly.
- After removing a user, replace the token. Their logs stay in Git history.
- Git history keeps old versions, which open with the passwords used at the time, including the single
  password used before logins existed.
- The number and timing of saves are visible in the commit history. Their contents are not.
- The app locks after 3 hours of inactivity.
