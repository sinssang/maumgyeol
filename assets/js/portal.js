/* ==========================================================================
   긍정양육 매거진 「마음결」 — 포털·라운지·통합검색·맞춤찾기 컨트롤러 (portal.js)
   ========================================================================== */
(function (global) {
  'use strict';

  var BASE_PREFIX = (document.documentElement.getAttribute('data-root') || '.').replace(/\/+$/, '');
  var PORTAL_DATA = null;
  var RESOURCES_DATA = null;
  var resourcesPromise = null;

  var state = {
    viewMode: localStorage.getItem('maumgyeol_view_mode') || 'magazine',
    sortBy: 'latest',
    targetFilter: 'all',
    activeTag: '',
    feedPage: 1,
    snackFilter: 'all',
    snackFamily: 'all',
    snackArticle: '',
    resTab: 'r',
    resType: 'all',
    resRegion: 'all',
    resQuery: '',
    resPage: 1,
    evtStatus: 'all',
    evtQuery: '',
    evtPage: 1,
    activeTestId: 'battery',
    testAnswers: {},
    finder: { age: 'AG-04', family: readFamily('FM-04'), topic: 'all', region: '수성구' }
  };

  function ico(name, opts) {
    return global.MaumgyeolIcons ? global.MaumgyeolIcons.icon(name, opts) : '';
  }
  function num(v) {
    var n = Number(v);
    return isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  }
  var FAMILY_KEY = 'maumgyeol_family_v1';
  var FAMILIES = [
    { k: 'FM-04', l: '양부모 가정' },
    { k: 'FM-01', l: '한부모 가정' },
    { k: 'FM-02', l: '조손 가정' },
    { k: 'FM-03', l: '재혼 가정' },
    { k: 'FM-05', l: '다문화 가정' },
    { k: 'FM-06', l: '위탁·시설 가정' },
    { k: '별거', l: '별거 가정' },
    { k: '이혼', l: '이혼 가정' }
  ];
  function readFamily(fallback) {
    try {
      var v = localStorage.getItem(FAMILY_KEY);
      for (var i = 0; i < FAMILIES.length; i++) if (FAMILIES[i].k === v) return v;
    } catch (e) {}
    return fallback;
  }
  function saveFamily(v) {
    try { localStorage.setItem(FAMILY_KEY, v); } catch (e) {}
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function rootPath(rel) {
    var clean = String(rel || '').replace(/^\/+/, '');
    if (BASE_PREFIX === '.' || BASE_PREFIX === '') return './' + clean;
    return BASE_PREFIX + '/' + clean;
  }

  function showToast(msg) {
    var el = document.getElementById('mg-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mg-toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  // 빌드 단계에서 지역번호가 보정된 telDial(숫자) 만 신뢰한다. 없으면 링크를 만들지 않는다(잘못된 곳으로 걸리는 것 방지).
  function resourceTelHref(r) {
    var d = r && r.telDial ? String(r.telDial).replace(/[^0-9]/g, '') : '';
    return d.length >= 3 ? 'tel:' + d : '';
  }

  function loadPortalData() {
    if (PORTAL_DATA) return Promise.resolve(PORTAL_DATA);
    if (global.__PORTAL_DATA__) {
      PORTAL_DATA = global.__PORTAL_DATA__;
      return Promise.resolve(PORTAL_DATA);
    }
    return fetch(rootPath('assets/data/portal_data.json'))
      .then(function (r) { return r.json(); })
      .then(function (d) { PORTAL_DATA = d; return d; });
  }

  function loadResourcesData() {
    if (RESOURCES_DATA) return Promise.resolve(RESOURCES_DATA);
    if (!resourcesPromise) {
      resourcesPromise = fetch(rootPath('assets/data/resources_data.json'))
        .then(function (r) { return r.json(); })
        .then(function (d) { RESOURCES_DATA = d; return d; });
    }
    return resourcesPromise;
  }

  // ---------- Common Theme / Drawer / Modals ----------
  function initTheme() {
    var saved = localStorage.getItem('maumgyeol_theme') || 'light';
    document.documentElement.setAttribute('data-theme', saved);
    var btn = document.getElementById('btn-theme-toggle');
    if (btn) {
      btn.innerHTML = ico(saved === 'dark' ? 'sun' : 'moon');
      btn.setAttribute('aria-label', saved === 'dark' ? '밝은 화면으로 전환' : '어두운 화면으로 전환');
      btn.addEventListener('click', function () {
        var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', cur);
        localStorage.setItem('maumgyeol_theme', cur);
        btn.innerHTML = ico(cur === 'dark' ? 'sun' : 'moon');
        btn.setAttribute('aria-label', cur === 'dark' ? '밝은 화면으로 전환' : '어두운 화면으로 전환');
      });
    }
  }

  function updateBookmarkCount() {
    var badge = document.getElementById('bookmark-count');
    if (badge && global.MaumgyeolApi) {
      badge.textContent = String(global.MaumgyeolApi.getBookmarks().length);
    }
  }

  function openModal(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    var input = el.querySelector('input, textarea');
    if (input) setTimeout(function () { input.focus(); }, 40);
  }

  function closeModal(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop.open').forEach(function (m) {
      m.classList.remove('open');
      m.setAttribute('aria-hidden', 'true');
    });
  }

  function initCommonUI() {
    initTheme();
    updateBookmarkCount();

    var allBtn = document.getElementById('btn-all-lounges');
    var drawer = document.getElementById('lounge-drawer');
    if (allBtn && drawer) {
      allBtn.addEventListener('click', function () {
        var open = drawer.classList.toggle('open');
        allBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }

    var searchTrigger = document.getElementById('btn-open-search');
    if (searchTrigger) {
      searchTrigger.addEventListener('click', function () {
        openModal('modal-search');
        loadPortalData();
        loadResourcesData();
      });
    }

    var bmTrigger = document.getElementById('btn-bookmarks');
    if (bmTrigger) {
      bmTrigger.addEventListener('click', function () {
        renderBookmarkModal();
        openModal('modal-bookmarks');
      });
    }

    document.querySelectorAll('[data-open-suggest]').forEach(function (btn) {
      btn.addEventListener('click', function () { openModal('modal-suggest'); });
    });

    document.querySelectorAll('.modal-backdrop').forEach(function (bd) {
      bd.addEventListener('click', function (e) {
        if (e.target === bd) closeModal(bd.id);
      });
    });
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var m = btn.closest('.modal-backdrop');
        if (m) closeModal(m.id);
      });
    });

    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName || '').toLowerCase();
      if (e.key === '/' && tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
        e.preventDefault();
        openModal('modal-search');
        loadPortalData();
        loadResourcesData();
      } else if (e.key === 'Escape') {
        closeAllModals();
      }
    });

    // Unified Search input handler
    var searchInput = document.getElementById('global-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        runUnifiedSearch(searchInput.value);
      });
    }

    // Topic Suggestion form handler
    var suggestForm = document.getElementById('suggest-form');
    if (suggestForm) {
      suggestForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var catEl = document.getElementById('suggest-category');
        var txtEl = document.getElementById('suggest-text');
        var msgEl = document.getElementById('suggest-msg');
        var category = catEl ? catEl.value : '양육·소통';
        var rawText = txtEl ? txtEl.value : '';

        // 1차 클라이언트 검증 + 2차 어댑터 검증
        var check = global.MaumgyeolApi.validateTopicText(rawText);
        if (!check.ok) {
          if (check.type === 'urgent') {
            closeModal('modal-suggest');
            openModal('modal-urgent-help');
            return;
          }
          if (msgEl) {
            msgEl.className = 'form-msg error';
            msgEl.textContent = check.message;
          }
          return;
        }
        global.MaumgyeolApi.submitTopicRequest(category, rawText).then(function (res) {
          if (!res.ok) {
            if (res.type === 'urgent') {
              closeModal('modal-suggest');
              openModal('modal-urgent-help');
              return;
            }
            if (msgEl) { msgEl.className = 'form-msg error'; msgEl.textContent = res.message; }
            return;
          }
          if (msgEl) { msgEl.className = 'form-msg ok'; msgEl.textContent = res.message; }
          if (txtEl) txtEl.value = '';
          showToast('주제 제안이 비공개로 안전하게 전달되었어요.');
        });
      });
    }
  }

  function renderBookmarkModal() {
    var body = document.getElementById('bookmark-modal-body');
    if (!body) return;
    loadPortalData().then(function (data) {
      var list = global.MaumgyeolApi.getBookmarks();
      if (!list.length) {
        body.innerHTML = '<p style="color:var(--ink-muted);text-align:center;padding:24px 0;">아직 담아둔 글이 없어요. 마음에 드는 가이드의 북마크 버튼을 눌러 저장해 보세요.</p>';
        return;
      }
      var bySlug = {};
      data.articles.forEach(function (a) { bySlug[a.slug] = a; });
      body.innerHTML = list.map(function (slug) {
        var a = bySlug[slug];
        if (!a) return '';
        return '<div class="search-result-item" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
          '<a href="' + esc(rootPath('card/' + a.slug + '/')) + '" style="flex:1;">' +
          '<strong>' + esc(a.displayTitle) + '</strong>' +
          '<span>' + esc(a.primaryLoungeName) + ' · ' + esc(a.targetAge) + '</span></a>' +
          '<button type="button" class="btn-mini" data-remove-bm="' + esc(a.slug) + '">삭제</button></div>';
      }).join('');
      body.querySelectorAll('[data-remove-bm]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          global.MaumgyeolApi.toggleBookmark(btn.getAttribute('data-remove-bm'));
          updateBookmarkCount();
          renderBookmarkModal();
        });
      });
    });
  }

  function runUnifiedSearch(rawQuery) {
    var out = document.getElementById('global-search-results');
    if (!out) return;
    var q = String(rawQuery || '').trim().toLowerCase();
    if (!q) {
      var artCnt = PORTAL_DATA && Array.isArray(PORTAL_DATA.articles) ? PORTAL_DATA.articles.length + '편' : '전체';
      out.innerHTML = '<p style="color:var(--ink-muted);font-size:13.5px;margin:0;">아티클 ' + esc(artCnt) + ', 한눈에 대화 카드, 대구 공적 복지자원 716건, 지역행사 53건을 한 번에 찾아보세요. 예: 감정, 수성구, 스마트폰, 돌봄, 빛예술제</p>';
      return;
    }
    Promise.all([loadPortalData(), loadResourcesData()]).then(function (pair) {
      var data = pair[0];
      var resData = pair[1];
      var artHits = data.articles.filter(function (a) {
        return (a.displayTitle + ' ' + a.displaySubtitle + ' ' + (a.tags || []).join(' ') + ' ' + a.targetAge).toLowerCase().indexOf(q) >= 0;
      }).slice(0, 6);
      var cardHits = data.dialogueCards.filter(function (c) {
        return (c.situation + ' ' + c.warm + ' ' + c.pause + ' ' + c.articleTitle).toLowerCase().indexOf(q) >= 0;
      }).slice(0, 5);
      var rHits = resData.r_resources.filter(function (r) {
        return (r.name + ' ' + r.type + ' ' + r.region + ' ' + r.addr + ' ' + r.category).toLowerCase().indexOf(q) >= 0;
      }).slice(0, 5);
      var eHits = resData.e_resources.filter(function (e) {
        return (e.name + ' ' + e.place + ' ' + e.host + ' ' + e.dong).toLowerCase().indexOf(q) >= 0;
      }).slice(0, 4);

      var html = '';
      if (artHits.length) {
        html += '<div><h4 class="search-group-title">정독 가이드 (' + artHits.length + ')</h4>' +
          artHits.map(function (a) {
            return '<a class="search-result-item" href="' + esc(rootPath('card/' + a.slug + '/')) + '">' +
              '<strong>' + esc(a.displayTitle) + '</strong>' +
              '<span>' + esc(a.primaryLoungeName) + ' · ' + esc(a.targetAge) + '</span></a>';
          }).join('') + '</div>';
      }
      if (cardHits.length) {
        html += '<div><h4 class="search-group-title">한눈에 대화 카드 (' + cardHits.length + ')</h4>' +
          cardHits.map(function (c) {
            return '<a class="search-result-item" href="' + esc(rootPath('g/snack/?card=' + encodeURIComponent(c.id))) + '">' +
              '<strong>' + esc(c.situation) + '</strong>' +
              '<span>' + esc(c.warm.slice(0, 72)) + '</span></a>';
          }).join('') + '</div>';
      }
      if (rHits.length) {
        html += '<div><h4 class="search-group-title">대구 공적 복지자원 (' + rHits.length + '+)</h4>' +
          rHits.map(function (r) {
            return '<a class="search-result-item" href="' + esc(rootPath('g/welfare/?q=' + encodeURIComponent(r.name))) + '">' +
              '<strong>' + esc(r.name) + '</strong>' +
              '<span>' + esc(r.region) + ' · ' + esc(r.type || r.category) + (r.tel ? ' · ' + esc(r.tel) : '') + '</span></a>';
          }).join('') + '</div>';
      }
      if (eHits.length) {
        html += '<div><h4 class="search-group-title">대구 지역행사 (' + eHits.length + ')</h4>' +
          eHits.map(function (e) {
            return '<a class="search-result-item" href="' + esc(rootPath('g/daegu-trip/?q=' + encodeURIComponent(e.name))) + '">' +
              '<strong>' + esc(e.name) + '</strong>' +
              '<span>' + esc(e.status) + ' · ' + esc(e.start) + ' ~ ' + esc(e.end) + ' · ' + esc(e.place) + '</span></a>';
          }).join('') + '</div>';
      }
      if (!html) {
        html = '<p style="color:var(--ink-muted);text-align:center;padding:20px 0;">일치하는 결과가 없어요. 다른 단어(예: 감정, 루틴, 수성구, 돌봄)로 찾아보세요.</p>';
      }
      out.innerHTML = html;
    });
  }

  // ---------- Home & Standard Lounge Feed ----------
  function enrichArticles(articles) {
    var statsMap = global.MaumgyeolApi.getAllStats();
    return articles.map(function (a, idx) {
      var st = statsMap[a.slug] || { views: 80, likes: 5, isRecommended: true };
      return Object.assign({}, a, {
        _num: articles.length - idx,
        views: st.views,
        likes: st.likes,
        isRecommended: st.isRecommended
      });
    });
  }

  function sortArticles(list, sortBy) {
    var arr = list.slice();
    if (sortBy === 'likes') {
      arr.sort(function (a, b) { return b.likes - a.likes || b.views - a.views; });
    } else if (sortBy === 'recommended') {
      arr = arr.filter(function (a) { return a.isRecommended; });
      arr.sort(function (a, b) { return b.likes - a.likes || b.views - a.views; });
    } else if (sortBy === 'views') {
      arr.sort(function (a, b) { return b.views - a.views || b.likes - a.likes; });
    } else {
      // F-04 해결: 실제 발행일(publishedAt) 내림차순, 동일 일자면 order 내림차순
      arr.sort(function (a, b) {
        var pa = String(a.publishedAt || '');
        var pb = String(b.publishedAt || '');
        if (pb !== pa) return pb.localeCompare(pa);
        return b.order - a.order;
      });
    }
    return arr;
  }

  function canShowFeedPartner(loungeSlug) {
    if (!global.MaumgyeolApi) return false;
    var ps = global.MaumgyeolApi.getConfig().partnerSupport;
    if (!ps || !ps.enabled) return false;
    if (state.targetFilter === '청소년') return false;
    if (loungeSlug && (ps.excludeLounges || []).indexOf(loungeSlug) >= 0) return false;
    return true;
  }

  function renderPartnerStoryCardHtml(loungeSlug, pageNum) {
    var ps = global.MaumgyeolApi.getConfig().partnerSupport;
    var stories = ps.feedStories || [];
    if (!stories.length) return '';
    var st = stories[(Math.max(1, pageNum) - 1) % stories.length];
    var term = loungeSlug ? 'lounge_' + loungeSlug : 'home';
    var href = global.MaumgyeolApi.buildPartnerUrl('feed_story', term);
    if (!href) return '';
    return '<article class="editorial-story-card" data-support-placement="feed_story" data-support-term="' + esc(term) + '">' +
      '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" data-support-link="feed_story" data-support-term="' + esc(term) + '">' +
        '<div class="mag-card-media">' +
          '<img src="' + esc(rootPath(st.coverImg || 'assets/ill/art_01.jpg')) + '" alt="' + esc(st.title) + '" loading="lazy">' +
          '<div class="mag-card-badges"><span class="pill-badge story-badge">' + esc(st.badge || '공익 동행 스토리') + '</span></div>' +
        '</div>' +
        '<div class="mag-card-body">' +
          '<div class="mag-card-meta-top"><span>' + esc(ps.partnerName || '초록우산 어린이재단') + '</span><span>공익 동행</span></div>' +
          '<h3 class="mag-card-title">' + esc(st.title) + '</h3>' +
          '<p class="mag-card-sub">' + esc(st.subtitle) + '</p>' +
          '<div class="mag-card-footer">' +
            '<span>' + esc(st.footerLabel || '초록우산 어린이재단 · 공익 안내') + '</span>' +
            '<span class="story-more-link">' + esc(st.linkLabel || '자세히 보기') + ' ' + ico('arrowRight') + '</span>' +
          '</div>' +
        '</div>' +
      '</a>' +
    '</article>';
  }

  function renderPartnerListStripHtml(loungeSlug) {
    var ps = global.MaumgyeolApi.getConfig().partnerSupport;
    var term = loungeSlug ? 'lounge_' + loungeSlug : 'home';
    var href = global.MaumgyeolApi.buildPartnerUrl('feed_story', term);
    if (!href) return '';
    var ls = ps.listStrip || {
      label: '공익 동행 안내',
      text: '아이들이 안전하고 밝게 자라는 내일을 함께 응원하는 초록우산 어린이재단의 이야기를 만나보세요.',
      linkLabel: '초록우산 이야기 살펴보기'
    };
    return '<div class="editorial-list-strip" data-support-placement="feed_story" data-support-term="' + esc(term) + '">' +
      '<div class="editorial-list-left"><span class="partner-footer-pill">' + ico('leaf') + '<span>' + esc(ls.label) + '</span></span><span>' + esc(ls.text) + '</span></div>' +
      '<a class="partner-footer-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" data-support-link="feed_story" data-support-term="' + esc(term) + '"><span>' + esc(ls.linkLabel) + '</span>' + ico('arrowRight') + '</a>' +
    '</div>';
  }

  function renderArticleFeed(container, articles, loungeSlug) {
    if (!container) return;
    var filtered = articles;
    if (loungeSlug) {
      filtered = filtered.filter(function (a) { return a.lounges.indexOf(loungeSlug) >= 0; });
    }
    if (state.targetFilter && state.targetFilter !== 'all') {
      filtered = filtered.filter(function (a) { return a.target === state.targetFilter; });
    }
    if (state.activeTag) {
      filtered = filtered.filter(function (a) { return (a.tags || []).indexOf(state.activeTag) >= 0; });
    }
    var enriched = sortArticles(enrichArticles(filtered), state.sortBy);
    var countEl = document.getElementById('feed-count');
    if (countEl) countEl.textContent = enriched.length + '편';

    if (!enriched.length) {
      container.innerHTML = '<div class="widget-card" style="text-align:center;padding:36px;">' +
        '<p style="margin:0 0 12px;font-weight:700;">이 조건에 해당하는 가이드를 준비 중이에요.</p>' +
        '<a class="btn-pill primary" href="' + esc(rootPath('g/welfare/')) + '">대구 공적 복지자원 함께 보기</a></div>';
      return;
    }

    var pageSize = state.viewMode === 'list' ? 20 : 12;
    var totalPages = Math.max(1, Math.ceil(enriched.length / pageSize));
    if (state.feedPage > totalPages) state.feedPage = 1;
    var startIdx = (state.feedPage - 1) * pageSize;
    var pageItems = enriched.slice(startIdx, startIdx + pageSize);
    var showPartner = canShowFeedPartner(loungeSlug);

    if (state.viewMode === 'list') {
      var rows = pageItems.map(function (a, idx) {
        return '<tr>' +
          '<td class="list-col-num">' + (enriched.length - (startIdx + idx)) + '</td>' +
          '<td class="list-col-lounge"><span class="list-lounge-tag">' + esc(a.primaryLoungeName) + '</span></td>' +
          '<td class="list-col-title"><a class="list-title-link" title="' + esc(a.displayTitle) + '" href="' + esc(rootPath('card/' + a.slug + '/')) + '">' +
            (a.isRecommended ? '<span class="rec-chip">추천 가이드</span>' : '') +
            '<span class="list-title-text">' + esc(a.displayTitle) + '</span>' +
          '</a></td>' +
          '<td class="list-col-stat hide-sm">' + esc(a.targetAgeShort) + '</td>' +
          '<td class="list-col-stat">' + num(a.views) + '</td>' +
          '<td class="list-col-stat"><span class="stat-ico">' + ico('heart') + num(a.likes) + '</span></td>' +
        '</tr>';
      }).join('');
      container.innerHTML = '<div class="list-table-wrap"><table class="list-table" aria-label="아티클 목록형 보기">' +
        '<thead><tr><th class="list-col-num">번호</th><th class="list-col-lounge">주제별 라운지</th><th>제목</th><th class="list-col-stat hide-sm">대상</th><th class="list-col-stat">조회</th><th class="list-col-stat">공감</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>' +
        (showPartner ? renderPartnerListStripHtml(loungeSlug) : '') +
        renderPagination(state.feedPage, totalPages, 'feed');
    } else {
      var psCfg = global.MaumgyeolApi.getConfig().partnerSupport;
      var insertPos = Math.max(4, Math.min(pageItems.length, (Number(psCfg.feedInterval) || 7) - 1));
      var cards = [];
      pageItems.forEach(function (a, i) {
        if (showPartner && pageItems.length >= 4 && i === insertPos) {
          var storyHtml = renderPartnerStoryCardHtml(loungeSlug, state.feedPage);
          if (storyHtml) cards.push(storyHtml);
        }
        var formatLabel = a.format === 'lite' ? (a.badge || '가벼운 읽기') : (a.hasWorkbook ? 'A4 워크북 포함' : '핵심 가이드');
        cards.push('<article class="mag-card">' +
          '<a href="' + esc(rootPath('card/' + a.slug + '/')) + '">' +
            '<div class="mag-card-media">' +
              '<img src="' + esc(rootPath(a.coverImg)) + '" alt="' + esc(a.displayTitle) + '" loading="lazy">' +
              '<div class="mag-card-badges">' +
                '<span class="pill-badge">' + esc(a.primaryLoungeName) + '</span>' +
                (a.isRecommended ? '<span class="pill-badge rec">추천 가이드</span>' : '') +
              '</div>' +
            '</div>' +
            '<div class="mag-card-body">' +
              '<div class="mag-card-meta-top"><span>' + esc(a.targetAge) + '</span><span>' + esc(formatLabel) + '</span></div>' +
              '<h3 class="mag-card-title">' + esc(a.displayTitle) + '</h3>' +
              '<p class="mag-card-sub">' + esc(a.displaySubtitle) + '</p>' +
              '<div class="mag-card-footer">' +
                '<span>' + esc(a.target === '청소년' ? '청소년 독자용' : '보호자 독자용') + '</span>' +
                '<span class="stat-row"><span>조회 ' + num(a.views) + '</span><span class="stat-ico">' + ico('heart') + num(a.likes) + '</span></span>' +
              '</div>' +
            '</div>' +
          '</a>' +
        '</article>');
      });
      container.innerHTML = '<div class="article-grid">' + cards.join('') + '</div>' +
        renderPagination(state.feedPage, totalPages, 'feed');
    }

    container.querySelectorAll('[data-page-kind="feed"][data-page-goto]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.feedPage = Number(b.getAttribute('data-page-goto')) || 1;
        renderArticleFeed(container, articles, loungeSlug);
        var tb = document.querySelector('.feed-toolbar');
        if (tb) tb.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    if (global.MaumgyeolApi) {
      global.MaumgyeolApi.observeSupportImpressions(container);
    }
  }

  function renderTop10(data) {
    var listEl = document.getElementById('top10-list');
    if (!listEl) return;
    var sorted = sortArticles(enrichArticles(data.articles), 'views').slice(0, 10);
    listEl.innerHTML = sorted.map(function (a, i) {
      return '<li class="top10-item"><a href="' + esc(rootPath('card/' + a.slug + '/')) + '">' +
        '<span class="top10-rank">' + (i + 1) + '</span>' +
        '<span class="top10-name">' + esc(a.displayTitle) + '</span>' +
        '<span class="top10-likes stat-ico">' + ico('heart') + num(a.likes) + '</span>' +
      '</a></li>';
    }).join('');
  }

  function renderWeeklyPoll(data) {
    var wrap = document.getElementById('weekly-poll');
    if (!wrap || !data.weeklyPoll) return;
    var poll = data.weeklyPoll;
    function draw() {
      var st = global.MaumgyeolApi.getPollState(poll);
      var optsHtml = poll.options.map(function (opt) {
        var cnt = num(st.counts[opt.key]);
        var pct = st.total ? Math.round((cnt / st.total) * 100) : 0;
        var isVoted = st.votedKey === opt.key;
        return '<button type="button" class="poll-opt-btn' + (isVoted ? ' voted' : '') + '" data-poll-opt="' + esc(opt.key) + '">' +
          '<span class="poll-bar-fill" style="width:' + (st.votedKey ? Math.min(100, num(pct)) : 0) + '%"></span>' +
          '<span class="poll-opt-inner"><span>' + esc(opt.label) + '</span>' +
          '<span>' + (st.votedKey ? pct + '%' : '선택') + '</span></span></button>';
      }).join('');
      wrap.innerHTML = '<p class="poll-q">' + esc(poll.question) + '</p>' +
        '<div class="poll-options">' + optsHtml + '</div>' +
        '<p class="poll-meta">총 ' + num(st.total) + '명 참여 · ' + (st.votedKey ? '오늘 투표에 참여해 주셨어요.' : '관심 주제를 1클릭으로 선택해 주세요.') + '</p>';
      wrap.querySelectorAll('[data-poll-opt]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          global.MaumgyeolApi.submitVote(poll, btn.getAttribute('data-poll-opt')).then(function (res) {
            draw();
            showToast(res.alreadyVoted ? '오늘은 이미 투표에 참여해 주셨어요.' : '투표가 반영되었어요. 감사합니다!');
          });
        });
      });
    }
    draw();
  }

  function bindFeedControls(data, loungeSlug) {
    var feedEl = document.getElementById('article-feed');
    if (!feedEl) return;

    function syncButtons() {
      document.querySelectorAll('[data-view-mode]').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-view-mode') === state.viewMode);
      });
      document.querySelectorAll('[data-sort-by]').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-sort-by') === state.sortBy);
      });
      document.querySelectorAll('[data-target-filter]').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-target-filter') === state.targetFilter);
      });
    }

    document.querySelectorAll('[data-view-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.viewMode = btn.getAttribute('data-view-mode');
        state.feedPage = 1;
        localStorage.setItem('maumgyeol_view_mode', state.viewMode);
        syncButtons();
        renderArticleFeed(feedEl, data.articles, loungeSlug);
      });
    });

    document.querySelectorAll('[data-sort-by]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.sortBy = btn.getAttribute('data-sort-by');
        state.feedPage = 1;
        syncButtons();
        renderArticleFeed(feedEl, data.articles, loungeSlug);
      });
    });

    document.querySelectorAll('[data-target-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.targetFilter = btn.getAttribute('data-target-filter') || 'all';
        state.feedPage = 1;
        syncButtons();
        renderArticleFeed(feedEl, data.articles, loungeSlug);
      });
    });

    document.querySelectorAll('[data-tag-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tag = btn.getAttribute('data-tag-filter');
        state.activeTag = state.activeTag === tag ? '' : tag;
        state.feedPage = 1;
        document.querySelectorAll('[data-tag-filter]').forEach(function (t) {
          t.classList.toggle('active', t.getAttribute('data-tag-filter') === state.activeTag);
        });
        renderArticleFeed(feedEl, data.articles, loungeSlug);
      });
    });

    syncButtons();
    renderArticleFeed(feedEl, data.articles, loungeSlug);
  }

  // ---------- Special Lounge: 한눈에 대화 카드 (/g/snack) ----------
  function initDialogueCardsLounge(data) {
    var wrap = document.getElementById('dialogue-cards-root');
    if (!wrap) return;
    var filterBar = document.getElementById('dialogue-filter-bar');
    var cards = data.dialogueCards || [];

    var filters = [
      { key: 'all', label: '전체 (' + cards.length + ')' },
      { key: 'compare', label: '대화 바꾸기 (' + cards.filter(function (c) { return c.kind === 'compare'; }).length + ')' },
      { key: 'tip', label: '실천 팁 (' + cards.filter(function (c) { return c.kind === 'tip'; }).length + ')' },
      { key: 'parent', label: '보호자용' },
      { key: 'teen', label: '청소년용' }
    ];

    var famBar = document.getElementById('dialogue-family-bar');
    state.snackFamily = readFamily('all');
    var qArticle = new URLSearchParams(location.search).get('article') || '';
    var artMap = {};
    (data.articles || []).forEach(function (a) { artMap[a.slug] = a; });
    if (qArticle && artMap[qArticle]) state.snackArticle = qArticle;

    function draw() {
      var blockCouple = state.snackFamily !== 'all' && isCoupleBlockedFamily(state.snackFamily);
      if (famBar) {
        var artBadge = state.snackArticle && artMap[state.snackArticle]
          ? '<div class="article-filter-badge" id="snack-article-badge" data-article-filter="' + esc(state.snackArticle) + '"><span>' + ico('chat') + ' <strong>' + esc(artMap[state.snackArticle].displayTitle) + '</strong> 글에서 가져온 대화 카드만 보고 있어요.</span><button type="button" class="btn-pill" id="btn-clear-article-filter">필터 해제</button></div>'
          : '';
        famBar.innerHTML = artBadge + '<div class="finder-group" style="margin:0 0 12px;"><h3 style="margin:0 0 8px;font-size:13px;">우리 집 가족 형태에 맞춰 보기</h3><div class="chip-group">' +
          [{ k: 'all', l: '전체 보기' }].concat(FAMILIES).map(function (x) {
            return '<button type="button" class="choice-chip' + (state.snackFamily === x.k ? ' active' : '') + '" data-snack-fam="' + esc(x.k) + '">' + esc(x.l) + '</button>';
          }).join('') + '</div></div>' +
          (blockCouple ? '<div class="family-notice-bar" id="snack-family-guard">선택하신 가정 형태에 맞춰 부부 전제 카드는 자동으로 숨겼어요.</div>' : '');
        var clearBtn = document.getElementById('btn-clear-article-filter');
        if (clearBtn) {
          clearBtn.addEventListener('click', function () {
            state.snackArticle = '';
            try { history.replaceState(null, '', location.pathname); } catch (e) {}
            draw();
          });
        }
        famBar.querySelectorAll('[data-snack-fam]').forEach(function (b) {
          b.addEventListener('click', function () {
            state.snackFamily = b.getAttribute('data-snack-fam');
            if (state.snackFamily !== 'all') saveFamily(state.snackFamily);
            else { try { localStorage.removeItem(FAMILY_KEY); } catch (e) {} }
            draw();
          });
        });
      }
      if (filterBar) {
        filterBar.innerHTML = filters.map(function (f) {
          return '<button type="button" class="filter-pill' + (state.snackFilter === f.key ? ' active' : '') + '" data-sf="' + esc(f.key) + '">' + esc(f.label) + '</button>';
        }).join('');
        filterBar.querySelectorAll('[data-sf]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            state.snackFilter = btn.getAttribute('data-sf');
            draw();
          });
        });
      }

      var list = cards.filter(function (c) {
        if (state.snackFamily !== 'all' && (c.familyBlock || []).indexOf(state.snackFamily) >= 0) return false;
        if (blockCouple && c.coupleOnly) return false;
        if (state.snackArticle && c.articleSlug !== state.snackArticle) return false;
        if (state.snackFilter === 'compare') return c.kind === 'compare';
        if (state.snackFilter === 'tip') return c.kind === 'tip';
        if (state.snackFilter === 'parent') return c.target === '보호자';
        if (state.snackFilter === 'teen') return c.target === '청소년';
        return true;
      });

      wrap.innerHTML = (list.length ? '' : '<div class="widget-card" style="text-align:center;">조건에 맞는 대화 카드가 아직 없어요. 필터를 바꾸어 보세요.</div>') + '<div class="dialogue-cards-grid">' + list.map(function (c) {
        var st = global.MaumgyeolApi.getStats('dc_' + c.id);
        var bodyHtml = c.kind === 'compare'
          ? '<div class="bubble-pair">' +
              '<div class="bubble pause"><span class="bubble-label">잠깐 멈춰 볼 말</span>' + esc(c.pause) +
                (c.pauseNote ? '<p class="bubble-why">' + esc(c.pauseNote) + '</p>' : '') + '</div>' +
              '<div class="bubble warm"><span class="bubble-label">마음을 여는 말</span>' + esc(c.warm) +
                (c.warmNote ? '<p class="bubble-why">' + esc(c.warmNote) + '</p>' : '') + '</div>' +
            '</div>'
          : '<div class="bubble warm"><span class="bubble-label">바로 써보는 한 가지</span>' + esc(c.warm) +
              (c.warmNote ? '<p class="bubble-why">예시: ' + esc(c.warmNote) + '</p>' : '') + '</div>';

        return '<article class="dcard" id="card-' + esc(c.id) + '">' +
          '<div class="dcard-head">' +
            '<span class="dcard-type' + (c.kind === 'tip' ? ' tip' : '') + '">' + (c.kind === 'tip' ? '실천 팁' : '대화 바꾸기') + '</span>' +
            '<span style="font-size:12px;color:var(--ink-muted);">' + esc(c.targetAge) + '</span>' +
          '</div>' +
          '<h3 class="dcard-sit">' + esc(c.situation) + '</h3>' +
          bodyHtml +
          '<div class="dcard-foot">' +
            '<a href="' + esc(rootPath('card/' + c.articleSlug + '/')) + '" style="color:var(--accent);font-weight:700;">원문 가이드 보기 →</a>' +
            '<div class="dcard-actions">' +
              '<button type="button" class="btn-mini' + (st.liked ? ' liked' : '') + '" data-like-dc="' + esc(c.id) + '">공감해요 ' + num(st.likes) + '</button>' +
              '<button type="button" class="btn-mini" data-copy-dc="' + esc(c.id) + '">복사</button>' +
            '</div>' +
          '</div>' +
        '</article>';
      }).join('') + '</div>';

      wrap.querySelectorAll('[data-like-dc]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-like-dc');
          global.MaumgyeolApi.toggleLike('dc_' + id).then(function () {
            global.MaumgyeolApi.trackEvent('article_read', { sub_type: 'card_use', slug: 'dc_' + id });
            draw();
          });
        });
      });
      wrap.querySelectorAll('[data-copy-dc]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-copy-dc');
          var item = cards.find(function (x) { return x.id === id; });
          if (!item) return;
          global.MaumgyeolApi.trackEvent('article_read', { sub_type: 'card_use', slug: 'dc_' + id });
          var txt = '[' + item.situation + '] ' + item.warm + ' — 긍정양육 매거진 마음결';
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(function () { showToast('대화 문장을 복사했어요.'); }, function () { showToast('문장을 선택해 복사해 주세요.'); });
          } else {
            showToast('문장을 선택해 복사해 주세요.');
          }
        });
      });
    }
    draw();
  }

  // ---------- Special Lounge: 주말 가족 미션·빙고 (/g/bingo) ----------
  function initBingoLounge(data) {
    var root = document.getElementById('bingo-root');
    if (!root || !data.bingo) return;
    var KEY = 'maumgyeol_bingo_checked_v1';
    var cells = data.bingo.cells;
    var missions = data.bingo.missions;

    function getChecked() {
      try {
        var arr = JSON.parse(localStorage.getItem(KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    }

    function countLines(checked) {
      var lines = [
        [0,1,2],[3,4,5],[6,7,8],
        [0,3,6],[1,4,7],[2,5,8],
        [0,4,8],[2,4,6]
      ];
      return lines.filter(function (l) {
        return l.every(function (i) { return checked.indexOf(i) >= 0; });
      }).length;
    }

    function draw() {
      var checked = getChecked();
      var lines = countLines(checked);
      root.innerHTML = '<div class="bingo-layout">' +
        '<section class="bingo-board-card">' +
          '<h2 style="margin:0 0 6px;font-size:20px;font-weight:800;">이번 주 우리 집 3×3 마음 빙고</h2>' +
          '<p style="margin:0;font-size:13.5px;color:var(--ink-secondary);">작은 실천을 하나씩 누르며 이번 주 가족만의 따뜻한 기록을 채워 보세요.</p>' +
          '<div class="bingo-grid">' +
            cells.map(function (c, i) {
              var on = checked.indexOf(i) >= 0;
              return '<button type="button" class="bingo-cell' + (on ? ' checked' : '') + '" data-bingo-idx="' + i + '" aria-pressed="' + on + '">' +
                '<span class="bingo-mark">' + ico(on ? 'check' : 'circle', { cls: 'ico-lg' }) + '</span>' +
                '<span>' + esc(c) + '</span></button>';
            }).join('') +
          '</div>' +
          '<div class="bingo-status">' +
            '<span>달성 ' + checked.length + '/9칸 · 완성 ' + lines + '줄</span>' +
            '<button type="button" class="btn-mini" id="btn-bingo-reset">초기화</button>' +
          '</div>' +
        '</section>' +
        '<section>' +
          '<h2 style="margin:0 0 14px;font-size:20px;font-weight:800;">주말 1~2시간 가족 미션 모음 (' + missions.length + '종)</h2>' +
          '<div class="missions-grid">' +
            missions.map(function (m) {
              return '<article class="mission-card">' +
                '<span class="dcard-type tip">' + esc(m.time) + ' · ' + esc(m.age) + '</span>' +
                '<h3>' + esc(m.title) + '</h3>' +
                '<p>' + esc(m.desc) + '</p>' +
              '</article>';
            }).join('') +
          '</div>' +
        '</section>' +
      '</div>';

      root.querySelectorAll('[data-bingo-idx]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var idx = Number(btn.getAttribute('data-bingo-idx'));
          var cur = getChecked();
          var pos = cur.indexOf(idx);
          if (pos >= 0) cur.splice(pos, 1); else cur.push(idx);
          localStorage.setItem(KEY, JSON.stringify(cur));
          draw();
        });
      });
      var resetBtn = document.getElementById('btn-bingo-reset');
      if (resetBtn) {
        resetBtn.addEventListener('click', function () {
          localStorage.removeItem(KEY);
          draw();
          showToast('빙고판을 새로 시작할 수 있게 비웠어요.');
        });
      }
    }
    draw();
  }

  // ---------- Special Lounge: 우리 집 마음 온도 점검 (/g/test) ----------
  function initTestsLounge(data) {
    var root = document.getElementById('tests-root');
    if (!root || !data.tests) return;
    var tests = data.tests;
    var LABELS = ['전혀 아니에요', '가끔 그래요', '자주 그래요', '매우 그래요'];
    var qTest = new URLSearchParams(location.search).get('t') || '';
    var focusTest = tests.some(function (t) { return t.id === qTest; });
    if (focusTest) state.activeTestId = qTest;

    function draw() {
      var cur = tests.find(function (t) { return t.id === state.activeTestId; }) || tests[0];
      var ans = state.testAnswers[cur.id] || {};
      var answeredCount = Object.keys(ans).length;
      var totalScore = Object.keys(ans).reduce(function (sum, k) { return sum + Number(ans[k]); }, 0);
      var completed = answeredCount === cur.questions.length;

      var resultHtml = '';
      if (completed) {
        var tier = cur.results.find(function (r) { return totalScore <= r.maxScore; }) || cur.results[cur.results.length - 1];
        resultHtml = '<div class="quiz-result-box">' +
          '<span class="dcard-type">우리 집 마음 온도 결과 · ' + totalScore + '점 / ' + (cur.questions.length * 3) + '점</span>' +
          '<h3 style="margin:10px 0 8px;font-size:20px;font-weight:800;">' + esc(tier.title) + '</h3>' +
          '<p style="margin:0 0 14px;color:var(--ink-secondary);line-height:1.7;">' + esc(tier.message) + '</p>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
            tier.links.map(function (lk) {
              return '<a class="btn-pill primary" href="' + esc(rootPath(lk.href)) + '">' + esc(lk.label) + ' →</a>';
            }).join('') +
          '</div>' +
        '</div>';
      }

      root.innerHTML =
        '<div class="test-tabs">' +
          tests.map(function (t) {
            return '<button type="button" class="test-tab-card' + (t.id === cur.id ? ' active' : '') + '" data-test-tab="' + esc(t.id) + '">' +
              '<span class="dcard-type">' + esc(t.badge) + '</span>' +
              '<h3>' + esc(t.title) + '</h3>' +
              '<p>' + esc(t.subtitle) + '</p></button>';
          }).join('') +
        '</div>' +
        '<div class="quiz-box">' +
          '<h2 style="margin:0 0 6px;font-size:21px;font-weight:800;">' + esc(cur.title) + '</h2>' +
          '<p style="margin:0 0 16px;font-size:14px;color:var(--ink-muted);">평가가 아니라 요즘 우리 집의 마음을 부드럽게 살펴보는 시간이에요. (' + answeredCount + '/' + cur.questions.length + ' 응답)</p>' +
          cur.questions.map(function (q, qi) {
            return '<div class="quiz-q-item">' +
              '<p class="quiz-q-text">' + (qi + 1) + '. ' + esc(q) + '</p>' +
              '<div class="quiz-choices">' +
                LABELS.map(function (lb, score) {
                  var sel = ans[qi] === score;
                  return '<button type="button" class="quiz-choice-btn' + (sel ? ' selected' : '') + '" data-qi="' + qi + '" data-sc="' + score + '">' + esc(lb) + '</button>';
                }).join('') +
              '</div></div>';
          }).join('') +
          resultHtml +
        '</div>';

      if (focusTest) {
        focusTest = false;
        var activeTab = root.querySelector('.test-tab-card.active');
        if (activeTab) {
          activeTab.classList.add('flash');
          activeTab.setAttribute('data-from-link', '1');
          try { activeTab.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { activeTab.scrollIntoView(); }
        }
      }
      root.querySelectorAll('[data-test-tab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.activeTestId = btn.getAttribute('data-test-tab');
          draw();
        });
      });
      root.querySelectorAll('[data-qi]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var qi = Number(btn.getAttribute('data-qi'));
          var sc = Number(btn.getAttribute('data-sc'));
          if (!state.testAnswers[cur.id]) state.testAnswers[cur.id] = {};
          state.testAnswers[cur.id][qi] = sc;
          draw();
        });
      });
    }
    draw();
  }

  // ---------- Special Lounge: 대구 공적 복지자원(716) + 지역행사(53) ----------
  function initResourcesLounge(defaultTab) {
    var root = document.getElementById('resources-root');
    if (!root) return;
    state.resTab = defaultTab || 'r';
    var params = new URLSearchParams(location.search);
    if (params.get('q')) {
      state.resQuery = params.get('q');
      state.evtQuery = params.get('q');
    }
    root.innerHTML = '<div class="widget-card" style="text-align:center;padding:32px;">대구 공적 복지자원 716건과 지역행사 53건을 불러오는 중이에요...</div>';

    loadResourcesData().then(function (db) {
      var R_TYPES = ['all', 'R1 생계·경제', 'R2 심리·치료', 'R3 돌봄', 'R4 교육·학습', 'R5 의료', 'R6 주거', 'R7 양육·가족지원', 'R8 문화·여가·놀이', 'R9 법률·권익', '기타 복지시설'];
      var REGIONS = ['all', '수성구', '군위군', '대구전역', '중구', '동구', '서구', '전국'];
      var PAGE_SIZE = 20;

      function draw() {
        var rList = db.r_resources || [];
        var eList = db.e_resources || [];

        var tabsHtml = '<div class="filter-pills" style="margin-bottom:14px;">' +
          '<button type="button" class="filter-pill' + (state.resTab === 'r' ? ' active' : '') + '" data-rtab="r">대구 공적 복지자원 (' + rList.length + '건)</button>' +
          '<button type="button" class="filter-pill' + (state.resTab === 'e' ? ' active' : '') + '" data-rtab="e">대구 가족·지역행사 (' + eList.length + '건)</button>' +
        '</div>';

        if (state.resTab === 'r') {
          var q = state.resQuery.trim().toLowerCase();
          var filtered = rList.filter(function (r) {
            if (state.resType !== 'all') {
              if (state.resType === '기타 복지시설') {
                if (r.type) return false;
              } else if (r.type !== state.resType) return false;
            }
            if (state.resRegion !== 'all' && r.region !== state.resRegion) return false;
            if (q && (r.name + ' ' + r.type + ' ' + r.region + ' ' + r.addr + ' ' + r.category + ' ' + r.support).toLowerCase().indexOf(q) < 0) return false;
            return true;
          });

          var totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
          if (state.resPage > totalPages) state.resPage = 1;
          var slice = filtered.slice((state.resPage - 1) * PAGE_SIZE, state.resPage * PAGE_SIZE);

          root.innerHTML = tabsHtml +
            '<div class="resource-controls">' +
              '<div class="resource-search-row">' +
                '<input type="search" id="res-search-input" class="text-input" placeholder="기관명, 동네, 지원 분야로 찾아보세요 (예: 가족센터, 돌봄, 수성구)" value="' + esc(state.resQuery) + '">' +
                '<span style="align-self:center;font-size:13px;font-weight:700;color:var(--accent);">검색 결과 ' + filtered.length + '건</span>' +
              '</div>' +
              '<div class="filter-pills" style="margin:0;">' +
                R_TYPES.map(function (t) {
                  return '<button type="button" class="filter-pill' + (state.resType === t ? ' active' : '') + '" data-rtype="' + esc(t) + '">' + (t === 'all' ? '전체 분야' : esc(t)) + '</button>';
                }).join('') +
              '</div>' +
              '<div class="filter-pills" style="margin:0;">' +
                REGIONS.map(function (rg) {
                  return '<button type="button" class="filter-pill' + (state.resRegion === rg ? ' active' : '') + '" data-rregion="' + esc(rg) + '">' + (rg === 'all' ? '전체 지역' : esc(rg)) + '</button>';
                }).join('') +
              '</div>' +
            '</div>' +
            '<div class="resource-grid">' +
              slice.map(function (r) {
                var telHref = resourceTelHref(r);
                return '<article class="res-card">' +
                  '<div class="res-card-top">' +
                    '<span class="dcard-type">' + esc(r.type || r.category || '복지지원') + '</span>' +
                    '<span style="font-size:12px;font-weight:700;color:var(--ink-muted);">' + esc(r.region) + '</span>' +
                  '</div>' +
                  '<h3 class="res-name">' + esc(r.name) + '</h3>' +
                  (r.addr ? '<p class="res-meta">위치: ' + esc(r.addr) + '</p>' : '') +
                  (r.support ? '<p class="res-meta">' + esc(r.support) + '</p>' : '') +
                  (r.checked ? '<p class="res-meta" style="font-size:11.5px;color:var(--ink-muted);">확인일: ' + esc(r.checked) + '</p>' : '') +
                  '<div class="res-actions">' +
                    (telHref ? '<a class="tel-btn" href="' + esc(telHref) + '" aria-label="' + esc(r.name) + ' 전화 걸기 ' + esc(r.tel) + '">' + ico('phone') + '<span>' + esc(r.tel) + ' 바로걸기</span></a>' : (r.telUnverified && r.tel ? '<span style="font-size:12px;color:var(--ink-muted);">연락처 원문 확인 중이에요 · 129 또는 관할 행정복지센터로 문의해 주세요</span>' : '<span style="font-size:12px;color:var(--ink-muted);">129 또는 관할 행정복지센터 문의</span>')) +
                  '</div>' +
                '</article>';
              }).join('') +
            '</div>' +
            renderPagination(state.resPage, totalPages, 'res');
        } else {
          var eq = state.evtQuery.trim().toLowerCase();
          var eFiltered = eList.filter(function (e) {
            if (state.evtStatus === 'active' && e.status !== '모집중' && e.status !== '진행중') return false;
            if (eq && (e.name + ' ' + e.place + ' ' + e.host + ' ' + e.dong).toLowerCase().indexOf(eq) < 0) return false;
            return true;
          });
          var eTotalPages = Math.max(1, Math.ceil(eFiltered.length / PAGE_SIZE));
          if (state.evtPage > eTotalPages) state.evtPage = 1;
          var eSlice = eFiltered.slice((state.evtPage - 1) * PAGE_SIZE, state.evtPage * PAGE_SIZE);

          root.innerHTML = tabsHtml +
            '<div class="resource-controls">' +
              '<div class="resource-search-row">' +
                '<input type="search" id="evt-search-input" class="text-input" placeholder="축제·행사명, 장소, 동네로 찾아보세요 (예: 수성빛예술제, 수성못)" value="' + esc(state.evtQuery) + '">' +
                '<button type="button" class="filter-pill' + (state.evtStatus === 'all' ? ' active' : '') + '" data-estatus="all">전체 행사 (' + eList.length + ')</button>' +
                '<button type="button" class="filter-pill' + (state.evtStatus === 'active' ? ' active' : '') + '" data-estatus="active">진행·예정 우선</button>' +
              '</div>' +
            '</div>' +
            '<div class="resource-grid">' +
              eSlice.map(function (e) {
                var isActive = e.status === '모집중' || e.status === '진행중';
                return '<article class="res-card">' +
                  '<div class="res-card-top">' +
                    '<span class="dcard-type' + (isActive ? ' tip' : '') + '">' + esc(isActive ? '진행·예정' : '계절 행사 기록') + '</span>' +
                    '<span style="font-size:12px;color:var(--ink-muted);">' + esc(e.start) + ' ~ ' + esc(e.end) + '</span>' +
                  '</div>' +
                  '<h3 class="res-name">' + esc(e.name) + '</h3>' +
                  '<p class="res-meta">장소: ' + esc(e.place || e.dong) + '</p>' +
                  '<p class="res-meta">주관: ' + esc(e.host) + '</p>' +
                  (e.url && /^https?:\/\//.test(e.url) ? '<div class="res-actions"><a class="tel-btn" href="' + esc(e.url) + '" target="_blank" rel="noopener noreferrer">공식 안내 보기 ↗</a></div>' : '') +
                '</article>';
              }).join('') +
            '</div>' +
            renderPagination(state.evtPage, eTotalPages, 'evt');
        }

        root.querySelectorAll('[data-rtab]').forEach(function (b) {
          b.addEventListener('click', function () { state.resTab = b.getAttribute('data-rtab'); draw(); });
        });
        root.querySelectorAll('[data-rtype]').forEach(function (b) {
          b.addEventListener('click', function () { state.resType = b.getAttribute('data-rtype'); state.resPage = 1; draw(); });
        });
        root.querySelectorAll('[data-rregion]').forEach(function (b) {
          b.addEventListener('click', function () { state.resRegion = b.getAttribute('data-rregion'); state.resPage = 1; draw(); });
        });
        root.querySelectorAll('[data-estatus]').forEach(function (b) {
          b.addEventListener('click', function () { state.evtStatus = b.getAttribute('data-estatus'); state.evtPage = 1; draw(); });
        });
        var ri = document.getElementById('res-search-input');
        if (ri) ri.addEventListener('input', function () { state.resQuery = ri.value; state.resPage = 1; draw(); });
        var ei = document.getElementById('evt-search-input');
        if (ei) ei.addEventListener('input', function () { state.evtQuery = ei.value; state.evtPage = 1; draw(); });

        root.querySelectorAll('[data-page-goto]').forEach(function (b) {
          b.addEventListener('click', function () {
            var p = Number(b.getAttribute('data-page-goto'));
            if (b.getAttribute('data-page-kind') === 'evt') state.evtPage = p; else state.resPage = p;
            draw();
            root.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        });
      }
      draw();
    });
  }

  function renderPagination(cur, total, kind) {
    if (total <= 1) return '';
    var btns = [];
    btns.push('<button type="button" class="page-btn" ' + (cur <= 1 ? 'disabled' : '') + ' data-page-kind="' + kind + '" data-page-goto="' + (cur - 1) + '">이전</button>');
    var start = Math.max(1, cur - 2);
    var end = Math.min(total, start + 4);
    for (var p = start; p <= end; p++) {
      btns.push('<button type="button" class="page-btn' + (p === cur ? ' active' : '') + '" data-page-kind="' + kind + '" data-page-goto="' + p + '">' + p + '</button>');
    }
    btns.push('<button type="button" class="page-btn" ' + (cur >= total ? 'disabled' : '') + ' data-page-kind="' + kind + '" data-page-goto="' + (cur + 1) + '">다음</button>');
    return '<div class="pagination">' + btns.join('') + '</div>';
  }

  // ---------- 3초 내 맞춤 찾기 (/finder/) ----------
  function isCoupleBlockedFamily(familyCode) {
    return ['FM-01', 'FM-02', 'FM-06', '별거', '이혼'].indexOf(familyCode) >= 0;
  }

  function initFinderPage(data) {
    var root = document.getElementById('finder-root');
    if (!root) return;

    var AGES = [
      { k: 'AG-01', l: '영유아 (0~6세)' },
      { k: 'AG-02', l: '초등 (7~12세)' },
      { k: 'AG-03', l: '청소년 (13~18세)' },
      { k: 'AG-04', l: '전연령 함께 보기' }
    ];
    var TOPICS = [
      { k: 'all', l: '전체 주제' },
      { k: '감정', l: '감정 소통·대화' },
      { k: '기질', l: '기질·일상 루틴' },
      { k: '규칙', l: '스마트폰·규칙 안내' },
      { k: '쉼표', l: '보호자 마음 쉼표' },
      { k: '부부', l: '부부 공동양육·산책', coupleOnly: true },
      { k: '대구', l: '대구 나들이·복지자원' }
    ];
    var REGIONS = ['수성구', '군위군', '대구전역', '중구', '동구', '서구', '전국'];

    loadResourcesData().then(function (resDb) {
      function draw() {
        var blockCouple = isCoupleBlockedFamily(state.finder.family);
        if (blockCouple && state.finder.topic === '부부') state.finder.topic = 'all';

        // 2중 자동 차단: family_block 포함 또는 couple/daegu-date 라운지 소속 모두 제외
        var matchedArticles = data.articles.filter(function (a) {
          if ((a.familyBlock || []).indexOf(state.finder.family) >= 0) return false;
          if (blockCouple) {
            if ((a.lounges || []).indexOf('couple') >= 0 || (a.lounges || []).indexOf('daegu-date') >= 0) return false;
          }
          return true;
        }).map(function (a) {
          var score = 10;
          if (state.finder.age === 'AG-04' || (a.ageCodes || []).indexOf(state.finder.age) >= 0 || (a.ageCodes || []).indexOf('AG-04') >= 0) score += 30;
          if (blockCouple && (a.lounges.indexOf('single-grand') >= 0 || a.lounges.indexOf('welfare') >= 0 || a.lounges.indexOf('burnout') >= 0)) score += 18;
          if ((state.finder.family === 'FM-03' || state.finder.family === 'FM-05' || state.finder.family === 'FM-06') && a.lounges.indexOf('remarry-multi') >= 0) score += 22;
          if (state.finder.topic !== 'all') {
            var hay = (a.displayTitle + ' ' + a.displaySubtitle + ' ' + (a.tags || []).join(' ')).toLowerCase();
            if (state.finder.topic === '감정' && /감정|대화|마음|사춘기/.test(hay)) score += 25;
            if (state.finder.topic === '기질' && /기질|루틴|떼쓰기|일상|느린|배움/.test(hay)) score += 25;
            if (state.finder.topic === '규칙' && /스마트폰|규칙|경계|약속/.test(hay)) score += 25;
            if (state.finder.topic === '쉼표' && /쉼|돌봄|보호자|자원/.test(hay)) score += 25;
            if (state.finder.topic === '부부' && /부부|공동양육|산책/.test(hay)) score += 35;
            if (state.finder.topic === '대구' && /대구|겨울|나들이|복지|자원|산책/.test(hay)) score += 30;
          }
          return Object.assign({}, a, { _score: score });
        }).sort(function (a, b) { return b._score - a._score || b.order - a.order; });

        var matchedResources = (resDb.r_resources || []).filter(function (r) {
          return r.region === state.finder.region || r.region === '대구전역' || r.region === '전국';
        }).filter(function (r) {
          return /R7|R3|R2|R8|R1/.test(r.type || '');
        }).slice(0, 6);

        root.innerHTML =
          '<div class="finder-panel">' +
            '<div class="finder-group"><h3>1. 자녀 연령대</h3><div class="chip-group">' +
              AGES.map(function (x) { return '<button type="button" class="choice-chip' + (state.finder.age === x.k ? ' active' : '') + '" data-f-age="' + x.k + '">' + esc(x.l) + '</button>'; }).join('') +
            '</div></div>' +
            '<div class="finder-group"><h3>2. 우리 집 가족 형태</h3><div class="chip-group">' +
              FAMILIES.map(function (x) { return '<button type="button" class="choice-chip' + (state.finder.family === x.k ? ' active' : '') + '" data-f-fam="' + x.k + '">' + esc(x.l) + '</button>'; }).join('') +
            '</div></div>' +
            '<div class="finder-group"><h3>3. 지금 관심 있는 주제</h3><div class="chip-group">' +
              TOPICS.filter(function (x) { return !(blockCouple && x.coupleOnly); }).map(function (x) {
                return '<button type="button" class="choice-chip' + (state.finder.topic === x.k ? ' active' : '') + '" data-f-top="' + x.k + '">' + esc(x.l) + '</button>';
              }).join('') +
            '</div></div>' +
            '<div class="finder-group"><h3>4. 거주·생활 지역</h3><div class="chip-group">' +
              REGIONS.map(function (rg) { return '<button type="button" class="choice-chip' + (state.finder.region === rg ? ' active' : '') + '" data-f-reg="' + esc(rg) + '">' + esc(rg) + '</button>'; }).join('') +
            '</div></div>' +
          '</div>' +
          (blockCouple ? '<div class="family-notice-bar" id="finder-family-guard">선택하신 가정 형태에 맞춰 부부 전제 콘텐츠는 자동으로 제외하고, 지금 가정에 꼭 도움이 되는 가이드와 공적 돌봄 자원을 우선 보여드려요.</div>' : '') +
          '<h2 style="margin:0 0 14px;font-size:20px;font-weight:800;">맞춤 추천 가이드 (' + matchedArticles.length + '편)</h2>' +
          '<div class="article-grid cols-3" id="finder-articles">' +
            matchedArticles.map(function (a) {
              return '<article class="mag-card" data-article-slug="' + esc(a.slug) + '">' +
                '<a href="' + esc(rootPath('card/' + a.slug + '/')) + '">' +
                  '<div class="mag-card-media"><img src="' + esc(rootPath(a.coverImg)) + '" alt="' + esc(a.displayTitle) + '" loading="lazy">' +
                    '<div class="mag-card-badges"><span class="pill-badge">' + esc(a.primaryLoungeName) + '</span></div></div>' +
                  '<div class="mag-card-body">' +
                    '<div class="mag-card-meta-top"><span>' + esc(a.targetAge) + '</span></div>' +
                    '<h3 class="mag-card-title">' + esc(a.displayTitle) + '</h3>' +
                    '<p class="mag-card-sub">' + esc(a.displaySubtitle) + '</p>' +
                  '</div>' +
                '</a></article>';
            }).join('') +
          '</div>' +
          '<h2 style="margin:28px 0 14px;font-size:20px;font-weight:800;">' + esc(state.finder.region) + ' · 대구 공적 돌봄 자원 추천</h2>' +
          '<div class="resource-grid">' +
            matchedResources.map(function (r) {
              var telHref = resourceTelHref(r);
              return '<article class="res-card">' +
                '<div class="res-card-top"><span class="dcard-type">' + esc(r.type) + '</span><span style="font-size:12px;color:var(--ink-muted);">' + esc(r.region) + '</span></div>' +
                '<h3 class="res-name">' + esc(r.name) + '</h3>' +
                (r.addr ? '<p class="res-meta">' + esc(r.addr) + '</p>' : '') +
                (telHref ? '<div class="res-actions"><a class="tel-btn" href="' + esc(telHref) + '">' + ico('phone') + '<span>' + esc(r.tel) + '</span></a></div>' : '') +
              '</article>';
            }).join('') +
          '</div>';

        root.querySelectorAll('[data-f-age]').forEach(function (b) { b.addEventListener('click', function () { state.finder.age = b.getAttribute('data-f-age'); draw(); }); });
        root.querySelectorAll('[data-f-fam]').forEach(function (b) { b.addEventListener('click', function () { state.finder.family = b.getAttribute('data-f-fam'); saveFamily(state.finder.family); draw(); }); });
        root.querySelectorAll('[data-f-top]').forEach(function (b) { b.addEventListener('click', function () { state.finder.topic = b.getAttribute('data-f-top'); draw(); }); });
        root.querySelectorAll('[data-f-reg]').forEach(function (b) { b.addEventListener('click', function () { state.finder.region = b.getAttribute('data-f-reg'); draw(); }); });
      }
      draw();
    });
  }

  // ---------- 성장 코스: 로컬 진행률(서버 전송 0%) ----------
  var VISITED_KEY = 'maumgyeol_visited_v1';
  function readVisited() {
    try {
      var arr = JSON.parse(localStorage.getItem(VISITED_KEY) || '[]');
      return Array.isArray(arr) ? arr.filter(function (x) { return typeof x === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function recordVisit(slug) {
    if (!slug) return;
    var v = readVisited();
    if (v.indexOf(slug) < 0) {
      v.push(slug);
      try { localStorage.setItem(VISITED_KEY, JSON.stringify(v)); } catch (e) {}
    }
  }
  function applyCourseState() {
    var fam = readFamily('');
    var blocked = isCoupleBlockedFamily(fam);
    document.querySelectorAll('[data-course-couple]').forEach(function (el) { el.hidden = blocked; });
    document.querySelectorAll('#courses-family-guard').forEach(function (el) { el.style.display = blocked ? '' : 'none'; });
    var visited = readVisited();
    document.querySelectorAll('[data-course-card], [data-course-bar]').forEach(function (box) {
      var slugs = (box.getAttribute('data-course-slugs') || '').split(',').filter(Boolean);
      var total = num(box.getAttribute('data-course-total')) || slugs.length;
      var steps = slugs.slice(0, total);
      var done = steps.filter(function (sl) { return visited.indexOf(sl) >= 0; }).length;
      var isBar = box.hasAttribute('data-course-bar');
      var label = (isBar ? '내 진행 ' : '내 코스 진행률 ') + done + '/' + total + ' 완료';
      box.querySelectorAll('[data-course-progress]').forEach(function (el) {
        el.textContent = label;
        el.setAttribute('data-done', String(done));
      });
      var bar = box.querySelector('[data-progress-bar]');
      if (bar) bar.style.width = Math.round(total ? (done / total) * 100 : 0) + '%';
      box.querySelectorAll('.tl-step').forEach(function (li) {
        var seen = visited.indexOf(li.getAttribute('data-step-slug')) >= 0;
        li.classList.toggle('visited', seen);
        var mark = li.querySelector('.tl-done');
        if (mark) mark.hidden = !seen;
      });
    });
  }
  function initCourses() {
    var famBar = document.getElementById('courses-family-bar');
    function drawFam() {
      if (!famBar) return;
      var cur = readFamily('all');
      famBar.innerHTML = '<div class="finder-group" style="margin:0 0 14px;"><h3 style="margin:0 0 8px;font-size:13px;">우리 집 가족 형태에 맞춰 보기</h3><div class="chip-group">' +
        [{ k: 'all', l: '전체 보기' }].concat(FAMILIES).map(function (x) {
          return '<button type="button" class="choice-chip' + (cur === x.k ? ' active' : '') + '" data-courses-fam="' + esc(x.k) + '">' + esc(x.l) + '</button>';
        }).join('') + '</div></div>';
      famBar.querySelectorAll('[data-courses-fam]').forEach(function (b) {
        b.addEventListener('click', function () {
          var k = b.getAttribute('data-courses-fam');
          if (k === 'all') { try { localStorage.removeItem(FAMILY_KEY); } catch (e) {} } else saveFamily(k);
          drawFam();
          applyCourseState();
        });
      });
    }
    drawFam();
    applyCourseState();
  }

  // ---------- 홈 이어 읽기 · 계절 자동 큐레이션 · 우리 집 작은 실천 한 줄 나눔 ----------
  function renderContinueReading(data) {
    var box = document.getElementById('continue-reading-box');
    if (!box || !data || !Array.isArray(data.courses)) return;
    var visited = readVisited();
    var fam = readFamily('');
    var blockCouple = isCoupleBlockedFamily(fam);
    var bySlug = {};
    (data.articles || []).forEach(function (a) { bySlug[a.slug] = a; });

    // 새 글 도착 배지 계산 (로컬 전용)
    var lastSeenKey = 'maumgyeol_last_seen_at';
    var lastSeen = '';
    try { lastSeen = localStorage.getItem(lastSeenKey) || ''; } catch (e) {}
    var newestDate = (data.articles || []).reduce(function (acc, a) {
      var d = String(a.publishedAt || '');
      return d > acc ? d : acc;
    }, '');
    var newCount = lastSeen ? (data.articles || []).filter(function (a) { return a.publishedAt && a.publishedAt > lastSeen; }).length : 0;
    if (newestDate) {
      try { localStorage.setItem(lastSeenKey, newestDate); } catch (e) {}
    }

    var continueHtml = '';
    if (visited.length) {
      // 가장 최근에 방문한 글이 속한 미완료 코스 탐색
      for (var vi = visited.length - 1; vi >= 0 && !continueHtml; vi--) {
        var sl = visited[vi];
        for (var ci = 0; ci < data.courses.length; ci++) {
          var c = data.courses[ci];
          if (blockCouple && c.coupleOnly) continue;
          var steps = c.steps || [];
          if (steps.indexOf(sl) >= 0) {
            var done = steps.filter(function (s) { return visited.indexOf(s) >= 0; }).length;
            var nextSlug = steps.find(function (s) { return visited.indexOf(s) < 0; });
            if (nextSlug && bySlug[nextSlug]) {
              var nextArt = bySlug[nextSlug];
              continueHtml =
                '<section class="continue-reading-card" aria-label="진행 중인 코스 이어 읽기">' +
                  '<div class="cr-left">' +
                    '<span class="cr-badge">' + ico('route') + '<span>이어 읽기 · ' + esc(c.title) + ' (' + done + '/' + steps.length + '단계)</span></span>' +
                    '<strong class="cr-title">다음 글: ' + esc(nextArt.displayTitle) + '</strong>' +
                  '</div>' +
                  '<a class="btn-pill primary" href="' + esc(rootPath('card/' + nextArt.slug + '/')) + '">이어 읽기 ' + ico('arrowRight') + '</a>' +
                '</section>';
              break;
            }
          }
        }
      }
    }

    var newBadgeHtml = newCount > 0
      ? '<div class="new-guides-chip">' + ico('sparkle') + '<span>지난 방문 이후 새 가이드 ' + newCount + '편이 올라왔어요.</span></div>'
      : '';

    box.innerHTML = continueHtml + newBadgeHtml;
  }

  function renderSeasonCuration(data) {
    var strip = document.getElementById('season-curation-strip');
    if (!strip || !data || !Array.isArray(data.articles)) return;
    var kst = new Date(Date.now() + 9 * 3600 * 1000);
    var m = kst.getUTCMonth() + 1;
    var seasonKey = (m >= 3 && m <= 5) ? 'spring' : (m >= 6 && m <= 8) ? 'summer' : (m >= 9 && m <= 11) ? 'autumn' : 'winter';
    var seasonMeta = {
      spring: { label: '봄맞이 양육 큐레이션', desc: '새 학기·새 일상에 맞추어 읽기 좋은 가이드예요.' },
      summer: { label: '여름 방학·시원한 일상 큐레이션', desc: '무더운 계절 아이와 편안하게 보내는 가이드예요.' },
      autumn: { label: '가을 나들이·소통 큐레이션', desc: '선선한 계절 가족과 마음을 나누는 가이드예요.' },
      winter: { label: '겨울방학·따뜻한 실내 큐레이션', desc: '추운 계절 집 안과 대구 실내에서 함께하는 가이드예요.' }
    }[seasonKey];

    var fam = readFamily('');
    var blockCouple = isCoupleBlockedFamily(fam);
    var pool = data.articles.filter(function (a) {
      if (blockCouple && (a.familyBlock || []).length > 0) return false;
      return true;
    });
    var matched = pool.filter(function (a) { return a.season === seasonKey; });
    if (matched.length < 3) {
      var extra = pool.filter(function (a) { return a.season === 'all' && matched.indexOf(a) < 0; });
      matched = matched.concat(extra);
    }
    var picks = matched.slice(0, 3);
    if (!picks.length) return;

    strip.innerHTML =
      '<div class="season-curation-strip">' +
        '<div class="season-head">' +
          '<span class="season-badge">' + ico('calendar') + '<span>' + esc(seasonMeta.label) + '</span></span>' +
          '<span class="season-desc">' + esc(seasonMeta.desc) + '</span>' +
        '</div>' +
        '<div class="season-chips">' +
          picks.map(function (a) {
            return '<a class="season-link" href="' + esc(rootPath('card/' + a.slug + '/')) + '"><span>' + esc(a.displayTitle) + '</span>' + ico('arrowRight') + '</a>';
          }).join('') +
        '</div>' +
      '</div>';
  }

  function initPracticeShares(container) {
    if (!container || !global.MaumgyeolApi) return;
    var articleSlug = container.getAttribute('data-share-article') || '';
    var defaultLounge = container.getAttribute('data-share-lounge') || '감정·대화';
    var SHARE_TAGS = ['감정·대화', '일상 루틴', '사춘기 소통', '보호자 쉼표', '대구 나들이', '기타 실천'];
    var nickValue = global.MaumgyeolApi.generateAnonNickname();

    function drawList() {
      var listWrap = container.querySelector('#share-cards-list');
      if (!listWrap) return;
      var shares = global.MaumgyeolApi.getShares({ articleSlug: articleSlug, limit: articleSlug ? 6 : 10 });
      if (!shares.length) {
        listWrap.innerHTML = '<p class="share-empty">아직 등록된 실천 나눔이 없어요. 오늘 우리 집의 따뜻한 한 줄을 첫 번째로 남겨 보세요.</p>';
        return;
      }
      listWrap.innerHTML = shares.map(function (s) {
        return '<article class="share-card" data-share-id="' + esc(s.id) + '">' +
          '<div class="share-card-head">' +
            '<div class="share-card-meta">' +
              '<strong class="share-nick">' + esc(s.nickname) + '</strong>' +
              (s.isSample === true ? '<span class="share-sample-badge">예시</span>' : '') +
              '<span class="share-tag">' + esc(s.lounge_slug || '감정·대화') + '</span>' +
            '</div>' +
            '<span class="share-date">' + esc(String(s.created_at || '').slice(0, 10)) + '</span>' +
          '</div>' +
          '<p class="share-content">' + esc(s.content) + '</p>' +
          '<div class="share-card-foot">' +
            '<button type="button" class="btn-mini share-cheer-btn' + (s.cheered ? ' liked' : '') + '" data-cheer-share="' + esc(s.id) + '">' +
              ico('heart', { filled: s.cheered }) + '<span>응원해요 ' + num(s.cheers) + '</span>' +
            '</button>' +
            '<button type="button" class="btn-report" data-report-share="' + esc(s.id) + '"' + (s.reported ? ' disabled' : '') + '>' +
              ico('shield') + '<span>' + (s.reported ? '신고됨' : '신고') + '</span>' +
            '</button>' +
          '</div>' +
        '</article>';
      }).join('');

      listWrap.querySelectorAll('[data-cheer-share]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-cheer-share');
          global.MaumgyeolApi.cheerShare(id).then(function (res) {
            drawList();
            showToast(res.alreadyCheered ? '오늘은 이미 응원을 전했어요.' : '따뜻한 응원을 전했어요.');
          });
        });
      });

      listWrap.querySelectorAll('[data-report-share]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-report-share');
          global.MaumgyeolApi.reportShare(id).then(function (res) {
            drawList();
            if (res.hidden) showToast('신고가 누적되어 확인을 위해 잠시 숨겨졌어요.');
            else if (res.alreadyReported) showToast('이미 신고가 접수된 글이에요.');
            else showToast('신고가 접수되었어요. 따뜻한 공간을 지켜주셔서 고마워요.');
          });
        });
      });
    }

    container.innerHTML =
      '<div class="practice-shares-head">' +
        '<div>' +
          '<h2>' + ico('chat', { cls: 'ico-lead' }) + '<span>우리 집 작은 실천 한 줄 나눔</span></h2>' +
          '<p>오늘 아이와 나눈 따뜻한 말이나 작은 실천을 익명으로 나눠 보세요. 자유 댓글 없이 응원해요 버튼으로만 마음을 전해요.</p>' +
        '</div>' +
      '</div>' +
      '<form class="share-form-card" id="practice-share-form" novalidate>' +
        '<div class="share-form-row">' +
          '<div class="share-nick-group">' +
            '<label for="share-nick-input" class="sr-only">익명 별칭</label>' +
            '<input type="text" id="share-nick-input" class="text-input share-nick-input" maxlength="10" value="' + esc(nickValue) + '" aria-label="익명 별칭">' +
            '<button type="button" class="btn-mini" id="btn-refresh-nick" title="익명 별칭 새로 만들기">' + ico('refresh') + '<span>별칭 바꾸기</span></button>' +
          '</div>' +
          '<label for="share-tag-select" class="sr-only">주제 태그</label>' +
          '<select id="share-tag-select" class="text-input share-tag-select" aria-label="주제 태그">' +
            SHARE_TAGS.map(function (t) {
              return '<option value="' + esc(t) + '"' + (t === defaultLounge ? ' selected' : '') + '>' + esc(t) + '</option>';
            }).join('') +
          '</select>' +
        '</div>' +
        '<div class="share-textarea-wrap">' +
          '<label for="share-content-input" class="sr-only">실천 한 줄 나눔 내용</label>' +
          '<textarea id="share-content-input" class="text-input share-textarea" rows="2" maxlength="120" placeholder="예: 오늘 아이가 속상해할 때 먼저 3초 숨을 고르고 마음을 물어봐 주었어요. (15~120자, 실명·전화번호·외부 링크 제외)"></textarea>' +
          '<div class="share-form-foot">' +
            '<span class="share-char-count" id="share-char-count">0 / 120자</span>' +
            '<button type="submit" class="btn-pill primary">따뜻한 실천 나누기</button>' +
          '</div>' +
        '</div>' +
        '<div id="share-form-msg" class="form-msg" role="alert"></div>' +
      '</form>' +
      '<div class="share-cards-grid" id="share-cards-list"></div>';

    var nickInput = container.querySelector('#share-nick-input');
    var refreshBtn = container.querySelector('#btn-refresh-nick');
    var contentInput = container.querySelector('#share-content-input');
    var charCount = container.querySelector('#share-char-count');
    var msgEl = container.querySelector('#share-form-msg');
    var formEl = container.querySelector('#practice-share-form');
    var tagSelect = container.querySelector('#share-tag-select');

    if (refreshBtn && nickInput) {
      refreshBtn.addEventListener('click', function () {
        nickInput.value = global.MaumgyeolApi.generateAnonNickname();
      });
    }
    if (contentInput && charCount) {
      contentInput.addEventListener('input', function () {
        charCount.textContent = contentInput.value.trim().length + ' / 120자';
      });
    }
    if (formEl) {
      formEl.addEventListener('submit', function (e) {
        e.preventDefault();
        var rawContent = contentInput ? contentInput.value : '';
        var rawNick = nickInput ? nickInput.value : '';
        var tagVal = tagSelect ? tagSelect.value : '감정·대화';
        var check = global.MaumgyeolApi.validateShareText(rawContent, rawNick);
        if (!check.ok) {
          if (check.type === 'urgent') {
            openModal('modal-urgent-help');
            return;
          }
          if (msgEl) { msgEl.className = 'form-msg error'; msgEl.textContent = check.message; }
          return;
        }
        global.MaumgyeolApi.submitShare({
          nickname: check.nickname,
          loungeSlug: tagVal,
          articleSlug: articleSlug,
          content: rawContent
        }).then(function (res) {
          if (!res.ok) {
            if (res.type === 'urgent') { openModal('modal-urgent-help'); return; }
            if (msgEl) { msgEl.className = 'form-msg error'; msgEl.textContent = res.message; }
            return;
          }
          if (msgEl) { msgEl.className = 'form-msg ok'; msgEl.textContent = res.message; }
          if (contentInput) contentInput.value = '';
          if (charCount) charCount.textContent = '0 / 120자';
          drawList();
          showToast(res.message);
          try { document.dispatchEvent(new CustomEvent('mg:share-created', { detail: res })); } catch (evErr) {}
        });
      });
    }

    drawList();
    return drawList;
  }

  // ---------- Bootstrap ----------
  function bootstrap() {
    initCommonUI();
    var pageType = document.body.getAttribute('data-page') || 'home';
    var loungeSlug = document.body.getAttribute('data-lounge') || '';

    if (global.MaumgyeolApi) {
      global.MaumgyeolApi.observeSupportImpressions(document);
    }

    var shareSection = document.getElementById('practice-shares-section');
    var redrawShares = shareSection ? initPracticeShares(shareSection) : null;

    if (pageType === 'article') {
      recordVisit(document.body.getAttribute('data-article-slug'));
      applyCourseState();
      if (global.MaumgyeolApi) {
        global.MaumgyeolApi.hydrateRemoteStats().then(function (h) {
          if (h && h.hydrated && redrawShares) redrawShares();
        });
      }
      return;
    }

    if (global.MaumgyeolApi) {
      var pvSlug = pageType === 'lounge' ? ('lounge:' + loungeSlug) : pageType;
      global.MaumgyeolApi.trackEvent('page_view', { sub_type: pageType, slug: pvSlug });
    }

    if (pageType === 'courses') { initCourses(); return; }
    applyCourseState();

    loadPortalData().then(function (data) {
      function renderAll() {
        if (pageType === 'home') {
          renderContinueReading(data);
          renderSeasonCuration(data);
          renderTop10(data);
          renderWeeklyPoll(data);
          bindFeedControls(data, '');
        } else if (pageType === 'finder') {
          initFinderPage(data);
        } else if (pageType === 'lounge') {
          if (loungeSlug === 'snack') {
            initDialogueCardsLounge(data);
          } else if (loungeSlug === 'bingo') {
            initBingoLounge(data);
          } else if (loungeSlug === 'test') {
            initTestsLounge(data);
          } else if (loungeSlug === 'welfare') {
            bindFeedControls(data, loungeSlug);
            initResourcesLounge('r');
          } else if (loungeSlug === 'daegu-trip') {
            bindFeedControls(data, loungeSlug);
            initResourcesLounge('e');
          } else {
            bindFeedControls(data, loungeSlug);
          }
        }
      }
      renderAll();

      if (global.MaumgyeolApi) {
        global.MaumgyeolApi.hydrateRemoteStats().then(function (h) {
          if (!h || !h.hydrated) return;
          if (pageType === 'home') {
            renderTop10(data);
            renderWeeklyPoll(data);
            var feedEl = document.getElementById('article-feed');
            if (feedEl) renderArticleFeed(feedEl, data.articles, '');
          } else if (pageType === 'lounge' && ['snack', 'bingo', 'test'].indexOf(loungeSlug) < 0) {
            var lf = document.getElementById('article-feed');
            if (lf) renderArticleFeed(lf, data.articles, loungeSlug);
          }
          if (redrawShares) redrawShares();
        });
      }
    });
  }

  global.MaumgyeolUI = {
    showToast: showToast,
    updateBookmarkCount: updateBookmarkCount,
    initPracticeShares: initPracticeShares,
    icon: ico
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
