# AGENTS.md

SPlayer Next ME is a desktop music player built with Electron, Vue 3, TypeScript, and Rust. This repository is a personal fork of [SPlayer-Dev/SPlayer-Next](https://github.com/SPlayer-Dev/SPlayer-Next). Keep upstream attribution and AGPL-3.0 licensing intact.

## Project memory and documentation

Project knowledge is deliberately split by lifetime and tracking policy:

| Carrier                                                         | Purpose                                                                                                       | Git policy                              |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `AGENTS.md`                                                     | Durable project memory: long-term development rules, technical constraints, structure and entry points        | **Committable**                         |
| `ARCHITECTURE.md`                                               | System architecture, technology choices and their rationale                                                   | Commit as needed                        |
| `DECISIONS.md`                                                  | Settled design decisions, rejected alternatives and reasons                                                   | Commit as needed                        |
| `docs/engineering/`                                             | Detailed technical contracts and maintenance constraints for specific subsystems                              | Committable; keep in sync with the code |
| `docs/`                                                         | User-facing VitePress documentation (Chinese root and `docs/en/` English mirror)                              | Normal tracking                         |
| `plans/` (`PROGRESS.md`, `TODO.md`, review logs, working plans) | Current progress, completed checklists, next steps, dated validation notes and other local-only working notes | **Never tracked or committed**          |
| Git history                                                     | Actual record of code changes                                                                                 | Normal tracking                         |

Rules for keeping memory useful:

- `AGENTS.md` is the complete durable project memory and entry index. Keep it current; do not put dated status reports, completed checklists or local-only plans in it.
- Update documentation together with the code or decision it describes. Change both `README.md` (Chinese) and `README.en-US.md` (English) together when public features or setup change; keep Chinese and English user docs aligned where practical.
- `ARCHITECTURE.md` and `DECISIONS.md` are committable when their content changes. In `DECISIONS.md`, append a new decision to supersede an old one rather than silently rewriting history, and include the rejected alternative and reason.
- Put durable technical constraints in the relevant `docs/engineering/` file, not in dated logs. Put progress, acceptance status, temporary plans and validation transcripts in `plans/` only. Never stage, commit or `git add -f` `plans/`, `PROGRESS.md` or `TODO.md`, and do not make required repository docs depend on files in `plans/`. Before finishing work, distill any durable fact from local plans into a tracked document; use `git log` for what actually changed.
- `docs/engineering/` is published on the docs site under the Fork Development (分支开发) category; its `index.md` and `docs/en/engineering/index.md` explain fork development and the suggested AI-assisted workflow. Current technical notes:
  - [amll-hooks.md](docs/engineering/amll-hooks.md): AMLL private hooks, lyric parsing/export, QRC pairing, duet rules and upgrade checklist
  - [lyric-dom-hooks.md](docs/engineering/lyric-dom-hooks.md): default `lyric-dom` hooks, independent masks, overlap alignment and release rules
  - [lyric-manager.md](docs/engineering/lyric-manager.md): lyric sources and versions, offsets, preview/audition ownership, device latency, management UI contracts
  - [pronunciation-filter.md](docs/engineering/pronunciation-filter.md): conservative Chinese pronunciation filter and its Beta boundary
  - [apple-music-background.md](docs/engineering/apple-music-background.md): AM-style WebGL2 background port, shader/resource limits and license checks
- Root `AGENTS.md`, `ARCHITECTURE.md`, `DECISIONS.md` and `THIRD_PARTY_NOTICES.md` are the single source of truth and are auto-mirrored into `docs/engineering/` by `docs/.vitepress/plugins/rootDocs.ts` when VitePress loads and when those root files change in dev. Edit only the root files; generated mirrors are gitignored, disable edit links and have their relative links rewritten to site routes or fork GitHub sources. Add a mapping in that plugin if another root document should appear on the site.
- Architecture diagrams use Mermaid fenced blocks rendered by `docs/.vitepress/theme/mermaid.ts`; keep them valid Mermaid flowchart syntax rather than ASCII art.
- `.github/instructions/` holds path-scoped review rules; directory-level `AGENTS.md` files such as `electron/main/services/streaming/AGENTS.md` add constraints for their subtree. `CLAUDE.md` and `.github/copilot-instructions.md` defer to this file.
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and `public/licenses/` record third-party attribution. Update them, including distributed license files, whenever third-party code or dependencies change.

## Development

- Use Git Bash syntax on Windows and Windows-format paths for native tools.
- Use pnpm for installs and scripts. Run `pnpm install` from the repository root. Use the pnpm version in `packageManager` and the Node.js requirement in [package.json](package.json). See the [contributing guide](docs/contributing.md) for setup and packaging.
- `pnpm dev` builds debug native addons and starts Electron. Use `SKIP_NATIVE_BUILD=true pnpm dev` for work that can use existing addons or does not need them.
- See [scripts/build-native.ts](scripts/build-native.ts) for the native build, [test.yml](.github/workflows/test.yml) for Linux build dependencies, and [audio-engine/README.md](native/audio-engine/README.md) for audio engine tests.

## Verification

| Change                  | Checks                                                                                                                                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript or Vue       | Run `pnpm typecheck`, `pnpm lint`, and the affected tests. `pnpm test` runs the Node and Vitest suites.                                                                                                                         |
| Rust or NAPI-RS         | Run the affected crate tests and verify the native build with `pnpm build:native --dev`. `pnpm test:native` runs the Rust workspace tests.                                                                                      |
| VitePress docs          | Run `pnpm docs:build` for changes to `docs/` pages or `docs/.vitepress/` configuration.                                                                                                                                         |
| Markdown / project docs | Run Prettier on changed Markdown and check links/paths. `docs/engineering/` and the mirrored root documents are rendered in the docs site; run `pnpm docs:build` after changing them, the sync mapping or the Mermaid renderer. |

- Run Prettier on every file included in a commit and check the resulting diff. Keep formatting changes within the scope of the commit.
- Report which checks and platforms were exercised and note any gaps. Do not present historical test counts or memory samples as current verification.

## Project boundaries

- `electron/main/` owns services, data storage, and IPC. `electron/preload/` exposes `window.api`. `src/` is the Vue renderer.
- `windows/` contains the standalone desktop lyric, Dynamic Island, and taskbar lyric windows. `native/` contains the Rust modules. `shared/` contains cross-process types and defaults.
- Use `@/` for `src/`, `@main/` for `electron/main/`, `@shared/` for `shared/`, and `@windows/` for `windows/`. Keep shared types in `shared/types` aligned with IPC payloads and return values.
- Use milliseconds throughout TypeScript. The Rust audio engine uses seconds internally. Convert at the IPC boundary in `electron/main/ipc/player.ts`.
- Use the preload `subscribe` helper for push events. Each unsubscribe removes its own handler. Reserve channel-wide cleanup for explicitly single-consumer channels. Components and composables unsubscribe on disposal. Application-wide singletons subscribe once.
- Use Pinia status for low-frequency playback UI updates and `src/services/playback.ts` for frame-by-frame time reads. Lyric windows use the shared synchronization and line-selection logic in `windows/shared`.
- Keep main-process data paths in `electron/main/utils/paths.ts`. Local playlists use main-process SQLite. The old renderer playlist store is migration-only.
- Define settings in `src/settings/schema.ts`. Route `system.*` bindings through main-process configuration. Update both renderer locales for new UI copy.
- For changes to streaming services, see [the streaming rules](electron/main/services/streaming/AGENTS.md).
- Fork-specific surfaces: `src/components/player/Lyrics/` and `src/utils/lyric/` hold the two lyric renderers and shared lyric logic; `src/components/modals/` and `src/components/lyrics/` hold lyric management/preview; `src/modules/apple-music-background/` is the standalone WebGL2 background module; `electron/main/services/` holds lyric search/cache/preview and updater services. See [ARCHITECTURE.md](ARCHITECTURE.md) for the full map.

## Fork-specific invariants

- **Lyrics are display-only mutations.** Keep source lyric input, original timing and source files immutable. Pronunciation filtering, script conversion, display switches and engine promotion operate on display copies; closing a feature must rebuild from the original. Read [lyrics engineering docs](#project-memory-and-documentation) before changing these paths.
- **Lyric sources, versions and timing stay distinct.** Fetch only the selected source; lazy-load candidates and preview bodies; release them on close/track change. Use version identity for usage marks and offsets. Keep per-version offsets, file `[offset:]`, and per-device output latency separate; explicit zero offsets are meaningful. The display time formula and the isolated preview `AudioPlayer` ownership are specified in [lyric-manager.md](docs/engineering/lyric-manager.md).
- **Do not hand-edit patched dependencies.** AMLL, `lyric-dom` and `lyric-kit` are maintained through `pnpm patch` / `pnpm patch-commit`; generated patch hunks/hashes must not be edited or formatted. Sync ESM/CommonJS where present, declarations and CSS, and verify both engines after upgrades. Private hooks are not stable upstream APIs.
- **Lyric optimization:** Translation (Alpha) and pronunciation (Alpha) require separate opt-ins for use and automation. Preserve immutable sources and version-specific overlays as specified in D-017.
- **Resource ownership is part of correctness.** Stop RAF/canvas work when a player or background is hidden, paused or destroyed; release textures, workers, sessions, listeners and subscriptions. Keep module-level caches bounded with an eviction rule. Justify any new full-screen blur/backdrop layer and compare before/after `app.getAppMetrics()` samples under identical conditions.
- **Release and update paths are separate.** This fork's stable channel, CI pre-release channel and upstream stable channel are distinct. Stable release is manual; CI pre-releases carry an instability notice and change summary. Select releases by exact publish time across pages, not `/latest` fallback or tag hash ordering. See [DECISIONS.md](DECISIONS.md) before changing workflows or `electron/main/services/updater.ts`.
- **Upstream sync is a feature-preserving operation.** Keep fork behavior and attribution while syncing from upstream. Recreate patches with the owning tools; never skip hooks to force a sync commit.

## Memory discipline

- For rendering, caching, or IPC changes, compare before-and-after `app.getAppMetrics()` samples under the same conditions. The main process logs them 60 seconds after startup and every 10 minutes thereafter.
- Gate high-frequency `position`, `fftData`, and `position-sync` updates with `broadcast(channel, data, true)` or an `isVisible()` check. Stop RAF and canvas work while hidden. Deliver low-frequency state and track events to hidden windows.
- Use the 300 px `cover` thumbnail for small images, blur, and color sampling. Reserve `coverOriginal` for visible large covers and poster export. Set `decoding="async"` on large images and wait for `img.decode()` before fading them in.
- Apply `will-change` dynamically near the viewport. Justify new full-screen `filter: blur` or `backdrop-filter` layers.
- Keep caches bounded with an eviction rule for each module-level cache. Use `shallowRef` for track collections and `toRaw` before persisting reactive values in IndexedDB. Keep `TrackDetail` in memory only for the current track and persist only `track` and `activeLyric` from the media store.

## Conventions

- Use the project aliases `NCM`, `QM`, `KG`, and `AM` for third-party music platforms in UI labels, messages, comments, documentation, and commit summaries. Use `PLATFORM_SHORT_NAME` for built-in source labels. Preserve platform IDs, code identifiers, and external or persisted values.
- Write code comments and JSDoc in Chinese. Every added or changed method needs concise JSDoc describing its purpose. Use `@param name - description` and `@returns` where meaningful. Keep comments focused on rationale. Avoid separator comments, numbered lists in comments, and restating the code. Generally omit trailing periods in Chinese comments and UI copy.
- Use file boundaries for separate responsibilities and keep one-off logic inline. Add helpers for genuine reuse. Handle invalid inputs at system boundaries and avoid speculative fallbacks, configuration knobs, or error enums.
- Use existing Vue auto-imports and component registration. Import icons explicitly only when referenced from script code.
- Import native types from `@splayer/*`. Regenerate `native/*/index.d.ts`, `auto-imports.d.ts`, and `components.d.ts` through the owning tools.
- Use scoped loggers from `@main/utils/logger` in the main process.
- Use a single-line Conventional Commit title in the form `<type>: <Chinese summary>`. Add a body only when requested.

## Code Review Rules

Write finding titles, descriptions, and review summaries in Simplified Chinese. Preserve code, paths, identifiers, and quoted diagnostics.

Report concrete regressions introduced or worsened by the diff. Cite the changed line, explain the trigger and impact, and suggest a fix. Leave formatting and lint to CI.
