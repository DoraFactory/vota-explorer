CHANGELOG
=========

### Links
- Production (TBD)：<https://vota-explorer.dorafactory.org>
- Preview (dev)：<https://maci-explorer-test.dorafactory.org>

### Conventions
* Versioning: [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html)
* Git workflow: [Gitflow](https://www.atlassian.com/git/tutorials/comparing-workflows/gitflow-workflow)
* Commit message format: [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/)
* Changelog format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)

* * *

## [Unreleased][unreleased] · 2023-08-16

### Added
+ Docs: Add [Changelog](https://github.com/DoraFactory/maci-explorer/blob/dev/CHANGELOG.md).
+ Feat (breaking): Redirect the root to /dora.
	https://github.com/DoraFactory/maci-explorer/blob/a128e4d2f0f48d01aae7060206f99816122847fe/src/router/index.ts#L12-L15

### Changed
* Feat: Update favicon per Dora Factory branding guidelines.
* Feat: Update logo per Dora Factory branding guidelines.
* Feat: Update color schemes per Dora Factory branding guidelines.
* Feat: Update copy —
	* Site name & desc.
	* Brand name/logotype.
* Feat: Update links —
	* Twitter & Discord.
	* Copyright info in footer.
* Chore: Update [.gitignore](https://github.com/DoraFactory/maci-explorer/commit/0455ae80859a9562d9576b8e775865696b590524).
* Build: Reset `name` & `version` in [package.json](https://github.com/DoraFactory/maci-explorer/commit/bb43e6f4f6487b62b0a0c762a9e2d044a2a7d9c4).

### Removed
- Remove a module about Ping Dashboard branding.
	https://github.com/DoraFactory/maci-explorer/blob/bb43e6f4f6487b62b0a0c762a9e2d044a2a7d9c4/src/pages/index.vue#L28-L62
- Remove Swap button.
	https://github.com/DoraFactory/maci-explorer/blob/bb43e6f4f6487b62b0a0c762a9e2d044a2a7d9c4/src/modules/%5Bchain%5D/index.vue#L372-L374
- Remove some modules (Ecosystem & All Blockchains) from the left side bar.
	https://github.com/DoraFactory/maci-explorer/blob/bb43e6f4f6487b62b0a0c762a9e2d044a2a7d9c4/src/stores/useBlockchain.ts#L117-L133
- Remove some unneeded FAQ, social, & footer links.

### Sidenotes
* Some dirty hacks & overrides for color schemes.
	https://github.com/DoraFactory/maci-explorer/commit/7e5dfab1016d0b73f027a6b725aa6cf560b51fb7
* A monkey patch to twist daisyUI/Tailwind CSS color variables in DOM (client runtime).
	https://github.com/DoraFactory/maci-explorer/blob/bb43e6f4f6487b62b0a0c762a9e2d044a2a7d9c4/src/stores/useBlockchain.ts#L72-L74



[unreleased]:        https://github.com/DoraFactory/maci-explorer/compare/6eaa908...dev
[1.0.0-alpha]:       https://github.com/DoraFactory/maci-explorer/compare/6eaa908...v1.0.0-alpha
