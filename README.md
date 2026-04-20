# Icon Shelf Chrome Extension

A minimal Chrome side panel extension that:

- recursively reads all PNG files inside `/imgs`
- groups icons by folder in a responsive grid
- shows a folder badge on each icon card
- supports search by file/folder name
- copies clicked PNG to clipboard (for paste in tldraw canvas)

## Folder structure

```text
icon-ext/
  manifest.json
  background.js
  sidepanel.html
  sidepanel.css
  sidepanel.js
  imgs/
    aws/
      ec2.png
    sys-design/
      queue.png
```

## Use

1. Put your icon PNGs under `/imgs` (nested folders are supported).
2. Open Chrome: `chrome://extensions`
3. Enable **Developer mode**.
4. Click **Load unpacked** and select this `icon-ext` folder.
5. Click the extension toolbar icon to open side panel.
6. Search icons, click one icon to copy, then paste in tldraw.

The side panel is enabled only on `https://tldraw.com` (and `https://www.tldraw.com`) tabs.

## Notes

- Copy requires a user click gesture (already handled by clicking an icon).
- If `/imgs` is empty, side panel will show a message.
- You must reload the extension from `chrome://extensions` when you add new files.
