/**
 * Libertad - SponsorBlock Skipping Engine & Visual Timeline
 * Real-time segment skipping and visual progress bar markers.
 */

globalThis.Libertad = globalThis.Libertad || {};

(function () {
  'use strict';

  // The bounded cache lives in src/core/cache.js, which the manifest always
  // loads before this module. Map is the API-compatible fallback for the
  // rare case where it is missing: it is unbounded, but it never breaks the
  // module.
  const CacheCtor = globalThis.Libertad?.BoundedCache;

  const SPONSOR_CATEGORY_COLORS = {
    sponsor: '#00d406',
    selfpromo: '#fbc02d',
    interaction: '#cc00ff',
    intro: '#00d8d8',
    outro: '#0268ed',
    music_offtopic: '#ff9900',
  };

  // Categories that are announced and coloured as another category.
  //
  // 'preview' is skipped together with 'intro' (see shouldSkipCategory) and
  // the popup exposes no toggle for it: announcing it under its own name told
  // the user about a category they never configured.
  const CATEGORY_ALIASES = {
    preview: 'intro',
  };

  // Resolves the category used for everything the user sees (label, colour
  // and tooltip). The raw SponsorBlock category is still what decides
  // whether a segment gets skipped.
  function resolveDisplayCategory(category) {
    const key = typeof category === 'string' ? category : '';
    return getCategoryEntry(CATEGORY_ALIASES, key) || key;
  }

  // Looks up a category in a plain object without walking the prototype
  // chain: the category name comes from a third-party payload.
  function getCategoryEntry(map, category) {
    return Object.hasOwn(map, category) ? map[category] : undefined;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const sponsorCache = CacheCtor ? new CacheCtor(200) : new Map();
  const ignoredSegmentUuids = new Set();

  function getVideoId(url) {
    if (typeof globalThis.Libertad?.parseYouTubeVideoId === 'function') {
      return globalThis.Libertad.parseYouTubeVideoId(url);
    }
    const m = (url || '').match(/[?&]v=([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : null;
  }
  let currentSponsorVideoId = null;
  let currentSponsorSegments = [];
  let currentSponsorVideoDuration = 0;
  let lastSkippedSegmentUuid = null;
  let lastRenderedSponsorKey = '';
  let activeSponsorSettings = null;
  let activeProgressBar = null;
  let activeSponsorContainer = null;
  let lastKnownPlaybackTime = 0;
  let isProgrammaticSkip = false;
  let programmaticSkipTimer = null;
  let moduleHydrated = true;
  // Bounded retry for transient SponsorBlock failures. Without it a single
  // network error left the video without segments until the next navigation.
  let sponsorRetryTimer = null;
  let sponsorRetryAttempts = 0;
  const SPONSOR_RETRY_DELAYS = [3000, 9000];
  // References to the media element and its listeners, kept so destroy() can
  // detach them and clear the binding flag (otherwise a re-init could never
  // re-bind and SponsorBlock skipping would silently stop working).
  let boundVideoElement = null;
  let boundVideoHandlers = null;

  function unbindVideoSponsorListener() {
    const element = boundVideoElement;
    const handlers = boundVideoHandlers;
    boundVideoElement = null;
    boundVideoHandlers = null;
    if (!element || !handlers) return;
    element.removeEventListener('timeupdate', handlers.onTimeUpdate);
    element.removeEventListener('seeking', handlers.onSeeking);
    element.removeEventListener('seeked', handlers.onSeeked);
    element.removeEventListener('loadstart', handlers.onMediaTransition);
    element.removeEventListener('emptied', handlers.onMediaTransition);
    element.removeEventListener('durationchange', handlers.onDurationChange);
    element.removeEventListener('loadedmetadata', handlers.onLoadedMetadata);
    element.removeEventListener('play', handlers.onPlay);
    element.removeEventListener('playing', handlers.onPlaying);
    delete element.dataset.libertadSponsorBound;
  }

  function resetSponsorNavigation() {
    currentSponsorVideoId = null;
    currentSponsorSegments = [];
    currentSponsorVideoDuration = 0;
    lastSkippedSegmentUuid = null;
    lastRenderedSponsorKey = '';
    activeProgressBar = null;
    activeSponsorContainer = null;
    lastKnownPlaybackTime = 0;
    isProgrammaticSkip = false;
    if (programmaticSkipTimer) {
      clearTimeout(programmaticSkipTimer);
      programmaticSkipTimer = null;
    }
    clearSponsorRetry();
    ignoredSegmentUuids.clear();
    const playerContainer =
      document.querySelector('#movie_player') ||
      document.querySelector('.html5-video-player');
    const toast = playerContainer?.querySelector('.libertad-sponsor-toast');
    if (toast) {
      if (toast.fadeTimeout) clearTimeout(toast.fadeTimeout);
      if (toast.removeTimeout) clearTimeout(toast.removeTimeout);
      toast.remove();
    }
    renderSponsorProgressBar();
  }

  function getVideoElement() {
    return (
      document.querySelector('video.html5-main-video') ||
      document.querySelector('video')
    );
  }

  function isElementVisible(el) {
    if (!el) return false;
    if (typeof el.checkVisibility === 'function') {
      return el.checkVisibility({
        checkOpacity: true,
        checkVisibilityCSS: true,
      });
    }
    return Boolean(
      el.offsetParent || (el.offsetWidth > 0 && el.offsetHeight > 0),
    );
  }

  function isAdPlaying() {
    const moviePlayer = document.getElementById('movie_player');
    if (!moviePlayer) return false;

    if (
      moviePlayer.classList?.contains('ad-showing') ||
      moviePlayer.classList?.contains('ad-interrupting')
    ) {
      return true;
    }
    // Modern YouTube SSAI & Player Overlay ad markers (verified active and visible)
    const adModule = moviePlayer.querySelector('.video-ads.ytp-ad-module');
    if (adModule?.firstElementChild && isElementVisible(adModule)) {
      const hasVisibleChildren = Array.from(adModule.children).some((child) =>
        isElementVisible(child),
      );
      if (hasVisibleChildren) return true;
    }
    // Scoped strictly to moviePlayer: ad overlays never exist outside the player container
    const overlays = moviePlayer.querySelectorAll(
      '.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout, .ytp-ad-text',
    );
    for (let i = 0; i < overlays.length; i++) {
      const el = overlays[i];
      if (isElementVisible(el)) {
        if (el.classList.contains('ytp-ad-text')) {
          if (el.textContent?.trim().length > 0) return true;
        } else {
          return true;
        }
      }
    }
    return false;
  }

  function getActiveVideoId() {
    const urlId = getVideoId(window.location.href);
    if (urlId) return urlId;

    const watchFlexy = document.querySelector('ytd-watch-flexy');
    if (watchFlexy) {
      const attrId = watchFlexy.getAttribute('video-id');
      if (attrId && /^[a-zA-Z0-9_-]{11}$/.test(attrId)) {
        return attrId;
      }
    }
    return null;
  }

  function seekVideoPlayer(video, targetTime, adPlaying = isAdPlaying()) {
    if (!video || !Number.isFinite(targetTime)) return false;

    // Guard 1: Media pipeline readiness - abort if initial frames are not yet available
    if (video.readyState < 2) return false; // HAVE_CURRENT_DATA = 2

    // Guard 2: Live streams & uninitialized duration - never seek on livestreams or non-finite media
    if (!Number.isFinite(video.duration) || video.duration <= 0) return false;
    if (window.location.pathname.startsWith('/live')) return false;

    // Guard 3: In-stream ads and SSAI protection
    if (adPlaying) return false;

    // Guard 4: Video startup handshake - avoid aggressive seeking while paused at time 0
    if (video.currentTime < 0.5 && targetTime > 1.0 && video.paused)
      return false;

    const activeVid = getActiveVideoId();
    if (
      activeVid &&
      currentSponsorVideoId &&
      activeVid !== currentSponsorVideoId
    ) {
      return false;
    }

    isProgrammaticSkip = true;
    const maxTime = Math.max(0, video.duration - 0.1);
    const safeTarget = Math.min(targetTime, maxTime);

    video.currentTime = safeTarget;

    if (programmaticSkipTimer) clearTimeout(programmaticSkipTimer);
    programmaticSkipTimer = setTimeout(() => {
      isProgrammaticSkip = false;
      programmaticSkipTimer = null;
    }, 500);

    return true;
  }

  function dismissSponsorToast() {
    const playerContainer = getMainPlayerContainer();
    if (!playerContainer) return;
    const toast = playerContainer.querySelector('.libertad-sponsor-toast');
    if (toast) {
      if (toast.fadeTimeout) {
        clearTimeout(toast.fadeTimeout);
        toast.fadeTimeout = null;
      }
      if (toast.removeTimeout) {
        clearTimeout(toast.removeTimeout);
        toast.removeTimeout = null;
      }
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      toast.removeTimeout = setTimeout(() => {
        toast.remove();
        toast.removeTimeout = null;
      }, 250);
    }
  }

  function showSponsorSkipToast(seg, video, settings) {
    const playerContainer =
      document.querySelector('#movie_player') ||
      document.querySelector('.html5-video-player');
    if (!playerContainer) return;

    let toast = playerContainer.querySelector('.libertad-sponsor-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'libertad-sponsor-toast';
      playerContainer.appendChild(toast);
    }

    if (toast.fadeTimeout) {
      clearTimeout(toast.fadeTimeout);
      toast.fadeTimeout = null;
    }
    if (toast.removeTimeout) {
      clearTimeout(toast.removeTimeout);
      toast.removeTimeout = null;
    }

    // Resolve Theme (dark, light, oled)
    let resolvedTheme = settings?.theme || 'auto';
    if (resolvedTheme === 'auto') {
      const isSystemDark = window.matchMedia?.(
        '(prefers-color-scheme: dark)',
      )?.matches;
      const isYtDark =
        document.documentElement.hasAttribute('dark') ||
        document.body?.classList?.contains('dark-theme');
      resolvedTheme = isYtDark || isSystemDark ? 'dark' : 'light';
    }
    toast.dataset.theme = resolvedTheme;

    // Resolve Scale (100, 120, 140)
    let resolvedScale = settings?.scale || 'auto';
    if (resolvedScale === 'auto') {
      const screenW = window.screen ? window.screen.width || 1920 : 1920;
      const dpr = window.devicePixelRatio || 1;
      const effectiveW = screenW * dpr;
      if (screenW >= 3440 || (effectiveW >= 3840 && dpr < 1.5)) {
        resolvedScale = '140';
      } else if (screenW >= 2400 || (effectiveW >= 2560 && dpr <= 1.25)) {
        resolvedScale = '120';
      } else {
        resolvedScale = '100';
      }
    }
    toast.dataset.scale = resolvedScale;

    const category = typeof seg === 'object' && seg ? seg.category : seg;
    const isEs =
      settings?.lang === 'es' ||
      ((!settings?.lang || settings?.lang === 'auto') &&
        typeof navigator !== 'undefined' &&
        (globalThis.Libertad.isSpanishLocale
          ? globalThis.Libertad.isSpanishLocale(navigator.language)
          : navigator.language?.toLowerCase().startsWith('es')));
    const isPt =
      settings?.lang === 'pt' ||
      ((!settings?.lang || settings?.lang === 'auto') &&
        typeof navigator !== 'undefined' &&
        (globalThis.Libertad.isPortugueseLocale
          ? globalThis.Libertad.isPortugueseLocale(navigator.language)
          : navigator.language?.toLowerCase().startsWith('pt')));

    const CATEGORY_LABELS = {
      sponsor: {
        en: 'SPONSOR SKIPPED',
        es: 'PATROCINIO SALTADO',
        pt: 'PATROCÍNIO PULADO',
      },
      selfpromo: {
        en: 'SELF-PROMO SKIPPED',
        es: 'AUTO-PROMOCIÓN SALTADA',
        pt: 'AUTO-PROMOÇÃO PULADA',
      },
      interaction: {
        en: 'REMINDER SKIPPED',
        es: 'RECORDATORIO SALTADO',
        pt: 'LEMBRETE PULADO',
      },
      intro: {
        en: 'INTRO SKIPPED',
        es: 'INTRO SALTADA',
        pt: 'INTRO PULADA',
      },
      outro: {
        en: 'OUTRO SKIPPED',
        es: 'OUTRO SALTADA',
        pt: 'FINAL PULADO',
      },
      music_offtopic: {
        en: 'NON-MUSIC SKIPPED',
        es: 'NO-MÚSICA SALTADA',
        pt: 'OFF-TOPIC PULADO',
      },
    };

    const displayCategory = resolveDisplayCategory(category);
    const categoryKey = getCategoryEntry(CATEGORY_LABELS, displayCategory)
      ? displayCategory
      : 'sponsor';
    const langKey = isEs ? 'es' : isPt ? 'pt' : 'en';
    const label = CATEGORY_LABELS[categoryKey][langKey];
    const unskipText = isEs ? 'DESHACER' : isPt ? 'DESFAZER' : 'UNSKIP';

    toast.textContent = '';

    // Category Dot
    const catColor =
      getCategoryEntry(SPONSOR_CATEGORY_COLORS, displayCategory) ||
      SPONSOR_CATEGORY_COLORS.sponsor;
    const dot = document.createElement('span');
    dot.className = 'libertad-sponsor-toast-dot';
    dot.style.backgroundColor = catColor;
    dot.style.color = catColor;
    toast.appendChild(dot);

    // Skip Icon (Fast-forward)
    const iconSpan = document.createElement('span');
    iconSpan.className = 'libertad-sponsor-toast-icon';
    const skipSvg = document.createElementNS(SVG_NS, 'svg');
    skipSvg.setAttribute('viewBox', '0 0 24 24');
    skipSvg.setAttribute('fill', 'none');
    skipSvg.setAttribute('stroke', 'currentColor');
    skipSvg.setAttribute('stroke-width', '2.2');
    skipSvg.setAttribute('stroke-linecap', 'round');
    skipSvg.setAttribute('stroke-linejoin', 'round');

    const polygon = document.createElementNS(SVG_NS, 'polygon');
    polygon.setAttribute('points', '5 4 15 12 5 20 5 4');
    polygon.setAttribute('fill', 'currentColor');
    skipSvg.appendChild(polygon);

    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', '19');
    line.setAttribute('y1', '5');
    line.setAttribute('x2', '19');
    line.setAttribute('y2', '19');
    skipSvg.appendChild(line);

    iconSpan.appendChild(skipSvg);
    toast.appendChild(iconSpan);

    // Main Category Label
    const textSpan = document.createElement('span');
    textSpan.className = 'libertad-sponsor-toast-label';
    textSpan.textContent = label;
    toast.appendChild(textSpan);

    // Duration Badge
    if (
      seg &&
      typeof seg.start === 'number' &&
      typeof seg.end === 'number' &&
      seg.end > seg.start
    ) {
      const durationSec = Math.round(seg.end - seg.start);
      if (durationSec > 0) {
        const durationSpan = document.createElement('span');
        durationSpan.className = 'libertad-sponsor-toast-duration';
        durationSpan.textContent = `· ${durationSec}s`;
        toast.appendChild(durationSpan);
      }
    }

    // Unskip Button
    if (seg && typeof seg.start === 'number' && video) {
      const unskipBtn = document.createElement('button');
      unskipBtn.type = 'button';
      unskipBtn.className = 'libertad-sponsor-toast-unskip';

      const unskipSvg = document.createElementNS(SVG_NS, 'svg');
      unskipSvg.setAttribute('viewBox', '0 0 24 24');
      unskipSvg.setAttribute('fill', 'none');
      unskipSvg.setAttribute('stroke', 'currentColor');
      unskipSvg.setAttribute('stroke-width', '2.5');
      unskipSvg.setAttribute('stroke-linecap', 'round');
      unskipSvg.setAttribute('stroke-linejoin', 'round');

      const path1 = document.createElementNS(SVG_NS, 'path');
      path1.setAttribute('d', 'M3 7v6h6');
      unskipSvg.appendChild(path1);

      const path2 = document.createElementNS(SVG_NS, 'path');
      path2.setAttribute('d', 'M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13');
      unskipSvg.appendChild(path2);

      const unskipLabel = document.createElement('span');
      unskipLabel.textContent = unskipText;

      unskipBtn.appendChild(unskipSvg);
      unskipBtn.appendChild(unskipLabel);
      unskipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        unskipBtn.blur();
        if (toast.fadeTimeout) {
          clearTimeout(toast.fadeTimeout);
          toast.fadeTimeout = null;
        }
        if (toast.removeTimeout) {
          clearTimeout(toast.removeTimeout);
          toast.removeTimeout = null;
        }
        if (seg.uuid) ignoredSegmentUuids.add(seg.uuid);
        seekVideoPlayer(video, Math.max(0, seg.start - 0.2));
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(6px)';
        toast.removeTimeout = setTimeout(() => {
          toast.remove();
          toast.removeTimeout = null;
        }, 250);
      });
      toast.appendChild(unskipBtn);
    }

    toast.style.opacity = '1';
    toast.style.transform = 'translateY(0)';

    toast.fadeTimeout = setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      toast.removeTimeout = setTimeout(() => {
        toast.remove();
        toast.removeTimeout = null;
      }, 300);
    }, 4000);
  }

  function getMainPlayerContainer() {
    return (
      document.querySelector('#movie_player') ||
      document.querySelector('ytd-watch-flexy #movie_player') ||
      document.querySelector('ytd-watch-flexy') ||
      document.querySelector('.html5-video-player')
    );
  }

  function getMainPlayerProgressBar() {
    if (activeProgressBar?.isConnected) {
      return activeProgressBar;
    }
    const player = getMainPlayerContainer();
    if (!player) return null;
    const bar =
      player.querySelector('.ytp-progress-bar') ||
      player.querySelector('.ytp-progress-bar-container') ||
      document.querySelector('.ytp-progress-bar') ||
      document.querySelector('.ytp-progress-bar-container');
    activeProgressBar = bar || null;
    return bar;
  }

  function renderSponsorProgressBar() {
    const progressBar = getMainPlayerProgressBar();
    if (!progressBar) return;

    let container =
      (activeSponsorContainer?.isConnected ? activeSponsorContainer : null) ||
      progressBar.querySelector('.libertad-sponsor-bar-container');
    if (!currentSponsorSegments.length) {
      if (container) container.remove();
      activeSponsorContainer = null;
      lastRenderedSponsorKey = '';
      return;
    }

    if (isAdPlaying()) {
      if (container) container.remove();
      activeSponsorContainer = null;
      lastRenderedSponsorKey = '';
      return;
    }

    const video = getVideoElement();
    const liveDuration =
      video && Number.isFinite(video.duration) && video.duration > 0
        ? video.duration
        : 0;
    const duration = liveDuration || currentSponsorVideoDuration;

    if (!duration || duration <= 0) {
      return;
    }

    if (liveDuration > 0) {
      currentSponsorVideoDuration = liveDuration;
    }

    const renderKey = `${currentSponsorVideoId}_${duration}_${currentSponsorSegments.length}`;
    if (renderKey === lastRenderedSponsorKey && container) {
      activeSponsorContainer = container;
      return;
    }

    if (!container) {
      container = document.createElement('div');
      container.className = 'libertad-sponsor-bar-container';
      progressBar.appendChild(container);
    }
    activeSponsorContainer = container;

    container.textContent = '';
    for (const seg of currentSponsorSegments) {
      const startPercent = Math.max(
        0,
        Math.min(100, (seg.start / duration) * 100),
      );
      const endPercent = Math.max(0, Math.min(100, (seg.end / duration) * 100));
      const widthPercent = Math.max(0.2, endPercent - startPercent);

      const segmentEl = document.createElement('div');
      segmentEl.className = 'libertad-sponsor-bar-segment';
      segmentEl.style.left = `${startPercent.toFixed(3)}%`;
      segmentEl.style.width = `${widthPercent.toFixed(3)}%`;
      const category = String(seg.category || 'sponsor');
      const displayCategory = resolveDisplayCategory(category);
      segmentEl.style.backgroundColor =
        getCategoryEntry(SPONSOR_CATEGORY_COLORS, displayCategory) ||
        SPONSOR_CATEGORY_COLORS.sponsor;
      segmentEl.dataset.category = displayCategory;
      segmentEl.title = `${displayCategory.toUpperCase()} (${Math.round(seg.start)}s - ${Math.round(seg.end)}s)`;

      container.appendChild(segmentEl);
    }

    lastRenderedSponsorKey = renderKey;
  }

  function shouldSkipCategory(category, settings) {
    if (!settings?.skipSponsors) return false;
    if (category === 'outro') {
      return !!settings.sponsorSkipOutro;
    }
    if (category === 'intro' || category === 'preview') {
      return !!settings.sponsorSkipIntro;
    }
    if (category === 'interaction') {
      return settings.sponsorSkipInteraction !== false;
    }
    if (category === 'selfpromo') {
      return !!settings.sponsorSkipSelfpromo;
    }
    if (category === 'music_offtopic') {
      return !!settings.sponsorSkipMusicOfftopic;
    }
    return settings.sponsorSkipSponsors !== false;
  }

  function checkVideoSponsors(
    video,
    settings,
    knownActiveVid,
    adPlaying = isAdPlaying(),
  ) {
    const conf = settings || activeSponsorSettings;
    if (!conf?.skipSponsors || !currentSponsorSegments.length || !video) {
      return;
    }
    // Prevent seeking storm: never evaluate skips while media pipeline is actively seeking or programmatically skipping
    if (isProgrammaticSkip || video.seeking) {
      return;
    }
    // Defense in depth: never evaluate skips while an ad is on screen
    if (adPlaying) return;

    // Strict Guard: Never evaluate segments unless they verifiably match the active video
    const activeVid = knownActiveVid || getActiveVideoId();
    if (
      !activeVid ||
      !currentSponsorVideoId ||
      activeVid !== currentSponsorVideoId
    ) {
      return;
    }

    const currentTime = video.currentTime;
    for (const seg of currentSponsorSegments) {
      if (seg.uuid && ignoredSegmentUuids.has(seg.uuid)) {
        continue;
      }
      if (!shouldSkipCategory(seg.category, conf)) {
        continue;
      }
      if (currentTime >= seg.start - 0.1 && currentTime < seg.end - 0.1) {
        if (lastSkippedSegmentUuid === seg.uuid) {
          continue;
        }
        const didSeek = seekVideoPlayer(video, seg.end + 0.05, adPlaying);
        if (didSeek) {
          lastSkippedSegmentUuid = seg.uuid;
          showSponsorSkipToast(seg, video, conf);
        }
        break;
      }
    }
  }

  function handleVideoSeek(video) {
    if (!video || isProgrammaticSkip || isAdPlaying()) return;
    const activeVid = getActiveVideoId();
    if (
      !activeVid ||
      !currentSponsorVideoId ||
      activeVid !== currentSponsorVideoId
    ) {
      return;
    }
    const fromTime = lastKnownPlaybackTime;
    const toTime = video.currentTime;
    if (!Number.isFinite(fromTime) || !Number.isFinite(toTime)) return;

    if (toTime < fromTime) {
      for (const seg of currentSponsorSegments) {
        if (!seg.uuid) continue;
        // If the user rewound from at/after segment start into or right before the segment
        if (
          fromTime >= seg.start - 0.5 &&
          toTime >= seg.start - 1.0 &&
          toTime < seg.end
        ) {
          ignoredSegmentUuids.add(seg.uuid);
          dismissSponsorToast();
        } else if (
          toTime < Math.max(0, seg.start - 2.0) ||
          (seg.start <= 2.0 && toTime <= 0.5)
        ) {
          // If the user rewound well before the segment, re-arm it
          ignoredSegmentUuids.delete(seg.uuid);
          if (lastSkippedSegmentUuid === seg.uuid) {
            lastSkippedSegmentUuid = null;
          }
        }
      }
    } else {
      // Forward seek: if seeked well before a segment, ensure it is re-armed
      for (const seg of currentSponsorSegments) {
        if (!seg.uuid) continue;
        if (
          toTime < Math.max(0, seg.start - 2.0) ||
          (seg.start <= 2.0 && toTime <= 0.5)
        ) {
          ignoredSegmentUuids.delete(seg.uuid);
          if (lastSkippedSegmentUuid === seg.uuid) {
            lastSkippedSegmentUuid = null;
          }
        }
      }
    }
  }

  function bindVideoSponsorListener(settings) {
    if (settings) activeSponsorSettings = settings;
    if (window.location.pathname !== '/watch') return;
    const video = getVideoElement();
    if (!video) return;

    if (!video.dataset.libertadSponsorBound) {
      // The media element was replaced (fresh player instance): release the
      // previous binding before attaching to the new one.
      if (boundVideoElement && boundVideoElement !== video) {
        unbindVideoSponsorListener();
      }
      video.dataset.libertadSponsorBound = 'true';
      lastKnownPlaybackTime = video.currentTime || 0;
      let lastHeartbeatCheck = 0;
      let cachedActiveVid = null;
      let lastProgressBarCheck = 0;

      const onTimeUpdate = () => {
        lastKnownPlaybackTime = video.currentTime;
        const hasSegments = currentSponsorSegments.length > 0;
        // One ad probe per tick: the probe walks the ad overlay DOM and
        // forces visibility checks, and it used to run up to three times.
        const adPlaying = hasSegments ? isAdPlaying() : false;
        if (hasSegments && adPlaying) return;

        const now = Date.now();
        if (!cachedActiveVid || now - lastHeartbeatCheck > 2000) {
          lastHeartbeatCheck = now;
          cachedActiveVid = getActiveVideoId();
          if (
            cachedActiveVid &&
            currentSponsorVideoId &&
            cachedActiveVid !== currentSponsorVideoId
          ) {
            // Transition between videos detected in media playback heartbeat
            resetSponsorNavigation();
            updateSponsorSegments(activeSponsorSettings);
            return;
          }
        }

        checkVideoSponsors(
          video,
          activeSponsorSettings,
          cachedActiveVid,
          adPlaying,
        );
        if (
          hasSegments &&
          !activeSponsorContainer?.isConnected &&
          now - lastProgressBarCheck > 1000
        ) {
          lastProgressBarCheck = now;
          renderSponsorProgressBar();
        }
      };

      const onSeeking = () => {
        handleVideoSeek(video);
      };

      const onSeeked = () => {
        if (isProgrammaticSkip) {
          isProgrammaticSkip = false;
          if (programmaticSkipTimer) {
            clearTimeout(programmaticSkipTimer);
            programmaticSkipTimer = null;
          }
          lastKnownPlaybackTime = video.currentTime;
          return;
        }
        cachedActiveVid = getActiveVideoId();
        lastHeartbeatCheck = Date.now();
        handleVideoSeek(video);
        lastKnownPlaybackTime = video.currentTime;
        onTimeUpdate();
      };

      const onMediaTransition = () => {
        cachedActiveVid = getActiveVideoId();
        lastHeartbeatCheck = Date.now();
        if (
          cachedActiveVid &&
          currentSponsorVideoId &&
          cachedActiveVid !== currentSponsorVideoId
        ) {
          resetSponsorNavigation();
          updateSponsorSegments(activeSponsorSettings);
        }
      };

      const onDurationChange = () => {
        renderSponsorProgressBar();
      };

      const onLoadedMetadata = () => {
        renderSponsorProgressBar();
      };

      const onPlay = () => {
        renderSponsorProgressBar();
      };

      const onPlaying = () => {
        renderSponsorProgressBar();
        checkVideoSponsors(video, activeSponsorSettings);
      };

      boundVideoElement = video;
      boundVideoHandlers = {
        onTimeUpdate,
        onSeeking,
        onSeeked,
        onMediaTransition,
        onDurationChange,
        onLoadedMetadata,
        onPlay,
        onPlaying,
      };

      video.addEventListener('timeupdate', onTimeUpdate, { passive: true });
      video.addEventListener('seeking', onSeeking, { passive: true });
      video.addEventListener('seeked', onSeeked, { passive: true });
      video.addEventListener('loadstart', onMediaTransition, { passive: true });
      video.addEventListener('emptied', onMediaTransition, { passive: true });

      video.addEventListener('durationchange', onDurationChange, {
        passive: true,
      });
      video.addEventListener('loadedmetadata', onLoadedMetadata, {
        passive: true,
      });
      video.addEventListener('play', onPlay, { passive: true });
      video.addEventListener('playing', onPlaying, { passive: true });

      if (currentSponsorSegments.length > 0) {
        renderSponsorProgressBar();
      }
    }
  }

  // Schedules a bounded retry for a failed SponsorBlock lookup. The retry is
  // dropped when the feature gets disabled, the module is torn down, or the
  // user already moved to a different video.
  function scheduleSponsorRetry(videoId) {
    if (sponsorRetryTimer) return;
    if (sponsorRetryAttempts >= SPONSOR_RETRY_DELAYS.length) return;
    if (!moduleHydrated || !activeSponsorSettings?.skipSponsors) return;

    const delay = SPONSOR_RETRY_DELAYS[sponsorRetryAttempts];
    sponsorRetryAttempts++;
    sponsorRetryTimer = setTimeout(() => {
      sponsorRetryTimer = null;
      if (!moduleHydrated || !activeSponsorSettings?.skipSponsors) return;
      const activeVid = getActiveVideoId();
      if (activeVid && activeVid !== videoId) return;
      updateSponsorSegments(activeSponsorSettings);
    }, delay);
  }

  function clearSponsorRetry() {
    if (sponsorRetryTimer) {
      clearTimeout(sponsorRetryTimer);
      sponsorRetryTimer = null;
    }
    sponsorRetryAttempts = 0;
  }

  function updateSponsorSegments(settings) {
    if (settings) activeSponsorSettings = settings;
    if (!settings?.skipSponsors) {
      currentSponsorSegments = [];
      currentSponsorVideoDuration = 0;
      renderSponsorProgressBar();
      return;
    }

    if (window.location.pathname !== '/watch') {
      currentSponsorSegments = [];
      renderSponsorProgressBar();
      return;
    }

    const videoId = getActiveVideoId();
    if (!videoId) return;

    if (
      currentSponsorVideoId === videoId &&
      currentSponsorSegments.length > 0
    ) {
      renderSponsorProgressBar();
      return;
    }

    currentSponsorVideoId = videoId;
    currentSponsorSegments = [];
    currentSponsorVideoDuration = 0;
    lastSkippedSegmentUuid = null;
    lastRenderedSponsorKey = '';

    if (sponsorCache.has(videoId)) {
      const cached = sponsorCache.get(videoId);
      if (Array.isArray(cached)) {
        currentSponsorSegments = cached;
        renderSponsorProgressBar();
      }
      return;
    }

    if (!chrome.runtime?.id) return;

    try {
      chrome.runtime.sendMessage(
        { action: 'FETCH_SPONSORS', videoId },
        (res) => {
          if (
            !chrome.runtime?.id ||
            chrome.runtime.lastError ||
            !res ||
            !res.success
          ) {
            if (!res?.rateLimited) {
              // Transient failure: retry a couple of times before giving up.
              scheduleSponsorRetry(videoId);
            }
            return;
          }

          if (getActiveVideoId() !== videoId) return;

          // The feature may have been disabled while the request was in
          // flight. Drop the payload instead of re-enabling the overlay.
          if (!moduleHydrated || !activeSponsorSettings?.skipSponsors) {
            return;
          }

          const rawSegments = Array.isArray(res.data)
            ? res.data
            : Array.isArray(res.segments)
              ? res.segments
              : [];
          const parsed = rawSegments
            .filter((s) => s && typeof s === 'object')
            .map((s, index) => {
              const rawSegment = Array.isArray(s.segment) ? s.segment : [];
              const start = Number.isFinite(Number(rawSegment[0]))
                ? Number(rawSegment[0])
                : 0;
              const end = Number.isFinite(Number(rawSegment[1]))
                ? Number(rawSegment[1])
                : 0;
              const fallbackUuid = `seg_${videoId}_${index}_${start.toFixed(2)}_${end.toFixed(2)}`;
              return {
                uuid: s.UUID || s.uuid || fallbackUuid,
                // The payload is third-party data: a missing or malformed
                // category must not crash the progress bar renderer.
                category:
                  typeof s.category === 'string' && s.category
                    ? s.category
                    : 'sponsor',
                actionType: s.actionType || 'skip',
                start,
                end,
              };
            })
            .filter(
              (s) =>
                s.end > s.start && (!s.actionType || s.actionType === 'skip'),
            );

          sponsorCache.set(videoId, parsed);
          currentSponsorSegments = parsed;
          // A successful lookup ends the failure streak.
          clearSponsorRetry();

          const video = getVideoElement();
          if (
            !isAdPlaying() &&
            video &&
            Number.isFinite(video.duration) &&
            video.duration > 0
          ) {
            currentSponsorVideoDuration = video.duration;
          }

          renderSponsorProgressBar();
          if (video) {
            checkVideoSponsors(video, activeSponsorSettings);
          }
        },
      );
    } catch (_) {
      // Fail silently on transient runtime errors without poisoning the local
      // cache, but give the lookup a couple of chances to recover.
      scheduleSponsorRetry(videoId);
    }
  }

  const sponsorsModule = {
    name: 'sponsors',

    init(settings, ctx) {
      moduleHydrated = !(ctx && ctx.hydrated === false);
      activeSponsorSettings = settings;
      if (
        moduleHydrated &&
        settings?.skipSponsors &&
        window.location.pathname === '/watch'
      ) {
        updateSponsorSegments(settings);
        bindVideoSponsorListener(settings);
      }
    },

    onNavigate(_url, settings, phase) {
      activeSponsorSettings = settings;
      if (phase === 'start') {
        resetSponsorNavigation();
      } else if (
        moduleHydrated &&
        (phase === 'finish' || phase === 'mutation')
      ) {
        if (settings?.skipSponsors && window.location.pathname === '/watch') {
          updateSponsorSegments(settings);
          bindVideoSponsorListener(settings);
        }
      }
    },

    onSettingsChange(newSettings, changes) {
      moduleHydrated = true;
      activeSponsorSettings = newSettings;
      const isSponsorToggleChanged =
        !changes ||
        Object.keys(changes).some(
          (k) => k.startsWith('skipSponsors') || k.startsWith('sponsorSkip'),
        );

      if (isSponsorToggleChanged) {
        if (!newSettings?.skipSponsors) {
          resetSponsorNavigation();
        } else if (window.location.pathname === '/watch') {
          updateSponsorSegments(newSettings);
          bindVideoSponsorListener(newSettings);
          renderSponsorProgressBar();
        }
      }
    },

    onDomMutation(settings) {
      if (!moduleHydrated) return;
      if (!settings?.skipSponsors) return;
      if (window.location.pathname !== '/watch') return;

      const activeVid = getActiveVideoId();
      if (!activeVid) return;

      if (activeVid !== currentSponsorVideoId) {
        updateSponsorSegments(settings);
      }

      bindVideoSponsorListener(settings);

      if (
        currentSponsorSegments.length > 0 &&
        !activeSponsorContainer?.isConnected
      ) {
        renderSponsorProgressBar();
      }
    },

    destroy() {
      moduleHydrated = false;
      unbindVideoSponsorListener();
      resetSponsorNavigation();
      activeSponsorSettings = null;
    },
  };

  // Self-register in the plugin engine
  if (typeof globalThis.Libertad.registerModule === 'function') {
    globalThis.Libertad.registerModule('sponsors', sponsorsModule);
  }
})();
