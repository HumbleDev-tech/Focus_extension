/**
 * Libertad - Return YouTube Dislikes Engine
 * Integrates with community API to restore public dislike count badges.
 */

globalThis.Libertad = globalThis.Libertad || {};

(function () {
  'use strict';

  // The bounded cache lives in src/core/cache.js, which the manifest always
  // loads before this module. Map is the API-compatible fallback for the
  // rare case where it is missing: it is unbounded, but it never breaks the
  // module.
  const CacheCtor = globalThis.Libertad?.BoundedCache;

  const dislikeCache = CacheCtor ? new CacheCtor(200) : new Map();
  const inFlightDislikes = new Set();

  let dislikePollTimer = null;
  let dislikePollAttempts = 0;
  let moduleHydrated = true;
  // Latest settings seen by the module. A fetch can resolve after the user
  // disabled the feature, so the callback must validate against the current
  // state instead of the one captured when the request was issued.
  let currentModuleSettings = null;

  function getVideoId(url) {
    if (typeof globalThis.Libertad?.parseYouTubeVideoId === 'function') {
      return globalThis.Libertad.parseYouTubeVideoId(url);
    }
    const m = (url || '').match(/[?&]v=([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  function getNativeButton(control) {
    if (!control) return null;
    if (control.matches?.('button, tp-yt-paper-button#button')) {
      return control;
    }
    return control.querySelector?.('button, tp-yt-paper-button#button') || null;
  }

  function findLikeButton() {
    const likeSelectors = [
      'segmented-like-dislike-button-view-model like-button-view-model button',
      '#segmented-like-button button',
      'ytd-segmented-like-dislike-button-renderer #segmented-like-button button',
      'like-button-view-model button',
      '#top-level-buttons-computed ytd-toggle-button-renderer:first-child button',
      '#top-level-buttons-computed like-button-view-model button',
    ];
    for (const sel of likeSelectors) {
      const el = document.querySelector(sel);
      if (
        el &&
        !el.closest(
          '#comments, ytd-comments, ytd-comment-thread-renderer, #shorts-container',
        )
      ) {
        return getNativeButton(el);
      }
    }
    return null;
  }

  // Find modern YouTube dislike button with multi-strategy fallbacks
  function findDislikeButton() {
    // Strategy 1: Direct explicit view-model and segmented button selectors
    const explicitSelectors = [
      'segmented-like-dislike-button-view-model dislike-button-view-model button',
      'segmented-like-dislike-button-view-model dislike-button-view-model',
      'dislike-button-view-model button',
      'dislike-button-view-model',
      '#segmented-dislike-button button',
      '#segmented-dislike-button',
      'ytd-segmented-like-dislike-button-renderer #segmented-dislike-button button',
      'ytd-segmented-like-dislike-button-renderer #segmented-dislike-button',
      'like-button-view-model + dislike-button-view-model button',
      'like-button-view-model + dislike-button-view-model',
      'like-button-view-model ~ * button',
      '#top-level-buttons-computed #dislike-button button',
      '#top-level-buttons-computed #dislike-button',
      '#top-level-buttons-computed ytd-toggle-button-renderer:nth-child(2) button',
    ];

    for (const sel of explicitSelectors) {
      const el = document.querySelector(sel);
      if (
        el &&
        !el.closest(
          '#comments, ytd-comments, ytd-comment-thread-renderer, #shorts-container',
        )
      ) {
        const nativeBtn = getNativeButton(el);
        if (nativeBtn) return nativeBtn;
      }
    }

    // Strategy 2: Segmented container structure (Second button in container is always Dislike)
    const segmentedContainers = [
      'segmented-like-dislike-button-view-model',
      'ytd-segmented-like-dislike-button-renderer',
      '.ytSegmentedLikeDislikeButtonViewModelSegmentedButtonsWrapper',
    ];
    for (const containerSel of segmentedContainers) {
      const segmented = document.querySelector(containerSel);
      if (
        segmented &&
        !segmented.closest(
          '#comments, ytd-comments, ytd-comment-thread-renderer, #shorts-container',
        )
      ) {
        const buttons = segmented.querySelectorAll('button');
        if (buttons.length >= 2) {
          return buttons[1];
        }
      }
    }

    // Strategy 3: Accessibility / I18N aria-label / title inside primary watch actions container
    const actions = document.querySelector(
      'ytd-watch-metadata #actions, ' +
        '#actions.ytd-watch-metadata, ' +
        '#top-level-buttons-computed, ' +
        'ytd-menu-renderer.ytd-watch-metadata, ' +
        '#actions #top-row',
    );
    if (actions) {
      const buttons = actions.querySelectorAll('button');
      for (let i = 0; i < buttons.length; i++) {
        const b = buttons[i];
        if (b.closest('#comments, ytd-comments, ytd-comment-thread-renderer')) {
          continue;
        }
        const aria = (b.getAttribute('aria-label') || '').toLowerCase();
        const title = (b.getAttribute('title') || '').toLowerCase();
        if (
          aria.includes('dislike') ||
          aria.includes('no me gusta') ||
          aria.includes('não gostei') ||
          aria.includes("n'aime pas") ||
          title.includes('dislike') ||
          title.includes('no me gusta') ||
          title.includes('não gostei')
        ) {
          return b;
        }
      }

      // SVG path signature fallback (thumbs-down icon path)
      for (let i = 0; i < buttons.length; i++) {
        const b = buttons[i];
        if (b.closest('#comments, ytd-comments, ytd-comment-thread-renderer')) {
          continue;
        }
        const path = b.querySelector('path');
        if (path) {
          const d = (path.getAttribute('d') || '').toLowerCase();
          if (
            d.startsWith('m17') ||
            d.startsWith('m3.25') ||
            d.startsWith('m8.482') ||
            d.includes('4-9v2h5.72') ||
            d.includes('4-9v-7')
          ) {
            return b;
          }
        }
      }
    }

    return null;
  }

  const ICON_BUTTON_CLASSES = [
    'yt-spec-button-shape-next--icon-button',
    'ytSpecButtonShapeNextIconButton',
  ];
  const ICON_LEADING_CLASSES = [
    'yt-spec-button-shape-next--icon-leading',
    'ytSpecButtonShapeNextIconLeading',
  ];

  function updateDislikeButtonShape(button, hasText) {
    if (!button) return;
    if (hasText) {
      for (const cls of ICON_BUTTON_CLASSES) {
        button.classList.remove(cls);
      }
      for (const cls of ICON_LEADING_CLASSES) {
        button.classList.add(cls);
      }
    } else {
      for (const cls of ICON_LEADING_CLASSES) {
        button.classList.remove(cls);
      }
      for (const cls of ICON_BUTTON_CLASSES) {
        button.classList.add(cls);
      }
    }
  }

  // Inject or update the dislike badge using native template cloning
  function injectDislikeBadge(button, formattedCount, videoId) {
    const nativeBtn = getNativeButton(button);
    if (!nativeBtn || !formattedCount) return;

    if (!nativeBtn.hasAttribute('data-libertad-orig-aria')) {
      const origAria = nativeBtn.getAttribute('aria-label');
      // Always record ownership, even when the native button had no
      // aria-label: an empty marker means "Libertad owns this attribute" and
      // lets removeDislikeBadge() delete the label it generated.
      nativeBtn.setAttribute('data-libertad-orig-aria', origAria || '');
    }

    updateDislikeButtonShape(nativeBtn, true);

    let textWrapper = nativeBtn.querySelector('.libertad-dislike-badge');
    let textSpan = null;

    if (!textWrapper) {
      // Strategy A: Clone the text container template from the Like button (100% native typography & styling)
      const likeBtn = findLikeButton();
      const likeTemplate = likeBtn?.querySelector(
        '.yt-spec-button-shape-next__button-text-content, .ytSpecButtonShapeNextButtonTextContent, button > div[class*="cbox"]',
      );

      if (likeTemplate) {
        textWrapper = likeTemplate.cloneNode(true);
        textWrapper.classList.add('libertad-dislike-badge');
        textSpan =
          textWrapper.querySelector('span[role="text"], span') ||
          document.createElement('span');
        textSpan.setAttribute('role', 'text');
        textSpan.textContent = '';
        while (textWrapper.firstChild) {
          textWrapper.removeChild(textWrapper.firstChild);
        }
        textWrapper.appendChild(textSpan);
      } else {
        // Strategy B: Fallback construct standard dual-class container with inner text span
        textWrapper = document.createElement('div');
        textWrapper.className =
          'yt-spec-button-shape-next__button-text-content ytSpecButtonShapeNextButtonTextContent libertad-dislike-badge';
        textSpan = document.createElement('span');
        textSpan.setAttribute('role', 'text');
        textWrapper.appendChild(textSpan);
      }

      const touchFeedback = nativeBtn.querySelector('yt-touch-feedback-shape');
      if (touchFeedback) {
        nativeBtn.insertBefore(textWrapper, touchFeedback);
      } else {
        nativeBtn.appendChild(textWrapper);
      }
    } else {
      textSpan = textWrapper.querySelector('span[role="text"], span');
    }

    if (videoId) {
      textWrapper.setAttribute('data-video-id', videoId);
      nativeBtn.setAttribute('data-libertad-dislike-vid', videoId);
    }

    const targetNode = textSpan || textWrapper;
    if (targetNode.textContent !== formattedCount) {
      targetNode.textContent = formattedCount;
    }

    // Preserve the original (localized) aria label and only append the restored count,
    // falling back to a localized base label when the original was missing.
    const origAria = nativeBtn.getAttribute('data-libertad-orig-aria');
    const baseLabel =
      origAria ||
      (function resolveDislikeBaseLabel() {
        let lang = null;
        try {
          const cached = sessionStorage.getItem('libertad_settings');
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed?.lang && parsed.lang !== 'auto') lang = parsed.lang;
          }
        } catch (_) {}
        if (!lang) {
          try {
            if (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage) {
              const uiLang = chrome.i18n.getUILanguage();
              if (globalThis.Libertad?.isSpanishLocale?.(uiLang)) lang = 'es';
              else if (globalThis.Libertad?.isPortugueseLocale?.(uiLang))
                lang = 'pt';
            }
          } catch (_) {}
        }
        if (!lang && typeof navigator !== 'undefined') {
          const navLangs = Array.isArray(navigator.languages)
            ? navigator.languages
            : navigator.language
              ? [navigator.language]
              : [];
          for (let i = 0; i < navLangs.length; i++) {
            const l = navLangs[i];
            if (globalThis.Libertad?.isSpanishLocale?.(l)) {
              lang = 'es';
              break;
            }
            if (globalThis.Libertad?.isPortugueseLocale?.(l)) {
              lang = 'pt';
              break;
            }
          }
        }
        if (!lang) lang = 'en';
        return lang === 'es'
          ? 'No me gusta'
          : lang === 'pt'
            ? 'Não gostei'
            : 'Dislike';
      })();
    nativeBtn.setAttribute('aria-label', `${baseLabel} (${formattedCount})`);
  }

  function removeDislikeBadge() {
    const badges = document.querySelectorAll('.libertad-dislike-badge');
    badges.forEach((b) => {
      const btn = b.closest('button');
      if (btn) {
        updateDislikeButtonShape(btn, false);
        btn.removeAttribute('data-libertad-dislike-vid');
        const defaultAria = btn.getAttribute('data-libertad-orig-aria');
        if (defaultAria !== null) {
          // Restore the native label and drop the ownership marker. An empty
          // marker means the button had no label and the generated one
          // (aria-label="Dislike (123)") must be removed.
          if (defaultAria) {
            btn.setAttribute('aria-label', defaultAria);
          } else {
            btn.removeAttribute('aria-label');
          }
          btn.removeAttribute('data-libertad-orig-aria');
        }
      }
      b.remove();
    });
  }

  let lastDislikeBtn = null;
  let currentPollingVid = null;
  let rateLimitCooldownUntil = 0;
  let failedVid = null;
  let failedAttempts = 0;
  let retryAfterTs = 0;

  function formatDislikeCount(count, lang) {
    const formatNum = globalThis.Libertad?.formatNumber;
    if (typeof formatNum === 'function') {
      return formatNum(count, lang);
    }
    return String(count);
  }

  function stopDislikePolling() {
    if (dislikePollTimer) {
      clearInterval(dislikePollTimer);
      dislikePollTimer = null;
    }
    currentPollingVid = null;
  }

  // SPA Lifecycle Reset
  function resetDislikesNavigation() {
    lastDislikeBtn = null;
    stopDislikePolling();
    failedVid = null;
    failedAttempts = 0;
    retryAfterTs = 0;
    inFlightDislikes.clear();
    removeDislikeBadge();
  }

  // Polling helper to guarantee injection as soon as YouTube renders the watch action buttons
  function pollForDislikeButton(settings, targetVideoId) {
    if (!settings?.showDislikes || settings?.hideLikeDislike) {
      stopDislikePolling();
      return;
    }

    const vid = targetVideoId || getVideoId(window.location.href);
    if (!vid) return;

    if (
      Date.now() < rateLimitCooldownUntil ||
      (failedVid === vid && failedAttempts >= 2)
    ) {
      stopDislikePolling();
      return;
    }

    // Fast bailout: if already polling for this specific video, allow the existing interval to proceed
    if (dislikePollTimer && currentPollingVid === vid) {
      return;
    }

    stopDislikePolling();
    currentPollingVid = vid;

    // Eagerly trigger API fetch so data is ready in cache
    updateDislikeCount(settings);

    dislikePollAttempts = 0;
    dislikePollTimer = setInterval(() => {
      dislikePollAttempts++;
      const currentVid = getVideoId(window.location.href);

      // Abort if route changed or max polling attempts (12 seconds) reached
      if (currentVid !== vid || dislikePollAttempts > 40) {
        stopDislikePolling();
        return;
      }

      if (
        Date.now() < rateLimitCooldownUntil ||
        (failedVid === vid && failedAttempts >= 2)
      ) {
        stopDislikePolling();
        return;
      }

      // The API already answered "no data" for this video: the badge will
      // never appear, so stop the timer instead of polling for 12 seconds.
      if (dislikeCache.has(vid) && typeof dislikeCache.get(vid) !== 'number') {
        stopDislikePolling();
        return;
      }

      const btn = findDislikeButton();
      if (btn) {
        const badge = btn.querySelector('.libertad-dislike-badge');
        if (badge && badge.getAttribute('data-video-id') === vid) {
          stopDislikePolling();
          return;
        }

        updateDislikeCount(settings);
      }
    }, 300);
  }

  // Dislike restoration logic: eagerly fetches API count and injects whenever button is ready
  function updateDislikeCount(settings) {
    // Keep the module state in sync so late callbacks can validate against
    // the current settings instead of the captured ones.
    if (settings) currentModuleSettings = settings;
    if (!settings?.showDislikes || settings?.hideLikeDislike) {
      removeDislikeBadge();
      return;
    }

    const videoId = getVideoId(window.location.href);
    if (!videoId) {
      removeDislikeBadge();
      return;
    }

    // Fast path: if already cached, inject if button is in DOM
    const dislikeButton = findDislikeButton();
    if (dislikeCache.has(videoId)) {
      const cached = dislikeCache.get(videoId);
      if (typeof cached === 'number') {
        if (dislikeButton) {
          injectDislikeBadge(
            dislikeButton,
            formatDislikeCount(cached, settings?.lang),
            videoId,
          );
        }
      } else {
        removeDislikeBadge();
      }
      return;
    }

    if (
      Date.now() < rateLimitCooldownUntil ||
      (failedVid === videoId &&
        (failedAttempts >= 2 || Date.now() < retryAfterTs))
    ) {
      return;
    }

    // Eagerly fetch from background service worker without waiting for button DOM
    if (inFlightDislikes.has(videoId)) return;
    if (!chrome.runtime?.id) return;
    inFlightDislikes.add(videoId);

    const fetchPromise = new Promise((resolve) => {
      try {
        if (!chrome.runtime?.id) {
          resolve(null);
          return;
        }
        chrome.runtime.sendMessage(
          { action: 'FETCH_DISLIKES', videoId },
          (res) => {
            if (!chrome.runtime?.id || chrome.runtime.lastError) {
              resolve(null);
              return;
            }
            if (res?.success && res.data) {
              resolve({ ok: true, data: res.data });
            } else if (res?.notFound) {
              resolve({ ok: false, notFound: true });
            } else if (res?.rateLimited) {
              resolve({ ok: false, rateLimited: true });
            } else {
              resolve({ ok: false, transient: true });
            }
          },
        );
      } catch (_) {
        resolve(null);
      }
    });

    fetchPromise
      .then((result) => {
        inFlightDislikes.delete(videoId);
        const currentVideoId = getVideoId(window.location.href);
        // The user may have disabled the module while the request was in
        // flight. Re-validate against the live settings: a stale response
        // must never re-enable the badge.
        const active = currentModuleSettings;
        const featureEnabled =
          moduleHydrated && !!active?.showDislikes && !active?.hideLikeDislike;
        if (
          result?.ok &&
          result.data &&
          typeof result.data.dislikes === 'number'
        ) {
          failedVid = null;
          failedAttempts = 0;
          retryAfterTs = 0;
          dislikeCache.set(videoId, result.data.dislikes);
          const formatted = formatDislikeCount(
            result.data.dislikes,
            active?.lang,
          );
          if (featureEnabled && currentVideoId === videoId) {
            const currentBtn = findDislikeButton();
            if (currentBtn) {
              injectDislikeBadge(currentBtn, formatted, videoId);
            }
          } else if (!featureEnabled) {
            removeDislikeBadge();
          }
        } else if (result?.notFound) {
          failedVid = null;
          failedAttempts = 0;
          retryAfterTs = 0;
          // Explicit 404 from community API: safe to cache as false to avoid repeated lookups
          dislikeCache.set(videoId, false);
          if (currentVideoId === videoId) {
            removeDislikeBadge();
          }
        } else if (result?.rateLimited) {
          rateLimitCooldownUntil = Date.now() + 60000;
          stopDislikePolling();
        } else {
          if (failedVid !== videoId) {
            failedVid = videoId;
            failedAttempts = 1;
          } else {
            failedAttempts++;
          }
          retryAfterTs = Date.now() + Math.min(3000 * failedAttempts, 10000);
          if (failedAttempts >= 2) {
            stopDislikePolling();
          }
          // Transient failure (network error, timeout, 5xx): do NOT poison cache!
          // Remove any stale badge belonging to an older video
          if (currentVideoId === videoId) {
            const badge = document.querySelector('.libertad-dislike-badge');
            if (
              badge &&
              badge.getAttribute('data-video-id') !== currentVideoId
            ) {
              removeDislikeBadge();
            }
          }
        }
      })
      .catch(() => {
        inFlightDislikes.delete(videoId);
        // Fail silently without poisoning cache
      });
  }

  // --- Unified Lifecycle Interface (Black Box Module) ---
  const dislikeModule = {
    name: 'dislikes',

    init(settings, ctx) {
      moduleHydrated = !(ctx && ctx.hydrated === false);
      currentModuleSettings = settings;
      if (
        moduleHydrated &&
        settings?.showDislikes &&
        !settings?.hideLikeDislike
      ) {
        pollForDislikeButton(settings);
      }
    },

    onNavigate(_url, settings, phase) {
      currentModuleSettings = settings;
      lastDislikeBtn = null;
      if (phase === 'start') {
        resetDislikesNavigation();
      } else if (phase === 'finish' && moduleHydrated) {
        if (settings?.showDislikes && !settings?.hideLikeDislike) {
          pollForDislikeButton(settings);
        }
      }
    },

    onSettingsChange(settings, changes) {
      moduleHydrated = true;
      currentModuleSettings = settings;
      const showChanged =
        changes &&
        ('showDislikes' in changes ||
          'hideLikeDislike' in changes ||
          'lang' in changes);
      if (showChanged || !changes) {
        if (!settings?.showDislikes || settings?.hideLikeDislike) {
          resetDislikesNavigation();
        } else if (
          changes &&
          'lang' in changes &&
          !('showDislikes' in changes) &&
          !('hideLikeDislike' in changes)
        ) {
          updateDislikeCount(settings);
        } else {
          pollForDislikeButton(settings);
        }
      }
    },

    onDomMutation(settings) {
      if (!moduleHydrated) return;
      currentModuleSettings = settings;
      if (!settings?.showDislikes || settings?.hideLikeDislike) {
        return;
      }
      const isWatch =
        window.location.pathname === '/watch' ||
        window.location.pathname.startsWith('/live');
      if (!isWatch) return;

      const currentVid = getVideoId(window.location.href);
      const activeBadge =
        lastDislikeBtn?.isConnected &&
        lastDislikeBtn.querySelector('.libertad-dislike-badge');
      const hasCurrentBadge =
        activeBadge &&
        (!currentVid ||
          activeBadge.getAttribute('data-video-id') === currentVid);

      if (!hasCurrentBadge) {
        const dislikeBtn = findDislikeButton();
        if (dislikeBtn) {
          lastDislikeBtn = dislikeBtn;
          const btnBadge = dislikeBtn.querySelector('.libertad-dislike-badge');
          const isMatchingCurrent =
            btnBadge &&
            currentVid &&
            btnBadge.getAttribute('data-video-id') === currentVid;
          if (!isMatchingCurrent) {
            updateDislikeCount(settings);
          }
        } else {
          pollForDislikeButton(settings, currentVid);
        }
      }
    },

    destroy() {
      moduleHydrated = false;
      currentModuleSettings = null;
      resetDislikesNavigation();
    },
  };

  // Self-register in the plugin engine
  if (typeof globalThis.Libertad.registerModule === 'function') {
    globalThis.Libertad.registerModule('dislikes', dislikeModule);
  }
})();
