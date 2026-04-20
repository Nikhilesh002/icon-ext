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
  const noExt = path.replace(/\.png$/i, '');
  const parts = noExt.split('/');
  const name = parts.at(-1) || noExt;
  const folder = parts.length > 1 ? parts.slice(0, -1).join(' / ') : 'root';
  return {
    path,
    url: chrome.runtime.getURL(path),
    name,
    folder,
    searchable: normalize(`${path} ${name} ${folder}`),
  };
}

function render(images) {
  grid.textContent = '';

  if (!images.length) {
    setStatus('No matching icons');
    return;
  }

  setStatus(`${images.length} icon${images.length === 1 ? '' : 's'}`);

  const fragment = document.createDocumentFragment();

  for (const image of images) {
    const card = cardTemplate.content.firstElementChild.cloneNode(true);
    const img = card.querySelector('img');
    const label = card.querySelector('.label');

    img.src = image.url;
    img.alt = image.name;
    label.textContent = image.name;

    card.setAttribute('aria-label', `Copy ${image.name}`);
    card.title = `${image.folder} / ${image.name}`;
    card.dataset.url = image.url;

    fragment.appendChild(card);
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
