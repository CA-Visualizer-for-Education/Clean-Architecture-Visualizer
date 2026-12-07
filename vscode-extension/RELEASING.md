# Releasing the CAVE VS Code extension

Publishing is automatic: pushing a tag like `extension-v0.1.2` runs
[`.github/workflows/publish-vscode-extension.yml`](../.github/workflows/publish-vscode-extension.yml),
which tests the extension, publishes it to the VS Code Marketplace, and attaches
the `.vsix` to a GitHub Release.

## One-time setup

Do this once, before the first automatic release.

1. Go to <https://marketplace.visualstudio.com/manage> and sign in with the shared
   team Microsoft account.
2. Check that the publisher exists and that its **ID** matches `"publisher"` in
   `vscode-extension/package.json` exactly (currently `UniversityOfToronto`).
   A publisher ID can never be changed.
3. Open the publisher's **Trusted Publishing** settings and add a GitHub policy:
   - Repository: `CA-Visualizer-for-Education/Clean-Architecture-Visualizer`
   - Workflow: `publish-vscode-extension.yml`
   - Environment: `marketplace`

No access token is needed. Trusted Publishing lets the Marketplace verify the
GitHub workflow directly (Azure DevOps global access tokens were retired on
2026-12-01).

Optional: under the repo's **Settings → Environments**, create `marketplace` with
required reviewers so each publish waits for a teammate's approval.

## Releasing a new version

Release from `main` after the changes are merged.

1. Update `main`:

   ```bash
   git checkout main
   git pull
   ```

2. In `vscode-extension/package.json`, raise `"version"`, e.g. `"0.1.1"` → `"0.1.2"`.
   Every Marketplace release needs a new number. Use `0.x.y` while testing and
   `1.0.0` for the official release.

3. Commit and push it. If `main` is protected, do this through a small PR and
   merge it first.

   ```bash
   git add vscode-extension/package.json
   git commit -m "chore(vscode-extension): release 0.1.2"
   git push
   ```

4. Create and push a tag. The number must match `"version"` exactly, with
   `extension-v` in front:

   ```bash
   git tag extension-v0.1.2
   git push origin extension-v0.1.2
   ```

   Use the `extension-v` prefix, not `v`: tags starting with `v` run the engine's
   release gate instead.

5. Watch the **publish-vscode-extension** run in the repo's **Actions** tab. When
   it finishes, the new version is on the Marketplace within a few minutes, and
   students get it as an automatic update.

## If something goes wrong

- **"Tag … does not match package.json version"**: the numbers in steps 2 and 4
  differ. Delete the tag, fix it, and push the tag again:

  ```bash
  git push origin :extension-v0.1.2
  git tag -d extension-v0.1.2
  ```

- **Publish step fails with an authentication error**: check the Trusted
  Publishing policy (one-time setup, step 3). The repository, workflow file name
  and environment must match exactly.
- **Tests fail**: nothing was published. Fix the problem on `main`, then delete
  and re-push the tag as above.

## Building a `.vsix` without publishing

For sharing directly (e.g. on Quercus) or testing:

```bash
cd clean-architecture-visualizer
npm ci
npm run build_frontend        # the website used by "CAVE: Start Website"
cd ../vscode-extension
npm ci
npm run package               # creates clean-architecture-visualizer-<version>.vsix
```

Install it in VS Code with **Extensions → … → Install from VSIX…**.

Every PR also builds one: open the PR's **CI** run, then download
`cave-vscode-vsix` from its Summary page.
