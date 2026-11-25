# DOCUMENTATION_INDEX.md — central documentation index

Entry point for AI agents and humans. **Read only what you need** — do not load every document
for every task. Generated 2026-11-18 against source snapshot 614 files / 1624 internal edges
(`graph/repo-graph.json`).

## Reading workflow (follow in order)

1. Read [AGENTS.md](AGENTS.md) — rules, stack, workflow.
2. Read [CODEBASE_MAP.md](CODEBASE_MAP.md) — locate the module.
3. Identify the relevant module; open its `AGENT_CONTEXT.md` (per-folder).
4. Inspect the dependency graph: `npm run graph -- --file <path>`; [DEPENDENCY_GRAPH.md](DEPENDENCY_GRAPH.md) for blast-radius tables.
5. Read **only** the affected source files.
6. Determine regression impact (graph importers list).
7. Run relevant tests ([TESTING_MAP.md](TESTING_MAP.md)).
8. Refresh docs + graph: `npm run graph`, `npm run graph:check`, `npm run build`.

## Document registry

| Document | Purpose | Read when |
|---|---|---|
| [AGENTS.md](AGENTS.md) | Central agent instructions: stack, commands, DB safety, security, parallel-agent rules | **Always first** |
| [CODEBASE_MAP.md](CODEBASE_MAP.md) | Navigation map: folders, routes, key shared modules | Locating code |
| [architecture.md](architecture.md) | System architecture (§0 current-state summary + full narrative; this is the repo's ARCHITECTURE.md) | Understanding behaviour/cross-cutting rules |
| [DATABASE_MAP.md](DATABASE_MAP.md) | All 37 tables, constraints, FKs/cascades, ER diagram, service consumers | DB work |
| [API_MAP.md](API_MAP.md) | All API routes: auth, permissions, validation, tables, callers | API work |
| [COMPONENT_MAP.md](COMPONENT_MAP.md) | Component inventory, fan-in risk, registries, CMS editor ↔ renderer pairs | UI work |
| [CMS_WORKFLOW.md](CMS_WORKFLOW.md) | Per-module CMS flows: UI→validation→API→service→DB→publish→revalidate→public; operation support matrix | CMS work |
| [TESTING_MAP.md](TESTING_MAP.md) | Test suites, isolation rules, scheduler runner, limitations | Running tests |
| [DEPENDENCY_GRAPH.md](DEPENDENCY_GRAPH.md) | Guide to the generated graph + module impact map; cycles/orphans/gaps | Impact analysis |
| `graph/repo-graph.json` / `graph/repo-graph.md` | GENERATED machine/human-readable graph — never hand-edit | File-level imports/importers |
| [PROGRESS.md](PROGRESS.md) | Status pointer → canonical `work/production-readiness/PROGRESS.md` | Resuming work |
| [HANDOVER.md](HANDOVER.md) | Project state, pending work, how to take over safely | Starting a session |
| [KNOWN_ISSUES.md](KNOWN_ISSUES.md) | Verified/suspected issues by category | Avoiding known pitfalls |
| `AGENT_CONTEXT.md` (per folder) | File-by-file purpose/imports/consumers/auth (generated block via `npm run graph`) | Before editing a folder |
| `CLAUDE.md` | **Protected** persistent backlog + QA-evidence rules — do not overwrite | Long-running tasks (§5 tasks, §6 safety) |
| `decisions.md` | Decision log (D-001…) — append new decisions | Architecture-level choices |
| `details.md` | ⚠ Superseded legacy orientation (banner added 2026-11-18) | Historical only |
| `work/production-readiness/*` | Evidence: audit, fix summaries, checklists, test results | Verifying claims |
| [README.md](README.md) | Project introduction with preserved bootstrap notes | Onboarding |
| `SECURITY_REMEDIATION_*.md` | Security remediation guide/summary | Security tasks |
| `work/*.md` (SMTP_AND_SCHEDULED_JOBS, MEDIA_STORAGE, DEPLOYMENT_ARCHITECTURE, BACKUP_RECOVERY, …) | Ops documentation | Deployment/ops tasks |

## Relationship rules

- Requested-but-colliding filenames: `ARCHITECTURE.md` = `architecture.md` (case-insensitive
  filesystem — one file, updated in place). `PROGRESS.md` points to the canonical progress log.
- `dependency-graph.json` = `graph/repo-graph.json` (single generated graph; no duplicate).
- Generated content (anything between `<!-- graph:generated:start/end -->`, all of `graph/`)
  must never be hand-edited; run `npm run graph` instead.
- Docs must stay free of credentials, secrets and personal data; update the matching map
  document when behaviour changes.

## Generation & validation record

- 2026-11-18: documentation suite created/updated; `npm run graph` + `npm run graph:check`
  OK (41 generated files up to date); referenced paths verified by script (see final report).

## Reader guides (2026-11-21)

[docs/README.md](docs/README.md) provides audience-oriented guides and source inventories. [Verification limits](docs/VERIFICATION.md) distinguish inspected source from historical evidence and incomplete coverage.
