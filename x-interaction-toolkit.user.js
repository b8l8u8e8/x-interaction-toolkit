// ==UserScript==
// @name         X Interaction Toolkit
// @namespace    https://github.com/b8l8u8e8/x-interaction-toolkit
// @version      0.3.7
// @description  Input an X username and rank accounts that interact with it using your logged-in web session.
// @author       b8l8u8e8
// @homepageURL  https://github.com/b8l8u8e8/x-interaction-toolkit
// @supportURL   https://github.com/b8l8u8e8/x-interaction-toolkit/issues
// @downloadURL  https://raw.githubusercontent.com/b8l8u8e8/x-interaction-toolkit/main/x-interaction-toolkit.user.js
// @updateURL    https://raw.githubusercontent.com/b8l8u8e8/x-interaction-toolkit/main/x-interaction-toolkit.user.js
// @match        https://x.com/*
// @match        https://twitter.com/*
// @grant        GM_setClipboard
// @grant        GM_xmlhttpRequest
// @connect      x.com
// @connect      twitter.com
// @connect      abs.twimg.com
// @connect      cdn.syndication.twimg.com
// @connect      raw.githubusercontent.com
// @run-at       document-idle
// @noframes
// ==/UserScript==


(function () {
  'use strict';

  const OPS = [
    'UserByScreenName',
    'UserTweets',
    'TweetDetail',
    'SearchTimeline',
    'Favoriters',
    'Retweeters',
  ];

  const BUILTIN_OP_IDS = {
    UserByScreenName: 'IGgvgiOx4QZndDHuD3x9TQ',
    UserTweets: '36rb3Xj3iJ64Q-9wKDjCcQ',
    TweetDetail: 'oCon7R-cgWRFy6EfZjaKfg',
    SearchTimeline: 'VhUd6vHVmLBcw0uX-6jMLA',
    Favoriters: 'SPOr3rvo2j1E8bFd-qGczQ',
    Retweeters: 'TZsWuSj7vGmncVnq7KWDUQ',
  };

  const PLACEHOLDER_URL = 'https://raw.githubusercontent.com/fa0311/twitter-openapi/refs/heads/main/src/config/placeholder.json';
  const AUTO_PAGE_LIMIT = 60;
  const SEARCH_TIMELINE_FALLBACK_IDS = [
    'VhUd6vHVmLBcw0uX-6jMLA',
    'Yw6L66Pw54NHKuq4Dp7b4Q',
  ];

  const DEFAULT_FEATURES = {
    rweb_video_screen_enabled: false,
    payments_enabled: false,
    profile_label_improvements_pcf_label_in_post_enabled: true,
    rweb_tipjar_consumption_enabled: true,
    verified_phone_label_enabled: false,
    creator_subscriptions_tweet_preview_api_enabled: true,
    responsive_web_graphql_timeline_navigation_enabled: true,
    responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
    premium_content_api_read_enabled: false,
    communities_web_enable_tweet_community_results_fetch: true,
    c9s_tweet_anatomy_moderator_badge_enabled: true,
    responsive_web_grok_analyze_button_fetch_trends_enabled: false,
    responsive_web_grok_analyze_post_followups_enabled: true,
    responsive_web_jetfuel_frame: false,
    responsive_web_grok_share_attachment_enabled: true,
    articles_preview_enabled: true,
    responsive_web_edit_tweet_api_enabled: true,
    graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
    view_counts_everywhere_api_enabled: true,
    longform_notetweets_consumption_enabled: true,
    responsive_web_twitter_article_tweet_consumption_enabled: true,
    tweet_awards_web_tipping_enabled: false,
    responsive_web_grok_show_grok_translated_post: false,
    responsive_web_grok_analysis_button_from_backend: false,
    creator_subscriptions_quote_tweet_preview_enabled: false,
    freedom_of_speech_not_reach_fetch_enabled: true,
    standardized_nudges_misinfo: true,
    tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
    longform_notetweets_rich_text_read_enabled: true,
    longform_notetweets_inline_media_enabled: true,
    responsive_web_enhance_cards_enabled: false,
  };

  const WEIGHTS = {
    reply: 3,
    quote: 2,
    repost: 2,
    like: 1,
  };

  const TYPE_LABELS = {
    reply: '评论',
    quote: '引用',
    repost: '转发',
    like: '点赞',
  };

  const state = {
    opIds: {},
    opFeatures: {},
    opFieldToggles: {},
    observedOps: {},
    bearer: '',
    csrf: '',
    targetUserId: '',
    running: false,
    stop: false,
    rows: new Map(),
    seen: new Set(),
    publicTotals: {
      reply: 0,
      like: 0,
      repost: 0,
      quote: 0,
    },
    posts: [],
    postsExpanded: true,
    logs: [],
    debugSamples: [],
    sort: 'score',
    sortDir: 'desc',
    expanded: new Set(),
    progress: {
      done: 0,
      total: 1,
      text: '等待开始',
    },
  };

  const panel = document.createElement('section');
  panel.id = 'xit';
  panel.innerHTML = `
    <style>
      #xit {
        --xit-bg: #f5f8fa;
        --xit-card: rgba(255, 255, 255, .92);
        --xit-card-solid: #ffffff;
        --xit-text: #0f1419;
        --xit-muted: #536471;
        --xit-border: rgba(15, 20, 25, .09);
        --xit-soft: rgba(15, 20, 25, .05);
        --xit-accent: #1d9bf0;
        --xit-accent-soft: rgba(29, 155, 240, .12);
        --xit-shadow: 0 24px 80px rgba(15, 20, 25, .20);
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 2147483647;
        width: min(940px, calc(100vw - 36px));
        min-width: min(560px, calc(100vw - 36px));
        min-height: 450px;
        max-height: min(88vh, 900px);
        display: flex;
        flex-direction: column;
        color: var(--xit-text);
        background: var(--xit-bg);
        border: 1px solid var(--xit-border);
        border-radius: 24px;
        box-shadow: var(--xit-shadow);
        font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, "Microsoft YaHei", sans-serif;
        overflow: hidden;
        resize: both;
        backdrop-filter: blur(18px);
      }
      #xit.xit-min {
        width: 288px;
        min-width: 240px;
        min-height: 0;
        resize: none;
      }
      #xit.xit-min .xit-body { display: none; }
      #xit * { box-sizing: border-box; }
      #xit button, #xit input { font: inherit; }
      #xit button { -webkit-tap-highlight-color: transparent; }

      .xit-head {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        padding: 16px 18px 14px;
        background:
          radial-gradient(circle at 8% 0%, rgba(29, 155, 240, .18), transparent 30%),
          linear-gradient(180deg, rgba(255,255,255,.98) 0%, rgba(247,249,249,.92) 100%);
        border-bottom: 1px solid var(--xit-border);
        cursor: default;
      }
      .xit-title-wrap { min-width: 0; }
      .xit-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 18px;
        line-height: 1.15;
        font-weight: 950;
        letter-spacing: -.2px;
      }
      .xit-title::before {
        content: '';
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: var(--xit-accent);
        box-shadow: 0 0 0 5px var(--xit-accent-soft);
      }
      .xit-sub {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 24px;
        margin-top: 7px;
        padding: 3px 9px;
        border: 1px solid rgba(15, 20, 25, .04);
        border-radius: 999px;
        color: var(--xit-muted);
        background: rgba(255,255,255,.72);
        font-size: 12px;
        font-weight: 750;
      }
      .xit-sub::before {
        content: '';
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
        opacity: .72;
      }
      #xit.xit-running .xit-sub { color: #0a5e9a; background: rgba(29, 155, 240, .13); }
      #xit.xit-stopping .xit-sub { color: #8a5a00; background: rgba(255, 196, 0, .18); }
      #xit.xit-done .xit-sub { color: #0f6b3d; background: rgba(0, 186, 124, .12); }
      #xit.xit-error .xit-sub { color: #b42318; background: rgba(244, 33, 46, .10); }
      .xit-head-actions {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        flex: 0 0 auto;
      }
      .xit-head button {
        width: 40px;
        height: 40px;
        display: inline-grid;
        place-items: center;
        border: 1px solid var(--xit-border);
        border-radius: 14px;
        color: var(--xit-text);
        background: rgba(255,255,255,.88);
        box-shadow: 0 3px 10px rgba(15, 20, 25, .06);
        cursor: pointer;
        line-height: 1;
        font-size: 18px;
        font-weight: 800;
        padding: 0;
        transition: transform .14s ease, background .14s ease, box-shadow .14s ease, border-color .14s ease;
      }
      .xit-head button:hover { background: #fff; border-color: rgba(15,20,25,.16); box-shadow: 0 9px 22px rgba(15, 20, 25, .12); transform: translateY(-1px); }
      .xit-head button:active { transform: translateY(1px) scale(.97); box-shadow: 0 2px 8px rgba(15, 20, 25, .08); }
      #xit-close:hover { color: #b42318; background: rgba(244, 33, 46, .08); border-color: rgba(244, 33, 46, .18); }

      .xit-body {
        flex: 1 1 auto;
        min-height: 0;
        padding: 16px 18px 18px;
        background:
          linear-gradient(180deg, rgba(245,248,250,.92) 0%, #fff 100%);
        overflow: auto;
        scrollbar-width: thin;
        scrollbar-color: rgba(83, 100, 113, .38) transparent;
      }
      .xit-body::-webkit-scrollbar { width: 8px; height: 8px; }
      .xit-body::-webkit-scrollbar-thumb { background: rgba(83, 100, 113, .32); border-radius: 999px; }
      .xit-body::-webkit-scrollbar-thumb:hover { background: rgba(83, 100, 113, .50); }

      .xit-control-card,
      .xit-posts-panel,
      .xit-table,
      .xit-log,
      .xit-section-title {
        border: 1px solid var(--xit-border);
        background: var(--xit-card-solid);
        box-shadow: 0 10px 30px rgba(15, 20, 25, .045);
      }
      .xit-control-card {
        padding: 14px;
        border-radius: 20px;
      }
      .xit-grid {
        display: grid;
        grid-template-columns: minmax(260px, 1fr) 150px 176px;
        gap: 12px;
        align-items: end;
      }
      .xit-grid label {
        display: block;
        color: var(--xit-muted);
        font-size: 12px;
        font-weight: 850;
      }
      .xit-grid input {
        width: 100%;
        height: 48px;
        margin-top: 7px;
        padding: 0 15px;
        color: var(--xit-text);
        background: #fff;
        border: 1px solid rgba(15, 20, 25, .12);
        border-radius: 16px;
        outline: none;
        font-weight: 800;
        transition: border-color .14s ease, box-shadow .14s ease, background .14s ease, transform .14s ease;
      }
      .xit-grid input:hover { background: #fbfdff; border-color: rgba(15,20,25,.18); }
      .xit-grid input:focus { border-color: var(--xit-accent); box-shadow: 0 0 0 4px rgba(29, 155, 240, .13); }

      .xit-filter-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 9px;
        margin-top: 13px;
      }
      .xit-check { position: relative; display: inline-flex; align-items: center; cursor: pointer; }
      .xit-check input { position: absolute; opacity: 0; pointer-events: none; }
      .xit-check span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 38px;
        padding: 0 15px;
        border: 1px solid rgba(15, 20, 25, .10);
        border-radius: 999px;
        color: var(--xit-muted);
        background: #f7f9f9;
        font-weight: 950;
        transition: transform .14s ease, background .14s ease, color .14s ease, box-shadow .14s ease, border-color .14s ease;
      }
      .xit-check span::before {
        content: '';
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: currentColor;
        opacity: .38;
      }
      .xit-check span:hover { transform: translateY(-1px); box-shadow: 0 8px 18px rgba(15, 20, 25, .08); }
      .xit-check input:checked + span { color: #fff; border-color: #0f1419; background: #0f1419; }
      .xit-check input:checked + span::before { opacity: 1; background: var(--xit-accent); box-shadow: 0 0 0 3px rgba(29,155,240,.22); }
      .xit-hint { color: var(--xit-muted); font-size: 12px; }

      .xit-buttons {
        display: grid;
        grid-template-columns: 1.15fr 1fr 1fr 1fr;
        gap: 12px;
        margin-top: 14px;
      }
      .xit-buttons button {
        position: relative;
        height: 46px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        border: 1px solid transparent;
        border-radius: 16px;
        color: #fff;
        background: #0f1419;
        font-weight: 950;
        cursor: pointer;
        box-shadow: 0 10px 24px rgba(15, 20, 25, .16);
        transition: transform .14s ease, box-shadow .14s ease, opacity .14s ease, background .14s ease, border-color .14s ease;
        overflow: hidden;
      }
      .xit-buttons button::after {
        content: '';
        position: absolute;
        inset: 0;
        background: linear-gradient(120deg, transparent, rgba(255,255,255,.16), transparent);
        transform: translateX(-120%);
        transition: transform .35s ease;
      }
      .xit-buttons button:hover::after { transform: translateX(120%); }
      .xit-buttons button:hover { transform: translateY(-1px); box-shadow: 0 14px 30px rgba(15, 20, 25, .18); }
      .xit-buttons button:active { transform: translateY(1px) scale(.99); }
      .xit-buttons button:disabled { cursor: not-allowed; opacity: .55; transform: none; box-shadow: none; }
      .xit-buttons button.secondary {
        color: var(--xit-text);
        background: #f0f3f5;
        border-color: rgba(15, 20, 25, .06);
        box-shadow: none;
      }
      .xit-buttons button.secondary:hover { background: #e9eef1; box-shadow: 0 8px 18px rgba(15, 20, 25, .06); }
      #xit-stop.secondary { color: #7a3b00; background: rgba(255, 196, 0, .13); }
      #xit-stop.secondary:hover { background: rgba(255, 196, 0, .20); }
      #xit.xit-running #xit-start::before,
      #xit.xit-stopping #xit-start::before {
        content: '';
        display: inline-block;
        width: 14px;
        height: 14px;
        border: 2px solid rgba(255, 255, 255, .35);
        border-top-color: #fff;
        border-radius: 50%;
        animation: xit-spin .8s linear infinite;
      }
      #xit.xit-stopping #xit-stop { color: #8a5a00; background: rgba(255, 196, 0, .22); }
      @keyframes xit-spin { to { transform: rotate(360deg); } }

      .xit-progress {
        margin-top: 14px;
        padding: 12px 13px;
        background: linear-gradient(180deg, #f8fafb 0%, #f3f6f8 100%);
        border: 1px solid rgba(15, 20, 25, .055);
        border-radius: 16px;
      }
      .xit-progress-top {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 10px;
        color: var(--xit-muted);
        font-size: 12px;
        font-weight: 900;
      }
      .xit-bar { height: 9px; background: #e6ecf0; border-radius: 999px; overflow: hidden; }
      .xit-bar > div {
        width: 0;
        height: 100%;
        background: linear-gradient(90deg, #1d9bf0, #7cc7ff);
        border-radius: 999px;
        transition: width .25s ease;
      }
      #xit.xit-running .xit-bar > div,
      #xit.xit-stopping .xit-bar > div {
        background-size: 32px 32px;
        background-image: linear-gradient(135deg, rgba(255,255,255,.32) 25%, transparent 25%, transparent 50%, rgba(255,255,255,.32) 50%, rgba(255,255,255,.32) 75%, transparent 75%, transparent);
        animation: xit-stripe 1s linear infinite;
      }
      @keyframes xit-stripe { to { background-position: 32px 0; } }

      .xit-stats {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 11px;
        margin-top: 14px;
      }
      .xit-stat {
        position: relative;
        padding: 14px 9px 13px;
        background: #fff;
        border: 1px solid var(--xit-border);
        border-radius: 18px;
        text-align: center;
        box-shadow: 0 10px 30px rgba(15, 20, 25, .04);
        transition: transform .14s ease, box-shadow .14s ease, background .14s ease, border-color .14s ease;
        overflow: hidden;
      }
      .xit-stat::before {
        content: '';
        position: absolute;
        left: 0;
        right: 0;
        top: 0;
        height: 3px;
        background: linear-gradient(90deg, rgba(29,155,240,.75), rgba(29,155,240,.12));
        opacity: .65;
      }
      .xit-stat:hover { transform: translateY(-2px); background: #fff; border-color: rgba(29,155,240,.22); box-shadow: 0 16px 34px rgba(15, 20, 25, .08); }
      .xit-stat strong { display: block; font-size: 25px; line-height: 1.05; font-weight: 950; letter-spacing: -.6px; }
      .xit-stat span { display: block; margin-top: 5px; color: var(--xit-muted); font-size: 12px; font-weight: 850; }

      .xit-posts-panel {
        margin-top: 14px;
        border-radius: 20px;
        overflow: hidden;
      }
      .xit-posts-title,
      .xit-section-title {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 13px 15px;
        color: var(--xit-text);
        background: linear-gradient(180deg, #fff 0%, #f8fafb 100%);
        font-size: 13px;
        font-weight: 950;
      }
      .xit-section-title {
        margin-top: 14px;
        border-bottom: 0;
        border-radius: 20px 20px 0 0;
        box-shadow: 0 8px 24px rgba(15, 20, 25, .035);
      }
      .xit-section-title small { color: var(--xit-muted); font-size: 12px; font-weight: 750; }
      .xit-posts-title button,
      .xit-expand {
        border: 0;
        padding: 5px 10px;
        border-radius: 999px;
        color: #0878c9;
        background: rgba(29, 155, 240, .10);
        font: inherit;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        transition: background .14s ease, transform .14s ease;
      }
      .xit-posts-title button:hover,
      .xit-expand:hover { background: rgba(29, 155, 240, .16); transform: translateY(-1px); }
      .xit-post-list { max-height: none; overflow: visible; }
      .xit-post-row {
        display: grid;
        grid-template-columns: 34px minmax(0, 1fr) 58px 58px 58px 58px;
        gap: 10px;
        align-items: center;
        padding: 11px 15px;
        border-top: 1px solid rgba(15, 20, 25, .055);
        font-size: 12px;
        transition: background .14s ease;
      }
      .xit-post-row:hover { background: #fbfdff; }
      .xit-post-row.header {
        position: sticky;
        top: -16px;
        z-index: 2;
        color: var(--xit-muted);
        background: rgba(255,255,255,.96);
        backdrop-filter: blur(12px);
        font-weight: 950;
      }
      .xit-post-text { min-width: 0; }
      .xit-post-text a { color: var(--xit-text); text-decoration: none; font-weight: 950; }
      .xit-post-text a:hover { color: var(--xit-accent); }
      .xit-post-text small { display: block; margin-top: 3px; color: var(--xit-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .xit-post-num, .xit-num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 950; }

      .xit-table {
        overflow: visible;
        margin-top: 0;
        border-radius: 0 0 20px 20px;
        border-top: 0;
      }
      .xit-table-head {
        position: sticky;
        top: -16px;
        z-index: 3;
        display: grid;
        grid-template-columns: 44px minmax(190px, 1fr) 82px 66px 66px 66px 66px;
        gap: 10px;
        align-items: center;
        padding: 12px 15px;
        color: var(--xit-muted);
        background: rgba(255,255,255,.96);
        backdrop-filter: blur(12px);
        border-bottom: 1px solid rgba(15, 20, 25, .07);
        font-size: 12px;
        font-weight: 950;
      }
      .xit-sort-head {
        border: 0;
        padding: 0;
        color: inherit;
        background: transparent;
        font: inherit;
        text-align: right;
        cursor: pointer;
      }
      .xit-sort-head.user { text-align: left; }
      .xit-sort-head:hover, .xit-sort-head.active { color: var(--xit-text); }
      .xit-account {
        display: grid;
        grid-template-columns: 44px minmax(190px, 1fr) 82px 66px 66px 66px 66px;
        gap: 10px;
        align-items: center;
        padding: 13px 15px;
        border-bottom: 1px solid rgba(15, 20, 25, .055);
        transition: background .14s ease, transform .14s ease;
      }
      .xit-account:hover { background: #fbfdff; }
      .xit-rank { color: var(--xit-muted); font-weight: 900; }
      .xit-main-user { min-width: 0; }
      .xit-account a { color: var(--xit-text); text-decoration: none; font-weight: 950; }
      .xit-account a:hover { color: var(--xit-accent); }
      .xit-account small { display: block; color: var(--xit-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .xit-detail { grid-column: 2 / -1; padding: 0 0 2px; }
      .xit-detail-item { margin-top: 9px; padding: 10px; border: 1px solid rgba(15, 20, 25, .07); border-radius: 14px; background: #f7f9f9; }
      .xit-detail-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--xit-muted); font-size: 12px; font-weight: 950; }
      .xit-detail-top a { color: var(--xit-accent); font-weight: 950; }
      .xit-comment { display: block; margin-top: 7px; color: var(--xit-text); text-decoration: none; word-break: break-word; }
      .xit-comment:hover { text-decoration: underline; }
      .xit-log {
        margin-top: 14px;
        padding: 12px 14px;
        color: var(--xit-muted);
        border-radius: 18px;
        font-size: 12px;
        white-space: pre-wrap;
      }
      .xit-empty { padding: 24px 12px; color: var(--xit-muted); text-align: center; }
      .xit-toast {
        position: absolute;
        left: 50%;
        bottom: 18px;
        z-index: 4;
        max-width: calc(100% - 32px);
        transform: translate(-50%, 12px);
        padding: 10px 14px;
        border-radius: 999px;
        color: #fff;
        background: rgba(15, 20, 25, .94);
        box-shadow: 0 12px 34px rgba(15, 20, 25, .24);
        font-size: 12px;
        font-weight: 950;
        opacity: 0;
        pointer-events: none;
        transition: opacity .18s ease, transform .18s ease;
      }
      .xit-toast.show { opacity: 1; transform: translate(-50%, 0); }
      .xit-toast[data-type="success"] { background: rgba(0, 137, 85, .95); }
      .xit-toast[data-type="warn"] { background: rgba(138, 90, 0, .95); }
      .xit-toast[data-type="error"] { background: rgba(180, 35, 24, .95); }

      @media (max-width: 760px) {
        #xit { right: 8px; bottom: 8px; width: calc(100vw - 16px); min-width: 0; max-height: calc(100vh - 16px); border-radius: 20px; }
        .xit-head { padding: 14px; }
        .xit-head button { width: 36px; height: 36px; border-radius: 12px; }
        .xit-body { padding: 12px; }
        .xit-grid { grid-template-columns: 1fr 1fr; }
        .xit-grid label:first-child { grid-column: 1 / -1; }
        .xit-buttons { grid-template-columns: 1fr 1fr; }
        .xit-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .xit-table-head, .xit-account { grid-template-columns: 34px minmax(120px, 1fr) 56px 46px 46px 46px 46px; gap: 6px; padding: 10px 9px; }
        .xit-post-row { grid-template-columns: 28px minmax(120px, 1fr) 40px 40px 40px 40px; gap: 6px; padding: 10px 9px; }
        .xit-section-title { align-items: flex-start; flex-direction: column; }
      }
    </style>
    <div class="xit-head">
      <div class="xit-title-wrap">
        <div class="xit-title">互动工具箱</div>
        <div class="xit-sub" id="xit-status">使用当前 X 登录会话自动查询</div>
      </div>
      <div class="xit-head-actions">
        <button id="xit-min" title="最小化" aria-label="最小化"><span aria-hidden="true">−</span></button>
        <button id="xit-close" title="关闭" aria-label="关闭"><span aria-hidden="true">×</span></button>
      </div>
    </div>
    <div class="xit-body">
      <div class="xit-control-card">
      <div class="xit-grid">
        <label>目标账号
          <input id="xit-username" placeholder="@username" autocomplete="off">
        </label>
        <label>帖子数
          <input id="xit-posts" type="number" min="1" max="100" value="20">
        </label>
        <label>间隔 ms
          <input id="xit-delay" type="number" min="500" max="10000" step="100" value="1800">
        </label>
      </div>
      <div class="xit-filter-row">
        <label class="xit-check"><input id="xit-replies" type="checkbox" checked><span>评论</span></label>
        <label class="xit-check"><input id="xit-likes" type="checkbox" checked><span>点赞</span></label>
        <label class="xit-check"><input id="xit-reposts" type="checkbox" checked><span>转发/引用</span></label>
        <span class="xit-hint">每个列表自动翻页到结束，同一用户同一帖子同一类型只计一次</span>
      </div>
      <div class="xit-buttons">
        <button id="xit-start"><span>开始查询</span></button>
        <button id="xit-stop" class="secondary"><span>停止</span></button>
        <button id="xit-copy" class="secondary"><span>复制 CSV</span></button>
        <button id="xit-debug" class="secondary"><span>复制调试</span></button>
      </div>
      <div class="xit-progress">
        <div class="xit-progress-top">
          <span id="xit-progress-text">等待开始</span>
          <span id="xit-progress-num">0%</span>
        </div>
        <div class="xit-bar"><div id="xit-progress-bar"></div></div>
      </div>
      </div>
      <div class="xit-stats">
        <div class="xit-stat"><strong id="xit-users">0</strong><span>账号</span></div>
        <div class="xit-stat"><strong id="xit-reply-total">0</strong><span>评论</span></div>
        <div class="xit-stat"><strong id="xit-like-total">0</strong><span>点赞</span></div>
        <div class="xit-stat"><strong id="xit-repost-total">0</strong><span>转发</span></div>
        <div class="xit-stat"><strong id="xit-quote-total">0</strong><span>引用</span></div>
      </div>
      <div class="xit-posts-panel">
        <div class="xit-posts-title">
          <span id="xit-post-count">本次分析帖子：0</span>
          <button id="xit-post-toggle" type="button">收起</button>
        </div>
        <div class="xit-post-list" id="xit-post-list"><div class="xit-empty">开始后显示抓到的帖子</div></div>
      </div>
      <div class="xit-section-title">
        <span>互动排名</span>
        <small id="xit-result-hint">点击表头排序，展开用户可看明细</small>
      </div>
      <div class="xit-table" id="xit-table"><div class="xit-empty">输入账号后开始查询</div></div>
      <div class="xit-log" id="xit-log">提示：这是网页内部接口方案，接口变化或风控时可能失败。</div>
    </div>
    <div class="xit-toast" id="xit-toast" role="status" aria-live="polite"></div>
  `;

  document.documentElement.appendChild(panel);

  const $ = (selector) => panel.querySelector(selector);

  installPerformanceObserver();

  $('#xit-min').addEventListener('click', () => panel.classList.toggle('xit-min'));
  $('#xit-close').addEventListener('click', () => panel.remove());
  $('#xit-stop').addEventListener('click', () => {
    if (!state.running) {
      toast('当前没有正在运行的查询', 'warn');
      return;
    }
    state.stop = true;
    setRunUi('stopping');
    log('已请求停止，当前请求结束后会停下。');
    toast('已请求停止，当前请求结束后会停下', 'warn');
  });
  $('#xit-copy').addEventListener('click', copyCsv);
  $('#xit-debug').addEventListener('click', copyDebug);
  $('#xit-post-toggle').addEventListener('click', () => {
    state.postsExpanded = !state.postsExpanded;
    renderPostsList();
  });
  $('#xit-table').addEventListener('click', (event) => {
    const sortButton = event.target.closest('[data-xit-sort]');
    if (sortButton) {
      const nextSort = sortButton.dataset.xitSort;
      if (state.sort === nextSort) {
        state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
      } else {
        state.sort = nextSort;
        state.sortDir = nextSort === 'username' || nextSort === 'name' ? 'asc' : 'desc';
      }
      render();
      return;
    }

    const toggleButton = event.target.closest('[data-xit-toggle]');
    if (toggleButton) {
      const id = toggleButton.dataset.xitToggle;
      if (state.expanded.has(id)) state.expanded.delete(id);
      else state.expanded.add(id);
      render();
    }
  });
  $('#xit-start').addEventListener('click', () => {
    if (state.running) {
      toast('正在查询中，先等这一轮结束或点停止', 'warn');
      return;
    }
    run().catch((error) => {
      state.running = false;
      setRunUi('error');
      setProgress(state.progress.done, state.progress.total, '查询失败');
      log('失败：' + friendlyError(error));
      toast('查询失败：' + friendlyError(error), 'error');
    });
  });
  setRunUi('idle');

  async function run() {
    if (state.running) return;

    const username = cleanUsername($('#xit-username').value);
    if (!username) {
      log('请输入目标账号。');
      toast('先输入目标账号', 'warn');
      return;
    }

    state.running = true;
    setRunUi('running');
    toast(`开始查询 @${username}`);
    state.stop = false;
    state.rows.clear();
    state.seen.clear();
    state.publicTotals = {
      reply: 0,
      like: 0,
      repost: 0,
      quote: 0,
    };
    state.posts = [];
    state.logs = [];
    state.debugSamples = [];
    state.targetUserId = '';
    state.expanded.clear();
    state.sort = 'score';
    state.sortDir = 'desc';
    render();

    const maxPosts = clampNumber($('#xit-posts').value, 1, 100, 20);
    const maxPages = AUTO_PAGE_LIMIT;
    const delayMs = clampNumber($('#xit-delay').value, 500, 10000, 1800);
    const fetchReplies = $('#xit-replies').checked;
    const fetchLikes = $('#xit-likes').checked;
    const fetchReposts = $('#xit-reposts').checked;

    log('正在准备 X 网页会话。');
    setProgress(0, 1, '发现网页接口');
    await discoverRuntime();
    requireOps(['UserTweets']);

    const target = await getUser(username, delayMs);
    if (!target.id) throw new Error('没有找到账号 ID。');
    state.targetUserId = target.id;

    log(`目标账号：@${target.username} (${target.id})`);
    setProgress(1, 8, '读取最近帖子');

    const posts = await getUserTweets(target.id, maxPosts, delayMs);
    state.posts = posts;
    state.publicTotals = calculatePublicTotals(posts);
    log(`读取到 ${posts.length} 条帖子。`);
    log(`公开总数：评论 ${state.publicTotals.reply}，点赞 ${state.publicTotals.like}，转发 ${state.publicTotals.repost}，引用 ${state.publicTotals.quote}。`);
    render();

    const enabledTypes = [];
    if (fetchReplies) enabledTypes.push('reply');
    if (fetchLikes) enabledTypes.push('like');
    if (fetchReposts) enabledTypes.push('repost', 'quote');

    state.progress.total = Math.max(1, posts.length * enabledTypes.length);
    state.progress.done = 0;

    for (const [index, post] of posts.entries()) {
      if (state.stop) break;
      log(`处理帖子 ${index + 1}/${posts.length}: ${post.id}`);

      if (fetchReplies) {
        await collectReplies(post.id, maxPages, delayMs);
        tick(`评论 ${index + 1}/${posts.length}`);
      }

      if (fetchLikes) {
        await collectUsersList('like', 'Favoriters', post.id, maxPages, delayMs);
        tick(`点赞 ${index + 1}/${posts.length}`);
      }

      if (fetchReposts) {
        await collectUsersList('repost', 'Retweeters', post.id, maxPages, delayMs);
        tick(`转发 ${index + 1}/${posts.length}`);

        await collectQuotes(post, maxPages, delayMs);
        tick(`引用 ${index + 1}/${posts.length}`);
      }
    }

    state.running = false;
    setRunUi(state.stop ? 'stopped' : 'done');
    setProgress(state.progress.total, state.progress.total, state.stop ? '已停止' : '查询完成');
    log(state.stop ? '已停止。' : '完成。');
    toast(state.stop ? '已停止' : '查询完成', state.stop ? 'warn' : 'success');
  }

  function installPerformanceObserver() {
    if (typeof PerformanceObserver !== 'function') return;
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          rememberObservedGraphqlUrl(entry.name || '');
        }
      });
      observer.observe({ entryTypes: ['resource'] });
    } catch {
      // 忽略浏览器不支持的情况。
    }
  }

  function rememberObservedGraphqlUrl(url) {
    const match = String(url || '').match(/\/i\/api\/graphql\/([^/?#]+)\/([^/?#]+)/);
    if (!match) return;
    const id = decodeURIComponent(match[1]);
    const op = decodeURIComponent(match[2]);
    if (!id || !op) return;
    state.observedOps[op] = id;
    if (OPS.includes(op)) state.opIds[op] = id;
  }

  async function discoverRuntime() {
    state.csrf = readCookie('ct0');
    if (!state.csrf) {
      throw new Error('没有找到 ct0 cookie。请确认你已经登录 X。');
    }

    const texts = [document.documentElement.innerHTML];
    learnOpsFromPerformance();
    const resourceUrls = performance.getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter(Boolean);
    const scripts = [
      ...Array.from(document.scripts).map((script) => script.src),
      ...Array.from(document.querySelectorAll('link[href]')).map((link) => link.href),
      ...resourceUrls,
    ]
      .filter((src) => src && /(?:abs\.twimg\.com|x\.com|twitter\.com).*\.(?:js|mjs)(?:\?|$)/.test(src))
      .filter((src, index, list) => list.indexOf(src) === index)
      .slice(0, 80);

    for (const src of scripts) {
      try {
        texts.push(await fetchText(src));
      } catch (error) {
        if (isImportantRuntimeScript(src)) {
          log(`脚本读取失败：${shortUrl(src)} (${friendlyError(error)})`);
        }
      }
    }

    for (const text of texts) {
      state.bearer ||= findBearer(text);
      for (const op of OPS) {
        state.opIds[op] ||= findOperationId(text, op);
      }
    }

    applyOperationIds(BUILTIN_OP_IDS, '内置');
    await loadRemoteOperationIds();

    for (const [op, id] of Object.entries(state.observedOps)) {
      state.opIds[op] = id;
    }

    const found = Object.entries(state.opIds)
      .filter(([, id]) => id)
      .map(([op]) => op);
    log(`已发现接口：${found.join(', ') || '无'}`);
    const observed = Object.keys(state.observedOps);
    if (observed.length > 0) {
      log(`页面实际请求过：${observed.slice(0, 14).join(', ')}${observed.length > 14 ? '...' : ''}`);
    }

    if (!state.bearer) {
      throw new Error('没有发现网页 Bearer。请刷新 X 页面后重试。');
    }
  }

  function findBearer(text) {
    const bearerMatch = text.match(/Bearer\s+([A-Za-z0-9%._-]+)/);
    if (bearerMatch) return decodeURIComponent(bearerMatch[1]);

    const tokenMatch = text.match(/AAAAAAAAAAAAAAAAAAAAA[A-Za-z0-9%._-]{80,}/);
    return tokenMatch ? decodeURIComponent(tokenMatch[0]) : '';
  }

  function findOperationId(text, op) {
    const escaped = op.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patterns = [
      new RegExp(`queryId:"([^"]+)"[\\s\\S]{0,1200}operationName:"${escaped}"`),
      new RegExp(`operationName:"${escaped}"[\\s\\S]{0,1200}queryId:"([^"]+)"`),
      new RegExp(`/graphql/([^/"?]+)/${escaped}`),
      new RegExp(`"${escaped}"[\\s\\S]{0,1400}"queryId":"([^"]+)"`),
      new RegExp(`"queryId":"([^"]+)"[\\s\\S]{0,1400}"operationName":"${escaped}"`),
      new RegExp(`operationName:${escaped}[\\s\\S]{0,1200}queryId:"([^"]+)"`),
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) return match[1];
    }

    const index = text.indexOf(op);
    if (index >= 0) {
      const start = Math.max(0, index - 1200);
      const end = Math.min(text.length, index + 1200);
      const windowText = text.slice(start, end);
      const candidates = Array.from(windowText.matchAll(/queryId["']?\s*[:=]\s*["']([^"']+)["']/g))
        .map((match) => match[1])
        .filter((value) => /^[A-Za-z0-9_-]{10,}$/.test(value));
      if (candidates.length > 0) return candidates[0];
    }

    return '';
  }

  function learnOpsFromPerformance() {
    for (const entry of performance.getEntriesByType('resource')) {
      rememberObservedGraphqlUrl(entry.name || '');
    }
  }

  function applyOperationIds(ids, source) {
    const applied = [];
    for (const op of OPS) {
      if (!ids[op]) continue;
      if (state.opIds[op] !== ids[op]) {
        applied.push(op);
      }
      state.opIds[op] = ids[op];
    }
    if (applied.length > 0) {
      log(`${source}接口配置：${applied.join(', ')}`);
    }
  }

  async function loadRemoteOperationIds() {
    try {
      const text = await fetchText(PLACEHOLDER_URL);
      const data = JSON.parse(text);
      const ids = {};
      for (const op of OPS) {
        if (!data?.[op]) continue;
        if (data[op].queryId) ids[op] = data[op].queryId;
        if (data[op].features) state.opFeatures[op] = data[op].features;
        if (data[op].fieldToggles) state.opFieldToggles[op] = data[op].fieldToggles;
      }
      applyOperationIds(ids, '远程');
    } catch (error) {
      log(`远程接口配置读取失败，使用内置配置：${friendlyError(error)}`);
    }
  }

  function fetchText(url) {
    if (typeof GM_xmlhttpRequest === 'function') {
      return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method: 'GET',
          url,
          timeout: 15000,
          onload: (response) => {
            if (response.status >= 200 && response.status < 300) {
              resolve(response.responseText || '');
            } else {
              reject(new Error(`HTTP ${response.status}`));
            }
          },
          onerror: () => reject(new Error('network error')),
          ontimeout: () => reject(new Error('timeout')),
        });
      });
    }

    return fetch(url, { credentials: 'include' }).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    });
  }

  function shortUrl(url) {
    try {
      const parsed = new URL(url);
      const name = parsed.pathname.split('/').pop() || parsed.hostname;
      return `${parsed.hostname}/${name.slice(0, 48)}`;
    } catch {
      return String(url).slice(0, 70);
    }
  }

  function isImportantRuntimeScript(url) {
    try {
      const host = new URL(url).hostname;
      return /(^|\.)x\.com$|(^|\.)twitter\.com$|(^|\.)twimg\.com$/.test(host) && !/ads|analytics/i.test(url);
    } catch {
      return false;
    }
  }

  function requireOps(required) {
    const missing = required.filter((op) => !state.opIds[op]);
    if (missing.length > 0) {
      throw new Error(`缺少 X 网页接口：${missing.join(', ')}。请刷新 X 页面，或等待脚本适配 X 新版本。`);
    }
  }

  async function getUser(username, delayMs) {
    try {
      const data = await gql('UserByScreenName', {
        screen_name: username,
        withSafetyModeUserFields: true,
      }, delayMs);

      const user = data?.data?.user?.result;
      if (user?.rest_id || user?.id_str) {
        return {
          id: user?.rest_id || user?.id_str || '',
          username: getUserScreenName(user) || username,
          name: getUserDisplayName(user) || username,
        };
      }
    } catch (error) {
      log(`GraphQL 账号查询失败，回退 widgets：${friendlyError(error)}`);
    }

    const widgetUser = await getUserFromWidget(username);
    if (widgetUser.id) {
      log(`账号信息来自 widgets：@${widgetUser.username} (${widgetUser.id})`);
      return widgetUser;
    }

    return {};
  }

  async function getUserFromWidget(username) {
    try {
      const url = `https://cdn.syndication.twimg.com/widgets/followbutton/info.json?screen_names=${encodeURIComponent(username)}`;
      const text = await fetchText(url);
      const data = JSON.parse(text.replace(/^[^(]*\(/, '').replace(/\);?$/, ''));
      const user = Array.isArray(data) ? data[0] : null;
      if (!user?.id) return {};

      return {
        id: String(user.id),
        username: user.screen_name || username,
        name: user.name || user.screen_name || username,
      };
    } catch (error) {
      log(`widgets 账号查询失败，回退 GraphQL：${friendlyError(error)}`);
      return {};
    }
  }

  async function getUserTweets(userId, maxPosts, delayMs) {
    const tweets = [];
    let cursor = '';

    while (tweets.length < maxPosts && !state.stop) {
      const data = await gql('UserTweets', {
        userId,
        count: Math.min(40, maxPosts - tweets.length),
        cursor: cursor || undefined,
        includePromotedContent: false,
        withQuickPromoteEligibilityTweetFields: false,
        withVoice: false,
        withV2Timeline: true,
      }, delayMs);

      const pageTweets = extractTweets(data)
        .filter((tweet) => tweet.authorId === userId)
        .filter((tweet) => !tweets.some((existing) => existing.id === tweet.id));
      tweets.push(...pageTweets);

      const next = extractBottomCursor(data);
      if (!next || next === cursor || pageTweets.length === 0) break;
      cursor = next;
    }

    return tweets.slice(0, maxPosts);
  }

  async function collectUsersList(type, op, postId, maxPages, delayMs) {
    if (!state.opIds[op]) {
      log(`跳过${TYPE_LABELS[type]}：缺少 ${op} 接口。你可以手动打开任意帖子的${TYPE_LABELS[type]}列表一次，让脚本从页面实际请求里学习接口。`);
      return;
    }

    let cursor = '';
    for (let page = 0; page < maxPages && !state.stop; page++) {
      try {
        const data = await gql(op, {
          tweetId: postId,
          count: 100,
          cursor: cursor || undefined,
          includePromotedContent: true,
        }, delayMs);

        const users = extractUsers(data);
        rememberDebugParse(op, { postId, page: page + 1, parsedUsers: users.slice(0, 8) });
        log(`${TYPE_LABELS[type]}第 ${page + 1} 页返回 ${users.length} 个账号。`);
        for (const user of users) addInteraction(type, postId, user, postId, { tweetId: postId });

        const next = extractBottomCursor(data);
        if (!next || next === cursor || users.length === 0) break;
        if (page === maxPages - 1) log(`${TYPE_LABELS[type]}已达到自动翻页保护上限，已先保留当前结果。`);
        cursor = next;
      } catch (error) {
        log(`${TYPE_LABELS[type]}失败：${friendlyError(error)}`);
        break;
      }
    }
  }

  async function collectSearchType(type, rawQuery, postId, maxPages, delayMs) {
    if (!state.opIds.SearchTimeline) {
      log(`跳过${TYPE_LABELS[type]}：缺少 SearchTimeline 接口。`);
      return 0;
    }

    let cursor = '';
    let added = 0;
    for (let page = 0; page < maxPages && !state.stop; page++) {
      try {
        const data = await searchTimelineGql(rawQuery, cursor, delayMs);

        const tweets = extractTweets(data);
        rememberDebugParse('SearchTimeline', {
          type,
          rawQuery,
          page: page + 1,
          parsedTweets: tweets.slice(0, 8),
        });
        for (const tweet of tweets) {
          if (tweet.authorId) {
            if (addInteraction(type, postId, {
              id: tweet.authorId,
              username: tweet.authorUsername || tweet.authorId,
              name: tweet.authorName || tweet.authorUsername || tweet.authorId,
            }, tweet.id, {
              tweetId: tweet.id,
              text: tweet.text,
              createdAt: tweet.createdAt,
            })) {
              added++;
            }
          }
        }

        const next = extractBottomCursor(data);
        if (!next || next === cursor || tweets.length === 0) break;
        if (page === maxPages - 1) log(`${TYPE_LABELS[type]}已达到自动翻页保护上限，已先保留当前结果。`);
        cursor = next;
      } catch (error) {
        log(`${TYPE_LABELS[type]}失败：${friendlyError(error)}`);
        if (type === 'quote') {
          const addedByAdaptive = await collectAdaptiveSearchType(type, rawQuery, postId, maxPages, delayMs);
          added += addedByAdaptive;
        }
        break;
      }
    }

    return added;
  }

  async function collectQuotes(post, maxPages, delayMs) {
    if (!Number(post.quoteCount || 0)) {
      return;
    }

    // X 的“引用 / 转帖 / 喜欢”虽然在同一个活动页里，但引用不一定走 SearchTimeline。
    // 所以先按活动页 DOM 抓：当前页面如果正好是引用页，就直接读当前页；否则再开隐藏活动页兜底。
    const addedFromVisiblePage = await collectQuotesFromVisiblePage(post, maxPages, delayMs);
    if (addedFromVisiblePage > 0) {
      log(`当前引用页抓到 ${addedFromVisiblePage} 个账号。`);
      if (addedFromVisiblePage >= Number(post.quoteCount || 0)) return;
    }

    const addedFromQuotePages = await collectQuotesFromQuotePages(post, maxPages, delayMs);
    if (addedFromQuotePages > 0) {
      log(`引用活动页抓到 ${addedFromQuotePages} 个账号。`);
      if (sum('quote') >= Number(post.quoteCount || 0)) return;
    }

    const queries = [
      `quoted_tweet_id:${post.id}`,
      `url:${post.id}`,
    ];

    if (post.authorUsername) {
      queries.push(`"x.com/${post.authorUsername}/status/${post.id}"`);
      queries.push(`"twitter.com/${post.authorUsername}/status/${post.id}"`);
    }

    for (const query of queries) {
      if (state.stop) break;
      const added = await collectSearchType('quote', query, post.id, maxPages, delayMs);
      if (added > 0) {
        log(`引用查询命中：${query}`);
        break;
      }
    }
  }

  async function collectQuotesFromVisiblePage(post, maxPages, delayMs) {
    if (!isLikelyQuoteActivityPage(post)) return 0;
    await sleep(Math.max(600, Math.floor(delayMs / 3)));
    const added = collectQuoteArticlesFromDocument(document, post, '当前引用页');
    rememberDebugParse('quote_visible_dom', {
      postId: post.id,
      href: location.href,
      added,
      articles: document.querySelectorAll('article[data-testid="tweet"]').length,
    });
    return added;
  }

  function isLikelyQuoteActivityPage(post) {
    const postId = String(post?.id || '');
    if (!postId) return false;
    const path = location.pathname;
    const statusPath = path.includes(`/status/${postId}`);
    const quotePath = /\/(quotes|retweets\/with_comments)(?:\/|$)/.test(path);
    if (statusPath && quotePath) return true;

    const selectedText = Array.from(document.querySelectorAll('[aria-selected="true"], [role="tab"][aria-selected="true"]'))
      .map((node) => (node.textContent || '').trim())
      .filter(Boolean)
      .join(' ');
    return statusPath && /引用|Quotes?/i.test(selectedText);
  }

  async function collectQuotesFromQuotePages(post, maxPages, delayMs) {
    if (!post?.id || !post.authorUsername) return 0;

    const routes = [
      `/${encodeURIComponent(post.authorUsername)}/status/${encodeURIComponent(post.id)}/retweets/with_comments`,
      `/${encodeURIComponent(post.authorUsername)}/status/${encodeURIComponent(post.id)}/quotes`,
    ];

    let added = 0;
    for (const route of routes) {
      if (state.stop) break;
      const before = sum('quote');
      const url = new URL(route, location.origin).toString();
      await collectQuotesFromQuotePageUrl(post, url, maxPages, delayMs);
      added += Math.max(0, sum('quote') - before);
      if (Number(post.quoteCount || 0) > 0 && sum('quote') >= Number(post.quoteCount || 0)) break;
    }

    return added;
  }

  async function collectQuotesFromQuotePageUrl(post, url, maxPages, delayMs) {
    const quoteTarget = Number(post.quoteCount || 0);
    const scrollLimit = Math.min(Math.max(4, maxPages || 4), 20);
    const iframe = document.createElement('iframe');
    iframe.src = url;
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = [
      'position:fixed',
      'left:-12000px',
      'top:-12000px',
      'width:620px',
      'height:960px',
      'opacity:0',
      'pointer-events:none',
      'border:0',
      'z-index:-1',
    ].join(';');

    let stableRounds = 0;
    document.body.appendChild(iframe);
    log(`尝试从引用活动页读取：${shortUrl(url)}`);

    try {
      await waitForIframeDocument(iframe, Math.max(14000, delayMs * 7));

      for (let page = 0; page < scrollLimit && !state.stop; page++) {
        await sleep(Math.max(1500, delayMs));

        const doc = iframe.contentDocument;
        if (!doc?.body) break;

        const before = sum('quote');
        const addedThisRound = collectQuoteArticlesFromDocument(doc, post, '隐藏引用页');

        rememberDebugParse('quote_page_dom', {
          postId: post.id,
          url,
          page: page + 1,
          articles: doc.querySelectorAll('article[data-testid="tweet"]').length,
          addedThisRound,
          totalQuote: sum('quote'),
          title: doc.title || '',
        });

        if (quoteTarget > 0 && sum('quote') >= quoteTarget) break;
        stableRounds = sum('quote') === before ? stableRounds + 1 : 0;
        if (stableRounds >= 3 && page >= 2) break;

        const scroller = doc.scrollingElement || doc.documentElement || doc.body;
        const previousTop = Number(scroller.scrollTop || 0);
        const nextTop = Number(scroller.scrollHeight || 0);
        try {
          scroller.scrollTo(0, nextTop);
          iframe.contentWindow?.scrollTo(0, nextTop);
        } catch {}

        await sleep(Math.max(800, Math.floor(delayMs / 2)));
        if (Number(scroller.scrollTop || 0) === previousTop && stableRounds >= 2) break;
      }
    } catch (error) {
      log(`引用活动页读取失败：${friendlyError(error)}`);
      rememberDebugParse('quote_page_dom_error', {
        postId: post.id,
        url,
        message: friendlyError(error),
      });
    } finally {
      iframe.remove();
    }
  }

  function collectQuoteArticlesFromDocument(doc, post, sourceLabel) {
    let added = 0;
    const articles = Array.from(doc.querySelectorAll('article[data-testid="tweet"]'))
      .filter((article) => !article.parentElement?.closest('article[data-testid="tweet"]'));

    for (const article of articles) {
      const quote = parseQuoteArticle(article, post);
      if (!quote) continue;
      if (addInteraction('quote', post.id, {
        id: quote.authorId || quote.username,
        username: quote.username,
        name: quote.name || quote.username,
      }, quote.tweetId, {
        tweetId: quote.tweetId,
        text: quote.text,
        createdAt: quote.createdAt,
        source: sourceLabel,
      })) {
        added++;
      }
    }

    return added;
  }

  function waitForIframeDocument(iframe, timeoutMs) {
    return new Promise((resolve, reject) => {
      const startedAt = Date.now();
      let done = false;

      const finish = (error) => {
        if (done) return;
        done = true;
        if (error) reject(error);
        else resolve();
      };

      const check = () => {
        if (done) return;
        try {
          if (iframe.contentDocument?.body) {
            finish();
            return;
          }
        } catch (error) {
          finish(error);
          return;
        }

        if (Date.now() - startedAt > timeoutMs) {
          finish(new Error('引用页加载超时'));
          return;
        }
        setTimeout(check, 300);
      };

      iframe.addEventListener('load', () => setTimeout(check, 500), { once: true });
      check();
    });
  }

  function parseQuoteArticle(article, post) {
    const postId = String(post.id || '');
    const statusLinks = Array.from(article.querySelectorAll('a[href*="/status/"]'))
      .map((link) => parseStatusLink(link.getAttribute('href') || link.href || ''))
      .filter((item) => item.id && item.username);

    const status = statusLinks.find((item) => item.id !== postId);
    if (!status) return null;

    const userBlock = article.querySelector('[data-testid="User-Name"]');
    const userTextParts = userBlock
      ? Array.from(userBlock.querySelectorAll('span')).map((item) => item.textContent.trim()).filter(Boolean)
      : [];
    const atName = userTextParts.find((part) => /^@/.test(part));
    const displayName = userTextParts.find((part) => part && !/^@/.test(part) && part !== '·') || status.username;
    const username = cleanUsername(atName || status.username);
    if (!username) return null;

    const textNodes = Array.from(article.querySelectorAll('[data-testid="tweetText"]'))
      .filter((node) => !node.closest('article[data-testid="tweet"]') || node.closest('article[data-testid="tweet"]') === article);
    const text = textNodes.map((node) => node.innerText.trim()).filter(Boolean)[0] || '';
    const time = Array.from(article.querySelectorAll('a[href*="/status/"] time')).find((node) => parseStatusLink(node.closest('a')?.getAttribute('href') || node.closest('a')?.href || '').id === status.id);

    return {
      tweetId: status.id,
      username,
      name: displayName,
      text,
      createdAt: time?.getAttribute('datetime') || '',
    };
  }

  function parseStatusLink(href) {
    try {
      const url = new URL(href, location.origin);
      const parts = url.pathname.split('/').filter(Boolean);
      const statusIndex = parts.indexOf('status');
      if (statusIndex <= 0 || !parts[statusIndex + 1]) return {};
      return {
        username: parts[statusIndex - 1],
        id: parts[statusIndex + 1],
      };
    } catch {
      return {};
    }
  }

  async function collectAdaptiveSearchType(type, rawQuery, postId, maxPages, delayMs) {
    let added = 0;
    let cursor = '';

    for (let page = 0; page < maxPages && !state.stop; page++) {
      try {
        const data = await adaptiveSearch(rawQuery, cursor, delayMs);
        const users = data?.globalObjects?.users || {};
        const tweets = data?.globalObjects?.tweets || {};

        for (const tweet of Object.values(tweets)) {
          const authorId = String(tweet.user_id_str || '');
          const user = users[authorId];
          if (!authorId || !user) continue;
          if (addInteraction(type, postId, {
            id: authorId,
            username: user.screen_name || authorId,
            name: user.name || user.screen_name || authorId,
          }, String(tweet.id_str || ''), {
            tweetId: String(tweet.id_str || ''),
            text: tweet.full_text || tweet.text || '',
            createdAt: tweet.created_at || '',
          })) {
            added++;
          }
        }

        rememberDebugParse('adaptive_search', {
          type,
          rawQuery,
          page: page + 1,
          tweets: Object.keys(tweets).length,
          users: Object.keys(users).length,
        });

        const next = extractAdaptiveCursor(data);
        if (!next || next === cursor || Object.keys(tweets).length === 0) break;
        if (page === maxPages - 1) log(`${TYPE_LABELS[type]} adaptive 搜索已达到自动翻页保护上限，已先保留当前结果。`);
        cursor = next;
      } catch (error) {
        log(`${TYPE_LABELS[type]} adaptive 搜索失败：${friendlyError(error)}`);
        break;
      }
    }

    return added;
  }

  async function collectReplies(postId, maxPages, delayMs) {
    if (state.opIds.TweetDetail) {
      let cursor = '';
      for (let page = 0; page < maxPages && !state.stop; page++) {
        try {
          const data = await gql('TweetDetail', {
            focalTweetId: postId,
            cursor: cursor || undefined,
            referrer: 'tweet',
            with_rux_injections: false,
            rankingMode: 'Relevance',
            includePromotedContent: false,
            withCommunity: true,
            withQuickPromoteEligibilityTweetFields: false,
            withBirdwatchNotes: true,
            withVoice: true,
          }, delayMs);

          const tweets = extractTweets(data)
            .filter((tweet) => tweet.id !== postId)
            .filter((tweet) => isReplyForPost(tweet, postId));
          for (const tweet of tweets) {
            if (tweet.authorId) {
              addInteraction('reply', postId, {
                id: tweet.authorId,
                username: tweet.authorUsername || tweet.authorId,
                name: tweet.authorName || tweet.authorUsername || tweet.authorId,
              }, tweet.id, {
                tweetId: tweet.id,
                text: tweet.text,
                createdAt: tweet.createdAt,
              });
            }
          }

          const next = extractBottomCursor(data);
          if (!next || next === cursor || tweets.length === 0) break;
          if (page === maxPages - 1) log('评论已达到自动翻页保护上限，已先保留当前结果。');
          cursor = next;
        } catch (error) {
          log(`评论失败：${friendlyError(error)}`);
          break;
        }
      }
      return;
    }

    await collectSearchType('reply', `conversation_id:${postId} filter:replies`, postId, maxPages, delayMs);
  }

  async function gql(operation, variables, delayMs) {
    const id = state.opIds[operation];
    if (!id) throw new Error(`缺少接口 ${operation}`);
    return gqlWithId(operation, id, variables, delayMs);
  }

  async function gqlWithId(operation, id, variables, delayMs) {
    await sleep(delayMs);

    const url = new URL(`/i/api/graphql/${id}/${operation}`, location.origin);
    url.searchParams.set('variables', JSON.stringify(removeUndefined(variables)));
    url.searchParams.set('features', JSON.stringify(state.opFeatures[operation] || DEFAULT_FEATURES));
    url.searchParams.set('fieldToggles', JSON.stringify(state.opFieldToggles[operation] || {
      withArticleRichContentState: false,
      withArticlePlainText: false,
      withGrokAnalyze: false,
      withDisallowedReplyControls: false,
    }));

    const response = await fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: {
        authorization: `Bearer ${state.bearer}`,
        'x-csrf-token': state.csrf,
        'x-twitter-active-user': 'yes',
        'x-twitter-auth-type': 'OAuth2Session',
        'x-twitter-client-language': document.documentElement.lang || 'zh-cn',
        accept: '*/*',
      },
    });

    if (response.status === 429) {
      throw new Error('X 限流 429，请加大间隔或稍后再试');
    }

    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      rememberDebugResponse(operation, variables, id, response.status, text);
      throw new Error(`接口返回非 JSON：HTTP ${response.status}`);
    }

    rememberDebugResponse(operation, variables, id, response.status, text);

    if (!response.ok) {
      const message = data?.errors?.[0]?.message || data?.error || `HTTP ${response.status}`;
      throw new Error(`${message} (${operation}: ${id})`);
    }

    if (Array.isArray(data.errors) && data.errors.length > 0) {
      log(`${operation} 提示：${data.errors.map((item) => item.message).filter(Boolean).join('; ')}`);
    }

    return data;
  }

  async function searchTimelineGql(rawQuery, cursor, delayMs) {
    const variables = {
      rawQuery,
      count: 100,
      querySource: 'typed_query',
      product: 'Latest',
      cursor: cursor || undefined,
    };

    const candidates = uniqueValues([
      state.observedOps.SearchTimeline,
      state.opIds.SearchTimeline,
      BUILTIN_OP_IDS.SearchTimeline,
      ...SEARCH_TIMELINE_FALLBACK_IDS,
    ]).filter(Boolean);

    let lastError = null;
    for (const id of candidates) {
      try {
        const data = await gqlWithId('SearchTimeline', id, variables, delayMs);
        if (state.opIds.SearchTimeline !== id) {
          state.opIds.SearchTimeline = id;
          log(`SearchTimeline 已切换到可用接口：${id}`);
        }
        return data;
      } catch (error) {
        lastError = error;
        const message = friendlyError(error);
        if (/HTTP 404|非 JSON：HTTP 404|not found/i.test(message)) {
          continue;
        }
        throw error;
      }
    }

    throw lastError || new Error('SearchTimeline 没有可用接口');
  }

  async function adaptiveSearch(rawQuery, cursor, delayMs) {
    await sleep(delayMs);

    const url = new URL('/i/api/2/search/adaptive.json', location.origin);
    const params = {
      include_profile_interstitial_type: '1',
      include_blocking: '1',
      include_blocked_by: '1',
      include_followed_by: '1',
      include_want_retweets: '1',
      include_mute_edge: '1',
      include_can_dm: '1',
      include_can_media_tag: '1',
      include_ext_has_nft_avatar: '1',
      include_ext_is_blue_verified: '1',
      include_ext_verified_type: '1',
      include_ext_profile_image_shape: '1',
      skip_status: '1',
      cards_platform: 'Web-12',
      include_cards: '1',
      include_ext_alt_text: 'true',
      include_ext_limited_action_results: 'false',
      include_quote_count: 'true',
      include_reply_count: '1',
      tweet_mode: 'extended',
      include_ext_views: 'true',
      include_entities: 'true',
      include_user_entities: 'true',
      include_ext_media_color: 'true',
      include_ext_media_availability: 'true',
      include_ext_sensitive_media_warning: 'true',
      include_ext_trusted_friends_metadata: 'true',
      send_error_codes: 'true',
      simple_quoted_tweet: 'true',
      q: rawQuery,
      count: '100',
      query_source: 'typed_query',
      tweet_search_mode: 'live',
    };

    if (cursor) params.cursor = cursor;
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }

    const response = await fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: {
        authorization: `Bearer ${state.bearer}`,
        'x-csrf-token': state.csrf,
        'x-twitter-active-user': 'yes',
        'x-twitter-auth-type': 'OAuth2Session',
        'x-twitter-client-language': document.documentElement.lang || 'zh-cn',
        accept: '*/*',
      },
    });

    const text = await response.text();
    rememberDebugResponse('adaptive_search', { rawQuery, cursor }, 'adaptive', response.status, text);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    if (!text.trim()) {
      return { globalObjects: { users: {}, tweets: {} }, timeline: { instructions: [] } };
    }

    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`adaptive 返回非 JSON：HTTP ${response.status}`);
    }
  }

  function extractTweets(data) {
    const tweets = new Map();
    const users = new Map(extractUsers(data).map((user) => [user.id, user]));

    walk(data, (value) => {
      const result = value?.tweet_results?.result || value?.tweetResult?.result;
      if (!result) return;

      const tweet = unwrapTweet(result);
      const legacy = tweet?.legacy;
      if (!tweet || !legacy || !tweet.rest_id) return;

      const embeddedUser = unwrapUser(tweet?.core?.user_results?.result || tweet?.author?.user_results?.result);
      const authorId = embeddedUser?.rest_id || legacy.user_id_str || '';
      const mappedUser = users.get(authorId);
      tweets.set(tweet.rest_id, {
        id: tweet.rest_id,
        text: legacy.full_text || '',
        createdAt: legacy.created_at || '',
        conversationId: legacy.conversation_id_str || '',
        inReplyToStatusId: legacy.in_reply_to_status_id_str || '',
        inReplyToUserId: legacy.in_reply_to_user_id_str || '',
        replyCount: Number(legacy.reply_count || 0),
        likeCount: Number(legacy.favorite_count || 0),
        repostCount: Number(legacy.retweet_count || 0),
        quoteCount: Number(legacy.quote_count || 0),
        authorId,
        authorUsername: getUserScreenName(embeddedUser) || mappedUser?.username || '',
        authorName: getUserDisplayName(embeddedUser) || mappedUser?.name || '',
      });
    });

    return Array.from(tweets.values());
  }

  function calculatePublicTotals(posts) {
    return posts.reduce((totals, post) => {
      const quoteCount = Number(post.quoteCount || 0);
      totals.reply += Number(post.replyCount || 0);
      totals.like += Number(post.likeCount || 0);
      totals.repost += Number(post.repostCount || 0);
      totals.quote += quoteCount;
      return totals;
    }, {
      reply: 0,
      like: 0,
      repost: 0,
      quote: 0,
    });
  }

  function isReplyForPost(tweet, postId) {
    const id = String(postId);
    return String(tweet.conversationId || '') === id || String(tweet.inReplyToStatusId || '') === id;
  }

  function extractUsers(data) {
    const users = new Map();

    walk(data, (value) => {
      const candidates = [
        value,
        value?.result,
        value?.user,
        value?.user_results?.result,
        value?.userResult?.result,
        value?.itemContent?.user_results?.result,
      ];

      for (const candidate of candidates) {
        const user = unwrapUser(candidate);
        if (!user || !user.rest_id) continue;

        const username = getUserScreenName(user);
        if (!username) continue;

        users.set(user.rest_id, {
          id: String(user.rest_id),
          username,
          name: getUserDisplayName(user) || username,
        });
      }
    });

    return Array.from(users.values());
  }

  function unwrapTweet(result) {
    let current = result;
    for (let i = 0; i < 5; i++) {
      if (!current) return null;
      if (current.__typename === 'Tweet' || current.legacy?.full_text || current.rest_id) return current;
      current = current.tweet || current.tweet_results?.result || current.result;
    }
    return null;
  }

  function unwrapUser(result) {
    let current = result;
    for (let i = 0; i < 5; i++) {
      if (!current) return null;
      if (current.__typename === 'User' || current.legacy?.screen_name || current.rest_id) return current;
      current = current.user || current.result;
    }
    return null;
  }

  function getUserScreenName(user) {
    return user?.core?.screen_name || user?.legacy?.screen_name || user?.screen_name || '';
  }

  function getUserDisplayName(user) {
    return user?.core?.name || user?.legacy?.name || user?.name || '';
  }

  function extractBottomCursor(data) {
    let cursor = '';
    walk(data, (value) => {
      if (cursor) return;
      const content = value?.content;
      if (!content) return;
      const cursorType = content.cursorType || content.operation?.cursorType;
      const cursorValue = content.value || content.operation?.value;
      if (cursorType === 'Bottom' && cursorValue) cursor = cursorValue;
    });
    return cursor;
  }

  function extractAdaptiveCursor(data) {
    const instructions = data?.timeline?.instructions || [];
    for (const instruction of instructions) {
      const entries = instruction.addEntries?.entries || (instruction.replaceEntry?.entry ? [instruction.replaceEntry.entry] : []);
      for (const entry of entries) {
        const content = entry?.content || {};
        if (content.operation?.cursorType === 'Bottom' && content.operation?.value) return content.operation.value;
        if (content.cursorType === 'Bottom' && content.value) return content.value;
      }
    }
    return '';
  }

  function addInteraction(type, postId, user, sourceId = '', meta = {}) {
    if (!user?.id || !user?.username) return false;
    if (state.targetUserId && String(user.id) === String(state.targetUserId)) return false;

    const seenKey = `${type}:${postId}:${user.id}`;
    if (state.seen.has(seenKey)) {
      const existing = state.rows.get(user.id);
      if (existing && meta.text) {
        addInteractionDetail(existing, type, postId, sourceId, meta);
        existing.lastSeen = new Date().toISOString();
        state.rows.set(user.id, existing);
        render();
      }
      return false;
    }
    state.seen.add(seenKey);

    const key = user.id;
    const row = state.rows.get(key) || {
      id: user.id,
      username: user.username,
      name: user.name || user.username,
      reply: 0,
      like: 0,
      repost: 0,
      quote: 0,
      score: 0,
      lastSeen: new Date().toISOString(),
      interactions: [],
    };

    row.interactions ||= [];
    if (user.username && user.username !== user.id) row.username = user.username;
    if (user.name && user.name !== user.id) row.name = user.name;
    row[type] += 1;
    row.score += WEIGHTS[type] || 1;
    row.lastSeen = new Date().toISOString();
    addInteractionDetail(row, type, postId, sourceId, meta);
    state.rows.set(key, row);
    render();
    return true;
  }

  function addInteractionDetail(row, type, postId, sourceId, meta = {}) {
    row.interactions ||= [];
    let item = row.interactions.find((entry) => entry.type === type && entry.postId === postId);
    if (!item) {
      item = {
        type,
        postId,
        tweetId: meta.tweetId || sourceId || postId,
        comments: [],
      };
      row.interactions.push(item);
    }

    const tweetId = String(meta.tweetId || sourceId || postId);
    if (meta.text && !item.comments.some((comment) => comment.tweetId === tweetId)) {
      item.comments.push({
        tweetId,
        text: meta.text,
        createdAt: meta.createdAt || '',
      });
    }
  }

  function tweetUrl(id) {
    return `https://x.com/i/web/status/${encodeURIComponent(id)}`;
  }

  function render() {
    const rows = Array.from(state.rows.values())
      .sort(compareRows)
      .slice(0, 100);

    $('#xit-users').textContent = String(state.rows.size);
    $('#xit-result-hint').textContent = rows.length ? `展示前 ${rows.length} 个账号，可点表头排序` : '点击表头排序，展开用户可看明细';
    $('#xit-reply-total').textContent = String(displayTotal('reply'));
    $('#xit-like-total').textContent = String(displayTotal('like'));
    $('#xit-repost-total').textContent = String(displayTotal('repost'));
    $('#xit-quote-total').textContent = String(displayTotal('quote'));
    renderPostsList();

    if (rows.length === 0) {
      $('#xit-table').innerHTML = '<div class="xit-empty">还没有结果</div>';
      return;
    }

    $('#xit-table').innerHTML = `
      ${renderTableHead()}
      ${rows.map((row, index) => `
      <div class="xit-account">
        <div class="xit-rank">${index + 1}</div>
        <div class="xit-main-user">
          <a href="https://x.com/${escapeHtml(row.username)}" target="_blank" rel="noreferrer">${escapeHtml(row.name)}</a>
          <small>@${escapeHtml(row.username)}</small>
          <button class="xit-expand" data-xit-toggle="${escapeHtml(row.id)}">${state.expanded.has(row.id) ? '收起明细' : `查看明细 ${detailCount(row)}`}</button>
        </div>
        <div class="xit-num">${row.score}</div>
        <div class="xit-num">${row.reply}</div>
        <div class="xit-num">${row.like}</div>
        <div class="xit-num">${row.repost}</div>
        <div class="xit-num">${row.quote}</div>
        ${state.expanded.has(row.id) ? renderDetails(row) : ''}
      </div>
    `).join('')}
    `;
  }

  function renderPostsList() {
    $('#xit-post-count').textContent = `本次分析帖子：${state.posts.length}`;
    $('#xit-post-toggle').textContent = state.postsExpanded ? '收起' : '展开';

    if (!state.postsExpanded) {
      $('#xit-post-list').style.display = 'none';
      return;
    }

    $('#xit-post-list').style.display = '';
    if (!state.posts.length) {
      $('#xit-post-list').innerHTML = '<div class="xit-empty">开始后显示抓到的帖子</div>';
      return;
    }

    $('#xit-post-list').innerHTML = `
      <div class="xit-post-row header">
        <div>#</div>
        <div>帖子</div>
        <div class="xit-post-num">评</div>
        <div class="xit-post-num">赞</div>
        <div class="xit-post-num">转</div>
        <div class="xit-post-num">引</div>
      </div>
      ${state.posts.map((post, index) => `
        <div class="xit-post-row">
          <div>${index + 1}</div>
          <div class="xit-post-text">
            <a href="${tweetUrl(post.id)}" target="_blank" rel="noreferrer">${escapeHtml(shortDate(post.createdAt) || post.id)}</a>
            <small>${escapeHtml(compactText(post.text || '(无正文)', 86))}</small>
          </div>
          <div class="xit-post-num">${formatNumber(post.replyCount)}</div>
          <div class="xit-post-num">${formatNumber(post.likeCount)}</div>
          <div class="xit-post-num">${formatNumber(post.repostCount)}</div>
          <div class="xit-post-num">${formatNumber(post.quoteCount)}</div>
        </div>
      `).join('')}
    `;
  }

  function renderTableHead() {
    return `
      <div class="xit-table-head">
        <div>#</div>
        ${renderSortHead('username', '用户', 'user')}
        ${renderSortHead('score', '总分')}
        ${renderSortHead('reply', '评论')}
        ${renderSortHead('like', '点赞')}
        ${renderSortHead('repost', '转发')}
        ${renderSortHead('quote', '引用')}
      </div>
    `;
  }

  function renderSortHead(key, label, extraClass = '') {
    const active = state.sort === key;
    const arrow = active ? (state.sortDir === 'desc' ? ' ↓' : ' ↑') : '';
    return `<button class="xit-sort-head ${extraClass} ${active ? 'active' : ''}" data-xit-sort="${key}">${label}${arrow}</button>`;
  }

  function compareRows(a, b) {
    const dir = state.sortDir === 'asc' ? 1 : -1;
    const av = sortValue(a, state.sort);
    const bv = sortValue(b, state.sort);
    let result = 0;

    if (typeof av === 'string' || typeof bv === 'string') {
      result = String(av).localeCompare(String(bv), 'zh-Hans-CN');
    } else {
      result = (av || 0) - (bv || 0);
    }

    if (result !== 0) return result * dir;
    return (b.score || 0) - (a.score || 0) || String(a.username).localeCompare(String(b.username), 'zh-Hans-CN');
  }

  function sortValue(row, key) {
    if (key === 'username' || key === 'name') return row[key] || '';
    if (key === 'lastSeen') return row.lastSeen || '';
    return Number(row[key] || 0);
  }

  function detailCount(row) {
    return row.interactions?.length ? `(${row.interactions.length})` : '';
  }

  function renderDetails(row) {
    const interactions = (row.interactions || [])
      .slice()
      .sort((a, b) => (TYPE_LABELS[a.type] || '').localeCompare(TYPE_LABELS[b.type] || '', 'zh-Hans-CN') || String(b.postId).localeCompare(String(a.postId)));

    if (interactions.length === 0) {
      return '<div class="xit-detail"><div class="xit-detail-item">暂无明细</div></div>';
    }

    return `
      <div class="xit-detail">
        ${interactions.map((item) => `
          <div class="xit-detail-item">
            <div class="xit-detail-top">
              <span>${escapeHtml(TYPE_LABELS[item.type] || item.type)} · 帖子 ${escapeHtml(item.postId)}</span>
              <a href="${tweetUrl(item.tweetId || item.postId)}" target="_blank" rel="noreferrer">打开</a>
            </div>
            ${(item.comments || []).slice(0, 5).map((comment) => `
              <a class="xit-comment" href="${tweetUrl(comment.tweetId || item.postId)}" target="_blank" rel="noreferrer">${escapeHtml(comment.text || '(空内容)')}</a>
            `).join('')}
            ${(item.comments || []).length > 5 ? `<small>还有 ${(item.comments || []).length - 5} 条评论未展示</small>` : ''}
          </div>
        `).join('')}
      </div>
    `;
  }

  function tick(text) {
    state.progress.done += 1;
    setProgress(state.progress.done, state.progress.total, text);
  }

  function setProgress(done, total, text) {
    state.progress.done = done;
    state.progress.total = Math.max(1, total);
    state.progress.text = text;
    const percent = Math.round((done / Math.max(1, total)) * 100);
    $('#xit-progress-text').textContent = text;
    $('#xit-progress-num').textContent = `${Math.min(100, Math.max(0, percent))}%`;
    $('#xit-progress-bar').style.width = `${Math.min(100, Math.max(0, percent))}%`;
    $('#xit-status').textContent = state.running ? (state.stop ? '停止中' : '查询中') : text;
  }

  function setRunUi(mode) {
    panel.classList.remove('xit-running', 'xit-stopping', 'xit-done', 'xit-error', 'xit-stopped');
    if (mode && mode !== 'idle') panel.classList.add(`xit-${mode}`);

    const startButton = $('#xit-start');
    const stopButton = $('#xit-stop');
    const isBusy = mode === 'running' || mode === 'stopping';

    startButton.disabled = isBusy;
    stopButton.disabled = !isBusy;
    startButton.textContent = mode === 'running' ? '查询中…' : mode === 'stopping' ? '停止中…' : '开始查询';
    stopButton.textContent = mode === 'stopping' ? '停止中…' : '停止';
  }

  let toastTimer = 0;
  function toast(message, type = 'info') {
    const el = $('#xit-toast');
    if (!el) return;
    el.textContent = message;
    el.dataset.type = type;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function log(message) {
    const line = `[${new Date().toLocaleTimeString()}] ${message}`;
    state.logs.push(line);
    state.logs = state.logs.slice(-80);
    $('#xit-log').textContent = state.logs.slice(-12).join('\n');
  }

  function copyCsv() {
    const header = ['rank', 'username', 'name', 'score', 'reply', 'like', 'repost', 'quote', 'last_seen'];
    const rows = Array.from(state.rows.values())
      .sort((a, b) => b.score - a.score)
      .map((row, index) => [index + 1, row.username, row.name, row.score, row.reply, row.like, row.repost, row.quote, row.lastSeen]);
    const csv = [header, ...rows].map((line) => line.map(csvCell).join(',')).join('\n');

    if (typeof GM_setClipboard === 'function') {
      GM_setClipboard(csv, 'text');
      log('CSV 已复制。');
      toast('CSV 已复制', 'success');
      return;
    }

    navigator.clipboard.writeText(csv).then(() => {
      log('CSV 已复制。');
      toast('CSV 已复制', 'success');
    });
  }

  function copyDebug() {
    const payload = {
      version: '0.3.7',
      location: location.href,
      discoveredOps: state.opIds,
      observedOps: state.observedOps,
      publicTotals: state.publicTotals,
      capturedTotals: {
        users: state.rows.size,
        reply: sum('reply'),
        like: sum('like'),
        repost: sum('repost'),
        quote: sum('quote'),
      },
      posts: state.posts,
      logs: state.logs.slice(-80),
      samples: state.debugSamples.slice(-40),
      rowsHead: Array.from(state.rows.values()).slice(0, 20),
    };

    const text = JSON.stringify(payload, null, 2);
    if (typeof GM_setClipboard === 'function') {
      GM_setClipboard(text, 'text');
      log('调试信息已复制。');
      toast('调试信息已复制', 'success');
      return;
    }

    navigator.clipboard.writeText(text).then(() => {
      log('调试信息已复制。');
      toast('调试信息已复制', 'success');
    });
  }

  function rememberDebugResponse(operation, variables, queryId, status, bodyText) {
    let parsed;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      parsed = null;
    }

    const sample = {
      kind: 'response',
      operation,
      queryId,
      status,
      variables,
      topKeys: parsed && typeof parsed === 'object' ? Object.keys(parsed).slice(0, 20) : [],
      dataKeys: parsed?.data && typeof parsed.data === 'object' ? Object.keys(parsed.data).slice(0, 20) : [],
      errors: parsed?.errors || null,
      textStart: bodyText.slice(0, 12000),
    };

    pushDebugSample(sample);
  }

  function rememberDebugParse(operation, detail) {
    pushDebugSample({
      kind: 'parse',
      operation,
      detail,
    });
  }

  function pushDebugSample(sample) {
    state.debugSamples.push(sample);
    if (state.debugSamples.length > 80) {
      state.debugSamples.shift();
    }
  }

  function sum(type) {
    return Array.from(state.rows.values()).reduce((total, row) => total + (row[type] || 0), 0);
  }

  function displayTotal(type) {
    const value = Number(state.publicTotals?.[type] || 0);
    return value > 0 ? value : sum(type);
  }

  function uniqueValues(values) {
    return Array.from(new Set(values.filter(Boolean)));
  }

  function compactText(text, limit = 80) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    return clean.length > limit ? `${clean.slice(0, limit - 1)}…` : clean;
  }

  function shortDate(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hour = String(date.getHours()).padStart(2, '0');
    const minute = String(date.getMinutes()).padStart(2, '0');
    return `${month}-${day} ${hour}:${minute}`;
  }

  function formatNumber(value) {
    const number = Number(value || 0);
    if (number >= 10000) return `${(number / 10000).toFixed(number >= 100000 ? 0 : 1)}w`;
    if (number >= 1000) return `${(number / 1000).toFixed(number >= 10000 ? 0 : 1)}k`;
    return String(number);
  }

  function walk(value, visitor, depth = 0) {
    if (!value || depth > 24) return;
    if (typeof value !== 'object') return;
    visitor(value);
    if (Array.isArray(value)) {
      for (const item of value) walk(item, visitor, depth + 1);
      return;
    }
    for (const item of Object.values(value)) walk(item, visitor, depth + 1);
  }

  function cleanUsername(value) {
    return String(value || '').trim().replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 15);
  }

  function clampNumber(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(number)));
  }

  function readCookie(name) {
    return document.cookie
      .split('; ')
      .find((part) => part.startsWith(name + '='))
      ?.split('=')
      .slice(1)
      .join('=') || '';
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function removeUndefined(value) {
    return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined));
  }

  function csvCell(value) {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function friendlyError(error) {
    return error?.message || String(error);
  }
})();
