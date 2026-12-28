# Lift Tracker

A workout log hosted on GitHub Pages from a public repository. The site is static (Vite + React); the
database is one encrypted file, `lifts.enc.json`, on the `data` branch. Saving commits to that branch
only, so it does not redeploy the site or get in the way of code pushes.

## One-time setup

1. Turn on two-factor authentication for the GitHub account.
2. Check the owner and repository name in `src/config.ts`.
3. Create the public repository, then commit and push `main`.
4. Settings → Pages → Source: **GitHub Actions**. Run the workflow again if the first run failed.
5. Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new): only this
   repository, **Contents: Read and write**, nothing else.
6. Open the site, paste the token and choose a password. This creates the `data` branch.

When the token expires, create a new one and use Settings → Replace GitHub token.

## Development

    npm install
    npm run dev
    npm test
    npm run build

**Without GitHub:** open `http://localhost:5173/?demo` and use the password `12345678`. The data
is made up and lives in memory, so a reload resets it. This exists only in the dev server.

**With your real data:** after the setup above, open `http://localhost:5173/` and use your own
password. Saving there changes your real logs.

## Security

- The data file is public. It is encrypted with AES-256-GCM, and the password is stretched with
  Argon2id (64 MiB, 3 passes).
- Anyone can download the file and try to guess the password offline. Use a long one used nowhere else.
- The GitHub token is inside the file. Whoever learns the password can change the data and, because
  the token has write access to the repository, the site's code.
- Git history keeps old versions, which open with the password used at the time. After a password
  leak, replace the token too.
- The number and timing of saves are visible in the commit history. Their contents are not.
- The app locks after 30 minutes of inactivity. There is no password reset.
