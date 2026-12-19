---
title: Fork Development
---

# Fork Development

This section is for maintainers and AI collaborators of SPlayer Next ME. It explains how this branch is developed, where durable project memory lives, and how to keep code and documentation in sync.

This branch is based on upstream [SPlayer-Dev/SPlayer-Next](https://github.com/SPlayer-Dev/SPlayer-Next) and develops on `feat/lyrics-manager-dev`. The player foundation follows upstream; fork changes focus on lyric management and rendering, the full-screen player and AM-style backgrounds, settings and playback controls, and release channels.

## Documentation map

| Document                 | Site entry                                              | Purpose                                                                                                                    |
| ------------------------ | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `AGENTS.md`              | [AGENTS](/engineering/agents)                           | Complete durable project memory: rules, technical constraints, structure, verification and entry points                    |
| `ARCHITECTURE.md`        | [Architecture](/engineering/architecture)               | Architecture, technology choices and key data flows                                                                        |
| `DECISIONS.md`           | [Decisions](/engineering/decisions)                     | Settled choices, rejected alternatives and reasons; new entries supersede old ones explicitly                              |
| `THIRD_PARTY_NOTICES.md` | [Third-party Notices](/engineering/third-party-notices) | Origins, modifications and licenses of third-party code and dependencies                                                   |
| `docs/engineering/`      | This section                                            | Technical contracts for lyric hooks, lyric versions and audition, Chinese pronunciation filtering and AM-style backgrounds |
| `docs/`, `docs/en/`      | User documentation                                      | User-facing guides, downloads, plugins and policies; keep both languages aligned where practical                           |
| `plans/`                 | Not in site or Git                                      | Local-only progress, TODOs and temporary plans (`PROGRESS.md` / `TODO.md` must never be committed)                         |

The technical notes linked from this section are currently maintained in Chinese: [AMLL hooks and upstream sync](/engineering/amll-hooks), [default lyric renderer hooks](/engineering/lyric-dom-hooks), [lyric versions and audition](/engineering/lyric-manager), [Chinese pronunciation filter](/engineering/pronunciation-filter), and [AM-style backgrounds](/engineering/apple-music-background).

## How root documents appear on the site

The repository-root files are the single source of truth. The site mirrors them automatically through [rootDocs.ts](https://github.com/MiaowCham/SPlayer-Next-ME/blob/feat/lyrics-manager-dev/docs/.vitepress/plugins/rootDocs.ts):

- When the VitePress config loads, `AGENTS.md`, `ARCHITECTURE.md`, `DECISIONS.md` and `THIRD_PARTY_NOTICES.md` are synced to `docs/engineering/` as `agents.md`, `architecture.md`, `decisions.md` and `third-party-notices.md`.
- While `pnpm docs:dev` is running, the plugin watches those four root files, resyncs them after edits and refreshes the page. `pnpm docs:build` reads the latest root content.
- Generated mirrors are gitignored and have edit links disabled. Edit only the root files, never the generated pages.
- Relative links are rewritten automatically: existing site pages become site routes, while other repository files point to this fork's GitHub source.
- The home page is a designed introduction based on `README.md`; `CLAUDE.md` is only an entry point to `AGENTS.md`. Neither has a mirror page.

## Suggested AI-assisted workflow

### 1. Read project memory and related docs first

Require the AI to **read `AGENTS.md` in full** before making changes, then read `ARCHITECTURE.md`, `DECISIONS.md`, the relevant `docs/engineering/` notes, user docs and tests for the task. Do not start from README summaries, old conversations or unverified assumptions.

A prompt you can use in the task or repository instructions:

```text
Before editing, read the repository-root AGENTS.md in full, together with the relevant
ARCHITECTURE.md, DECISIONS.md, docs/engineering/ notes and docs/ user documentation.
List the constraints you must follow, any mismatch between code and docs, and the documents
you need to update. Only then start making changes.
```

### 2. Check current state, scope and boundaries

- Inspect the working tree, relevant source and tests to confirm what is implemented, paused/removed or still only planned. Do not document non-existent features or reintroduce removed ones by accident.
- Follow the boundaries in `AGENTS.md` for processes, settings, IPC subscriptions, cache limits and platform aliases (`NCM`, `QM`, `KG`, `AM`).
- Maintain dependency patches for AMLL, `lyric-dom` and `lyric-kit` only through `pnpm patch` / `pnpm patch-commit`; never edit generated patch hunks or hashes by hand.

### 3. Implement within constraints and verify

- Keep changes focused. Lyric display features must leave source lyrics, timing and files read-only and modify only display copies.
- Run the checks required by the change: `pnpm typecheck`, `pnpm lint` and relevant tests for TypeScript/Vue; affected crate tests and `pnpm build:native --dev` for Rust; `pnpm docs:build` and Prettier for the documentation site.
- Report the checks actually run and any gaps. Do not write unverified test counts or blanket “no regression” claims into docs.

### 4. Maintain branch documentation with the change

- Architecture, module boundaries or data flows → update [ARCHITECTURE.md](/engineering/architecture).
- New long-term trade-offs, rejected alternatives or paused/removed features → append to [DECISIONS.md](/engineering/decisions), explicitly superseding earlier entries.
- Module-level constraints, upgrade steps or regression requirements → update the matching `docs/engineering/` note.
- User-facing features, UI paths, download channels or settings → update both `docs/` and `docs/en/` pages.
- Public features, setup requirements or scripts → update both `README.md` and `README.en-US.md`.
- Keep the original legal texts intact and put fork-specific explanations on the separate [Fork Notes](/en/fork-notes) page. Do not advertise removed features as current.

### 5. Keep plans local and durable facts tracked

- Temporary designs, progress, validation notes and next steps belong in local `plans/PROGRESS.md` or `plans/TODO.md`. The directory is gitignored; never force-add or commit it.
- Before finishing, promote durable constraints into tracked root or `docs/engineering/` documents. Git history records actual code changes, using single-line `<type>: <Chinese summary>` Conventional Commit titles.
- Final self-check: related docs updated, links working, no local plans or generated mirrors staged, and formatting limited to the change scope.
