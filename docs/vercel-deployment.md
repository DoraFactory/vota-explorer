# Vota Explorer deployment

Deploy this repository as two Vite projects in the Dora Factory Vercel team (`dora-factory`).

| Project | Production branch | Build command | Domain |
| --- | --- | --- | --- |
| vota-explorer | master | yarn build | vota-explorer.dorafactory.org |
| vota-explorer-testnet | dev | yarn dev-build | vota-testnet-explorer.dorafactory.org |

Both projects use Node.js 24.x, Yarn 1.22.22, `yarn install --frozen-lockfile`, the repository root, and output directory `dist`. Configure the build command per project; do not put a shared mainnet build command in vercel.json. Both sites use Vercel Production; Vite's `--mode dev` selects the testnet behavior.

`vercel.json` provides SPA history fallback. `prepare-widget` must run during builds: it downloads and patches the wallet widget. `public/widget` and `dist` are generated and excluded from source uploads.

The unused unplugin-vue-components dependency was removed because its transitive @nuxt/kit 3.1.2 dependency restricts Node to versions 14-19. The current Vite configuration does not use that plugin. Install and type-check/build were verified on Node 24 without disabling engine checks.

## CI/CD and cutover

GitHub Actions validates pull requests and pushes using the target branch's build command. Vercel Git Integration publishes each project's production branch. The build command itself includes type-checking. Git Integration does not implicitly wait for unrelated GitHub checks; configure deployment checks if an additional release gate is required.

Configure Ignored Build Step per project to preserve master/dev-only publishing:

- Mainnet: `if [ "$VERCEL_GIT_COMMIT_REF" = "master" ]; then exit 1; else exit 0; fi`
- Testnet: `if [ "$VERCEL_GIT_COMMIT_REF" = "dev" ]; then exit 1; else exit 0; fi`

Exit 0 skips the build. Exit 1 runs it. These settings also skip feature branch previews; use an explicit CLI deployment for migration validation.

Before merging the workflow replacement, verify Vercel's GitHub App can access this private repository, validate both Vercel sites and deep links, and switch each domain only after preserving its original DNS record. This replacement removes AWS image publishing and EKS restarts. Keep EKS resources available until the cutover has been observed; restore the old DNS records if needed. Merge the corresponding migration changes into both master and dev without overwriting their application differences.

No Vercel token is needed in GitHub when Git Integration is used. If Actions becomes the deployment owner instead, disable Git auto-deployments and use a team-scoped token with separate project IDs.
