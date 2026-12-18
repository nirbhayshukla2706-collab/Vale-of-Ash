# Vale of Ash

A browser-based 3D action-adventure game built with React, TypeScript, Vite, and Three.js.

## Deploy to GitHub Pages

This project is configured to deploy through GitHub Actions. It automatically sets Vite's base path for a repository site (`https://OWNER.github.io/REPOSITORY/`) and uses `/` for a user/organization site (`https://OWNER.github.io/`).

1. Create a GitHub repository and upload the **contents** of this project to its root. Keep folders such as `src`, `public`, and `.github` intact.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Push the files to the `main` or `master` branch.
5. Open the repository's **Actions** tab and wait for **Deploy to GitHub Pages** to finish.
6. Open the Pages URL shown in the deployment job.

The workflow is in `.github/workflows/deploy.yml`. It installs the exact dependency versions from `bun.lock`, builds the static site, and publishes `dist/`.

## Run locally

Prerequisites: Node.js 22+ and Bun.

```bash
bun install --frozen-lockfile
bun run dev
```

Create a production build with:

```bash
bun run build
```

## Hosting notes

- GitHub Pages serves static files. This game does not require a Node/Express server or a Gemini API key to run.
- Best-score data is stored in the visitor's browser using `localStorage`; it is not synced between devices.
- Character models are fetched from the KayKit public GitHub repositories at runtime, so those models require an internet connection. The rest of the game is built into the site or included in `public/`.
