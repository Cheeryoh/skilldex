# SkillDex

SkillDex is a free role-standards workspace. This first release runs on your own computer and uses original synthetic fixtures across technology, cybersecurity, data centers and entertainment. It includes two data-center technician levels across two demo sites.

Explore the [public demo](https://cheeryoh.com/skilldex/) with the role catalog, taxonomy, comparisons, and curriculum review. The public role examples use synthetic fixtures. Curriculum resources and decisions entered in the public demo are stored in that browser. Run the full workspace locally to draft, edit, review, and publish role standards with the local database.

[How SkillDex works](https://cheeryoh.com/skilldex/#/how-it-works) explains the role hierarchy and links between knowledge and work. The [skill library](https://cheeryoh.com/skilldex/#/library) contains original synthetic skills across four industries. Each skill has an authored work task and evidence example, five illustrative behavior levels (Aware, Developing, Proficient, Advanced, Expert), and six linked topics. The build counts distinct IDs and checks for duplicate skill names and invalid relationship directions.

## Run locally

Use Node.js 22 or newer.

```text
npm ci
npm run dev
```

Open the [industry launcher](http://127.0.0.1:4387). For a walkthrough, open the [data center demo](http://127.0.0.1:4387/portals/data-centers) or the [cybersecurity demo](http://127.0.0.1:4387/portals/cybersecurity) directly. Use `npm run build` and `npm start` to run the optimized build on the same address.

## Try the workflow

1. Search the industry portal or open **Compare roles** to see what changes across roles, levels or sites. Catalog search, comparisons and draft templates are scoped to that industry.
2. Open a role and select **Role taxonomy**. Competencies group skills. Observable behaviors show what each proficiency level looks like. Knowledge areas underpin skills, topics cover skills, and either can inform a competency directly.
3. Choose **New role draft** and select a template. The draft inherits its taxonomy and requirements, with training coverage reset to unverified. Edit the taxonomy from **Edit role taxonomy**. Record training evidence and coverage in the role workspace, where changes save automatically.
4. Submit for review and publish a release. Open the published taxonomy version or download the release. JSON includes the taxonomy and the assessment blueprint.
5. Reopen the role to change the draft. Previously published releases retain their original contents and version-specific download links.

## Review curriculum

Open [Curriculum review](https://cheeryoh.com/skilldex/#/curriculum?industry=data-centers), choose an industry, and load an example or supply course, learning-plan, job-description, or reference text. Paste text or import a TXT, CSV, or Markdown file. SkillDex suggests industry skills with exact supporting excerpts and lets a reviewer add a manual proposal.

Named reviewers approve, amend, reject, or revoke proposals. Amended tags return to review. Bulk approval applies to suggestions with no prior decision. The decision history retains the recorded actions, and the approved JSON includes the current skill links and their source excerpts. Curriculum review stages and exports links to the skill catalog.

The local workspace stores resources, proposals and decisions in PostgreSQL. The public demo runs the same validation and review rules against browser storage. Reviewer names are supplied in the workspace.

## Governance

The [Governance workspace](https://cheeryoh.com/skilldex/#/governance?industry=data-centers) shows pending curriculum reviews, approved tags, and a filterable history of SME decisions for each industry. It links reviewers to the original evidence and documents responsibility for taxonomy changes and role publication. The demo records names entered by reviewers. Identity, approval permissions, and tenant separation would be required for shared hosting.

The public demo reads local UTF-8 TXT, CSV, and Markdown files as plain text, up to 60,000 characters. Its content security policy blocks outbound application connections, and source text stays in browser storage. Use fictional material in the public demo. Browser storage is scoped to the site origin and the browser profile. The installed local app sends bounded JSON to the loopback API and stores the source in its local database. The API accepts loopback hosts and checks the browser request origin. [OWASP file input guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) · [Content security policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src)

## Data and deployment

The app uses embedded PostgreSQL through PGlite. Local workspace changes are stored outside version control in `.skilldex/pgdata`. Set `SKILLDEX_DATA_DIR` to use a different PostgreSQL data directory. Use one SkillDex server process per data directory.

### Install the public reference library

**Public taxonomies** searches optional, versioned local snapshots of O*NET 31.0 and NIST NICE 2.2.0 and follows the original source relationships. O*NET includes occupations, tasks, skills, knowledge, and work activities. NICE includes work roles, competency areas, and task, knowledge and skill statements. Rating links record the existence of a source rating, without numeric scores.

Use Python 3.11 or later to fetch and normalize the official releases:

```text
python -B scripts/import-taxonomies.py --download
```

The command verifies pinned checksums, rejects broken links and writes snapshots atomically. The default directory is `.skilldex/taxonomy`, which is ignored by Git. To use a separate location, pass `--data-dir` to the importer and set `SKILLDEX_TAXONOMY_DIR` to the same directory in the server environment or `.env.local`. Existing verified source files can be reimported without the `--download` flag. Preview builds read the snapshots at runtime. The dashboard can open the source-linked demo workspace without a downloaded library.

[O*NET 31.0 license](https://www.onetcenter.org/license_db.html) · [NIST NICE release](https://www.nist.gov/itl/applied-cybersecurity/nice/nice-framework-resource-center/nice-framework-current-versions) · [NIST reuse policy](https://www.nist.gov/copyrights-disclaimers)

Each draft save or workflow transition uses optimistic revision checking. Published releases are immutable snapshots. Coverage describes training materials and evidence, while the blueprint is a planning output for assessment designers.

**Occupation references** contains 12 published O*NET occupations plus three NICE and Skills England records. **Data sources** documents the sources and reuse terms. The example roles, taxonomies, evidence and sites are synthetic. Industry portals share the local demo database. Hosting customer data requires identity, tenant isolation, backup and recovery qualification, and a source import process with documented reuse permissions.

## Verify

```text
npm run typecheck
npm run build
npm run build:demo
```

The public demo build requires Node.js 22.12 or newer. It validates the role graph and writes static files to `dist-demo/` with relative asset paths. On cheeryoh.com these files are served from the portfolio repository's `skilldex/` directory.

If a SkillDex server is running on port 4387, `npm run test:smoke` checks its catalog and core screens without editing its data.

For browser verification install Chromium with `npx playwright install chromium`, then run `npm run test:e2e` after a build. It starts a separate local server on port 4386 with an isolated temporary database. You can use an installed Chrome by setting `SKILLDEX_BROWSER_CHANNEL=chrome` in the environment. The tests cover industry scope, comparison, draft creation, taxonomy editing and publication, preserved releases, revision conflicts, and the mobile layout.
