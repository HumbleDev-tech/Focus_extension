/**
 * Libertad - Style Engine
 * Injects dynamic CSS rules and adjusts YouTube layout dimensions.
 */

globalThis.Libertad = globalThis.Libertad || {};

(function () {
  'use strict';

  const STYLE_ID = 'libertad-focus-styles';

  // Hydration state of the player-facing half of this module.
  //
  // The bootstrap pass runs before the settings have been read, so it still
  // carries the default preset: the user may have the opposite setting.
  // Clicking the native autoplay toggle, collapsing the native chat and
  // resizing the player are player state changes, so they must wait for the
  // hydrated pass (AGENTS.md: only reversible, FOUC-critical work is allowed
  // before the settings have been consulted).
  //
  // The DOM tagging done by applyStyles/cleanExplore/cleanWatchPlay is
  // reversible and stays enabled during the bootstrap pass.
  let moduleHydrated = true;

  // Build high-efficiency CSS rules based on settings
  function buildStylesheet(settings) {
    const rules = [];

    // Base utility rules for zero-overhead, declarative DOM hiding
    rules.push(`
      .libertad-force-hide {
        display: none !important;
      }
    `);

    // Home feed
    if (settings.hideHomeFeed) {
      rules.push(`
        /* Suppress home feed recommendation items and skeletons */
        ytd-browse[page-subtype="home"] #contents,
        ytd-browse[page-subtype="home"] #chips-wrapper,
        ytd-browse[page-subtype="home"] ytd-rich-grid-renderer,
        ytd-browse[page-subtype="home"] #home-page-skeleton,
        ytd-browse[page-subtype="home"] [id*="skeleton"],
        ytd-browse[page-subtype="home"] .ytd-ghost-grid {
          display: none !important;
        }

        /* Strictly ensure inactive or hidden browse pages never force display or disrupt watch view */
        ytd-browse[hidden],
        ytd-browse[page-subtype="home"][hidden],
        #page-manager > ytd-browse[hidden] {
          display: none !important;
        }

        /* Center Zen card ONLY on active, visible home feed */
        ytd-browse[page-subtype="home"]:not([hidden]) {
          display: flex !important;
          flex-direction: column !important;
          align-items: center !important;
          width: 100% !important;
        }
        ytd-browse[page-subtype="home"]:not([hidden]) ytd-two-column-browse-results-renderer {
          width: 100% !important;
          max-width: 100% !important;
          display: flex !important;
          flex-direction: column !important;
          align-items: center !important;
          justify-content: center !important;
          margin: 0 auto !important;
          padding: 0 !important;
        }
        ytd-browse[page-subtype="home"]:not([hidden]) #primary {
          width: 100% !important;
          max-width: 100% !important;
          margin: 0 auto !important;
          display: flex !important;
          flex-direction: column !important;
          align-items: center !important;
          justify-content: center !important;
          float: none !important;
          padding: 0 !important;
        }
        ytd-browse[page-subtype="home"]:not([hidden]) #secondary {
          display: none !important;
        }
      `);
    }

    // Related / Sidebar
    if (settings.hideSidebar) {
      rules.push(`
        #secondary.ytd-watch-flexy,
        #secondary-inner.ytd-watch-flexy,
        #related.ytd-watch-flexy,
        #related,
        ytd-watch-flexy #related,
        ytd-watch-next-secondary-results-renderer {
          display: none !important;
        }

        ytd-watch-flexy:not([theater]):not([fullscreen]) {
          --ytd-watch-flexy-sidebar-width: 0px !important;
          --ytd-watch-flexy-sidebar-min-width: 0px !important;
          --ytd-watch-flexy-fixed-side-menu-width: 0px !important;
          --ytd-watch-flexy-side-menu-margin: 0px !important;
          --ytd-watch-flexy-space-between-player-and-sidebar: 0px !important;
        }

        ytd-watch-flexy:not([theater]):not([fullscreen]) #columns.ytd-watch-flexy {
          width: 100% !important;
          max-width: 1100px !important;
          margin: 0 auto !important;
          justify-content: center !important;
        }

        ytd-watch-flexy:not([theater]):not([fullscreen]) #primary.ytd-watch-flexy {
          max-width: 1100px !important;
          width: 100% !important;
          margin: 0 auto !important;
          padding-right: 0 !important;
        }

        ytd-watch-flexy:not([theater]):not([fullscreen]) #player-container-outer.ytd-watch-flexy,
        ytd-watch-flexy:not([theater]):not([fullscreen]) #player-container.ytd-watch-flexy {
          max-width: 100% !important;
          min-width: 0 !important;
        }
      `);
    }

    // Comments
    if (settings.hideComments) {
      rules.push(`
        #comments,
        ytd-comments,
        ytd-engagement-panel-section-list-renderer[target-id*="comments"],
        ytd-engagement-panel-section-list-renderer:has(#comments),
        #engagement-panel-comments-section {
          display: none !important;
        }
      `);
    }

    // Shorts (Shelves, sidebars, header/navigation links, channel tabs, and shorts player)
    if (settings.hideShorts) {
      rules.push(`
        /* Channel Shorts Tab */
        yt-tab-shape[tab-title="Shorts" i],
        yt-tab-group-shape yt-tab-shape[tab-title="Shorts" i],
        ytd-tabbed-page-header yt-tab-shape[tab-title="Shorts" i],
        yt-tab-shape:has(div[aria-label*="Shorts" i]),
        yt-tab-shape:has(a[href*="/shorts"]),
        tp-yt-paper-tab:has(a[href*="/shorts"]),
        tp-yt-paper-tab:has([title*="Shorts" i]),

        /* Shelves and Containers */
        ytd-reel-shelf-renderer,
        ytd-rich-shelf-renderer[is-shorts],
        grid-shelf-view-model:has(ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, a[href*="/shorts/"]),
        ytd-shelf-renderer:has(ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, a[href*="/shorts/"]),
        ytd-rich-section-renderer:has(ytd-reel-shelf-renderer),
        ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
        ytd-rich-section-renderer:has(grid-shelf-view-model ytm-shorts-lockup-view-model, grid-shelf-view-model ytm-shorts-lockup-view-model-v2, grid-shelf-view-model a[href*="/shorts/"]),

        /* Navigation Drawer & Guide */
        ytd-guide-entry-renderer:has(a[title*="Shorts" i]),
        ytd-guide-entry-renderer:has(a[href*="/shorts"]),
        ytd-mini-guide-entry-renderer[aria-label*="Shorts" i],
        ytd-mini-guide-entry-renderer:has(a[href*="/shorts"]),
        yt-list-item-view-model:has(a[href*="/shorts"]),
        a[title="Shorts"],

        /* Modern Shorts Lockup & Feeds/Search/Channel Grid Cards (Consolidated single-pass :has matching) */
        ytm-shorts-lockup-view-model,
        ytm-shorts-lockup-view-model-v2,
        ytd-rich-item-renderer:has(ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2),
        ytd-rich-item-renderer:has(a[href*="/shorts/"]:is(#thumbnail, #video-title-link)),
        ytd-video-renderer:has(a[href*="/shorts/"]:is(#thumbnail, #video-title-link, #video-title)),
        ytd-grid-video-renderer:has(a[href*="/shorts/"]:is(#thumbnail, #video-title)),
        ytd-compact-video-renderer:has(a#thumbnail[href*="/shorts/"]),
        yt-lockup-view-model:has(a[href*="/shorts/"]),
        ytd-reel-item-renderer,

        /* Standalone Player */
        ytd-shorts,
        #shorts-container,
        ytd-reel-video-renderer,

        /* Individual Shorts Filter Chip (Home Feeds, Search, and Related Sidebar) */
        [data-libertad-shorts-chip="true"],
        yt-chip-cloud-chip-renderer[data-libertad-shorts-chip="true"],
        yt-chip-cloud-chip-view-model[data-libertad-shorts-chip="true"],
        chip-shape[data-libertad-shorts-chip="true"],
        yt-chip-shape[data-libertad-shorts-chip="true"],
        yt-chip-cloud-chip-renderer:has([title="Shorts" i]),
        yt-chip-cloud-chip-renderer:has([title="#Shorts" i]),
        yt-chip-cloud-chip-renderer:has([aria-label^="Shorts" i]),
        yt-chip-cloud-chip-renderer:has([aria-label^="#Shorts" i]),
        yt-chip-cloud-chip-view-model:has([title="Shorts" i]),
        yt-chip-cloud-chip-view-model:has([title="#Shorts" i]),
        yt-chip-cloud-chip-view-model:has([aria-label^="Shorts" i]),
        yt-chip-cloud-chip-view-model:has([aria-label^="#Shorts" i]),
        chip-shape:has([aria-label^="Shorts" i]),
        chip-shape:has([aria-label^="#Shorts" i]),
        chip-shape:has([title="Shorts" i]),
        chip-shape:has([title="#Shorts" i]),
        yt-chip-shape:has([aria-label^="Shorts" i]),
        yt-chip-shape:has([aria-label^="#Shorts" i]),
        yt-chip-shape:has([title="Shorts" i]),
        yt-chip-shape:has([title="#Shorts" i]),
        yt-chip-cloud-chip-renderer:has(a[href*="/shorts"]) {
          display: none !important;
        }
      `);
    }

    // Video Endscreens & Cards
    if (settings.hideEndScreens) {
      rules.push(`
        .ytp-ce-element,
        .ytp-endscreen-content,
        .ytp-cards-teaser,
        .ytp-cards-button {
          display: none !important;
        }
      `);
    }

    // Voice Search Microphone (Strictly scoped to masthead and searchbox)
    if (settings.hideVoiceSearch) {
      rules.push(`
        #voice-search-button,
        ytd-searchbox #voice-search-button,
        yt-searchbox #voice-search-button,
        ytd-masthead #voice-search-button,
        ytd-voice-search-dialog-renderer,
        ytd-masthead [class*="VoiceSearchButton"],
        ytd-masthead [class*="voice-search-button"],
        ytd-masthead [class*="voiceSearch"],
        ytd-masthead yt-icon-button:has(yt-icon[icon*="mic"]),
        ytd-masthead yt-icon-button:has(yt-icon[icon*="voice"]),
        ytd-masthead yt-button-shape:has(yt-icon[icon*="mic"]),
        ytd-masthead button:has(yt-icon[icon*="mic"]),
        ytd-masthead yt-icon-button:has([aria-label*="voice" i]),
        ytd-masthead yt-icon-button:has([aria-label*="voz" i]),
        ytd-masthead button[aria-label*="voice" i],
        ytd-masthead button[aria-label*="voz" i],
        ytd-masthead button[title*="voice" i],
        ytd-masthead button[title*="voz" i] {
          display: none !important;
        }
      `);
    }

    // Create / Upload Button in Masthead
    if (settings.hideCreateButton) {
      rules.push(`
        ytd-masthead ytd-topbar-menu-button-renderer:has(yt-icon[icon*="create"]),
        ytd-masthead ytd-topbar-menu-button-renderer:has(yt-icon[icon*="add_video"]),
        ytd-masthead #buttons > :has(yt-icon[icon*="create"]),
        ytd-masthead #buttons > :has(yt-icon[icon*="add_video"]),
        ytd-masthead yt-button-shape:has(yt-icon[icon*="create"]),
        ytd-masthead yt-button-view-model:has(yt-icon[icon*="create"]),
        ytd-masthead ytd-button-renderer:has([aria-label*="create" i]),
        ytd-masthead yt-button-view-model:has([aria-label*="create" i]),
        ytd-masthead yt-button-shape:has([aria-label*="create" i]),
        ytd-masthead ytd-button-renderer:has([aria-label*="crear" i]),
        ytd-masthead yt-button-view-model:has([aria-label*="crear" i]),
        ytd-masthead yt-button-shape:has([aria-label*="crear" i]),
        ytd-masthead ytd-button-renderer:has([aria-label*="criar" i]),
        ytd-masthead yt-button-view-model:has([aria-label*="criar" i]),
        ytd-masthead yt-button-shape:has([aria-label*="criar" i]),
        ytd-masthead ytd-topbar-menu-button-renderer:has([aria-label*="create" i]),
        ytd-masthead ytd-topbar-menu-button-renderer:has([aria-label*="crear" i]),
        ytd-masthead ytd-topbar-menu-button-renderer:has([aria-label*="criar" i]) {
          display: none !important;
        }
      `);
    }

    // Notification Bell in Masthead
    if (settings.hideNotifications) {
      rules.push(`
        ytd-notification-topbar-button-renderer,
        notification-topbar-button-view-model,
        ytd-masthead yt-icon-button:has(yt-icon[icon*="bell"]),
        ytd-masthead yt-button-shape:has(yt-icon[icon*="bell"]),
        ytd-masthead [id*="notification-preference"],
        ytd-masthead #notification-button,
        ytd-masthead [aria-label*="notification" i],
        ytd-masthead yt-icon-button:has([aria-label*="notif" i]) {
          display: none !important;
        }
      `);
    }

    // Google Account Avatar / Profile Picture in Masthead
    if (settings.hideAccountAvatar) {
      rules.push(`
        ytd-masthead #avatar-btn,
        ytd-masthead button#avatar-btn,
        ytd-masthead ytd-topbar-menu-button-renderer:has(#avatar-btn),
        ytd-masthead ytd-topbar-menu-button-renderer:has(yt-img-shadow#avatar),
        ytd-masthead ytd-topbar-menu-button-renderer:has(yt-avatar-shape),
        ytd-masthead yt-img-shadow#avatar,
        ytd-masthead yt-avatar-shape,
        ytd-masthead #end #buttons > :last-child:has(yt-img-shadow#avatar) {
          display: none !important;
        }
      `);
    }

    // Ask AI Assistant Button & AI Video Summaries (Scoped to watch metadata, search summaries, and conversational AI elements)
    if (settings.hideAskAi) {
      rules.push(`
        ytd-conversational-ai-view-model,
        conversational-ai-button-view-model,
        watch-metadata-view-model conversational-ai-button-view-model,
        [component-id*="conversational_ai"],
        [target-id*="conversational"],
        #conversational-ai,
        ytd-expandable-metadata-renderer[has-video-summary],
        ytd-expandable-metadata-renderer:has(:is(#video-summary, ytd-video-summary-renderer, [component-id*="video_summary" i], [target-id*="video-summary" i], yt-icon[icon*="sparkle"])),
        ytd-video-summary-renderer,
        #video-summary,
        [component-id*="video_summary" i],
        [target-id*="video-summary" i],
        .ytdTalkToRecsFlowRendererFlowContent,
        :is(ytd-watch-metadata, watch-metadata-view-model, #actions) :is(yt-button-view-model, yt-button-shape, ytd-button-renderer):has(
          :is(
            yt-icon[icon*="sparkle"],
            [aria-label*="ask" i],
            [aria-label*="pregunt" i],
            [aria-label*="pergunt" i],
            [aria-label*="demander" i],
            [aria-label*="fragen" i],
            [aria-label*="chiedi" i]
          )
        ) {
          display: none !important;
        }
      `);
    }

    // Promotional Premium Download Button (Scoped strictly to watch metadata and overflow menus)
    if (settings.hideDownload) {
      rules.push(`
        download-button-view-model,
        ytd-download-button-renderer,
        watch-metadata-view-model download-button-view-model,
        :is(ytd-watch-metadata, watch-metadata-view-model, #actions) :is(yt-button-view-model, yt-button-shape, ytd-button-renderer):has(
          :is(
            yt-icon[icon*="download"],
            a[href*="premium"],
            [aria-label*="download" i],
            [aria-label*="descarg" i],
            [aria-label*="baixar" i],
            [aria-label*="télécharger" i],
            [aria-label*="herunterladen" i],
            [aria-label*="scarica" i]
          )
        ),
        :is(ytd-menu-service-item-renderer, ytd-menu-navigation-item-renderer, tp-yt-paper-item, yt-list-item-view-model):has(
          :is(
            yt-icon[icon*="download"],
            a[href*="premium"],
            [aria-label*="download" i],
            [aria-label*="descarg" i],
            [aria-label*="baixar" i],
            [aria-label*="télécharger" i],
            [aria-label*="herunterladen" i],
            [aria-label*="scarica" i]
          )
        ) {
          display: none !important;
        }
      `);
    }

    // Thanks, Clips, and Remix Buttons (Scoped strictly to watch metadata)
    if (settings.hideThanksClips) {
      rules.push(`
        :is(ytd-watch-metadata, watch-metadata-view-model, #actions) :is(yt-button-view-model, yt-button-shape, ytd-button-renderer, button):has(
          :is(
            yt-icon[icon*="super-thanks"],
            yt-icon[icon*="clip"],
            yt-icon[icon*="remix"],
            [aria-label*="thank" i],
            [aria-label*="gracia" i],
            [aria-label*="valeu" i],
            [aria-label*="merci" i],
            [aria-label*="dank" i],
            [aria-label*="grazie" i],
            [aria-label*="clip" i],
            [aria-label*="remix" i]
          )
        ) {
          display: none !important;
        }
      `);
    }

    // Hype Button & Hype Points Metric
    if (settings.hideHype) {
      rules.push(`
        hype-button-view-model,
        ytd-hype-button-renderer,
        watch-metadata-view-model hype-button-view-model,
        [component-id*="hype" i],
        [target-id*="hype" i],
        [data-libertad-hype="true"],
        :is(#actions, #top-level-buttons-computed, #flexible-item-buttons, ytd-watch-metadata ytd-menu-renderer, watch-metadata-view-model ytd-menu-renderer) :is(yt-button-view-model, button-view-model, yt-button-shape, ytd-button-renderer, button):has(
          :is(
            yt-icon[icon*="hype" i],
            [aria-label*="hype" i],
            [title*="hype" i],
            [aria-label*="impulsar" i],
            [aria-label*="ハイプ"]
          )
        ),
        :is(#actions, #top-level-buttons-computed, #flexible-item-buttons, ytd-watch-metadata ytd-menu-renderer, watch-metadata-view-model ytd-menu-renderer) button:is(
          [aria-label*="hype" i],
          [title*="hype" i],
          [aria-label*="impulsar" i],
          [aria-label*="ハイプ"]
        ),
        :is(ytd-menu-service-item-renderer, ytd-menu-navigation-item-renderer, ytd-menu-popup-renderer yt-list-item-view-model, ytd-menu-popup-renderer tp-yt-paper-item):has(
          :is(
            yt-icon[icon*="hype" i],
            [aria-label*="hype" i],
            [title*="hype" i],
            [aria-label*="impulsar" i],
            [aria-label*="ハイプ"]
          )
        ),
        ytd-factoid-renderer:has([aria-label*="hype" i]),
        ytd-factoid-renderer:has([title*="hype" i]) {
          display: none !important;
        }
      `);
    }

    // Share Button (Scoped strictly to watch metadata)
    if (settings.hideShare) {
      rules.push(`
        share-button-view-model,
        ytd-share-target-renderer,
        watch-metadata-view-model share-button-view-model,
        :is(ytd-watch-metadata, watch-metadata-view-model, #actions) :is(yt-button-view-model, yt-button-shape, ytd-button-renderer):has(
          :is(
            yt-icon[icon*="share"],
            [aria-label*="share" i],
            [aria-label*="compart" i],
            [aria-label*="partager" i],
            [aria-label*="teilen" i],
            [aria-label*="condividi" i]
          )
        ) {
          display: none !important;
        }
      `);
    }

    // Channel Memberships / Join Button
    if (settings.hideJoinButton) {
      rules.push(`
        #sponsor-button,
        ytd-sponsor-button-renderer,
        sponsor-button-view-model,
        watch-metadata-view-model sponsor-button-view-model,
        :is(ytd-watch-metadata, watch-metadata-view-model, #actions) :is(yt-button-view-model, yt-button-shape, ytd-button-renderer):has(
          :is(
            yt-icon[icon*="sponsor"],
            [aria-label*="unirse" i],
            [aria-label*="join" i],
            [aria-label*="membro" i],
            [aria-label*="rejoindre" i],
            [aria-label*="mitglied" i]
          )
        ),
        ytd-watch-metadata #sponsor-button {
          display: none !important;
        }
      `);
    }

    // Merchandise, Shopping & Products Shelves
    if (settings.hideMerchShelf) {
      rules.push(`
        ytd-merch-shelf-renderer,
        merch-shelf-view-model,
        ytd-shopping-item-card-list-renderer,
        ytd-vertical-product-shelf-renderer,
        ytd-rich-shelf-renderer:has(ytd-shopping-item-card-list-renderer),
        ytd-engagement-panel-section-list-renderer[target-id*="shopping"],
        ytd-engagement-panel-section-list-renderer:has(#shopping),
        #shopping-panel,
        [target-id*="shopping"],
        [target-id*="merch"],
        ytd-product-shelf-renderer {
          display: none !important;
        }
      `);
    }

    // Members-Only Videos (Feeds, Subscriptions, Search, Channels, and Related Sidebar)
    if (settings.hideMembersOnly) {
      rules.push(`
        [data-libertad-members-only="true"],
        :is(ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer, yt-lockup-view-model, ytd-playlist-video-renderer):has(
          :is(
            .badge-style-type-members-only,
            ytd-badge-supported-renderer[aria-label*="members only" i],
            ytd-badge-supported-renderer[aria-label*="solo para miembros" i],
            ytd-badge-supported-renderer[aria-label*="somente para membros" i],
            ytd-badge-supported-renderer[aria-label*="apenas para membros" i]
          )
        ) {
          display: none !important;
        }
      `);
    }

    // Save / Add to Playlist Button
    if (settings.hideSave) {
      rules.push(`
        /* Watch Metadata Top-level (Modern & Legacy) */
        :is(ytd-watch-metadata, watch-metadata-view-model, #actions) :is(yt-button-view-model, yt-button-shape, ytd-button-renderer, button):has(
          :is(
            yt-icon[icon*="playlist-add"],
            yt-icon[icon*="bookmark"],
            [aria-label*="save" i],
            [aria-label*="guardar" i],
            [aria-label*="salvar" i],
            [aria-label*="playlist" i],
            [aria-label*="enregistrer" i],
            [aria-label*="speichern" i],
            [aria-label*="salva" i],
            [title*="save" i],
            [title*="guardar" i],
            [title*="salvar" i],
            [title*="playlist" i]
          )
        ),

        /* Overflow Menu when items don't fit horizontally */
        :is(ytd-menu-service-item-renderer, ytd-menu-navigation-item-renderer, ytd-menu-popup-renderer yt-list-item-view-model, ytd-menu-popup-renderer tp-yt-paper-item):has(
          :is(
            yt-icon[icon*="playlist-add"],
            yt-icon[icon*="bookmark"],
            [aria-label*="save" i],
            [aria-label*="guardar" i],
            [aria-label*="salvar" i],
            [aria-label*="playlist" i],
            [aria-label*="enregistrer" i],
            [aria-label*="speichern" i],
            [title*="save" i],
            [title*="guardar" i],
            [title*="salvar" i],
            [title*="playlist" i]
          )
        ) {
          display: none !important;
        }
      `);
    }

    // Like & Dislike Social Block
    if (settings.hideLikeDislike) {
      rules.push(`
        segmented-like-dislike-button-view-model,
        ytd-segmented-like-dislike-button-renderer,
        #top-level-buttons-computed > segmented-like-dislike-button-view-model,
        #top-level-buttons-computed > ytd-segmented-like-dislike-button-renderer,
        #segmented-like-button,
        #segmented-dislike-button,
        like-button-view-model,
        dislike-button-view-model,
        #like-button,
        #dislike-button,
        ytd-like-button-renderer,
        ytd-toggle-button-renderer:has(#like-button),
        ytd-toggle-button-renderer:has(#dislike-button),
        reel-action-bar-view-model #like-button,
        reel-action-bar-view-model #dislike-button,
        reel-action-bar-view-model like-button-view-model,
        reel-action-bar-view-model dislike-button-view-model,
        ytd-reel-player-overlay-renderer #like-button,
        ytd-reel-player-overlay-renderer #dislike-button,
        ytd-reel-player-overlay-renderer like-button-view-model,
        ytd-reel-player-overlay-renderer dislike-button-view-model,
        ytm-like-button-renderer,
        ytm-segmented-like-dislike-button-renderer {
          display: none !important;
        }
      `);
    }

    // Channel Subscriber Count
    if (settings.hideSubscriberCount) {
      rules.push(`
        #owner-sub-count,
        ytd-video-owner-renderer #owner-sub-count,
        yt-formatted-string#owner-sub-count {
          display: none !important;
        }
      `);
    }

    // Channel Subscribe Button
    if (settings.hideSubscribeButton) {
      rules.push(`
        #subscribe-button,
        #subscribe-button-shape,
        ytd-subscribe-button-renderer,
        subscribe-button-view-model,
        ytd-watch-metadata subscribe-button-view-model,
        ytd-channel-header-renderer subscribe-button-view-model,
        ytd-c4-tabbed-header-renderer subscribe-button-view-model {
          display: none !important;
        }
      `);
    }

    // Video Views Count & Upload Date
    if (settings.hideViewsDate) {
      rules.push(`
        #info-container.ytd-watch-info-text,
        ytd-watch-info-text #info-container,
        #view-count.ytd-video-view-count-renderer,
        watch-metadata-view-model #view-count,
        watch-metadata-view-model #date,
        watch-metadata-view-model .view-count,
        #description-inner #info-container,
        #description-inline-expander #info-container,
        ytd-text-inline-expander #info-container {
          display: none !important;
        }
      `);
    }

    // 3-Dots Overflow Menu & Report Actions (Action Bar More actions button + Report option)
    if (settings.hideMoreActions) {
      rules.push(`
        :is(ytd-watch-metadata, watch-metadata-view-model, #actions) ytd-menu-renderer > yt-icon-button.dropdown-trigger,
        :is(ytd-watch-metadata, watch-metadata-view-model, #actions) ytd-menu-renderer > yt-button-shape,
        :is(ytd-watch-metadata, watch-metadata-view-model, #actions) ytd-menu-renderer #top-level-buttons-computed ~ :is(yt-button-shape, yt-icon-button, ytd-button-renderer),
        :is(ytd-watch-metadata, watch-metadata-view-model, #actions) :is(yt-icon-button, button, yt-button-shape):has(
          :is(
            [aria-label*="más acciones" i],
            [aria-label*="more actions" i],
            [aria-label*="otras acciones" i],
            [aria-label*="mais ac" i],
            [aria-label*="plus d'actions" i],
            [aria-label*="weitere aktionen" i]
          )
        ),
        :is(ytd-menu-service-item-renderer, ytd-menu-popup-renderer tp-yt-paper-item, ytd-menu-popup-renderer yt-list-item-view-model):has(
          :is(
            yt-icon[icon*="report"],
            yt-icon[icon*="flag"],
            [aria-label*="report" i],
            [aria-label*="denunciar" i],
            [aria-label*="notificar" i],
            [aria-label*="signaler" i],
            [aria-label*="melden" i]
          )
        ) {
          display: none !important;
        }
      `);
    }

    // Autoplay Player Switch
    if (settings.hideAutoplay) {
      rules.push(`
        .ytp-autonav-toggle-button-container,
        .ytp-button[data-tooltip-target-id*="autonav"],
        .ytp-autonav-toggle-button {
          display: none !important;
        }
      `);
    }

    // Up Next Countdown Screen
    if (settings.hideUpNext) {
      rules.push(`
        .ytp-upnext,
        .ytp-upnext-autoplay-icon,
        .ytp-upnext-container {
          display: none !important;
        }
      `);
    }

    // Video Player Channel Watermark
    if (settings.hideWatermark) {
      rules.push(`
        .annotation-type-custom.iv-branding,
        .iv-branding,
        .ytp-featured-watermark {
          display: none !important;
        }
      `);
    }

    // Paid Promotion Banner Overlay
    if (settings.hidePaidPromo) {
      rules.push(`
        .ytp-paid-content-overlay {
          display: none !important;
        }
      `);
    }

    // Miniplayer Button in Player Controls
    if (settings.hideMiniplayer) {
      rules.push(`
        .ytp-miniplayer-button {
          display: none !important;
        }
      `);
    }

    // Play on TV (Remote Control / Cast Button and Overlays)
    if (settings.hidePlayOnTv) {
      rules.push(`
        .ytp-remote-button,
        button[data-tooltip-target-id="ytp-remote-button"],
        .ytp-button.ytp-remote-button,
        ytd-remote-control-panel-renderer,
        .ytp-remote-dialog,
        .ytp-remote-control-overlay,
        yt-remote-control-panel-renderer {
          display: none !important;
        }
      `);
    }

    // Subtitles / Closed Captions (CC) Button & Overlays
    if (settings.hideSubtitles) {
      rules.push(`
        .ytp-subtitles-button,
        button[data-tooltip-target-id="ytp-subtitles-button"],
        .ytp-subtitles-button-icon,
        #ytp-caption-window-container,
        .caption-window,
        .ytp-caption-window-bottom,
        .ytp-caption-window-rollup {
          display: none !important;
        }
      `);
    }

    // Fullscreen Quick Actions (Floating social overlay: Like, Dislike, Comments, Share, and 3-Dots)
    if (settings.hideFullscreenActions) {
      rules.push(`
        .ytp-fullscreen-quick-actions,
        .ytPlayerQuickActionButtonsHost,
        .ytPlayerQuickActionButtonsHostDisableBackdropFilter,
        .ytPlayerQuickActionButtonsHostCompactControls,
        yt-player-quick-action-buttons,
        .ytp-quick-actions,
        .html5-video-player .ytp-fullscreen-quick-actions,
        .html5-video-player yt-player-quick-action-buttons,
        .html5-video-player .ytp-quick-actions,
        ytd-watch-flexy[fullscreen] .ytp-fullscreen-quick-actions,
        ytd-watch-flexy[fullscreen] yt-player-quick-action-buttons,
        ytd-watch-flexy[fullscreen] .ytPlayerQuickActionButtonsHost {
          display: none !important;
        }
      `);
    }

    // Search and Feed Filter Chips
    if (settings.hideFilterChips) {
      rules.push(`
        ytd-feed-filter-chip-bar-renderer,
        #chips-wrapper.ytd-feed-filter-chip-bar-renderer,
        ytd-feed-filter-chip-bar-renderer iron-selector#chips {
          display: none !important;
        }
      `);
    }

    // Left Drawer Explore Section
    if (settings.hideExplore) {
      rules.push(`
        /* Full Explore Section in Navigation Drawer (Structural & Language-Independent) */
        ytd-guide-section-renderer[data-libertad-explore="true"],
        ytd-guide-section-renderer:has(a:is([href*="/feed/explore"], [href*="/feed/trending"], [href*="/gaming"], [href*="/playables"], [href*="/podcasts"], [href*="/feed/storefront"], [href*="/shopping"])):not(:has(a:is([href="/"], [href*="/feed/subscriptions"], [href*="/feed/you"], [href*="premium"]))),
        ytd-guide-section-renderer:has(#guide-section-title [href*="/feed/explore"]),
        ytd-guide-section-renderer:has(#guide-section-title [href*="/feed/trending"]),

        /* Individual Explore Entries in Guide */
        ytd-guide-entry-renderer:has(a[href*="/feed/explore"]),
        ytd-guide-entry-renderer:has(a[href*="/feed/trending"]),
        ytd-guide-entry-renderer:has(a[href*="/gaming"]),
        ytd-guide-entry-renderer:has(a[href*="/playables"]),
        ytd-guide-entry-renderer:has(a[href*="/podcasts"]),
        ytd-guide-entry-renderer:has(a[href*="/feed/podcasts"]),
        ytd-guide-entry-renderer:has(a[href*="/feed/storefront"]),
        ytd-guide-entry-renderer:has(a[href*="/shopping"]),
        ytd-guide-entry-renderer:has(a[href*="/movies"]),
        ytd-guide-entry-renderer:has(a[href*="/courses"]),
        ytd-guide-entry-renderer:has(a[href*="/feed/courses_destination"]),
        ytd-guide-entry-renderer:has(a[href*="/channel/UCEgdi0XIXXZ-qJOFPf4JSKw"]),
        ytd-guide-entry-renderer:has(a[href*="/channel/UC-9-kyTW8ZkZNDHQJ6FgpwQ"]),
        ytd-guide-entry-renderer:has(a[href*="/channel/UCYfdidRxbB8Qhf0Nx7ioOYw"]),
        ytd-guide-entry-renderer:has(a[href*="/channel/UC1x8rV_f-2yPpzlN0JWZXIQ"]),
        ytd-guide-entry-renderer:has(a[href*="/channel/UC4R8F_QCY98548AqZ6dNXGQ"]),
        ytd-guide-entry-renderer:has(a[href*="/channel/UCOpNcN46UbXVtpKMrmU4Abg"]),
        ytd-guide-entry-renderer:has(a[href*="/channel/UClgRkhTL3_hImCAmdLfDE4g"]),
        ytd-guide-entry-renderer:has(a[href*="/channel/UCkYQyvc_i9hXEo4xic9Hh2g"]),

        /* Mini Guide Explore Entries */
        ytd-mini-guide-entry-renderer:has(a[href*="/feed/explore"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/feed/trending"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/gaming"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/playables"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/podcasts"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/feed/podcasts"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/feed/storefront"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/shopping"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/movies"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/courses"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/feed/courses_destination"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/channel/UCEgdi0XIXXZ-qJOFPf4JSKw"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/channel/UC-9-kyTW8ZkZNDHQJ6FgpwQ"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/channel/UCYfdidRxbB8Qhf0Nx7ioOYw"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/channel/UC1x8rV_f-2yPpzlN0JWZXIQ"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/channel/UC4R8F_QCY98548AqZ6dNXGQ"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/channel/UCOpNcN46UbXVtpKMrmU4Abg"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/channel/UClgRkhTL3_hImCAmdLfDE4g"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/channel/UCkYQyvc_i9hXEo4xic9Hh2g"]),
        ytd-mini-guide-entry-renderer[aria-label*="Explor" i],

        /* Feed Shelves & Filter Chips for Explore / Playables */
        ytd-rich-shelf-renderer:has(a[href*="/playables"]),
        ytd-rich-section-renderer:has(a[href*="/playables"]),
        ytd-shelf-renderer:has(a[href*="/playables"]),
        ytd-feed-filter-chip-bar-renderer yt-chip-cloud-chip-renderer:has(a[href*="/feed/explore"]),
        ytd-feed-filter-chip-bar-renderer yt-chip-cloud-chip-renderer:has(a[href*="/feed/trending"]),
        ytd-feed-filter-chip-bar-renderer [aria-label*="Explore" i],
        ytd-feed-filter-chip-bar-renderer [aria-label*="Explorar" i],
        yt-chip-cloud-chip-renderer:has([title*="Explore" i]),
        yt-chip-cloud-chip-renderer:has([title*="Explorar" i]),
        ytm-pivot-bar-item-renderer:has(a[href*="/feed/explore"]),
        ytm-pivot-bar-item-renderer:has(a[href*="/feed/trending"]) {
          display: none !important;
        }
      `);
    }

    // Left Drawer & Home Feed Watch & Play ("Play while watching videos")
    if (settings.hideWatchPlay) {
      rules.push(`
        /* Watch & Play: Sidebar & Guide entries by exact or partial title/aria */
        ytd-guide-entry-renderer:has(:is([title*="Watch & Play" i], [aria-label*="Watch & Play" i], [title*="Watch and Play" i], [aria-label*="Watch and Play" i], [title*="Play while watching" i], [aria-label*="Play while watching" i])),
        ytd-mini-guide-entry-renderer:has(:is([title*="Watch & Play" i], [aria-label*="Watch & Play" i], [title*="Watch and Play" i], [aria-label*="Watch and Play" i], [title*="Play while watching" i], [aria-label*="Play while watching" i])),
        ytd-guide-collapsible-entry-renderer:has(:is([title*="Watch & Play" i], [aria-label*="Watch & Play" i], [title*="Watch and Play" i], [aria-label*="Watch and Play" i], [title*="Play while watching" i], [aria-label*="Play while watching" i])),
        ytd-guide-sub-entry-renderer:has(:is([title*="Watch & Play" i], [aria-label*="Watch & Play" i], [title*="Watch and Play" i], [aria-label*="Watch and Play" i], [title*="Play while watching" i], [aria-label*="Play while watching" i])),
        ytd-guide-section-renderer:has(:is([title*="Watch & Play" i], [aria-label*="Watch & Play" i], [title*="Watch and Play" i], [aria-label*="Watch and Play" i], [title*="Play while watching" i], [aria-label*="Play while watching" i])),
        yt-list-item-view-model:has(:is([title*="Watch & Play" i], [aria-label*="Watch & Play" i], [title*="Watch and Play" i], [aria-label*="Watch and Play" i], [title*="Play while watching" i], [aria-label*="Play while watching" i])),

        /* Watch & Play: Home feed shelves and promo banners */
        ytd-rich-section-renderer:has(:is([title*="Watch & Play" i], [aria-label*="Watch & Play" i], [title*="Watch and Play" i], [aria-label*="Watch and Play" i], [title*="Play while watching" i], [aria-label*="Play while watching" i])),
        ytd-rich-shelf-renderer:has(:is([title*="Watch & Play" i], [aria-label*="Watch & Play" i], [title*="Watch and Play" i], [aria-label*="Watch and Play" i], [title*="Play while watching" i], [aria-label*="Play while watching" i])),
        ytd-statement-banner-renderer:has(:is([title*="Watch & Play" i], [aria-label*="Watch & Play" i], [title*="Play while watching" i], [aria-label*="Play while watching" i])),
        ytd-banner-promo-renderer:has(:is([title*="Watch & Play" i], [aria-label*="Watch & Play" i], [title*="Play while watching" i], [aria-label*="Play while watching" i])),
        ytd-feed-nudge-renderer:has(:is([title*="Watch & Play" i], [aria-label*="Watch & Play" i], [title*="Play while watching" i], [aria-label*="Play while watching" i])),

        /* Multilingual variants (ES / PT) */
        ytd-guide-entry-renderer:has(:is([title*="Ver y jugar" i], [aria-label*="Ver y jugar" i], [title*="Juega mientras" i], [aria-label*="Juega mientras" i], [title*="Jugar mientras" i], [aria-label*="Jugar mientras" i])),
        ytd-guide-section-renderer:has(:is([title*="Ver y jugar" i], [aria-label*="Ver y jugar" i], [title*="Juega mientras" i], [aria-label*="Juega mientras" i], [title*="Jugar mientras" i], [aria-label*="Jugar mientras" i])),
        ytd-rich-section-renderer:has(:is([title*="Ver y jugar" i], [aria-label*="Ver y jugar" i], [title*="Juega mientras" i], [aria-label*="Juega mientras" i])),

        /* Playables & Watch Later URLs */
        ytd-guide-entry-renderer:has(a[href*="/playables"]),
        ytd-mini-guide-entry-renderer:has(a[href*="/playables"]),
        ytd-rich-section-renderer:has(a[href*="/playables"]),
        ytd-horizontal-card-list-renderer:has(a[href*="/playables"]),
        ytd-guide-entry-renderer:has(a[href*="list=WL"]),
        ytd-mini-guide-entry-renderer:has(a[href*="list=WL"]),

        /* Dynamically Tagged Entries (Any Container, Language-Independent) */
        [data-libertad-watchplay="true"] {
          display: none !important;
        }
      `);
    }

    // Left Drawer Trending, Charts & Hype Leaderboard Links
    if (settings.hideTrending) {
      rules.push(`
        :is(ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer, yt-list-item-view-model):has(
          a:is(
            [href*="/feed/trending"],
            [href*="/feed/hype"],
            [href*="/feed/charts"],
            [href*="charts.youtube.com"]
          )
        ),
        :is(ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer):not(:has(a:is([href^="/@"], [href*="/channel/"], [href*="list="]))):has(
          :is(
            a[title*="Trending" i],
            a[title*="Tendencias" i],
            a[title*="Em alta" i],
            a[title*="Charts" i],
            a[title*="Listas de éxitos" i],
            a[title*="Paradas" i],
            a[title="Hype" i],
            [aria-label*="Trending" i],
            [aria-label*="Tendencias" i],
            [aria-label*="Em alta" i],
            [aria-label*="Charts" i],
            [aria-label*="Listas de éxitos" i],
            [aria-label*="Paradas" i]
          )
        ),
        :is(ytd-rich-section-renderer, ytd-rich-shelf-renderer, yt-chip-cloud-chip-renderer, yt-chip-cloud-chip-view-model):has(
          a:is(
            [href*="/feed/trending"],
            [href*="/feed/hype"],
            [href*="/feed/charts"],
            [href*="charts.youtube.com"]
          )
        ) {
          display: none !important;
        }
      `);
    }

    // Left Drawer "More from YouTube" Links
    if (settings.hideMoreFromYoutube) {
      rules.push(`
        ytd-guide-section-renderer:has(a[href*="premium"]):not(:has(a[href*="/feed/subscriptions"])),
        ytd-guide-section-renderer:has(a[href*="studio.youtube.com"]):not(:has(a[href*="/feed/subscriptions"])) {
          display: none !important;
        }
      `);
    }

    // Live Chat & Chat Replay (Full Stream & Replay Suppression)
    if (settings.hideLiveChat) {
      rules.push(`
        [data-libertad-hidden-chat="true"],
        #chat,
        #chat-container,
        ytd-watch-flexy #chat,
        ytd-watch-flexy #chat-container,
        ytd-live-chat-frame,
        iframe#chatframe,
        iframe[src*="live_chat"],
        ytd-live-chat-renderer,
        yt-live-chat-renderer,
        #show-hide-button,
        .ytp-live-chat-button,
        [target-id*="chat"],
        ytd-engagement-panel-section-list-renderer:has(:is(iframe[src*="live_chat"], ytd-live-chat-frame, #chat, #show-hide-button)),
        #panels:has(:is(ytd-live-chat-frame, [target-id*="chat"], iframe[src*="live_chat"], #chat)),
        #panels-full-bleed-container:has(:is(#chat, ytd-live-chat-frame)),
        ytd-item-section-renderer:has(:is(#show-hide-button, ytd-live-chat-frame, #chat, [target-id*="chat"])),
        :is(ytd-button-renderer, yt-button-shape, yt-button-view-model):has([target-id*="chat"]),
        button:is(
          [aria-label*="live chat" i],
          [aria-label*="chat replay" i],
          [aria-label*="repetición del chat" i],
          [aria-label*="repetición de chat" i],
          [aria-label*="reprise do chat" i],
          [aria-label*="chat en vivo" i],
          [aria-label*="chat ao vivo" i]
        ),
        :is(ytd-button-renderer, yt-button-shape, yt-button-view-model, yt-chip-cloud-chip-renderer, tp-yt-paper-tab, yt-tab-shape):has(
          :is(
            [aria-label*="live chat" i],
            [aria-label*="chat replay" i],
            [aria-label*="repetición del chat" i],
            [aria-label*="repetición de chat" i],
            [aria-label*="reprise do chat" i],
            [aria-label*="chat en vivo" i],
            [aria-label*="chat ao vivo" i]
          )
        ),

        /* Live Chat Replay Teaser / Companion Box beside video description */
        :is(#teaser-carousel, yt-video-metadata-carousel-view-model, .ytVideoMetadataCarouselViewModelHost, yt-carousel-item-view-model):has(
          :is(
            yt-text-carousel-item-view-model,
            [aria-label*="chat" i],
            [aria-label*="repetición" i],
            [aria-label*="reprise" i],
            [class*="ytTextCarouselItemViewModel"]
          )
        ),
        :is(yt-video-metadata-carousel-view-model, .ytVideoMetadataCarouselViewModelHost):is(
          [aria-label*="chat" i],
          [aria-label*="repetición" i],
          [aria-label*="reprise" i]
        ),
        yt-text-carousel-item-view-model,
        .ytTextCarouselItemViewModelHost {
          display: none !important;
          height: 0 !important;
          min-height: 0 !important;
          max-height: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          border: none !important;
          visibility: hidden !important;
          pointer-events: none !important;
        }

        ytd-watch-flexy:not([theater]) {
          --ytd-watch-flexy-chat-width: 0px !important;
          --ytd-watch-flexy-chat-max-height: 0px !important;
        }

        /* Auto-expand theater player when live chat is suppressed to eliminate black bars/crop */
        ytd-watch-flexy[theater] #player-theater-container,
        ytd-watch-flexy[theater] #full-bleed-container,
        ytd-watch-flexy[theater] #player-container,
        ytd-watch-flexy[theater] #player-full-bleed-container,
        ytd-watch-flexy[theater] #movie_player,
        ytd-watch-flexy[theater] .html5-video-player {
          width: 100% !important;
          max-width: 100% !important;
          min-width: 100% !important;
        }

        ytd-watch-flexy[theater] {
          --ytd-watch-flexy-chat-width: 0px !important;
          --ytd-watch-flexy-chat-max-height: 0px !important;
        }
      `);
    }

    // Dislike Button Fix & Expansion (Only injected when dislikes are active and not suppressed)
    if (settings.showDislikes && !settings.hideLikeDislike) {
      rules.push(`
        /* Ensure Dislike button container allows text expansion and proper padding */
        segmented-like-dislike-button-view-model,
        segmented-like-dislike-button-view-model dislike-button-view-model,
        .ytSegmentedLikeDislikeButtonViewModelSegmentedButtonsWrapper,
        .ytSegmentedLikeDislikeButtonViewModelSegmentedButtonsWrapper > :nth-child(2),
        ytd-segmented-like-dislike-button-renderer #segmented-dislike-button,
        dislike-button-view-model,
        #segmented-dislike-button {
          overflow: visible !important;
          width: auto !important;
          max-width: none !important;
        }

        ytd-segmented-like-dislike-button-renderer #segmented-dislike-button button,
        segmented-like-dislike-button-view-model dislike-button-view-model button,
        dislike-button-view-model button,
        #segmented-dislike-button button,
        #dislike-button button,
        segmented-like-dislike-button-view-model button:nth-of-type(2),
        segmented-like-dislike-button-view-model .ytSegmentedLikeDislikeButtonViewModelSegmentedButtonsWrapper > :nth-child(2) button,
        button[data-libertad-dislike-vid],
        button:has(.libertad-dislike-badge) {
          width: auto !important;
          min-width: 48px !important;
          max-width: none !important;
          padding-left: 8px !important;
          padding-right: 12px !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          overflow: visible !important;
        }

        .libertad-dislike-badge {
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          font-family: "Roboto", "Segoe UI", Arial, sans-serif !important;
          font-size: 14px !important;
          font-weight: 500 !important;
          line-height: 1 !important;
          color: inherit !important;
          margin-left: 6px !important;
          pointer-events: none !important;
          white-space: nowrap !important;
          opacity: 1 !important;
          visibility: visible !important;
          overflow: visible !important;
        }

        .libertad-dislike-badge span[role="text"],
        .libertad-dislike-badge span {
          font-family: inherit !important;
          font-size: inherit !important;
          font-weight: inherit !important;
          color: inherit !important;
          pointer-events: none !important;
          white-space: nowrap !important;
        }
      `);
    }

    // Libertad UI Elements styling
    rules.push(`
      #libertad-zen-container {
        --zen-scale: 1;
        --zen-bg: #131722;
        --zen-border: rgba(255, 255, 255, 0.08);
        --zen-shadow: 0 8px 32px rgba(0, 0, 0, 0.45);
        --zen-text-primary: #f0f3f6;
        --zen-text-secondary: #9aa4b2;
        --zen-accent: #38bdf8;
        --zen-accent-glow: rgba(56, 189, 248, 0.35);
        --zen-accent-soft: rgba(56, 189, 248, 0.08);
        --zen-accent-border: rgba(56, 189, 248, 0.28);
        width: 100% !important;
        max-width: 100% !important;
        margin: 0 auto !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: center !important;
        min-height: 56vh !important;
        text-align: center !important;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color: var(--zen-text-primary);
        padding: calc(40px * var(--zen-scale)) calc(20px * var(--zen-scale));
        box-sizing: border-box !important;
        align-self: center !important;
        flex: 1 1 100% !important;
        animation: libertadFadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes libertadFadeIn {
        from { opacity: 0; transform: translateY(6px); }
        to { opacity: 1; transform: translateY(0); }
      }

      /* Scale Adaptations */
      #libertad-zen-container[data-scale="100"] {
        --zen-scale: 1;
      }
      #libertad-zen-container[data-scale="120"] {
        --zen-scale: 1.2;
      }
      #libertad-zen-container[data-scale="140"] {
        --zen-scale: 1.4;
      }

      /* Theme Adaptations */
      #libertad-zen-container[data-theme="dark"] {
        --zen-bg: #0b0f17;
        --zen-border: rgba(255, 255, 255, 0.08);
        --zen-shadow: 0 8px 32px rgba(0, 0, 0, 0.55);
        --zen-text-primary: #f1f5f9;
        --zen-text-secondary: #94a3b8;
        --zen-accent: #38bdf8;
        --zen-accent-glow: rgba(56, 189, 248, 0.35);
        --zen-accent-soft: rgba(56, 189, 248, 0.08);
        --zen-accent-border: rgba(56, 189, 248, 0.28);
      }
      #libertad-zen-container[data-theme="oled"] {
        --zen-bg: #000000;
        --zen-border: #181b24;
        --zen-shadow: 0 8px 32px rgba(0, 0, 0, 0.9);
        --zen-text-primary: #ffffff;
        --zen-text-secondary: #a1a1aa;
        --zen-accent: #38bdf8;
        --zen-accent-glow: rgba(56, 189, 248, 0.45);
        --zen-accent-soft: rgba(56, 189, 248, 0.1);
        --zen-accent-border: rgba(56, 189, 248, 0.32);
      }
      #libertad-zen-container[data-theme="light"] {
        --zen-bg: #ffffff;
        --zen-border: #cbd5e1;
        --zen-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
        --zen-text-primary: #0f172a;
        --zen-text-secondary: #475569;
        --zen-accent: #0284c7;
        --zen-accent-glow: rgba(2, 132, 199, 0.25);
        --zen-accent-soft: rgba(2, 132, 199, 0.08);
        --zen-accent-border: rgba(2, 132, 199, 0.28);
      }

      .libertad-zen-card {
        background: var(--zen-bg);
        border: 1px solid var(--zen-border);
        border-radius: calc(4px * var(--zen-scale));
        padding: calc(28px * var(--zen-scale)) calc(36px * var(--zen-scale)) calc(30px * var(--zen-scale));
        max-width: calc(440px * var(--zen-scale));
        width: 100%;
        margin: 0 auto !important;
        box-sizing: border-box !important;
        box-shadow: var(--zen-shadow);
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        position: relative;
        transition: background 0.2s ease, border-color 0.2s ease;
      }
      .libertad-zen-brand {
        display: flex;
        align-items: center;
        gap: calc(10px * var(--zen-scale));
        margin-bottom: calc(18px * var(--zen-scale));
      }
      .libertad-zen-brand-title {
        font-family: "JetBrains Mono", ui-monospace, "SF Mono", "Cascadia Code", Menlo, monospace;
        font-size: calc(11.5px * var(--zen-scale));
        font-weight: 800;
        letter-spacing: 1.5px;
        color: var(--zen-text-primary);
      }
      .libertad-zen-status {
        display: inline-flex;
        align-items: center;
        gap: calc(5px * var(--zen-scale));
        padding: calc(2px * var(--zen-scale)) calc(7px * var(--zen-scale));
        border-radius: calc(2px * var(--zen-scale));
        background: var(--zen-accent-soft);
        border: 1px solid var(--zen-accent-border);
        font-family: "JetBrains Mono", ui-monospace, "SF Mono", "Cascadia Code", Menlo, monospace;
        font-size: calc(9.5px * var(--zen-scale));
        font-weight: 700;
        letter-spacing: 0.8px;
        color: var(--zen-accent);
      }
      .libertad-zen-dot {
        width: calc(4.5px * var(--zen-scale));
        height: calc(4.5px * var(--zen-scale));
        border-radius: 1px;
        background: var(--zen-accent);
        box-shadow: 0 0 calc(4px * var(--zen-scale)) var(--zen-accent-glow);
      }
      .libertad-zen-icon-wrapper {
        color: var(--zen-accent);
        margin-bottom: calc(15px * var(--zen-scale));
        display: flex;
        align-items: center;
        justify-content: center;
        width: calc(44px * var(--zen-scale));
        height: calc(44px * var(--zen-scale));
        background: var(--zen-accent-soft);
        border: 1px solid var(--zen-accent-border);
        border-radius: calc(3px * var(--zen-scale));
        box-shadow: 0 0 calc(14px * var(--zen-scale)) var(--zen-accent-glow);
      }
      .libertad-zen-svg {
        display: block;
        width: calc(24px * var(--zen-scale));
        height: calc(24px * var(--zen-scale));
      }
      .libertad-zen-title {
        font-size: calc(17px * var(--zen-scale));
        font-weight: 600;
        letter-spacing: -0.2px;
        margin: 0 0 calc(8px * var(--zen-scale)) 0;
        color: var(--zen-text-primary);
      }
      .libertad-zen-desc {
        font-size: calc(13px * var(--zen-scale));
        line-height: 1.5;
        color: var(--zen-text-secondary);
        margin: 0;
        max-width: calc(380px * var(--zen-scale));
      }
      .libertad-sponsor-toast {
        --toast-scale: 1;
        position: absolute;
        bottom: calc(64px * var(--toast-scale));
        right: calc(24px * var(--toast-scale));
        background: rgba(11, 15, 23, 0.95);
        border: 1px solid rgba(56, 189, 248, 0.35);
        color: #f1f5f9;
        font-family: "JetBrains Mono", ui-monospace, "SF Mono", "Cascadia Code", Menlo, monospace;
        font-size: calc(10.5px * var(--toast-scale));
        line-height: 1.2;
        font-weight: 700;
        letter-spacing: 0.4px;
        padding: calc(6px * var(--toast-scale)) calc(10px * var(--toast-scale));
        border-radius: calc(3px * var(--toast-scale));
        z-index: 9999;
        pointer-events: auto;
        box-shadow: 0 calc(6px * var(--toast-scale)) calc(20px * var(--toast-scale)) rgba(0, 0, 0, 0.55);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        display: flex;
        align-items: center;
        gap: calc(8px * var(--toast-scale));
        user-select: none;
        animation: libertadToastIn 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        transition: opacity 0.25s ease, transform 0.25s ease;
      }
      .libertad-sponsor-toast[data-scale="100"] {
        --toast-scale: 1;
      }
      .libertad-sponsor-toast[data-scale="120"] {
        --toast-scale: 1.2;
      }
      .libertad-sponsor-toast[data-scale="140"] {
        --toast-scale: 1.4;
      }
      .libertad-sponsor-toast[data-theme="light"] {
        background: rgba(255, 255, 255, 0.95);
        border: 1px solid rgba(15, 23, 42, 0.15);
        color: #0f172a;
        box-shadow: 0 calc(6px * var(--toast-scale)) calc(20px * var(--toast-scale)) rgba(0, 0, 0, 0.12);
      }
      .libertad-sponsor-toast[data-theme="oled"] {
        background: #000000;
        border: 1px solid rgba(56, 189, 248, 0.4);
        color: #ffffff;
        box-shadow: 0 calc(6px * var(--toast-scale)) calc(20px * var(--toast-scale)) rgba(0, 0, 0, 0.65);
      }
      .libertad-sponsor-toast-dot {
        width: calc(6px * var(--toast-scale));
        height: calc(6px * var(--toast-scale));
        border-radius: 1px;
        flex-shrink: 0;
        box-shadow: 0 0 calc(5px * var(--toast-scale)) currentColor;
      }
      .libertad-sponsor-toast-icon {
        display: flex;
        align-items: center;
        justify-content: center;
        color: #38bdf8;
        flex-shrink: 0;
      }
      .libertad-sponsor-toast[data-theme="light"] .libertad-sponsor-toast-icon {
        color: #0284c7;
      }
      .libertad-sponsor-toast-icon svg {
        width: calc(12px * var(--toast-scale));
        height: calc(12px * var(--toast-scale));
      }
      .libertad-sponsor-toast-label {
        font-weight: 700;
        text-transform: uppercase;
      }
      .libertad-sponsor-toast-duration {
        font-size: calc(9.5px * var(--toast-scale));
        font-weight: 600;
        opacity: 0.65;
        font-family: inherit;
      }
      .libertad-sponsor-toast-unskip {
        background: rgba(56, 189, 248, 0.14);
        border: 1px solid rgba(56, 189, 248, 0.35);
        color: #38bdf8;
        border-radius: calc(2px * var(--toast-scale));
        padding: calc(3px * var(--toast-scale)) calc(7px * var(--toast-scale));
        font-family: inherit;
        font-size: calc(9.5px * var(--toast-scale));
        line-height: 1;
        font-weight: 700;
        letter-spacing: 0.5px;
        cursor: pointer;
        outline: none;
        display: flex;
        align-items: center;
        gap: calc(4px * var(--toast-scale));
        transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
      }
      .libertad-sponsor-toast-unskip svg {
        width: calc(10px * var(--toast-scale));
        height: calc(10px * var(--toast-scale));
      }
      .libertad-sponsor-toast-unskip:hover {
        background: #38bdf8;
        color: #0b0f17;
        border-color: #38bdf8;
        transform: translateY(-0.5px);
      }
      .libertad-sponsor-toast[data-theme="light"] .libertad-sponsor-toast-unskip {
        background: rgba(2, 132, 199, 0.1);
        border-color: rgba(2, 132, 199, 0.3);
        color: #0284c7;
      }
      .libertad-sponsor-toast[data-theme="light"] .libertad-sponsor-toast-unskip:hover {
        background: #0284c7;
        color: #ffffff;
        border-color: #0284c7;
      }
      @keyframes libertadToastIn {
        from {
          opacity: 0;
          transform: translateY(8px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
      .libertad-sponsor-bar-container {
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        width: 100% !important;
        height: 100% !important;
        min-height: 4px !important;
        pointer-events: none !important;
        z-index: 55 !important;
        overflow: visible !important;
      }
      .libertad-sponsor-bar-segment {
        position: absolute !important;
        top: 0 !important;
        bottom: 0 !important;
        height: 100% !important;
        min-height: 4px !important;
        min-width: 2px !important;
        border-radius: 1px !important;
        pointer-events: none !important;
        opacity: 0.95 !important;
        box-shadow: 0 0 2px rgba(0, 0, 0, 0.6) !important;
        z-index: 56 !important;
      }
    `);

    return rules.join('\n');
  }

  let cachedStylesheetKey = '';
  let cachedStylesheetCss = '';

  function getStylesheetKey(settings) {
    if (!settings || typeof settings !== 'object') return '';
    // Only the toggles shape the stylesheet. Theme, scale and language are
    // handled by other layers, so including them here forced a full rebuild
    // of the whole sheet whenever the user changed the theme.
    let key = '';
    const keysToTrack =
      typeof ALL_TOGGLE_KEYS !== 'undefined' && Array.isArray(ALL_TOGGLE_KEYS)
        ? ALL_TOGGLE_KEYS
        : typeof TOGGLE_KEYS !== 'undefined' && Array.isArray(TOGGLE_KEYS)
          ? TOGGLE_KEYS
          : Object.keys(settings);
    for (let i = 0; i < keysToTrack.length; i++) {
      key += settings[keysToTrack[i]] ? '1' : '0';
    }
    return key;
  }

  // Inject or update the active stylesheet (avoids re-parsing if CSS is unchanged)
  function applyStyles(settings) {
    let styleEl = document.getElementById(STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(styleEl);
    }
    const currentKey = getStylesheetKey(settings);
    if (currentKey !== cachedStylesheetKey || !cachedStylesheetCss) {
      cachedStylesheetCss = buildStylesheet(settings);
      cachedStylesheetKey = currentKey;
      if (styleEl.textContent !== cachedStylesheetCss) {
        styleEl.textContent = cachedStylesheetCss;
      }
    } else if (styleEl.textContent !== cachedStylesheetCss) {
      styleEl.textContent = cachedStylesheetCss;
    }
    cleanSidebar(settings);
    // The Watch & Play cleaner is owned by the watchPlay module: calling it
    // from here ran the same document-wide scan twice per navigation.
  }

  let chatResizeTimer = null;
  function scheduleChatResize() {
    if (chatResizeTimer) clearTimeout(chatResizeTimer);
    chatResizeTimer = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(
        new CustomEvent('libertad-agent-cmd', {
          detail: { action: 'RESIZE_PLAYER' },
        }),
      );
      chatResizeTimer = null;
    }, 80);
  }

  let lastNonChatWatchUrl = null;
  let lastAutoplayHandledUrl = null;

  // Reverts every live-chat DOM mutation this module performed. Extracted so
  // the teardown path can restore the page even outside watch routes, where
  // cleanLiveChat() short-circuits before reaching its restore branch.
  function restoreLiveChatElements() {
    const hiddenElements = document.querySelectorAll(
      '[data-libertad-hidden-chat="true"]',
    );
    for (let i = 0; i < hiddenElements.length; i++) {
      hiddenElements[i].removeAttribute('data-libertad-hidden-chat');
      hiddenElements[i].classList.remove('libertad-force-hide');
      hiddenElements[i].style.removeProperty('display');
      hiddenElements[i].style.removeProperty('height');
      hiddenElements[i].style.removeProperty('min-height');
      hiddenElements[i].style.removeProperty('max-height');
      hiddenElements[i].style.removeProperty('margin');
      hiddenElements[i].style.removeProperty('padding');
      hiddenElements[i].style.removeProperty('border');
      hiddenElements[i].style.removeProperty('visibility');
    }
    const checkedElements = document.querySelectorAll(
      '[data-libertad-chat-checked="true"]',
    );
    for (let i = 0; i < checkedElements.length; i++) {
      checkedElements[i].removeAttribute('data-libertad-chat-checked');
    }
    // The native collapse button must be clickable again: the marker left it
    // on the element forever, so re-enabling the toggle never collapsed the
    // chat natively and the player layout stayed collapsed.
    const clickedElements = document.querySelectorAll(
      '[data-libertad-clicked="true"]',
    );
    for (let i = 0; i < clickedElements.length; i++) {
      clickedElements[i].removeAttribute('data-libertad-clicked');
    }
    const flexy = document.querySelector('ytd-watch-flexy');
    if (flexy) {
      flexy.removeAttribute('flexy-chat-collapsed_');
    }
  }

  function resetStylesNavigation() {
    lastNonChatWatchUrl = null;
    lastAutoplayHandledUrl = null;
    clearHypeScanTimer();
    restoreHypeElements();
    clearMembersOnlyScanTimer();
    restoreMembersOnlyElements();
    // Give the persistent sidebar entries a fresh chance on every route.
    const checkedEntries = document.querySelectorAll(
      '[data-libertad-watchplay-checked]',
    );
    for (let i = 0; i < checkedEntries.length; i++) {
      checkedEntries[i].removeAttribute('data-libertad-watchplay-checked');
    }
  }

  // Dynamic DOM cleaner for Live Chat & Replay elements (handles Shadow DOM, dynamic Lit/Polymer elements, and localized button text)
  function cleanLiveChat(settings) {
    // The native chat collapse is a player state change: it must not run
    // with the default settings of the bootstrap pass.
    if (!moduleHydrated) return;
    const isWatch =
      window.location.pathname.startsWith('/watch') ||
      window.location.pathname.startsWith('/live') ||
      Boolean(document.querySelector('ytd-watch-flexy'));

    if (!isWatch) {
      return;
    }

    if (lastNonChatWatchUrl === window.location.href) {
      const quickChat = document.querySelector('ytd-live-chat-frame, #chat');
      if (
        !quickChat ||
        (quickChat.id === 'chat' && quickChat.childElementCount === 0)
      ) {
        return;
      }
      lastNonChatWatchUrl = null;
    }

    const flexy = document.querySelector('ytd-watch-flexy');

    if (!settings?.hideLiveChat) {
      restoreLiveChatElements();
      if (flexy) {
        scheduleChatResize();
      }
      return;
    }

    // Check if an actual populated live chat or chat replay exists on the page
    const liveChatFrame = document.querySelector(
      'ytd-live-chat-frame, iframe#chatframe, iframe[src*="live_chat"], ytd-engagement-panel-section-list-renderer[target-id*="chat"], [target-id*="engagement-panel-live-chat"], .ytp-live-chat-button',
    );
    const chatContainer = document.querySelector('#chat');
    const hasPopulatedChat = Boolean(
      liveChatFrame || (chatContainer && chatContainer.childElementCount > 0),
    );

    // Quick exit if this is a regular video without live chat or chat replay triggers.
    // The generic text carousels are not a chat signal: they exist on most
    // watch pages, and treating them as one ran the whole suppression path
    // on every video. Every other trigger is kept exactly as it was.
    const hasChatTriggers =
      hasPopulatedChat ||
      Boolean(
        document.querySelector(
          '[target-id*="live-chat"], [target-id*="chat-replay"], .ytp-live-chat-button, ytd-button-renderer[target-id*="chat"], yt-button-view-model:has(button[aria-label*="chat" i]), #teaser-carousel, yt-video-metadata-carousel-view-model[aria-label*="chat" i], yt-video-metadata-carousel-view-model[aria-label*="repetición" i], yt-video-metadata-carousel-view-model[aria-label*="reprise" i]',
        ),
      );

    if (!hasChatTriggers) {
      lastNonChatWatchUrl = window.location.href;
      return;
    }

    let didMutateChat = false;

    // 1. If live chat frame is currently open and not collapsed, trigger native collapse so YouTube updates its layout
    if (hasPopulatedChat) {
      const isAlreadyCollapsed =
        flexy?.hasAttribute('flexy-chat-collapsed_') ||
        document.querySelector('ytd-live-chat-frame[collapsed]');

      if (!isAlreadyCollapsed) {
        const chatFrame = document.querySelector('ytd-live-chat-frame, #chat');
        if (chatFrame) {
          const nativeHideBtn = chatFrame.querySelector(
            '#show-hide-button button, ytd-toggle-button-renderer#show-hide-button button, #show-hide-button',
          );
          if (
            nativeHideBtn &&
            !nativeHideBtn.hasAttribute('data-libertad-clicked')
          ) {
            const btnAria = (
              nativeHideBtn.getAttribute('aria-label') || ''
            ).toLowerCase();
            const btnText = (nativeHideBtn.textContent || '')
              .trim()
              .toLowerCase();
            const isHideAction =
              btnAria.includes('hide') ||
              btnAria.includes('ocultar') ||
              btnAria.includes('fechar') ||
              btnText.includes('hide') ||
              btnText.includes('ocultar') ||
              btnText.includes('fechar') ||
              (!btnAria.includes('show') &&
                !btnAria.includes('mostrar') &&
                !btnText.includes('show') &&
                !btnText.includes('mostrar'));

            if (isHideAction) {
              nativeHideBtn.setAttribute('data-libertad-clicked', 'true');
              try {
                nativeHideBtn.click();
                didMutateChat = true;
              } catch (_) {}
            }
          }
        }
      }

      // Mark flexy as chat-collapsed so YouTube's layout engine expands player (only on streams with actual chat)
      if (flexy && !flexy.hasAttribute('flexy-chat-collapsed_')) {
        flexy.setAttribute('flexy-chat-collapsed_', '');
        didMutateChat = true;
      }
    }

    // 2. Direct container cleanup
    const directSelectors = [
      '#chat',
      '#chat.ytd-watch-flexy',
      '#chat-container',
      '#chat-container.ytd-watch-flexy',
      'ytd-watch-flexy #chat',
      'ytd-watch-flexy #chat-container',
      'ytd-watch-flexy[flexy-chat-collapsed_] #chat',
      'ytd-watch-flexy[chat-collapsed] #chat',
      'ytd-live-chat-frame',
      'ytd-live-chat-frame[collapsed]',
      'iframe#chatframe',
      'iframe[src*="live_chat"]',
      '#show-hide-button',
      'ytd-live-chat-frame #show-hide-button',
      'ytd-button-renderer#show-hide-button',
      'ytd-toggle-button-renderer#show-hide-button',
      '.ytp-live-chat-button',
      '[target-id*="chat"]',
      '[target-id="chat-container"]',
      '[target-id="engagement-panel-live-chat"]',
      '[target-id="engagement-panel-live-chat-replay"]',
      '[target-id*="chat-replay"]',
      '[target-id*="live-chat"]',
      '#teaser-carousel:has(yt-text-carousel-item-view-model)',
      '#teaser-carousel:has([aria-label*="chat" i])',
      '#teaser-carousel:has([aria-label*="repetición" i])',
      '#teaser-carousel:has([aria-label*="reprise" i])',
      'yt-video-metadata-carousel-view-model:has(yt-text-carousel-item-view-model)',
      'yt-video-metadata-carousel-view-model[aria-label*="chat" i]',
      'yt-video-metadata-carousel-view-model[aria-label*="repetición" i]',
      'yt-video-metadata-carousel-view-model[aria-label*="reprise" i]',
      'yt-text-carousel-item-view-model',
      '.ytTextCarouselItemViewModelHost',
    ];

    const directNodes = document.querySelectorAll(directSelectors.join(','));
    for (let i = 0; i < directNodes.length; i++) {
      const node = directNodes[i];
      if (node.getAttribute('data-libertad-hidden-chat') !== 'true') {
        node.setAttribute('data-libertad-hidden-chat', 'true');
        node.classList.add('libertad-force-hide');
        const parentPanel = node.closest(
          'ytd-item-section-renderer, ytd-engagement-panel-section-list-renderer',
        );
        if (
          parentPanel &&
          parentPanel.getAttribute('data-libertad-hidden-chat') !== 'true'
        ) {
          parentPanel.setAttribute('data-libertad-hidden-chat', 'true');
          parentPanel.classList.add('libertad-force-hide');
        }
        didMutateChat = true;
      }
    }

    // 2.1 Teaser and companion carousel cleanup beside video description
    const teaserCards = document.querySelectorAll(
      '#teaser-carousel, yt-video-metadata-carousel-view-model, yt-carousel-item-view-model, .ytVideoMetadataCarouselViewModelHost',
    );
    for (let i = 0; i < teaserCards.length; i++) {
      const card = teaserCards[i];
      if (card.getAttribute('data-libertad-hidden-chat') === 'true') {
        continue;
      }
      const cardText = (card.textContent || '').toLowerCase();
      const cardAria = (card.getAttribute('aria-label') || '').toLowerCase();
      const isChatTeaser =
        Boolean(card.querySelector('yt-text-carousel-item-view-model')) ||
        cardText.includes('chat replay') ||
        cardText.includes('repetición del chat') ||
        cardText.includes('reprise do chat') ||
        cardText.includes('live chat') ||
        cardText.includes('see what others said') ||
        cardText.includes('mira lo que dijeron') ||
        cardText.includes('veja o que as pessoas disseram') ||
        cardAria.includes('chat') ||
        cardAria.includes('repetición') ||
        cardAria.includes('reprise');

      if (isChatTeaser) {
        card.setAttribute('data-libertad-hidden-chat', 'true');
        card.classList.add('libertad-force-hide');
        const parentCarousel = card.closest('#teaser-carousel');
        if (
          parentCarousel &&
          parentCarousel.getAttribute('data-libertad-hidden-chat') !== 'true'
        ) {
          parentCarousel.setAttribute('data-libertad-hidden-chat', 'true');
          parentCarousel.classList.add('libertad-force-hide');
        }
        didMutateChat = true;
      }
    }

    // 3. Scan candidate buttons, chips, tabs, and action items scoped strictly to action bars & sidebars
    const chatContainerScope = document.querySelectorAll(
      '#secondary, #panels, #chat, #chat-container, ytd-watch-metadata #actions, #teaser-carousel, ytd-engagement-panel-section-list-renderer[target-id*="chat"]',
    );
    const candidates = [];
    if (chatContainerScope.length > 0) {
      const candidateTagSelector =
        'ytd-button-renderer, yt-button-shape, yt-button-view-model, yt-chip-cloud-chip-renderer, tp-yt-paper-tab, yt-tab-shape';
      const seenNodes = new Set();
      for (let c = 0; c < chatContainerScope.length; c++) {
        const container = chatContainerScope[c];
        if (container.matches?.(candidateTagSelector)) {
          if (!seenNodes.has(container)) {
            seenNodes.add(container);
            candidates.push(container);
          }
        }
        const scopedElements = container.querySelectorAll(candidateTagSelector);
        for (let s = 0; s < scopedElements.length; s++) {
          const el = scopedElements[s];
          if (!seenNodes.has(el)) {
            seenNodes.add(el);
            candidates.push(el);
          }
        }
      }
    }

    const chatKeywords = [
      'chat replay',
      'repetición del chat',
      'repetición de chat',
      'repetir chat',
      'reprise do chat',
      'reprise chat',
      'live chat replay',
      'repetición del chat en vivo',
      'reprise do chat ao vivo',
      'mostrar repetición del chat',
      'show chat replay',
      'hide chat replay',
      'ocultar repetición del chat',
      'live chat',
      'chat vivo',
      'chat en vivo',
      'chat ao vivo',
      'mostrar chat',
      'show live chat',
      'hide live chat',
      'ocultar chat',
    ];

    for (let i = 0; i < candidates.length; i++) {
      const node = candidates[i];
      if (
        node.getAttribute('data-libertad-hidden-chat') === 'true' ||
        node.getAttribute('data-libertad-chat-checked') === 'true'
      ) {
        continue;
      }

      // Never touch buttons or items inside comments or video cards
      if (
        node.closest(
          '#comments, ytd-comments, ytd-comment-thread-renderer, ytd-rich-grid-renderer, ytd-video-renderer',
        )
      ) {
        node.setAttribute('data-libertad-chat-checked', 'true');
        continue;
      }

      const targetId = (node.getAttribute('target-id') || '').toLowerCase();
      if (targetId.includes('live-chat') || targetId.includes('chat-replay')) {
        node.setAttribute('data-libertad-hidden-chat', 'true');
        node.classList.add('libertad-force-hide');
        didMutateChat = true;
        continue;
      }

      // Check attributes and text content of node and its shadow root if present
      const shadowBtn = node.shadowRoot
        ? node.shadowRoot.querySelector('button, [role="button"]')
        : null;
      const lightBtn = node.querySelector('button, [role="button"]');
      const innerBtn = shadowBtn || lightBtn;

      const aria = (
        innerBtn?.getAttribute('aria-label') ||
        node.getAttribute('aria-label') ||
        ''
      ).toLowerCase();
      const title = (
        innerBtn?.getAttribute('title') ||
        node.getAttribute('title') ||
        ''
      ).toLowerCase();
      const text = (innerBtn?.textContent || node.textContent || '')
        .trim()
        .toLowerCase();

      let match = false;
      for (let k = 0; k < chatKeywords.length; k++) {
        const kw = chatKeywords[k];
        if (
          aria.includes(kw) ||
          title.includes(kw) ||
          text === kw ||
          text.includes(kw)
        ) {
          match = true;
          break;
        }
      }

      if (match) {
        node.setAttribute('data-libertad-hidden-chat', 'true');
        node.classList.add('libertad-force-hide');
        didMutateChat = true;
      } else {
        node.setAttribute('data-libertad-chat-checked', 'true');
      }
    }

    // 4. Only dispatch resize if we actually hid or collapsed an active stream chat, and debounce it!
    if (didMutateChat && hasPopulatedChat) {
      scheduleChatResize();
    }
  }

  // Resilient DOM tagger for Explore sidebar section in any language
  function cleanExplore(settings) {
    if (!settings?.hideExplore) {
      const hiddenExplore = document.querySelectorAll(
        '[data-libertad-explore]',
      );
      for (let i = 0; i < hiddenExplore.length; i++) {
        hiddenExplore[i].removeAttribute('data-libertad-explore');
        hiddenExplore[i].classList.remove('libertad-force-hide');
        hiddenExplore[i].style.removeProperty('display');
      }
      return;
    }

    const isWatch =
      window.location.pathname.startsWith('/watch') ||
      window.location.pathname.startsWith('/live');
    if (isWatch) {
      const isGuideOpen = Boolean(
        document.querySelector(
          'ytd-app[guide-persistent-and-visible], ytd-guide-renderer[opened]',
        ),
      );
      if (!isGuideOpen) {
        return;
      }
    }

    try {
      const untreatedSections = document.querySelectorAll(
        'ytd-guide-section-renderer:not([data-libertad-explore])',
      );
      if (untreatedSections.length === 0) {
        return;
      }

      const exploreKeywords = [
        'explore',
        'explorar',
        'explorer',
        'descobrir',
        'entdecken',
        'esplora',
        'verken',
        'utforska',
        'oppdag',
        'odkrywaj',
        'keşfet',
      ];
      for (let i = 0; i < untreatedSections.length; i++) {
        const sec = untreatedSections[i];

        // Strict guard against Home, Subscriptions, or Library
        if (
          sec.querySelector(
            'a[href="/"], a[href*="/feed/subscriptions"], a[href*="/feed/you"], a[href*="premium"]',
          )
        ) {
          sec.setAttribute('data-libertad-explore', 'preserved');
          continue;
        }

        const hasExploreLinks = Boolean(
          sec.querySelector(
            'a[href*="/feed/explore"], a[href*="/feed/trending"], a[href*="/gaming"], a[href*="/playables"], a[href*="/podcasts"], a[href*="/feed/storefront"], a[href*="/shopping"], a[href*="/movies"]',
          ),
        );

        const titleEl = sec.querySelector(
          '#guide-section-title, yt-formatted-string#title, h3',
        );
        const titleText = (titleEl?.textContent || '').trim().toLowerCase();
        const hasExploreTitle = exploreKeywords.some((kw) =>
          titleText.startsWith(kw),
        );

        if (hasExploreLinks || hasExploreTitle) {
          sec.setAttribute('data-libertad-explore', 'true');
          sec.classList.add('libertad-force-hide');
        } else {
          sec.setAttribute('data-libertad-explore', 'checked');
        }
      }
    } catch (_) {}
  }

  // Resilient DOM tagger for Watch & Play ("Play while watching videos") shortcuts and cards
  const WATCH_PLAY_PHRASES = [
    'watch & play',
    'watch and play',
    'play while watching',
    'ver y jugar',
    'ver & jugar',
    'juega mientras miras',
    'jugar mientras miras',
    'jugar mientras ves',
    'juega mientras ves',
    'assistir e jogar',
    'assistir & jogar',
    'jogue enquanto assiste',
  ];

  function matchesWatchPlayText(str) {
    if (!str || typeof str !== 'string') return false;
    const clean = str
      .replace(/[–—]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    for (let i = 0; i < WATCH_PLAY_PHRASES.length; i++) {
      if (clean.includes(WATCH_PLAY_PHRASES[i])) return true;
    }
    return false;
  }

  function cleanWatchPlay(settings) {
    if (!settings?.hideWatchPlay) {
      const taggedEntries = document.querySelectorAll(
        '[data-libertad-watchplay]',
      );
      for (let i = 0; i < taggedEntries.length; i++) {
        taggedEntries[i].removeAttribute('data-libertad-watchplay');
        taggedEntries[i].classList.remove('libertad-force-hide');
        taggedEntries[i].style.removeProperty('display');
      }
      const checkedEntries = document.querySelectorAll(
        '[data-libertad-watchplay-checked]',
      );
      for (let i = 0; i < checkedEntries.length; i++) {
        checkedEntries[i].removeAttribute('data-libertad-watchplay-checked');
      }
      return;
    }

    try {
      // 1. Tag explicit link targets (e.g. /playables, list=WL, watch-and-play)
      const explicitAnchors = document.querySelectorAll(
        '#guide a[href*="/playables"], #mini-guide a[href*="/playables"], ytd-guide-renderer a[href*="/playables"], ytd-mini-guide-renderer a[href*="/playables"], ' +
          '#secondary a[href*="/playables"], ytd-watch-next-secondary-results-renderer a[href*="/playables"], ytd-horizontal-card-list-renderer a[href*="/playables"], ' +
          '#guide a[href*="list=WL"], #mini-guide a[href*="list=WL"], ytd-guide-renderer a[href*="list=WL"], ytd-mini-guide-renderer a[href*="list=WL"], ' +
          'a[href*="watch_and_play"], a[href*="watch-and-play"]',
      );
      for (let i = 0; i < explicitAnchors.length; i++) {
        const anchor = explicitAnchors[i];
        const container =
          anchor.closest(
            'ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer, ytd-guide-collapsible-entry-renderer, ytd-guide-sub-entry-renderer, yt-list-item-view-model, ytd-rich-section-renderer, ytd-rich-shelf-renderer, ytd-horizontal-card-list-renderer',
          ) || anchor;
        if (container.getAttribute('data-libertad-watchplay') !== 'true') {
          container.setAttribute('data-libertad-watchplay', 'true');
          container.classList.add('libertad-force-hide');
          container.style.setProperty('display', 'none', 'important');
        }
      }

      // 2. Scan all candidate entries in sidebar and feed containers for title, aria, and textContent
      const containers = document.querySelectorAll(
        'ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer, ytd-guide-collapsible-entry-renderer, ytd-guide-sub-entry-renderer, ' +
          'yt-list-item-view-model, ytd-guide-section-renderer, ytd-rich-section-renderer, ytd-rich-shelf-renderer, ' +
          'ytd-statement-banner-renderer, ytd-banner-promo-renderer, ytd-feed-nudge-renderer, ytd-horizontal-card-list-renderer',
      );

      for (let i = 0; i < containers.length; i++) {
        const c = containers[i];
        if (c.getAttribute('data-libertad-watchplay') === 'true') continue;
        // Already inspected and not a match: skip it. Re-reading the text of
        // every shelf on every mutation burst was the most expensive routine
        // in the bundle.
        if (c.getAttribute('data-libertad-watchplay-checked') === 'true') {
          continue;
        }

        const aria = c.getAttribute('aria-label') || '';
        const title = c.getAttribute('title') || '';
        const text = c.textContent || '';
        const shadowText = c.shadowRoot ? c.shadowRoot.textContent || '' : '';

        if (
          matchesWatchPlayText(aria) ||
          matchesWatchPlayText(title) ||
          matchesWatchPlayText(text) ||
          matchesWatchPlayText(shadowText)
        ) {
          c.setAttribute('data-libertad-watchplay', 'true');
          c.classList.add('libertad-force-hide');
          c.style.setProperty('display', 'none', 'important');
        } else {
          c.setAttribute('data-libertad-watchplay-checked', 'true');
        }
      }
    } catch (_) {}
  }

  // Reversible DOM cleaner for YouTube Hype button and hype points metrics
  function isHypeActionLabel(str) {
    if (!str || typeof str !== 'string') return false;
    const clean = str.replace(/\s+/g, ' ').trim().toLowerCase();
    return (
      /^(?:hype|hypear|dar hype|hypar|impulsar)(?:\b|$)|^ハイプ/.test(clean) ||
      /\bhype\s+(?:this\s+)?video\b/.test(clean) ||
      /\bdar\s+hype\b/.test(clean)
    );
  }

  function isHypePointsText(str) {
    if (!str || typeof str !== 'string') return false;
    const clean = str.replace(/\s+/g, ' ').trim().toLowerCase();
    return (
      /\bhype\s*points?\b/.test(clean) ||
      /\bpuntos?\s+de\s+hype\b/.test(clean) ||
      /\bpontos?\s+de\s+hype\b/.test(clean) ||
      /\bpoints?\s+hype\b/.test(clean) ||
      /\bhype-?punkte\b/.test(clean) ||
      /ハイプ/.test(clean) ||
      /^\d[\d.,]*\s*[kmb]?\s+hypes?$/.test(clean)
    );
  }

  function restoreHypeElements() {
    const tagged = document.querySelectorAll('[data-libertad-hype="true"]');
    for (let i = 0; i < tagged.length; i++) {
      tagged[i].removeAttribute('data-libertad-hype');
      tagged[i].classList.remove('libertad-force-hide');
    }
  }

  function cleanHype(settings) {
    if (!settings?.hideHype) {
      restoreHypeElements();
      return;
    }

    const isWatch =
      window.location.pathname.startsWith('/watch') ||
      window.location.pathname.startsWith('/live') ||
      Boolean(
        document.querySelector('ytd-watch-metadata, watch-metadata-view-model'),
      );

    if (!isWatch) {
      restoreHypeElements();
      return;
    }

    try {
      const matches = new Set();

      // 1. Action bar buttons scoped to action containers
      const actionButtons = document.querySelectorAll(
        '#actions yt-button-view-model, #actions button-view-model, #actions ytd-button-renderer, #actions yt-button-shape, ' +
          'ytd-watch-metadata ytd-menu-renderer yt-button-view-model, ytd-watch-metadata ytd-menu-renderer button-view-model, ' +
          'ytd-watch-metadata ytd-menu-renderer ytd-button-renderer, ytd-watch-metadata ytd-menu-renderer yt-button-shape, ' +
          'watch-metadata-view-model ytd-menu-renderer yt-button-view-model, watch-metadata-view-model ytd-menu-renderer button-view-model, ' +
          'watch-metadata-view-model ytd-menu-renderer ytd-button-renderer, watch-metadata-view-model ytd-menu-renderer yt-button-shape',
      );
      for (let i = 0; i < actionButtons.length; i++) {
        const el = actionButtons[i];
        if (
          el.closest(
            'segmented-like-dislike-button-view-model, like-button-view-model, dislike-button-view-model, #owner, #subscribe-button',
          )
        ) {
          continue;
        }
        const nestedBtn = el.querySelector('button');
        if (
          isHypeActionLabel(el.textContent) ||
          isHypeActionLabel(el.getAttribute('aria-label')) ||
          isHypeActionLabel(el.getAttribute('title')) ||
          (nestedBtn &&
            (isHypeActionLabel(nestedBtn.getAttribute('aria-label')) ||
              isHypeActionLabel(nestedBtn.getAttribute('title'))))
        ) {
          matches.add(
            el.closest('yt-button-view-model, ytd-button-renderer') || el,
          );
        }
      }

      // 2. Overflow menu items
      const menuItems = document.querySelectorAll(
        'ytd-menu-popup-renderer ytd-menu-service-item-renderer, ytd-menu-popup-renderer ytd-menu-navigation-item-renderer, ' +
          'ytd-menu-popup-renderer yt-list-item-view-model, ytd-menu-popup-renderer tp-yt-paper-item',
      );
      for (let i = 0; i < menuItems.length; i++) {
        const item = menuItems[i];
        const nestedBtn = item.querySelector('button, [role="menuitem"]');
        if (
          isHypeActionLabel(item.textContent) ||
          isHypeActionLabel(item.getAttribute('aria-label')) ||
          isHypeActionLabel(item.getAttribute('title')) ||
          (nestedBtn &&
            (isHypeActionLabel(nestedBtn.getAttribute('aria-label')) ||
              isHypeActionLabel(nestedBtn.getAttribute('title'))))
        ) {
          matches.add(item);
        }
      }

      // 3. Collapsed info line hype points
      const infoCandidates = document.querySelectorAll(
        'ytd-watch-info-text span, ytd-watch-info-text a, ytd-watch-info-text yt-badge-shape, ytd-watch-info-text badge-shape, ytd-watch-info-text ytd-badge-supported-renderer, ytd-watch-info-text yt-formatted-string, ' +
          '#info-container span, #info-container a, #info-container yt-badge-shape, #info-container badge-shape, #info-container ytd-badge-supported-renderer, #info-container yt-formatted-string, ' +
          'watch-metadata-view-model #info-container span, watch-metadata-view-model #info-container a, watch-metadata-view-model #info-container yt-badge-shape, watch-metadata-view-model #info-container badge-shape, watch-metadata-view-model #info-container ytd-badge-supported-renderer, watch-metadata-view-model #info-container yt-formatted-string',
      );
      for (let i = 0; i < infoCandidates.length; i++) {
        const el = infoCandidates[i];
        if (
          el.id === 'info' ||
          el.id === 'info-container' ||
          el.tagName === 'YTD-WATCH-INFO-TEXT'
        ) {
          continue;
        }
        if (!isHypePointsText(el.textContent)) continue;
        let hasNonHypeChild = false;
        if (el.childElementCount > 0) {
          for (let j = 0; j < el.children.length; j++) {
            const childText = (el.children[j].textContent || '').trim();
            if (
              childText &&
              !isHypePointsText(childText) &&
              !/^\d[\d.,]*\s*[kmb]?$/i.test(childText)
            ) {
              hasNonHypeChild = true;
              break;
            }
          }
        }
        if (hasNonHypeChild) continue;
        matches.add(el);
        const prev = el.previousElementSibling;
        if (prev && prev.tagName === 'SPAN') {
          const prevText = (prev.textContent || '').trim();
          if (prevText === '' || prevText === '•' || prevText === '·') {
            matches.add(prev);
          }
        }
      }

      // 4. Expanded description factoids
      const factoids = document.querySelectorAll(
        'ytd-watch-metadata ytd-factoid-renderer, ytd-watch-metadata factoid-renderer, ' +
          'watch-metadata-view-model ytd-factoid-renderer, watch-metadata-view-model factoid-renderer, ' +
          '#description ytd-factoid-renderer, #description factoid-renderer, ' +
          'ytd-video-description-header-renderer ytd-factoid-renderer, ytd-video-description-header-renderer factoid-renderer',
      );
      for (let i = 0; i < factoids.length; i++) {
        if (isHypePointsText(factoids[i].textContent)) {
          matches.add(factoids[i]);
        }
      }

      // Reconcile tagged elements so SPA-recycled nodes are unhidden if reused
      const currentlyTagged = document.querySelectorAll(
        '[data-libertad-hype="true"]',
      );
      for (let i = 0; i < currentlyTagged.length; i++) {
        const node = currentlyTagged[i];
        if (!matches.has(node)) {
          node.removeAttribute('data-libertad-hype');
          node.classList.remove('libertad-force-hide');
        }
      }
      matches.forEach((node) => {
        if (node.getAttribute('data-libertad-hype') !== 'true') {
          node.setAttribute('data-libertad-hype', 'true');
        }
        node.classList.add('libertad-force-hide');
      });
    } catch (_) {}
  }

  let hypeScanTimer = null;
  let pendingHypeSettings = null;

  function clearHypeScanTimer() {
    if (hypeScanTimer) {
      clearTimeout(hypeScanTimer);
      hypeScanTimer = null;
    }
    pendingHypeSettings = null;
  }

  function scheduleHypeClean(settings) {
    pendingHypeSettings = settings;
    if (hypeScanTimer) return;
    hypeScanTimer = setTimeout(() => {
      hypeScanTimer = null;
      const targetSettings = pendingHypeSettings;
      pendingHypeSettings = null;
      if (targetSettings) {
        cleanHype(targetSettings);
      }
    }, 300);
  }

  // Reversible DOM cleaner for Members-Only video cards across feeds, search, channels, and sidebar
  const MEMBERS_ONLY_LABELS = new Set([
    'members only',
    'members first',
    'solo para miembros',
    'exclusivo para miembros',
    'primero para miembros',
    'somente para membros',
    'apenas para membros',
    'para membros',
    'réservé aux membres',
    'nur für mitglieder',
    'solo per gli abbonati',
    'alleen voor leden',
    'メンバー限定',
    '회원 전용',
  ]);

  function restoreMembersOnlyElements() {
    const tagged = document.querySelectorAll(
      '[data-libertad-members-only="true"]',
    );
    for (let i = 0; i < tagged.length; i++) {
      tagged[i].removeAttribute('data-libertad-members-only');
      tagged[i].classList.remove('libertad-force-hide');
    }
  }

  function cleanMembersOnly(settings) {
    if (!settings?.hideMembersOnly) {
      restoreMembersOnlyElements();
      return;
    }

    try {
      const root =
        (window.location.pathname === '/watch'
          ? document.querySelector(
              'ytd-watch-flexy:not([hidden]) #secondary',
            ) || document.querySelector('ytd-watch-flexy:not([hidden])')
          : document.querySelector('ytd-browse:not([hidden])') ||
            document.querySelector('ytd-search:not([hidden])')) ||
        document.querySelector('ytd-page-manager') ||
        document;

      const matches = new Set();
      const badges = root.querySelectorAll(
        '.yt-badge-shape__text, .badge-style-type-members-only, ytd-badge-supported-renderer, yt-badge-view-model',
      );

      for (let i = 0; i < badges.length; i++) {
        const badge = badges[i];
        const isMembersClass = badge.classList?.contains(
          'badge-style-type-members-only',
        );
        let isMatch = isMembersClass;
        if (!isMatch) {
          const text = (badge.textContent || '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
          const aria = (badge.getAttribute('aria-label') || '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
          isMatch =
            MEMBERS_ONLY_LABELS.has(text) || MEMBERS_ONLY_LABELS.has(aria);
        }
        if (!isMatch) continue;
        const card = badge.closest(
          'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer, yt-lockup-view-model, ytd-playlist-video-renderer',
        );
        if (card) {
          matches.add(card);
        }
      }

      const currentlyTagged = document.querySelectorAll(
        '[data-libertad-members-only="true"]',
      );
      for (let i = 0; i < currentlyTagged.length; i++) {
        const node = currentlyTagged[i];
        if (!matches.has(node)) {
          node.removeAttribute('data-libertad-members-only');
          node.classList.remove('libertad-force-hide');
        }
      }

      matches.forEach((node) => {
        if (node.getAttribute('data-libertad-members-only') !== 'true') {
          node.setAttribute('data-libertad-members-only', 'true');
        }
        node.classList.add('libertad-force-hide');
      });
    } catch (_) {}
  }

  let membersOnlyScanTimer = null;
  let pendingMembersOnlySettings = null;

  function clearMembersOnlyScanTimer() {
    if (membersOnlyScanTimer) {
      clearTimeout(membersOnlyScanTimer);
      membersOnlyScanTimer = null;
    }
    pendingMembersOnlySettings = null;
  }

  function scheduleMembersOnlyClean(settings) {
    pendingMembersOnlySettings = settings;
    if (membersOnlyScanTimer) return;
    membersOnlyScanTimer = setTimeout(() => {
      membersOnlyScanTimer = null;
      const targetSettings = pendingMembersOnlySettings;
      pendingMembersOnlySettings = null;
      if (targetSettings) {
        cleanMembersOnly(targetSettings);
      }
    }, 300);
  }

  // Physical DOM switch sync for Autoplay suppression
  function cleanAutoplay(settings) {
    // Clicking the native autoplay toggle is a player state change: it must
    // not run with the default settings of the bootstrap pass.
    if (!moduleHydrated) return;
    if (
      !settings?.hideAutoplay ||
      settings.isOff ||
      settings.preset === 'off'
    ) {
      // The suppression was reversed: give the autoplay back. Only what
      // Libertad turned off is restored, and the ownership flag makes sure
      // the agent and this module never restore the same toggle twice.
      restoreAutoplayIfSuppressed();
      return;
    }
    const currentUrl = window.location.href;
    if (lastAutoplayHandledUrl === currentUrl) {
      return;
    }
    // Only step aside when Libertad owns the suppression: the agent marks
    // the ownership flag exactly when it turned autoplay off, so a stale
    // "suppressed" marker alone must not disable this path.
    if (document.documentElement?.dataset?.libertadAutonavOurs === '1') {
      // The agent owns this suppression, so nothing was clicked here and
      // the URL must not be memoized as handled: this module still has to be
      // able to act if the agent releases the ownership later.
      return;
    }
    try {
      const autonavBtn = document.querySelector('.ytp-autonav-toggle-button');
      if (autonavBtn) {
        if (autonavBtn.getAttribute('aria-checked') === 'true') {
          autonavBtn.click();
          // Record ownership so the player agent can restore autoplay if the
          // user disables hideAutoplay later (only what we changed).
          if (document.documentElement) {
            document.documentElement.dataset.libertadAutonavOurs = '1';
          }
        }
        lastAutoplayHandledUrl = currentUrl;
      }
    } catch (_) {}
  }

  // Dynamic player dimension calibrator when toggling or navigating with hideSidebar
  let playerResizeTimer = null;
  let playerResizeFollowupTimer = null;
  function schedulePlayerResize() {
    if (playerResizeTimer) clearTimeout(playerResizeTimer);
    if (playerResizeFollowupTimer) clearTimeout(playerResizeFollowupTimer);
    playerResizeTimer = setTimeout(() => {
      playerResizeTimer = null;
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(
        new CustomEvent('libertad-agent-cmd', {
          detail: { action: 'RESIZE_PLAYER' },
        }),
      );
      // The follow-up resize is tracked too: an untracked handle survived
      // destroy() and kept dispatching events on a torn down module.
      playerResizeFollowupTimer = setTimeout(() => {
        playerResizeFollowupTimer = null;
        window.dispatchEvent(new Event('resize'));
        window.dispatchEvent(
          new CustomEvent('libertad-agent-cmd', {
            detail: { action: 'RESIZE_PLAYER' },
          }),
        );
      }, 180);
    }, 40);
  }

  function cleanSidebar(settings) {
    // The player resize is a player state change: it must not run with the
    // default settings of the bootstrap pass.
    if (!moduleHydrated) return;
    const isWatch =
      window.location.pathname.startsWith('/watch') ||
      window.location.pathname.startsWith('/live') ||
      Boolean(document.querySelector('ytd-watch-flexy'));

    if (!isWatch) return;
    // With the sidebar visible YouTube owns the layout and recalibrates the
    // player itself; forcing synthetic resizes only adds layout work.
    if (!settings?.hideSidebar) return;

    schedulePlayerResize();
  }

  // Re-enable autoplay only when this module is the one that turned it off.
  // Shares the ownership flag with agent.js so neither restores twice.
  function restoreAutoplayIfSuppressed() {
    const root = document.documentElement;
    if (root?.dataset?.libertadAutonavOurs !== '1') return;
    try {
      const autonavBtn = document.querySelector('.ytp-autonav-toggle-button');
      if (autonavBtn && autonavBtn.getAttribute('aria-checked') === 'false') {
        autonavBtn.click();
      }
    } catch (_) {}
    delete root.dataset.libertadAutonavOurs;
    delete root.dataset.libertadAutonav;
  }

  // Autonomous styles module: owns applyStyles + DOM cleaners (decoupled from content.js orchestrator)
  let stylesLastFlexySyncedHref = null;
  const stylesModule = {
    init(settings, ctx) {
      // The bootstrap pass arrives with the default settings. Only the
      // reversible work (the stylesheet and the DOM tagging) runs there;
      // the player state changes wait for the hydrated pass.
      moduleHydrated = !(ctx && ctx.hydrated === false);
      applyStyles(settings);
      clearHypeScanTimer();
      cleanHype(settings);
      clearMembersOnlyScanTimer();
      cleanMembersOnly(settings);
      cleanLiveChat(settings);
      cleanExplore(settings);
      cleanAutoplay(settings);
      cleanSidebar(settings);
    },
    onNavigate(_url, settings, phase) {
      if (phase === 'start') {
        stylesLastFlexySyncedHref = null;
        resetStylesNavigation();
        // Restore YouTube's collapsed-chat state between SPA navigations
        // (mirrors the cleanup that previously lived in content.js).
        const flexy = document.querySelector('ytd-watch-flexy');
        if (flexy?.hasAttribute('flexy-chat-collapsed_')) {
          flexy.removeAttribute('flexy-chat-collapsed_');
        }
        return;
      }
      if (phase === 'finish') {
        stylesLastFlexySyncedHref = window.location.href;
        resetStylesNavigation();
        applyStyles(settings);
        clearHypeScanTimer();
        cleanHype(settings);
        clearMembersOnlyScanTimer();
        cleanMembersOnly(settings);
        cleanLiveChat(settings);
        cleanExplore(settings);
        cleanAutoplay(settings);
        cleanSidebar(settings);
      }
    },
    onSettingsChange(newSettings, changes) {
      // A storage change carries the live settings, so the module is
      // hydrated from here on.
      moduleHydrated = true;
      if (changes) {
        const keys = Object.keys(changes);
        const relevant =
          keys.length === 0 ||
          keys.some((k) => {
            if (
              k === 'preset' ||
              k === 'lang' ||
              k === 'theme' ||
              k === 'scale' ||
              k === 'showDislikes' ||
              k === 'hideLikeDislike'
            ) {
              return true;
            }
            return (
              typeof TOGGLE_KEYS !== 'undefined' && TOGGLE_KEYS.includes(k)
            );
          });
        if (!relevant) return;
      }
      applyStyles(newSettings);
      clearHypeScanTimer();
      cleanHype(newSettings);
      clearMembersOnlyScanTimer();
      cleanMembersOnly(newSettings);
      cleanLiveChat(newSettings);
      cleanExplore(newSettings);
      cleanAutoplay(newSettings);
      cleanSidebar(newSettings);

      // Turning the sidebar back on removes our layout CSS vars, so nudge
      // YouTube once to recalculate the player with its default layout.
      if (changes && 'hideSidebar' in changes && !newSettings?.hideSidebar) {
        schedulePlayerResize();
      }
    },
    onDomMutation(settings) {
      const activePath = window.location.pathname;
      const activeHref = window.location.href;

      if (settings?.hideMembersOnly) {
        scheduleMembersOnlyClean(settings);
      }

      if (settings?.hideExplore) {
        const isWatch =
          activePath === '/watch' || activePath.startsWith('/live');
        const isGuideOpen = Boolean(
          document.querySelector(
            'ytd-app[guide-persistent-and-visible], ytd-guide-renderer[opened]',
          ),
        );
        if (!isWatch || isGuideOpen) {
          cleanExplore(settings);
        }
      }

      if (activePath === '/watch' || activePath.startsWith('/live')) {
        if (
          stylesLastFlexySyncedHref !== activeHref &&
          document.querySelector('ytd-watch-flexy')
        ) {
          stylesLastFlexySyncedHref = activeHref;
          cleanSidebar(settings);
        }
        if (settings?.hideHype) {
          scheduleHypeClean(settings);
        }
        if (settings?.hideAutoplay) {
          cleanAutoplay(settings);
        }
        if (settings?.hideLiveChat) {
          cleanLiveChat(settings);
        }
      }
    },
    destroy() {
      stylesLastFlexySyncedHref = null;
      moduleHydrated = false;
      resetStylesNavigation();

      // Restore every DOM mutation this module performed
      restoreHypeElements();
      restoreMembersOnlyElements();
      restoreLiveChatElements();
      cleanExplore({ hideExplore: false });
      restoreAutoplayIfSuppressed();

      // Drop the injected stylesheet
      const styleEl = document.getElementById(STYLE_ID);
      if (styleEl) styleEl.remove();
      cachedStylesheetKey = '';
      cachedStylesheetCss = '';

      // Cancel pending timers last: the restore passes above may schedule one
      clearHypeScanTimer();
      clearMembersOnlyScanTimer();
      if (chatResizeTimer) {
        clearTimeout(chatResizeTimer);
        chatResizeTimer = null;
      }
      if (playerResizeTimer) {
        clearTimeout(playerResizeTimer);
        playerResizeTimer = null;
      }
      if (playerResizeFollowupTimer) {
        clearTimeout(playerResizeFollowupTimer);
        playerResizeFollowupTimer = null;
      }
    },
  };

  if (typeof globalThis.Libertad.registerModule === 'function') {
    globalThis.Libertad.registerModule('styles', stylesModule);
  }

  // Self-register in the plugin engine (autonomous lifecycle: init, navigate, settings, mutations)
  const watchPlayModule = {
    init(settings) {
      cleanWatchPlay(settings);
    },

    onNavigate(_url, settings) {
      cleanWatchPlay(settings);
    },

    onSettingsChange(newSettings, _changes) {
      cleanWatchPlay(newSettings);
    },

    onDomMutation(settings) {
      if (settings?.hideWatchPlay) {
        cleanWatchPlay(settings);
      }
    },

    destroy() {
      cleanWatchPlay({ hideWatchPlay: false });
    },
  };

  if (typeof globalThis.Libertad.registerModule === 'function') {
    globalThis.Libertad.registerModule('watchPlay', watchPlayModule);
  }
})();
