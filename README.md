# Shadow Finder

Shadow Finder is a macOS Finder-inspired desktop file manager built with Electron, React, and TypeScript. It includes a real PTY-backed terminal panel that opens in the selected folder (or the current folder when a file or no item is selected).

## Features

- Native-style macOS window, sidebar, toolbar, breadcrumbs, icon view, hierarchical list view, and column view
- Back, forward, parent-directory, favorites, and hidden-file navigation
- Drag folders into Favorites, reorder Favorites by dragging, and keep the custom order across launches
- Lazy directory disclosure, sortable columns, multi/range selection, live filtering, and drag-to-folder moves
- Finder-style context menu, Quick Look, Get Info, duplicate, compress, copy pathname, and native file thumbnails
- Open files with the default macOS application
- Create folders, rename items, and move items to Trash
- Embedded xterm.js terminal powered by `node-pty`
- Context-isolated IPC boundary with no Node.js access in the renderer

## Development

Prerequisites: macOS, Node.js 20+, and the Xcode Command Line Tools (required to build `node-pty`).

```bash
npm install
npm run dev
```

## Verification

```bash
npm run typecheck
npm test
npm run build
```

Build an unpacked macOS application:

```bash
npm run package:mac
```

## Keyboard shortcuts

- `⌘1`, `⌘2`, `⌘3`: Switch to icon, list, or column view
- `⌘F`: Focus search; `Esc` clears it
- `⌘⌥T`: Toggle the terminal panel
- `⌘[`, `⌘]`: Navigate backward or forward
- `⌘↑`: Open the enclosing folder
- `⌘↓` or `⌘O`: Open the selected item
- `Return` or `F2`: Rename the selected item
- `Space`: Toggle Quick Look
- `⌘I`: Show file information
- `⌘D`: Duplicate the selected item
- `⌘⌥C`: Copy selected pathnames
- `⌘⇧.`: Toggle hidden files
- `⌘⌫`: Move the selected item to Trash (with confirmation)
