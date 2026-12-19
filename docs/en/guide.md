# User Guide

This page covers the main features and controls of SPlayer Next ME. This branch is based on upstream SPlayer-Next and keeps its multi-format playback, streaming, plugins and system integrations, with a focus on lyric management and player experience. See [Download](/en/download) for installation packages.

## Playback and queue

- **Search and play:** Enter a song, artist, or album in the top search box, then play it or add it to the queue.
- **Queue:** The overlay queue groups history, inserted tracks and upcoming tracks, supports drag reordering, and offers sequential, shuffle and repeat-one modes.
- **Playback controls:** Configure the **Previous track** button to always go to the previous track or restart the current one first; system media controls follow the same choice. When sequential playback reaches the end, it stops on the last track and disables Next.
- **Auto transition and AutoMix:** Settings provide an independent **Enable auto transition** switch and transition modes (none, gapless, crossfade and AutoMix). AutoMix becomes selectable only after auto transition is enabled and its model is ready; the mix button in the playback list cycles through the available modes.
- **Quality and effects:** NCM, QM and KG player pages share a quick quality tag, with lossless and Hi-Res icons. You can also enable fades, loudness normalization, the equalizer, playback speed and pitch controls in Settings.

## Local music

1. Open **Settings → Local Music** or the library page and add folders to scan.
2. After scanning, browse the library by track, album, or artist.
3. Local track tags and cover art can be edited in the metadata editor.

## Streaming

Connect self-hosted Subsonic, Navidrome, Jellyfin, or Emby servers. See [Streaming Services](/en/streaming).

## Lyrics

### Sources and management

**Lyric source preference**, **lyric source order** and **format preference** determine how online lyrics are matched. This branch manages sources such as NCM, QM and KG, and can enable [AMLL TTML DB](https://github.com/amll-dev/amll-ttml-db), local lyric libraries and an AM TTML source using your own AM login token. AM TTML is used only as a fallback when other lyric sources have no match.

The lyric management panel works for a single track or the whole library:

- **Choose and pin versions:** Fetch candidates per source and preview them. Multiple versions can be confirmed, or you can pin one version. A pinned version never silently falls back to another source; restoring smart selection resumes matching from the confirmed list, source order and format priority.
- **Instrumentals and covers:** Mark a track as instrumental to stop lyric selection. Per-track management lets you choose a static cover source and set the motion cover to default or off.
- **Per-version offset and standalone audition:** Each lyric version can store its own offset within ±60 seconds; positive values make lyrics earlier and negative values later. It is independent of a file's `[offset:]` and output-device latency. The preview panel supports audition and seeking: the current track follows the main player, while other tracks use a standalone preview session. Audition pauses main playback and restores it on close only if the main player is still paused at the same position. Audition does not enter main playback statistics or system media reporting.
- **Editing and copying:** View and edit the lyric source, beautify or compact TTML, and save it as a managed local version (a `.bak` backup is kept when overwriting). Preview can temporarily switch to larger text or change pronunciation spacing without changing global settings. Copy options include text, text with translation, timed text, and **Select copy**.
- **Import and maintenance:** Import lyrics manually and share them with other tracks, import a version by ID or official link for the current source, search and replace automatically, or search and choose a version. Legacy LRCN lyrics can be batch-converted to v3.0. Cache management clears caches by category; manually imported files are not counted as cache.

### Lyric extensions

#### Online TTML lyrics (AMLL TTML DB)

[AMLL TTML DB](https://github.com/amll-dev/amll-ttml-db) is a community-maintained database of TTML lyrics with word timing, translations and romanization.

- Enable **Settings → Lyrics → Online TTML lyrics** (Beta).
- Configure the AMLL TTML DB URL template. It must contain `%p` for platform and `%s` for song ID.
- When a match is found, its word timing, translation and romanization are used.

#### Local lyrics library

If you maintain your own lyric files, register one or more local folders as a lyrics library:

- Enable **Settings → Lyrics → Lyric Extensions → Local lyrics library** (Beta).
- Folders are scanned recursively for `.ttml`, `.lrc`, `.lys`, `.ass` and `.srt` files.
- Tracks are matched by metadata (TTML `<amll:meta>`, LRC / LyS `[ti:]` and `[ar:]`) or by a numeric song ID in the file name (`songID.ext` or `any-prefix.songID.ext`; supported for NCM and QM numeric IDs).
- Equal matches follow the configured format priority, with earlier folders winning within a format. Local lyrics take precedence over online lyrics.

### Display and engines

Choose between the default and AMLL renderers in lyric settings. Both share display data and most display behaviour, including these branch enhancements:

- **Word pronunciation and layout:** Optionally calculate the scrolling progress of word-level pronunciation independently so main and pronunciation layers progress by their own text width. Supports forced syllable spacing, preserving original AM-source segmentation, swapping translation and pronunciation, kana ruby, and showing pronunciation as larger or main text.
- **Overlap highlighting and alignment:** Choose a limit of two or three highlighted main lines; when exceeded, the oldest line hands over. With overlap raising enabled, alignment adapts to measured line heights and gaps, keeping the second line fully visible and making room for a third when space allows. Clicking a lyric to seek keeps spring scrolling.
- **Animation details:** Adjust float strength across five levels, disable CJK emphasis, enable per-line blur with an option to clear it while paused, and choose whether passed lines are hidden.
- **Blending and transparency:** Lyrics and player controls support Normal, Screen and Plus Lighter blending. Plus Lighter has an adjustable foreground intensity (70% by default); lower values let more background colour show through. Covers, queues and pop-up menus keep their own colours.

### Chinese lyric details

- **Hide Chinese pronunciation (Beta):** Located in the **Translation and pronunciation** group of lyric settings and off by default. It hides only Mandarin pinyin confirmed against the source text and keeps Cantonese, Japanese, Korean and uncertain or other-language readings. Disabling it restores the original pronunciation.
- **Character forms and script:** Supports normalising non-standard Han characters and a Simplified/Traditional Chinese preference. Script conversion applies only to confirmed Chinese lyrics, so Han characters in other languages are not changed.

### Lyric windows

- **Desktop lyrics:** A configurable floating window with horizontal or vertical orientation, position, typography, colours, alignment, translations, word timing, locking and click-through.
- **Dynamic Island:** A compact lyric strip centered at the top of the screen.
- **Taskbar lyrics (Windows):** Displays the current line in the Windows taskbar.

Toggle these windows from the player or tray menu and configure their styles independently.

### Device latency and lyric sync

Set latency per output device under the output device section in playback settings or from the lyric offset popover in the sidebar; switching devices applies the matching value automatically. Display time combines playback position, single-track offset, version offset and device latency, and is shared by the main player, desktop lyrics, Dynamic Island and taskbar lyrics.

## Full-screen player and appearance

- **Layouts:** Classic default, full-screen cover, full-screen lyrics, AM-style and SPAM layouts.
- **Backgrounds:** Blur, solid colour, fluid, and two AM-style dynamic backgrounds, **Modern** and **Classic**. Modern responds to low-frequency energy; Classic uses different rendering and colour treatment.
- **Transitions:** When shared transitions are enabled, the player slides up from and back down to the bottom bar, and the bar cover hands off consistently to the full-screen cover. Lyrics, queue and centred cover fade in and out with staggered timing to avoid visual clutter.
- **Appearance and settings:** Settings use multi-level navigation and clearer sections, grouping appearance, playback, lyric, download and update options. The download folder remains configurable when downloading is off. The About page bundles contributor avatars and identifies the original author and fork maintainer.

## System integration

- **System media controls:** Windows SMTC, Linux MPRIS, and macOS Now Playing provide lock-screen, notification, and media-key control.
- **Discord status:** Optionally show the current track in Discord.
- **Global shortcuts:** Bind global playback shortcuts in Settings.

## Updates

Update settings provide three channels: **Stable** (manually released builds of this fork), **CI build** (pre-release builds produced from passing tests, with included changes, a compare link and an instability notice) and **Upstream stable** (stable releases from upstream SPlayer-Next). Check version numbers and available assets before switching channels.

## Plugins

The plugin system extends music sources and playback control. See [Using Plugins](/en/plugins-usage) and [Plugin Development](/en/plugins/).

## External control

Optional HTTP and WebSocket APIs and a separate local MCP service let other programs or AI clients inspect and control playback. See the [HTTP API](/en/api), [WebSocket API](/en/socket), and [MCP interface](/en/mcp).
