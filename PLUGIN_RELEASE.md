# Prepare a Bulkgrid plugin release

Plugin releases use independent semantic versions and `plugin-v<version>` tags. SDK and CLI releases keep their existing identities.
Version `0.1.1` identifies the migration baseline. It does not establish that the version is available for publication.
Version `0.2.0` is the prepared capability expansion for Claude and ChatGPT: optional Crawl, Map, Extract, and index management. It is not a claim of deployment, publication, or completed client acceptance.
Before release, a named operator must make sure that the version does not conflict with an existing submission or published artifact.

## Build and inspect

Use Node.js 22 or newer, the committed npm lockfile, and Python 3.9 or newer for archive tooling.
The npm commands run TypeScript tooling through `tsx` and check its types separately.
From a clean public checkout, run:

```sh
npm ci
npm run plugins:check
npm run check
npm run plugins:archive
```

`plugins:check` rejects differences between sources and committed output before the build can overwrite them.
For an intended source change, run `npm run plugins:build`, inspect the output, and commit both sources and generated files.
Keep ZIPs in `dist/plugins/` as release artifacts. They are not authoring sources.

Review the archives, inventories, SHA-256 digests, and release record together.
Make sure that every package contains the approved `bulkgrid-index`, `bulkgrid-search`, `bulkgrid-crawl`, `bulkgrid-extract`, `bulkgrid-parse`, and `bulkgrid-sources` skills, public metadata, required configuration, assets and license files. The skill allowlist lives in `scripts/plugins/shared.ts`. Bundled workflows do not grant web or index permissions; verify retrieval-only behavior as well as optional consent flows.
Make sure that the recorded version agrees with each manifest and archive filename.
Run the tests against extracted archives, rather than relying only on workspace inspection.
Local dirty inputs cannot establish an accepted release commit. Commit the reviewed changes before tagging.

## MCP alignment for 0.2.5

The skills and review cases follow the API at platform commit `f4ff15de` (December 1, 2026) and the MCP adapter migration in `codex/align-mcp-with-api`. Source discovery is workspace-scoped. Shared indexes remain internal; do not advertise a global public catalog or subscription flow. The aligned server uses URL-based `create_source` for websites and GitHub, removes `subscribe_source` and `add_github_source`, and makes `find_sources` include workspace-owned sources. Deploy that server and refresh client tool metadata before testing these updated instructions. Source crawl intervals are rejected; recurring refresh belongs to Monitor, whose tools are not available through OAuth.

Test document parsing with `create_parse_upload`, an authorized multipart transfer, `parse`, `get_run`, and `get_parse_result`. Confirm the client can upload the file. Upload preparation expires after 15 minutes; completed parse results remain until the run is deleted. Do not promise a 24-hour result expiry.

The platform SDK/CLI are 0.7.0; this public checkout's CLI is still 0.5.0. Aligning the plugin does not synchronize those implementations. Keep SDK/CLI publication pending until a separate reviewed export updates them. Rebuild both plugin bundles and CLI skill copies before checking or packaging. Live ChatGPT and Claude acceptance remains pending.

## MCP submission checks

Upload only the `bulkgrid-openai.zip` candidate through **With MCP** in the OpenAI Plugins dashboard. Verify the domain, connect Bulkgrid with OAuth, and check that the scan lists the intended tools. After approval and publication, users install Bulkgrid from the directory and sign in when prompted. They do not add an MCP URL themselves.

Bulkgrid advertises dynamic client registration through OAuth discovery. Keep the portable MCP configuration to the transport and URL for local Codex installs. Codex `0.167.0-alpha.3.2` discovered the server with this configuration but skipped it when the server entry included OpenAI's OAuth extension.

Run `npm run plugins:submission` after the normal build. This command creates a new temporary directory and prints the candidate ZIP path. Inspect the adjacent extracted folder. Only this ZIP adds the OAuth settings from `packages/agent-core/metadata/openai-auth.json`. The [OpenAI package guide](https://developers.openai.com/plugins/build/plugins) requires a server extension that the [portable schema](https://agent-plugins.org/schemas/1.0.0/mcp.schema.json) rejects. Keep this ZIP out of client releases. Confirm discovery values and test the hosted install before submission.

For local ChatGPT testing, follow [OpenAI's registered connection instructions](https://developers.openai.com/plugins/build/plugins#create-and-test-a-plugin-locally-with-an-mcp-server). Keep the local `.app.json` mapping out of the public ZIP.

Before submission, complete the checks in the [OpenAI MCP requirements](https://developers.openai.com/plugins/plugin-guidelines#mcp-requirements).
Automated package tests do not replace these live checks:

- Test ChatGPT on desktop and mobile with a populated test workspace. Record the client version, date, package version, and results.
- Test source and collection restrictions, document pagination, citations, expired authorization, revocation, invalid arguments, and quota errors.
- Review the consent screen. Make sure that it explains the requested retrieval permissions and leaves source management optional.
- Inspect populated tool responses. Keep citation and navigation fields, and exclude internal storage IDs, ranking diagnostics, and unrelated metadata.
- Provide reviewers with a fully featured demo account and sample data through the submission process. Do not commit credentials or send them in chat. Reviewers must not need a new signup or an inaccessible second authentication step.
- Make sure that the published privacy policy describes actual data collection, recipients, retention timelines, and user controls. Include the treatment of MCP queries, operational logs, indexed content, and backups. Do not invent retention periods.
- Keep the existing 18+ service policy. Obtain clarification from OpenAI about public Directory eligibility before submission.

Keep an unverified check pending until an operator records evidence. Select an unused release version before distributing changed plugin content.

## Manual draft workflow

The workflow `.github/workflows/plugin-release.yml` accepts an existing `plugin-v<version>` tag.
It checks the tag version, runs repository checks, and builds artifacts with source read access.
A separate job receives release write access and attaches the files to a new draft release.
Pull-request checks receive no publisher credentials. The workflow does not publish the draft or submit marketplace updates.

Before running the workflow, complete these steps:

1. Name the authorized release operator and account operators.
2. Make sure that repository permissions and tag protection match the accepted release policy.
3. Make sure that the reviewed source commit is clean and that the selected version is available.
4. Complete client acceptance for every advertised surface and keep a record of the results.
5. Review applicable asset notices and public policy information.
6. Create the version tag at the reviewed commit without moving an existing tag.
7. Run Prepare plugin release with that tag.
8. Inspect the completed draft, its source commit, and every asset digest.

A human release operator publishes the completed draft after acceptance. This remains an external step.
If immutable releases are enabled, attach every file before publication.
Never move a published tag or replace an immutable asset. Corrected content requires a new version.

## Directory submissions

### Capability acceptance for 0.2.0

Deploy the corresponding MCP service and optional consent flow before testing or advertising the new capabilities. Updating a package alone cannot enable the server tools. Record the deployed service version alongside each tested app version and operating system.

For both Claude and ChatGPT, test:

- Existing and newly approved retrieval-only connections still expose retrieval tools without web or index management access.
- Revoke the old grant through Settings → Connected Apps, reconnect, and verify that both optional capability choices start unchecked.
- With **Crawl, map and extract**, start bounded test runs, check progress, paginate results, and read collected content and extraction fields. Verify Map returns URLs rather than page content.
- With **Manage the index**, add or reuse an approved test source, check indexing, create a collection, and update membership within the grant's collection boundaries. Verify the accompanying Crawl and Map access described during consent.
- Use a workspace-wide **Manage the index** connection on a paid test workspace for a one-time website sync. Check the saved URL list, verify the quote starts no run, and approve the displayed credit amount in chat. After approval, verify the run reaches indexing, search within the demo collection, and confirm the sync did not create a recurring refresh.
- Denied scopes, inaccessible collections, and API quota errors remain errors; uncertain mutations are not automatically repeated.
- Monitoring tools remain unavailable through OAuth, and revoking the connection removes its access.

Use disposable fixtures and an explicit credit budget. Track pending results honestly; package validation and unit tests do not establish live client acceptance.

### Submission channels

The public repository owns plugin contributions. The hosted MCP service follows the separate private platform release process.
Complete account readiness and review evidence before submitting a plugin.
Keep private review users, account identifiers and submission notes outside this repository.

| Channel | Prepared input | External requirement |
| --- | --- | --- |
| OpenAI directory | OpenAI submission ZIP and listing metadata | Authorized organization, policy and demonstration material, MCP review, approval |
| Claude marketplace | Native bundle and `.claude-plugin/marketplace.json` | Clean install and update evidence, accepted catalog commit, directory submission if selected |
| Cursor marketplace | Portable bundle and `.cursor-plugin/marketplace.json` | Public repository submission and review |
| Copilot in VS Code | Repository marketplace candidate | Tested VS Code surface, marketplace discovery evidence |
| Other Copilot surfaces | Pending testing | Record the supported install and listing path separately |

Do not treat a draft GitHub release as a submitted or approved directory listing.
Record each channel's submitted version, approved version, artifact or commit, and outcome separately.
Publish a catalog pointer only after its target files exist and the corresponding installation case passes.
Current repository catalogs are development candidates that refer to committed output paths. A catalog is not a public listing approval.

## Recovery

If a job fails, retain successful artifacts and their digests. Read the logs before retrying.
If draft creation partially succeeds, inspect the draft before another upload. Do not overwrite assets blindly.
Compare each existing draft asset against the accepted digest. Attach only missing files with identical accepted content.
If contents change, create a new version and repeat the affected acceptance cases.

If a channel fails after another channel succeeds, record both outcomes separately.
Retry the failed channel with the same accepted artifact when its host permits that action.
For a broken catalog pointer, restore the previous accepted target when the host permits it.
Keep the previous tested release available. Backend failures use the private platform recovery process.

Release logs and artifact digests provide build feedback. Client records provide consent, retrieval, web-operation, and index-management feedback.
Do not add query or passage logging for this migration. Name a support operator before publication.
Account setup, npm publisher migration, live tests, directory submissions and publication remain pending.
