---
sidebar_position: 6
---

# Releasing to npm

`cave` is published to npm as [`clean-architecture-visualizer`](https://www.npmjs.com/package/clean-architecture-visualizer). The `release-gate` workflow publishes it when a version tag is pushed. Don't run `npm publish` from your own machine.

### How a release runs

1. Pushing a `v*` tag starts `.github/workflows/release-gate.yml`.
2. The `verify-samples` job installs the packed CLI and runs `cave verify` against the sample projects in `cave-test-repo`.
3. If every sample contract holds, the `publish` job checks that the tag matches the `version` in `clean-architecture-visualizer/package.json`, builds the CLI and frontend, and publishes to npm.

If either job fails, nothing is published.

Pull requests and manual runs (`workflow_dispatch`), including manual runs on version tags, run sample verification only. Publishing requires a pushed `v*` tag.

### Cutting a release

1. Open a PR that bumps the version in both `clean-architecture-visualizer/package.json` and `clean-architecture-visualizer/package-lock.json`. Run `npm version 1.1.4 --no-git-tag-version` from the `clean-architecture-visualizer` directory to update both files without creating a commit or tag. Commit both files in the PR (for example `chore(ci): bump package version to 1.1.4`), and merge it.
2. Tag the merged commit on `main` and push the tag:

```bash
git checkout main
git pull
git tag v1.1.4
git push upstream v1.1.4
```

3. Watch the `release-gate` run in the Actions tab. When it's green, the new version is on npm:

```bash
npm view clean-architecture-visualizer version
```

### If the publish job fails

- **Tag doesn't match `package.json`:** the tag points at a commit with a different version. Delete the tag (`git push upstream --delete v1.1.4` and `git tag -d v1.1.4`), fix the version on `main`, and tag again.
- **Version already exists on npm:** npm never accepts the same version twice. Bump to the next version and release again.
- **Authentication error:** the workflow publishes with [npm trusted publishing](https://docs.npmjs.com/trusted-publishers), so the repo holds no npm token. An npm owner of the package must list this repository and `release-gate.yml` as a trusted publisher in the package settings on npmjs.com.
