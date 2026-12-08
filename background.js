// Libertad Service Worker
importScripts('constants.js');

async function injectYouTubeTabs() {
  if (!chrome.scripting || !chrome.tabs) return;
  try {
    const ytTabs = await chrome.tabs.query({
      url: ['*://www.youtube.com/*', '*://youtube.com/*'],
    });
    const contentScriptFiles = [
      'constants.js',
      'src/core/cache.js',
      'src/core/utils.js',
      'src/modules/styles.js',
      'src/modules/zen.js',
      'src/modules/shorts.js',
      'src/modules/subscriptions.js',
      'src/modules/dislikes.js',
      'src/modules/sponsors.js',
      'src/modules/untranslate.js',
      'content.js',
    ];

    for (const tab of ytTabs) {
      if (!tab.id || tab.url?.startsWith('chrome://')) continue;
      // Inject main world player agent
      chrome.scripting
        .executeScript({
          target: { tabId: tab.id },
          files: ['src/injected/agent.js'],
          world: 'MAIN',
        })
        .catch(() => {});

      // Inject isolated world orchestrator and modules
      chrome.scripting
        .executeScript({
          target: { tabId: tab.id },
          files: contentScriptFiles,
        })
        .catch(() => {});
    }
  } catch (_) {}
}

chrome.runtime.onStartup.addListener(async () => {
  // 0. Purge internal UI keys leaked into settings storage by older builds
  if (chrome.storage?.local) chrome.storage.local.remove(['descKey']);
  if (chrome.storage?.sync) chrome.storage.sync.remove(['descKey']);

  // 1. Ensure local storage integrity and cross-storage migration on browser launch
  if (chrome.storage?.local) {
    chrome.storage.local.get(null, (localSaved) => {
      const cleanLocal = stripInternalKeys(localSaved);
      if (!cleanLocal || Object.keys(cleanLocal).length === 0) {
        if (chrome.storage?.sync) {
          chrome.storage.sync.get(null, (syncSaved) => {
            const cleanSync = stripInternalKeys(syncSaved);
            if (cleanSync && Object.keys(cleanSync).length > 0) {
              // Never migrate internal UI label keys back into local storage
              delete cleanSync.descKey;
              chrome.storage.local.set(cleanSync);
            } else {
              chrome.storage.local.set(DEFAULT_SETTINGS);
              chrome.storage.sync.set(DEFAULT_SETTINGS, () => {
                // Consume lastError to prevent unhandled runtime warnings if sync is unavailable
                if (chrome.runtime?.lastError) {
                }
              });
            }
          });
        } else {
          chrome.storage.local.set(DEFAULT_SETTINGS);
        }
      }
    });
  }
});

chrome.runtime.onInstalled.addListener(async (details) => {
  const syncStorage = (saved) => {
    const cleanSaved = stripInternalKeys(saved);
    if (!cleanSaved || Object.keys(cleanSaved).length === 0) {
      if (chrome.storage?.local) chrome.storage.local.set(DEFAULT_SETTINGS);
      if (chrome.storage?.sync) {
        chrome.storage.sync.set(DEFAULT_SETTINGS, () => {
          // Consume lastError to prevent unhandled runtime warnings if sync is unavailable
          if (chrome.runtime?.lastError) {
          }
        });
      }
      return;
    }
    const currentPreset = cleanSaved.preset || 'balanced';
    const presetTemplate =
      currentPreset === 'custom'
        ? {}
        : typeof PRESET_MAP !== 'undefined' && PRESET_MAP[currentPreset]
          ? extractToggles(PRESET_MAP[currentPreset])
          : typeof PRESET_MAP !== 'undefined' && PRESET_MAP.balanced
            ? extractToggles(PRESET_MAP.balanced)
            : {};
    const merged = {
      ...DEFAULT_SETTINGS,
      ...presetTemplate,
      ...stripInternalKeys(saved),
    };
    // Purge obsolete settings remnants from storage
    if ('hideSearchSuggestions' in merged) {
      delete merged.hideSearchSuggestions;
      if (chrome.storage?.sync)
        chrome.storage.sync.remove('hideSearchSuggestions');
      if (chrome.storage?.local)
        chrome.storage.local.remove('hideSearchSuggestions');
    }
    // Purge internal UI label keys leaked into settings by older builds
    delete merged.descKey;
    if (chrome.storage?.local) chrome.storage.local.remove(['descKey']);
    if (chrome.storage?.sync) chrome.storage.sync.remove(['descKey']);
    // Purge internal UI keys that older builds may have written to sync.
    // They are not settings and would otherwise eat into the sync quota.
    if (chrome.storage?.sync && typeof INTERNAL_STORAGE_KEYS !== 'undefined') {
      chrome.storage.sync.remove(INTERNAL_STORAGE_KEYS);
    }
    merged.profiles = {
      ...DEFAULT_SETTINGS.profiles,
      ...(saved.profiles || {}),
    };
    if (chrome.storage?.local) chrome.storage.local.set(merged);
    if (chrome.storage?.sync) {
      chrome.storage.sync.set(merged, () => {
        // Consume lastError to prevent unhandled runtime warnings if sync is unavailable
        if (chrome.runtime?.lastError) {
        }
      });
    }
  };

  if (chrome.storage?.local) {
    chrome.storage.local.get(null, (localSaved) => {
      const cleanLocal = stripInternalKeys(localSaved);
      if (cleanLocal && Object.keys(cleanLocal).length > 0) {
        syncStorage(localSaved);
      } else if (chrome.storage?.sync) {
        chrome.storage.sync.get(null, (syncSaved) => {
          syncStorage(syncSaved);
        });
      } else {
        syncStorage(null);
      }
    });
  } else if (chrome.storage?.sync) {
    chrome.storage.sync.get(null, (syncSaved) => {
      syncStorage(syncSaved);
    });
  }

  if (details?.reason === 'install') {
    // 1. Open onboarding welcome page strictly once upon first install
    chrome.storage.local.get(['hasSeenWelcome'], (res) => {
      if (!res?.hasSeenWelcome) {
        chrome.storage.local.set({ hasSeenWelcome: true });
        try {
          chrome.tabs.create({ url: 'welcome.html' });
        } catch (_) {}
      }
    });
  }

  // 2. Programmatically inject content scripts into already open YouTube tabs (install and update)
  await injectYouTubeTabs();
});

// Relay external requests to prevent CSP/CORS issues with two-level caching:
// L1: In-memory Map (synchronous)
// L2: chrome.storage.session (persists across Service Worker lifecycle suspensions)
const dislikesCache = new Map();
const titlesCache = new Map();
const sponsorsCache = new Map();
const MAX_SW_CACHE_SIZE = 200;
const YOUTUBE_VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
// Time-to-live (ms) for cached payloads per cache prefix. Prevents stale data in long-lived sessions.
const CACHE_TTL_MS = {
  dislikes: 10 * 60 * 1000,
  titles: 30 * 60 * 1000,
  sponsors: 30 * 60 * 1000,
};
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;

const inFlightDislikes = new Map();
const inFlightTitles = new Map();
const inFlightSponsors = new Map();
const apiCooldownUntil = {
  dislikes: 0,
  titles: 0,
  sponsors: 0,
};

function parseRetryAfterMs(res, fallbackMs) {
  const raw = res?.headers?.get?.('Retry-After');
  if (!raw) return fallbackMs;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, 120000);
  }
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) {
    const delta = dateMs - Date.now();
    if (delta > 0) return Math.min(delta, 120000);
  }
  return fallbackMs;
}

async function sha256HexPrefix(videoId, length = 4) {
  if (typeof crypto === 'undefined' || !crypto.subtle?.digest) {
    return null;
  }
  try {
    const data = new TextEncoder().encode(videoId);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(hashBuffer);
    let hex = '';
    for (let i = 0; i < bytes.length && hex.length < length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex.slice(0, length);
  } catch (_) {
    return null;
  }
}

function setBoundedCache(cache, key, value) {
  if (cache.size >= MAX_SW_CACHE_SIZE) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }
  cache.set(key, value);
}

const sessionKeyIndices = new Map();
const sessionIndexLoads = new Map();
const sessionIndexFlushTimers = new Map();

function loadSessionIndex(prefix) {
  if (!chrome.storage?.session) return Promise.resolve([]);
  if (sessionKeyIndices.has(prefix)) {
    return Promise.resolve(sessionKeyIndices.get(prefix));
  }
  if (sessionIndexLoads.has(prefix)) {
    return sessionIndexLoads.get(prefix);
  }
  const indexKey = `${prefix}__keys_index`;
  const loadPromise = chrome.storage.session
    .get(indexKey)
    .then((res) => {
      const keys = Array.isArray(res?.[indexKey]) ? [...res[indexKey]] : [];
      sessionKeyIndices.set(prefix, keys);
      return keys;
    })
    .catch(() => {
      const fallback = [];
      sessionKeyIndices.set(prefix, fallback);
      return fallback;
    })
    .finally(() => {
      sessionIndexLoads.delete(prefix);
    });
  sessionIndexLoads.set(prefix, loadPromise);
  return loadPromise;
}

function scheduleSessionIndexFlush(prefix) {
  if (!chrome.storage?.session) return;
  if (sessionIndexFlushTimers.has(prefix)) return;
  const timer = setTimeout(() => {
    sessionIndexFlushTimers.delete(prefix);
    const keys = sessionKeyIndices.get(prefix);
    if (!keys) return;
    const indexKey = `${prefix}__keys_index`;
    chrome.storage.session.set({ [indexKey]: keys }).catch(() => {});
  }, 500);
  sessionIndexFlushTimers.set(prefix, timer);
}

async function recordSessionKey(prefix, storageKey) {
  if (!chrome.storage?.session) return;
  try {
    const keys = await loadSessionIndex(prefix);
    if (!keys.includes(storageKey)) {
      keys.push(storageKey);
      if (keys.length > MAX_SW_CACHE_SIZE + 10) {
        const overflow = keys.length - MAX_SW_CACHE_SIZE;
        const toRemove = keys.splice(0, overflow);
        chrome.storage.session.remove(toRemove).catch(() => {});
      }
      scheduleSessionIndexFlush(prefix);
    }
  } catch (_) {}
}

async function getFromCache(cacheMap, prefix, key) {
  const ttl = CACHE_TTL_MS[prefix] || DEFAULT_CACHE_TTL_MS;
  // L1 (in-memory)
  if (cacheMap.has(key)) {
    const entry = cacheMap.get(key);
    if (entry && typeof entry === 'object' && '__lib_ts' in entry) {
      if (Date.now() - entry.__lib_ts > (entry.__lib_ttl || ttl)) {
        cacheMap.delete(key);
      } else {
        // Refresh LRU order without eviction
        cacheMap.delete(key);
        cacheMap.set(key, entry);
        return entry.value;
      }
    } else {
      // Legacy unwrapped entry: return as-is for backward compatibility
      return entry;
    }
  }
  // L2 (session storage)
  if (chrome.storage?.session) {
    try {
      const storageKey = `${prefix}_${key}`;
      const res = await chrome.storage.session.get(storageKey);
      if (res && res[storageKey] !== undefined) {
        const entry = res[storageKey];
        if (entry && typeof entry === 'object' && '__lib_ts' in entry) {
          if (Date.now() - entry.__lib_ts > (entry.__lib_ttl || ttl)) {
            await chrome.storage.session.remove(storageKey);
            return undefined;
          }
          setBoundedCache(cacheMap, key, entry);
          return entry.value;
        }
        // Legacy unwrapped entry
        return entry;
      }
    } catch (_) {}
  }
  return undefined;
}

async function setToCache(cacheMap, prefix, key, value) {
  const ttl = CACHE_TTL_MS[prefix] || DEFAULT_CACHE_TTL_MS;
  const entry = { __lib_ts: Date.now(), __lib_ttl: ttl, value };
  setBoundedCache(cacheMap, key, entry);
  if (chrome.storage?.session) {
    try {
      const storageKey = `${prefix}_${key}`;
      await chrome.storage.session.set({ [storageKey]: entry });
      recordSessionKey(prefix, storageKey);
    } catch (_) {}
  }
}

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action === 'FETCH_DISLIKES') {
    const videoId = request.videoId;
    if (!videoId || !YOUTUBE_VIDEO_ID_REGEX.test(videoId)) {
      sendResponse({ success: false, error: 'Invalid or missing video ID' });
      return;
    }

    (async () => {
      const cached = await getFromCache(dislikesCache, 'dislikes', videoId);
      if (cached) {
        if (cached.notFound) {
          sendResponse({ success: false, notFound: true, error: 'Not Found' });
          return;
        }
        sendResponse({ success: true, data: cached });
        return;
      }

      if (inFlightDislikes.has(videoId)) {
        const sharedResult = await inFlightDislikes.get(videoId);
        sendResponse(sharedResult);
        return;
      }

      if (Date.now() < apiCooldownUntil.dislikes) {
        sendResponse({
          success: false,
          rateLimited: true,
          error: 'Rate limited',
        });
        return;
      }

      const fetchPromise = (async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);

        try {
          const res = await fetch(
            `https://returnyoutubedislikeapi.com/votes?videoId=${encodeURIComponent(videoId)}`,
            { signal: controller.signal, credentials: 'omit' },
          );
          clearTimeout(timeoutId);
          if (res.status === 429) {
            apiCooldownUntil.dislikes =
              Date.now() + parseRetryAfterMs(res, 60000);
            return { success: false, rateLimited: true, error: 'HTTP 429' };
          }
          if (res.status === 404) {
            const notFoundPayload = { notFound: true, ts: Date.now() };
            await setToCache(
              dislikesCache,
              'dislikes',
              videoId,
              notFoundPayload,
            );
            return { success: false, notFound: true, error: 'Not Found' };
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          // Validate before caching: a malformed body (an HTML error page,
          // for instance) would be cached for 10 minutes and the content
          // script could never use it, so the badge would silently vanish.
          if (!data || typeof data.dislikes !== 'number') {
            throw new Error('Malformed API response');
          }
          await setToCache(dislikesCache, 'dislikes', videoId, data);
          return { success: true, data };
        } catch (err) {
          clearTimeout(timeoutId);
          return { success: false, error: err.message };
        } finally {
          inFlightDislikes.delete(videoId);
        }
      })();

      inFlightDislikes.set(videoId, fetchPromise);
      const payload = await fetchPromise;
      sendResponse(payload);
    })();

    return true; // Keep channel open for async response
  }

  if (request.action === 'FETCH_ORIGINAL_TITLE') {
    const videoId = request.videoId;
    if (!videoId || !YOUTUBE_VIDEO_ID_REGEX.test(videoId)) {
      sendResponse({ success: false, error: 'Invalid or missing video ID' });
      return;
    }

    (async () => {
      const cached = await getFromCache(titlesCache, 'titles', videoId);
      if (cached) {
        sendResponse(cached);
        return;
      }

      if (inFlightTitles.has(videoId)) {
        const sharedResult = await inFlightTitles.get(videoId);
        sendResponse(sharedResult);
        return;
      }

      if (Date.now() < apiCooldownUntil.titles) {
        sendResponse({
          success: false,
          rateLimited: true,
          error: 'Rate limited',
        });
        return;
      }

      const fetchPromise = (async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);

        try {
          // YouTube oEmbed endpoint returns untranslated original title
          const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + videoId)}&format=json`;
          const res = await fetch(oembedUrl, {
            signal: controller.signal,
            credentials: 'omit',
          });
          clearTimeout(timeoutId);
          if (res.status === 429) {
            apiCooldownUntil.titles =
              Date.now() + parseRetryAfterMs(res, 30000);
            return { success: false, rateLimited: true, error: 'HTTP 429' };
          }
          if (res.status === 404) {
            const notFoundPayload = {
              success: false,
              notFound: true,
              error: 'Not Found',
              ts: Date.now(),
            };
            await setToCache(titlesCache, 'titles', videoId, notFoundPayload);
            return notFoundPayload;
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          if (!data || typeof data.title !== 'string' || !data.title.trim()) {
            throw new Error('Malformed oEmbed response');
          }
          const payload = {
            success: true,
            data: {
              title: data.title,
              author: data.author_name,
            },
            title: data.title,
            author: data.author_name,
          };
          await setToCache(titlesCache, 'titles', videoId, payload);
          return payload;
        } catch (err) {
          clearTimeout(timeoutId);
          return { success: false, error: err.message };
        } finally {
          inFlightTitles.delete(videoId);
        }
      })();

      inFlightTitles.set(videoId, fetchPromise);
      const payload = await fetchPromise;
      sendResponse(payload);
    })();

    return true;
  }

  if (request.action === 'FETCH_SPONSORS') {
    const videoId = request.videoId;
    if (!videoId || !YOUTUBE_VIDEO_ID_REGEX.test(videoId)) {
      sendResponse({ success: false, error: 'Invalid or missing video ID' });
      return;
    }

    (async () => {
      const cached = await getFromCache(sponsorsCache, 'sponsors', videoId);
      if (cached) {
        sendResponse(cached);
        return;
      }

      if (inFlightSponsors.has(videoId)) {
        const sharedResult = await inFlightSponsors.get(videoId);
        sendResponse(sharedResult);
        return;
      }

      if (Date.now() < apiCooldownUntil.sponsors) {
        sendResponse({
          success: false,
          rateLimited: true,
          error: 'Rate limited',
        });
        return;
      }

      const fetchPromise = (async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);

        const categories = JSON.stringify([
          'sponsor',
          'selfpromo',
          'interaction',
          'intro',
          'outro',
          'preview',
          'music_offtopic',
        ]);
        const actionTypes = JSON.stringify(['skip']);
        const prefix = await sha256HexPrefix(videoId, 4);
        const url = prefix
          ? `https://sponsor.ajay.app/api/skipSegments/${prefix}?categories=${encodeURIComponent(categories)}&actionTypes=${encodeURIComponent(actionTypes)}`
          : `https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(videoId)}&categories=${encodeURIComponent(categories)}&actionTypes=${encodeURIComponent(actionTypes)}`;

        try {
          const res = await fetch(url, {
            signal: controller.signal,
            credentials: 'omit',
          });
          clearTimeout(timeoutId);
          if (res.status === 429) {
            apiCooldownUntil.sponsors =
              Date.now() + parseRetryAfterMs(res, 60000);
            return { success: false, rateLimited: true, error: 'HTTP 429' };
          }
          if (res.status === 404) {
            // 404 in SponsorBlock API means no sponsor segments exist for this video
            const emptyPayload = { success: true, data: [], segments: [] };
            await setToCache(sponsorsCache, 'sponsors', videoId, emptyPayload);
            return emptyPayload;
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const rawBody = await res.json();
          if (!Array.isArray(rawBody)) {
            throw new Error('Malformed SponsorBlock response');
          }
          let segmentsList = [];
          if (prefix) {
            const bucket = rawBody.find(
              (item) => item && item.videoID === videoId,
            );
            segmentsList = Array.isArray(bucket?.segments)
              ? bucket.segments
              : [];
          } else {
            segmentsList = rawBody;
          }
          const payload = {
            success: true,
            data: segmentsList,
            segments: segmentsList,
          };
          await setToCache(sponsorsCache, 'sponsors', videoId, payload);
          return payload;
        } catch (err) {
          clearTimeout(timeoutId);
          console.warn(
            '[Libertad ServiceWorker] SponsorBlock fetch error:',
            err,
          );
          return { success: false, error: err.message };
        } finally {
          inFlightSponsors.delete(videoId);
        }
      })();

      inFlightSponsors.set(videoId, fetchPromise);
      const payload = await fetchPromise;
      sendResponse(payload);
    })();

    return true;
  }

  // Gracefully handle unrecognized or empty actions to prevent dangling message channels
  sendResponse({ success: false, error: 'Unknown or unhandled action' });
  return false;
});
