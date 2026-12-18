# Project Agent Instructions (`DC-Post`)

## Superpowers Skills (Mandatory)
This repository includes the full **Superpowers** skill suite in `.agents/skills/`.
Before implementing or editing any code, you MUST read and follow:
- `.agents/skills/test-driven-development/SKILL.md` (Write failing unit tests FIRST, verify fail, implement minimal code, verify pass)
- `.agents/skills/executing-plans/SKILL.md`
- `.agents/skills/verification-before-completion/SKILL.md` (Run `go test ./...` and confirm fresh passing output before claiming done)
- `.agents/skills/systematic-debugging/SKILL.md` (Whenever a test or build fails)

## Scope Guard & Context Retention (Mandatory)
- **Single Source of Truth:** Before designing, planning, or implementing ANY change, you MUST read `manager-product-and-warehouse/docs/00_Project_Context_And_Scope_Guard.md`.
- **Strict Rejection Rule:** If a user request asks for features **outside** the 2 Visual Paradigm modules (`quanlydonhang` + `quanlykho` + agreed `Customer-service` integration bridges) — such as Shipper (`vanchuyendonhang`), Auth/User/Shop management, VNPay/Pricing, or unconfirmed scope creep — you MUST **STOP, REJECT, and WARN the user** that it is out of context before writing any code.

## Strict Microservice Scope & Boundaries
1. **Folder Boundary:** ALL source code (Backend Go + Frontend React), tests, migrations, Docker files, and config MUST live inside `manager-product-and-warehouse/` (Backend at root of `manager-product-and-warehouse/`, Frontend inside `manager-product-and-warehouse/frontend/`). Never modify files outside `manager-product-and-warehouse/` unless explicitly instructed.
2. **Database Rules (Shared PostgreSQL `dc_post`):**
   - PostgreSQL is deployed via Docker Desktop (`manager-product-and-warehouse/docker-compose.yml`).
   - **NO `FOREIGN KEY` constraints (`REFERENCES ...`) and NO `CHECK` constraints between/on tables in SQL migrations.** Only `PRIMARY KEY`, `UNIQUE` (on business codes and `(warehouse_id, product_id)`), and `NOT NULL`.
   - Enforce all referential integrity and business rules in Go (`internal/usecase/`).
   - Table `orders` MUST include `warehouse_id INTEGER NOT NULL`.
   - Table `shipments` uses `delivered_at TIMESTAMPTZ NULL`.
   - Table `order_status_history` uses `change_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
3. **Docker Networking (Full Stack):**
   - `postgres`, `migrate`, `api`, and `frontend` share the internal Docker network `dc-post-net` in `manager-product-and-warehouse/docker-compose.yml`.
   - `frontend` (Nginx) exposes `3000:80` to localhost and reverse-proxies `/api/` and `/health` to `http://api:8082` over `dc-post-net`.
4. **Specs to follow strictly:**
   - `manager-product-and-warehouse/docs/01_SRS_Specification.md`
   - `manager-product-and-warehouse/docs/02_System_And_Database_Design.md`
   - `manager-product-and-warehouse/docs/03_Folder_And_Code_Architecture.md`
   - `manager-product-and-warehouse/docs/04_API_Specification.md`
   - `manager-product-and-warehouse/docs/05_Implementation_Plan.md`
   - `manager-product-and-warehouse/docs/06_Codex_Execution_Plan.md`
   - `manager-product-and-warehouse/docs/07_Frontend_Codex_Plan.md`

## Agent Tooling: pstack + Chrome DevTools (Optional helpers)
Full guide: `manager-product-and-warehouse/docs/10_Agent_Tooling_pstack_and_Chrome_DevTools.md`. These tools never override the rules above (Scope Guard, TDD, DB rules).
- **pstack skills** (`.agents/skills/`) are explicit-only: call `/<skill>` (Antigravity) or `$<skill>` (Codex). After TDD + green `go test ./...`: `no-comments` on the diff (then review `git diff`), `blast-radius` for risky changes, `interrogate` before merge, `principle-prove-it-works` before claiming done.
- **Chrome DevTools** (MCP server `chrome-devtools` + CLI `chrome-devtools`): to verify UI/API behavior on `http://localhost:3000` (Docker) or `http://localhost:5173` (Vite), use the loop navigate → `take_snapshot` → interact → `list_console_messages` + `list_network_requests`. Always pass the correct `pageId` (`new_page` leaves `about:blank` as page 1). Localhost only, never log in to real accounts. Stop the CLI daemon with `chrome-devtools stop` when finished.
- **DC-Post Verification (`verify-dc-post`)**: for repeatable end-to-end UI + API + PostgreSQL verification on an isolated Docker stack (`dcpost-verify`), follow `.agents/skills/verify-dc-post/SKILL.md` (and update feature maps with `maintain-verification-skill` when UI routes or flows change).
- Use the **GitNexus Code Graph** through the `gitnexus` MCP server or the CLI commands `gitnexus context`, `gitnexus impact`, `gitnexus query`, and `gitnexus detect-changes`. Refresh the index with `gitnexus analyze` from the repo root after major changes.

## Visual Paradigm 16.1.1 XML (`Xml_structure="simple"`) Rules (Verified)
When generating Visual Paradigm XML files (`ExporterVersion="16.1.1"`, `UmlVersion="2.x"`, `Xml_structure="simple"`) for `Project > Import > XML...`:
1. **Exact `AggregationKind` values on `<AssociationEnd>`:**
   - Plain Association: `AggregationKind="None"`
   - Aggregation (hollow diamond `◇`): `AggregationKind="Shared"`
   - Composition (solid black diamond `◆`): **`AggregationKind="Composited"`** (with trailing `d` — `"Composite"` is silently ignored by VP 16.1.1!)
2. **Required `<Models>` & `<Association>` structure for diamonds to import:**
   - Place `<ModelRelationshipContainer Name="relationships">` **BEFORE `<Package>`** inside `<Models>`.
   - On `<Association>`: include `OrderingInProfile="-1"`, omit empty `Name=""`, and use `<MasterView><Association Idref="..."/></MasterView>` (no `Name=""`).
   - On `<AssociationEnd>`: include `Multiplicity="Unspecified"`, `DefaultValue_IsNull="true"`, `JavaCodeAttributeName=""`, `ProvidePropertyGetterMethod="false"`, `ProvidePropertySetterMethod="false"`, `Static="false"`, and a child `<Qualifier><Qualifier Id="..." Name="" PmAuthor="admin"/></Qualifier>`.
   - On `<Connectors><Association>`: set `RequestRebuild="false"`, `RequestRebuildFromEnd="false"`, `RequestRebuildToEnd="false"`, `UseFromShapeCenter="true"`, `UseToShapeCenter="true"`, and `ShowNavigationArrows="0"`.
3. **Attributes & Operations visible out-of-the-box on `<Class>` shapes:**
   - Set `ShowAttributeType="1"` (1 = Show all attributes; `0` hides the entire attribute compartment!), `ShowAttributesType="0"` (hide `: type` if desired), `ShowOperationType="1"`, `MShDrAt="false"`, `KShDrOp="false"`, and `Visible="true"` on every `<Attribute>` and `<Operation>`.
   - For `<<Interface>>` View classes: attach `<Stereotypes><Stereotype Idref="..." Name="Interface"/></Stereotypes>`, set `DisplayAsRobustnessAnalysisIcon="false"`, `OverrideAppearanceWithStereotypeIcon="false"`, `InterfaceBall="false"`, `ShowStereotypeIconName="1"`.
4. **Clean Layout & No Collisions:**
   - Do NOT use dashed `<Dependency>` arrows in Section 5 Analysis Class Diagrams; use orthogonal `Association` (`None` for View↔View/View↔Entity, `Shared`/`Composited` for Entity↔Entity).
   - Align entities directly beneath the Views that call them, route connectors orthogonally with obstacle avoidance (`0` line-through-box crossings), and bump ID prefixes (`v2_`, `v3_`, ...) when re-exporting so VP doesn't reuse stale cached shapes.

<!-- gitnexus:start -->
# GitNexus — Code Intelligence

This project is indexed by GitNexus as **DC-Post** (7140 symbols, 18835 relationships, 300 execution flows). Use the GitNexus MCP tools to understand code, assess impact, and navigate safely.

> Index stale? Run `node .gitnexus/run.cjs analyze` from the project root — it auto-selects an available runner. No `.gitnexus/run.cjs` yet? `npx gitnexus analyze` (npm 11 crash → `npm i -g gitnexus`; #1939).

## Always Do

- **MUST run impact analysis before editing any symbol.** Before modifying a function, class, or method, run `impact({target: "symbolName", direction: "upstream"})` and report the blast radius (direct callers, affected processes, risk level) to the user.
- **MUST run `detect_changes()` before committing** to verify your changes only affect expected symbols and execution flows. For regression review, compare against the default branch: `detect_changes({scope: "compare", base_ref: "main"})`.
- **MUST warn the user** if impact analysis returns HIGH or CRITICAL risk before proceeding with edits.
- When exploring unfamiliar code, use `query({search_query: "concept"})` to find execution flows instead of grepping. It returns process-grouped results ranked by relevance.
- When you need full context on a specific symbol — callers, callees, which execution flows it participates in — use `context({name: "symbolName"})`.
- For security review, `explain({target: "fileOrSymbol"})` lists taint findings (source→sink flows; needs `analyze --pdg`).

## Never Do

- NEVER edit a function, class, or method without first running `impact` on it.
- NEVER ignore HIGH or CRITICAL risk warnings from impact analysis.
- NEVER rename symbols with find-and-replace — use `rename` which understands the call graph.
- NEVER commit changes without running `detect_changes()` to check affected scope.

## Resources

| Resource | Use for |
|----------|---------|
| `gitnexus://repo/DC-Post/context` | Codebase overview, check index freshness |
| `gitnexus://repo/DC-Post/clusters` | All functional areas |
| `gitnexus://repo/DC-Post/processes` | All execution flows |
| `gitnexus://repo/DC-Post/process/{name}` | Step-by-step execution trace |

## CLI

| Task | Read this skill file |
|------|---------------------|
| Understand architecture / "How does X work?" | `.claude/skills/gitnexus/gitnexus-exploring/SKILL.md` |
| Blast radius / "What breaks if I change X?" | `.claude/skills/gitnexus/gitnexus-impact-analysis/SKILL.md` |
| Trace bugs / "Why is X failing?" | `.claude/skills/gitnexus/gitnexus-debugging/SKILL.md` |
| Rename / extract / split / refactor | `.claude/skills/gitnexus/gitnexus-refactoring/SKILL.md` |
| Tools, resources, schema reference | `.claude/skills/gitnexus/gitnexus-guide/SKILL.md` |
| Index, status, clean, wiki CLI commands | `.claude/skills/gitnexus/gitnexus-cli/SKILL.md` |

<!-- gitnexus:end -->
