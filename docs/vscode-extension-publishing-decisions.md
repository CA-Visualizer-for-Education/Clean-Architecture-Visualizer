# Publishing the CAVE VSCode Extension: Decisions to Make

This lists every decision needed before the extension goes on the VSCode Marketplace.
"Current value" is what `vscode-extension/package.json` says today.

## A. Permanent: decide before the first publish

These cannot change later without creating a separate extension. Existing installs would not move over.

| # | Decision | Current value | Notes |
|---|---|---|---|
| 1 | **Publisher ID** (the organization) | `CA-Visualizer-for-Education` | Lowercase letters, numbers and hyphens only, so this must change (e.g. `ca-visualizer-edu`). Part of the install ID and the Marketplace URL. |
| 2 | **Extension name** | `cave-vscode` | Lowercase, no spaces. Publisher + name make the ID, e.g. `ca-visualizer-edu.cave-vscode`. |
| 3 | **Who owns the publisher account** | Not set up | Needs a Microsoft account plus an Azure DevOps organization, which is where the access token used to publish comes from. A shared team or course account is safer than one person's. Also decide who gets added as a member. |

## B. Listing details: can change with any new version

| # | Decision | Current value | Notes |
|---|---|---|---|
| 4 | **Publisher display name** | Not set | Human-readable name on the Marketplace, e.g. "UofT CAVE Team". Set when you create the publisher. |
| 5 | **Display name** | "CAVE: Clean Architecture Verifier" | The title students see. |
| 6 | **Description** | "Check that your project follows Clean Architecture, …" | One line shown in search results. |
| 7 | **Icon** | None | A 128×128 PNG. Without one, the listing shows a generic placeholder. |
| 8 | **Categories** | Linters, Education | Chosen from VSCode's fixed list. |
| 9 | **Keywords** | None | Up to 30 search tags, e.g. clean architecture, java, education, CSC207. |
| 10 | **License** | MIT | Confirm the team and the university agree. |
| 11 | **README / Marketplace page** | Basic README | This becomes the Marketplace page. Add screenshots or a GIF of the squiggles and terminal output. |
| 12 | **Repository, issue tracker and homepage links** | GitHub repo | Will the repo be public? Should students report bugs on GitHub issues? |
| 13 | **Version number** | 0.1.0 | Use 0.x while testing, 1.0.0 for the official release. |
| 14 | **"Preview" badge** | Off | Add `"preview": true` to label it as a preview while testing. |
| 15 | **Banner color** | None | Optional color for the top of the Marketplace page. |

## C. Policy decisions

| # | Decision | Options |
|---|---|---|
| 16 | **How students get it** | Public Marketplace listing, or share the `.vsix` file directly (e.g. on Quercus). |
| 17 | **Also publish to Open VSX?** | Editors like VSCodium and Cursor use the Open VSX store instead of Microsoft's. Needs its own account. |
| 18 | **Who can publish updates, and how** | By hand (`npx vsce publish`) or automatically from GitHub Actions on each release. |
| 19 | **Minimum VSCode version** | Currently 1.85 or newer. Fine for students. |
| 20 | **Wording students see** | "CAVE" vs "Clean Architecture Violation" in the command name, status-bar button, terminal tab and pop-ups. Make it consistent. |
| 21 | **Support and maintenance** | Who answers student questions and fixes bugs after the course term ends? |

## Most urgent

Items **1, 2 and 3**. Everything else can change in a later version.

## Publishing steps (after deciding)

1. Create the publisher at https://marketplace.visualstudio.com/manage.
2. Create an Azure DevOps personal access token with the "Marketplace (Manage)" scope.
3. Update `publisher`, `name` and the other fields in `vscode-extension/package.json`.
4. From `vscode-extension/`, run `npx vsce login <publisher-id>`.
5. Run `npm run build`, then `npx vsce publish`.
