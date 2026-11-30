# MyNotes

A browser-local notes app in an original, macOS-inspired desktop. Organize `.txt` notes with Finder and edit the **same files** in TextEdit. All product UI is English; filenames and note contents can use any language.

## Run locally

Use a modern Node.js installation (Node 22 or newer recommended).

```powershell
npm install
npm run dev
```

The development URL is **http://127.0.0.1:5173/**. The server is bound to loopback, not the LAN. For a production preview:

```powershell
npm run build
npm run preview
```

The production preview defaults to **http://127.0.0.1:4173/**. Browser storage is origin-specific: `localhost`, `127.0.0.1`, different ports, and different browser profiles have separate workspaces. Keep using the same URL for your notes.

## First iteration

- Finder starts with an empty Documents folder. Use **New** to create nested folders, text notes, or URL shortcuts. Double-click an item (or focus it and press Enter) to open it. Back, Forward, breadcrumbs, and list/icon views work.
- Text notes open in TextEdit. Each open note keeps its own edit session. Autosave runs after a short pause; **Save**, Ctrl+S, and Cmd+S explicitly save the active note. The status reports unsaved, saving, saved, and failed states.
- Closing TextEdit waits for every open note to save. A failed save keeps the editor open with its draft intact. Minimizing, Dock restoration, and switching notes do not discard edits.
- All four apps share draggable/resizable windows, stacking/focus, close, minimize, maximize, and restore. Normal windows can extend past either side and move behind the frosted-glass Dock; an accessible strip of the title bar stays on screen. Maximized windows fill the entire width without side gaps.
- Drag a maximized or half-screen title bar to restore its saved size under the pointer. Drag toward the menu bar to preview full-width snapping, or to a side edge to preview the matching half-screen layout; release to commit. Top snapping takes priority at the upper corners. Escape or a cancelled pointer gesture dismisses the preview without snapping.
- Title bars keep the normal arrow on hover and press, switching directly to the move cursor only after the drag threshold is crossed. Release or cancellation restores the arrow; buttons and resize handles retain their own cursors.
- Left and right layouts each occupy exactly half of the desktop width, including in narrow panels and after a browser resize. They retain the 1px menu-bar/Dock clearance, follow Dock-size preferences, and remain snapped after minimizing and restoring from the Dock. Manual resizing leaves the snapped layout and starts from its displayed size.
- The leftmost menu-bar icon opens **Preferences...**, now a draggable/resizable **System Settings** window. Settings is not added to the Dock; its original four apps remain unchanged.
- **Preferences > Desktop & Dock > Dock size** adjusts icons from 20px to 56px with an immediately visible result, browser-local persistence, and a reset-to-default button. The thinner Dock defaults to 33px icons in a 41px height, with 6px of clearance below it. Maximized windows keep a 1px gap below the menu bar and above the Dock at every size.
- Dock height and desktop clearance derive from the icon-size CSS token. Maximized bounds follow that reserved area directly in CSS, while normal-window dragging uses the full desktop below the menu bar, including the Dock area. Invalid or unavailable preference storage is reported; failed saves still apply in the current tab and can be retried.
- Terminal is a visual console titled `Qisheng - zsh - 80x24`. It never executes host commands. Safari is a start page/address shell; external sites open in real browser tabs, never unrestricted iframes.
- URL shortcuts accept only HTTP/HTTPS destinations without embedded credentials. Opening a shortcut requires a deliberate **Open in new tab** action. New tabs use `noopener noreferrer`.
- The clock uses real local time. The network icon reports the browser's online/offline flag, not a verified Internet connection or an OS Wi-Fi network. The battery icon opens an honest information panel with no simulated charge level.

## Settings and menu bar

**System Settings** has searchable sections for Appearance, Desktop & Dock, Menu Bar, and About MyNotes. Appearance supports light, dark, or device-following automatic mode, four accent colors, and three variations of the original gradient wallpaper. Dock preferences include size, hover magnification, and reduced motion; the device's reduced-motion preference is also respected. Clock preferences include 12/24-hour formatting, date, seconds, and optional network/battery shortcuts.

The menu bar reuses the existing app workflows rather than implementing another notes or window manager. **File** creates the same virtual files and saves through the same protected editor; **Edit** selects text in TextEdit or the Safari address field; **View** controls Finder's list/icon presentation and shows the desktop; **Go** navigates Finder; **Window** minimizes, maximizes, tiles, and restores open apps. Unavailable actions are disabled. **Help** explains the real controls and shortcuts. Ctrl+S/Cmd+S still saves the active note; Ctrl+,/Cmd+, opens Preferences.

The right-side **Control Center** shares the same preferences as Settings for appearance, Dock size, magnification, and reduced motion. Click the clock for a local calendar with month navigation and a Today action. Menus support keyboard navigation, Escape, outside-click dismissal, and only one menu-bar popover at a time. These controls do not change OS brightness, volume, Wi-Fi, battery, or power state.

## Storage and recovery

The source of truth is IndexedDB database `mynotes`, schema version 1, object store `files`. Stable file IDs and parent IDs represent the virtual filesystem. `.txt` content lives on its text file record; there is no second notes dataset. Case-insensitive sibling uniqueness and version-checked text writes are enforced within IndexedDB transactions. A save is reported successful only after its transaction commits.

Pending edits also get a synchronous, temporary localStorage recovery journal, isolated using a tab identity in sessionStorage. This small safety journal protects edits during refresh before an asynchronous IndexedDB save completes. Committed drafts are removed. Reloaded drafts are restored automatically; if another tab changed the saved version, TextEdit preserves the draft and asks you to review both versions before an explicit resolution. Desktop preferences use a separate, versioned localStorage key (`mynotes.preferences.v1`) and never modify note or draft records. Existing Dock-only preferences are read compatibly, preserving the chosen icon size; newly added fields get defaults. Preferences are saved as one validated record, with explicit load/save errors and a retry action.

Storage/quota and recovery failures are shown, not replaced with an apparently successful in-memory workspace. Leaving with pending edits requests the browser's unsaved-changes warning. If recovery storage is blocked, keep the page open until **Saved** appears. Browser-generated unload warnings may use the browser's configured language.

This is **not a backup system**. Clearing site data or using an expiring/private browser profile can remove notes. Pending-draft recovery follows the current tab across reloads and browser tab restoration; a completely new tab without its former sessionStorage identity does not automatically adopt orphaned drafts. The browser can still retain those draft keys. Export/backup, full file rename/move/delete/search, accounts, cloud sync, and cross-device access are deferred.

## Visual assets

The wallpaper is an **original CSS-gradient placeholder**, not the current default macOS wallpaper. No Apple artwork, promotional data, downloaded reference-site assets, or reference-site code is bundled. Replace `--desktop-wallpaper` in `src/styles.css` only with an asset whose license permits use and redistribution. Dock/file artwork is original SVG; interface glyphs are supplied by Lucide.

The Settings sidebar, contextual menu organization, and quick-control workflow were informed by [Thanas-R/Thanas-OS](https://github.com/Thanas-R/Thanas-OS), an MIT-licensed project. MyNotes' implementation is original and does not bundle that repository's code, imagery, portfolio content, or simulated device data.

## Project layout

- `src/core`: file validation, file types, and per-note editing/save logic.
- `src/storage`: versioned IndexedDB persistence.
- `src/host`: browser draft recovery and deliberate external navigation.
- `src/desktop`: shared window state, window gestures, and original icons.
- `src/apps`: Finder, TextEdit, Terminal, Safari, and dialogs.

The separation is intentionally small. It does not implement unused adapters for later mobile presentations, Microsoft 365, or Teams.

## Validation

```powershell
npm test
npm run build
npm run test:e2e
```

If Playwright reports a missing Chromium executable, install that browser with `npx playwright install chromium`, then rerun `npm run test:e2e`. Tests use isolated browser contexts and do not modify your normal browser's notes.

Focused unit tests cover names/URLs, IndexedDB persistence and transaction failures, competing saves, autosave races, draft recovery, conflict decisions, window state, preference validation/migration/persistence, and clock formatting. Browser tests exercise nested folders, edit/save/close/reopen/refresh, separate note content, pending recovery, deliberate shortcut tabs, window gestures (including side/Dock overlap and pull-to-restore/top snapping), storage failure/retry, a narrow desktop panel, synchronized Settings/Control Center preferences, truthful status panels, keyboard menu actions, and menu-driven save failure protection.
