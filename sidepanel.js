const grid = document.getElementById('grid');
const statusEl = document.getElementById('status');
const searchInput = document.getElementById('searchInput');
const cardTemplate = document.getElementById('cardTemplate');

let allImages = [];

function setStatus(text) {
  statusEl.textContent = text;
}

function normalize(str) {
  return str.toLowerCase().trim();
}

function directoryEntries(entry) {
  return new Promise((resolve, reject) => {
    if (!entry.isDirectory) {
      resolve([]);
      return;
    }

    const reader = entry.createReader();
    const all = [];

    function readBatch() {
      reader.readEntries(
        (entries) => {
          if (!entries.length) {
            resolve(all);
            return;
          }
          all.push(...entries);
          readBatch();
        },
        (error) => reject(error),
      );
    }

    readBatch();
  });
}

function getDirectory(parent, name) {
  return new Promise((resolve, reject) => {
    parent.getDirectory(name, { create: false }, resolve, reject);
  });
}

async function walkForPngs(entry, rel = '') {
  if (entry.isFile) {
    const isPng = entry.name.toLowerCase().endsWith('.png');
    if (isPng) {
      const path = rel || entry.name;
      return [path];
    }
    return [];
  }

  const children = await directoryEntries(entry);
  const nested = await Promise.all(
    children.map((child) => {
      const nextRel = rel ? `${rel}/${child.name}` : child.name;
      return walkForPngs(child, nextRel);
    }),
  );

  return nested.flat();
}

function getPackageRoot() {
  return new Promise((resolve, reject) => {
    if (!chrome?.runtime?.getPackageDirectoryEntry) {
      reject(new Error('Directory listing is not available in this browser.'));
      return;
    }

    chrome.runtime.getPackageDirectoryEntry((root) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(root);
    });
  });
}

function toImageMeta(path) {
  const relativePath = path.replace(/^imgs\//i, '');
  const noExt = relativePath.replace(/\.png$/i, '');
  const parts = noExt.split('/');
  const name = parts.at(-1) || noExt;
  const folder = parts.length > 1 ? parts.slice(0, -1).join(' / ') : 'root';
  const folderBadge = parts.length > 1 ? parts[0] : 'root';
  return {
    path,
    url: chrome.runtime.getURL(path),
    name,
    folder,
    folderBadge,
    searchable: normalize(`${relativePath} ${name} ${folder} ${folderBadge}`),
  };
}

function groupByFolder(images) {
  const grouped = new Map();

  for (const image of images) {
    const key = image.folder;
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key).push(image);
  }

  return [...grouped.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

function render(images) {
  grid.textContent = '';

  if (!images.length) {
    setStatus('No matching icons');
    return;
  }

  setStatus(`${images.length} icon${images.length === 1 ? '' : 's'}`);

  const fragment = document.createDocumentFragment();
  const groups = groupByFolder(images);

  for (const [folder, groupImages] of groups) {
    const section = document.createElement('section');
    section.className = 'group';

    const head = document.createElement('div');
    head.className = 'group-head';

    const title = document.createElement('h2');
    title.className = 'group-title';
    title.textContent = folder;

    const count = document.createElement('span');
    count.className = 'group-count';
    count.textContent = `${groupImages.length}`;

    head.append(title, count);

    const iconGrid = document.createElement('div');
    iconGrid.className = 'icon-grid';

    for (const image of groupImages) {
      const card = cardTemplate.content.firstElementChild.cloneNode(true);
      const img = card.querySelector('img');
      const folderBadge = card.querySelector('.folder-badge');
      const label = card.querySelector('.label');

      img.src = image.url;
      img.alt = image.name;
      folderBadge.textContent = image.folderBadge;
      label.textContent = image.name.replace('Arch_Amazon-', '').replace('_48', '').replace('-', ' ');

      card.setAttribute('aria-label', `Copy ${image.name}`);
      card.title = `${image.folder} / ${image.name}`;
      card.dataset.url = image.url;

      iconGrid.appendChild(card);
    }

    section.append(head, iconGrid);
    fragment.appendChild(section);
  }

  grid.appendChild(fragment);
}

async function copyImageFromUrl(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load image (${response.status})`);
  }

  const blob = await response.blob();
  const type = blob.type || 'image/png';
  const clipboardItem = new ClipboardItem({ [type]: blob });
  await navigator.clipboard.write([clipboardItem]);
}

function bindEvents() {
  searchInput.addEventListener('input', () => {
    const q = normalize(searchInput.value);
    if (!q) {
      render(allImages);
      return;
    }

    const filtered = allImages.filter((item) => item.searchable.includes(q));
    render(filtered);
  });

  grid.addEventListener('click', async (event) => {
    const card = event.target.closest('.card');
    if (!card) {
      return;
    }

    const url = card.dataset.url;
    if (!url) {
      return;
    }

    try {
      await copyImageFromUrl(url);
      card.classList.add('copied');
      const oldStatus = statusEl.textContent;
      setStatus('Copied to clipboard. Paste in tldraw.');
      setTimeout(() => {
        card.classList.remove('copied');
        setStatus(oldStatus);
      }, 1000);
    } catch (error) {
      setStatus(`Copy failed: ${error.message}`);
    }
  });
}

async function loadImages() {
  setStatus('Indexing /imgs...');

  try {
    const root = await getPackageRoot();
    const imgsDir = await getDirectory(root, 'imgs');
    const paths = await walkForPngs(imgsDir, 'imgs');

    allImages = paths
      .sort((a, b) => a.localeCompare(b))
      .map((path) => toImageMeta(path));

    if (!allImages.length) {
      setStatus('No PNG files found in /imgs');
      return;
    }

    render(allImages);
  } catch (error) {
    setStatus(`Could not load icons: ${error.message}`);
  }
}

bindEvents();
loadImages();
