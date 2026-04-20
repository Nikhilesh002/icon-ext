const TLDRAW_URL = /^https?:\/\/(www\.)?tldraw\.com(\/|$)/i;

function isTldrawTab(url) {
  return typeof url === 'string' && TLDRAW_URL.test(url);
}

async function setPanelForTab(tabId, url) {
  if (!Number.isInteger(tabId) || tabId < 0) {
    return;
  }

  await chrome.sidePanel.setOptions({
    tabId,
    path: 'sidepanel.html',
    enabled: isTldrawTab(url),
  });
}

async function syncActiveTabPanel() {
  const [activeTab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  if (!activeTab) {
    return;
  }
  await setPanelForTab(activeTab.id, activeTab.url);
}

async function setDefaultPanelDisabled() {
  await chrome.sidePanel.setOptions({
    path: 'sidepanel.html',
    enabled: false,
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  await setDefaultPanelDisabled();
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  await syncActiveTabPanel();
});

chrome.runtime.onStartup.addListener(async () => {
  await setDefaultPanelDisabled();
  await syncActiveTabPanel();
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId);
  await setPanelForTab(tab.id, tab.url);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (typeof changeInfo.url === 'string') {
    await setPanelForTab(tabId, changeInfo.url);
    return;
  }

  if (changeInfo.status === 'complete') {
    await setPanelForTab(tabId, tab.url);
  }
});

chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    return;
  }
  await syncActiveTabPanel();
});
