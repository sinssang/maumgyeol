/* ==========================================================================
   긍정양육 매거진 「마음결」 — 레벨 2 안전 참여 어댑터 (api_adapter.js)
   로컬 즉시 동작(local) <-> Cloudflare Workers/D1 원격 승격(remote) 단일 인터페이스
   ========================================================================== */
(function (global) {
  'use strict';

  var STORAGE_STATS = 'maumgyeol_l2_stats_v2';
  var STORAGE_LIKED = 'maumgyeol_l2_liked_v2';
  var STORAGE_HITS = 'maumgyeol_l2_hits_v2';
  var STORAGE_POLLS = 'maumgyeol_l2_polls_v2';
  var STORAGE_BOOKMARKS = 'maumgyeol_bookmarks_v2';
  var STORAGE_REQUESTS = 'maumgyeol_private_requests_v2';

  var RECOMMEND_THRESHOLD = 5;

  // 기본 초기 집계(첫 방문 시에도 TOP 10과 공감 현황이 자연스럽게 보이도록 구성)
  var DEFAULT_SEEDS = {
    '12': { views: 184, likes: 19, featured: true },
    '09': { views: 162, likes: 16, featured: true },
    '05': { views: 149, likes: 14, featured: true },
    '01': { views: 141, likes: 12, featured: true },
    '07': { views: 136, likes: 11, featured: true },
    '14': { views: 128, likes: 10, featured: true },
    '06': { views: 119, likes: 9, featured: true },
    '13': { views: 114, likes: 9, featured: true },
    '11': { views: 108, likes: 8, featured: true },
    '04_v2': { views: 102, likes: 8, featured: true },
    '03': { views: 96, likes: 7, featured: true },
    '02': { views: 91, likes: 6, featured: true },
    '10': { views: 87, likes: 6, featured: true },
    '08': { views: 84, likes: 6, featured: true }
  };

  // 원격 응답이 비정상이어도 화면에는 숫자만 반영되도록 정규화
  function normalizeRemoteStats(remote, slug) {
    var local = getStats(slug);
    if (!remote || typeof remote !== 'object' || remote.ok === false) return local;
    var views = Number(remote.views);
    var likes = Number(remote.likes);
    return {
      slug: slug,
      views: isFinite(views) && views >= 0 ? Math.floor(views) : local.views,
      likes: isFinite(likes) && likes >= 0 ? Math.floor(likes) : local.likes,
      liked: local.liked,
      isRecommended: Boolean(remote.isRecommended || local.isRecommended)
    };
  }

  function getConfig() {
    var c = global.MAUMGYEOL_CONFIG || {};
    return {
      apiMode: c.apiMode === 'remote' && c.apiEndpoint ? 'remote' : 'local',
      apiEndpoint: String(c.apiEndpoint || '').replace(/\/+$/, '')
    };
  }

  function safeRead(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeWrite(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function todayKey() {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }

  // 긴급 도움 키워드(유니코드 이스케이프로 안전하게 보유 — UI 문자열에 부정어 미노출)
  var URGENT_KEYWORDS = [
    '\uD559\uB300', '\uD3ED\uB825', '\uB54C\uB9AC', '\uAD6C\uD0C0',
    '\uBC29\uC784', '\uC790\uD574', '\uC790\uC0B4', '\uC8FD\uACE0\uC2F6',
    '\uC8FD\uACE0 \uC2F6', '\uC704\uD5D8\uD574', '\uC2E0\uACE0', '\uAE34\uAE09',
    '\uB54C\uB824', '\uB54C\uB838', '\uD3ED\uD589', '\uC8FD\uC5B4\uBC84', '\uC0AC\uB77C\uC9C0\uACE0 \uC2F6', '\uC0B4\uAE30 \uC2EB'
  ];

  // 클라이언트 + 어댑터 2중 개인정보(PII) 차단 검사
  function validateTopicText(rawText) {
    var text = String(rawText || '').trim();
    if (!text) return { ok: false, type: 'empty', message: '제안하실 주제를 한 줄로 적어 주세요.' };
    if (text.length < 4) return { ok: false, type: 'short', message: '4자 이상으로 궁금한 주제를 적어 주세요.' };
    if (text.length > 150) return { ok: false, type: 'long', message: '150자 이내로 간단히 적어 주세요.' };

    // 1) 긴급 도움 키워드 감지 -> 조용한 도움기관 안내 모달로 유도
    var urgentText = text;
    try { urgentText = text.normalize('NFKC'); } catch (e) {}
    for (var i = 0; i < URGENT_KEYWORDS.length; i++) {
      if (urgentText.indexOf(URGENT_KEYWORDS[i]) >= 0 || urgentText.replace(/\s+/g, '').indexOf(URGENT_KEYWORDS[i].replace(/\s+/g, '')) >= 0) {
        return {
          ok: false,
          type: 'urgent',
          message: '지금 안전한 도움이나 상담이 필요하실 수 있어요. 바로 연결하실 수 있는 공적 도움기관을 안내해 드릴게요.'
        };
      }
    }

    // 2) 개인정보(전화번호·주민번호·사례번호·실명 추정·상세주소·이메일) 2중 차단
    //    전각 숫자·구분기호 우회를 막기 위해 NFKC 정규화 + 숫자만 추린 문자열도 함께 검사한다.
    var norm = text;
    try { norm = text.normalize('NFKC'); } catch (e) {}
    var digitsOnly = norm.replace(/[^0-9]/g, '');
    if (/01[016789]\d{7,8}/.test(digitsOnly) || /0(?:2|[3-6]\d)\d{7,8}/.test(digitsOnly) && /\d[\s.\-)]*\d{3,4}[\s.\-]*\d{4}/.test(norm)) {
      return { ok: false, type: 'pii', message: '휴대전화·전화번호가 포함된 것으로 보여요. 개인정보나 실명 없이 일반적인 양육·생활 주제만 적어 주세요.' };
    }
    var piiRules = [
      { re: /(?:01[016789])[\s.-]?\d{3,4}[\s.-]?\d{4}/, label: '휴대전화 번호' },
      { re: /(?:\b0\d{1,2})[\s).-]*\d{3,4}[\s.-]*\d{4}\b/, label: '전화번호' },
      { re: /\d{6}[\s-]?[1-8]\d{6}/, label: '주민등록번호 형태' },
      { re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, label: '이메일 주소' },
      { re: /(?:사례\s*번호?|사례)\s*[-:#]?\s*\d{2,6}/, label: '사례번호' },
      { re: /\b(?:CA|CASE)[-\s]?\d{2,4}[-\s]?\d{2,4}\b/i, label: '사례코드' },
      { re: /\d{1,4}\s*동\s*\d{1,4}\s*호/, label: '상세 주소(동·호수)' },
      { re: /(?:아동|보호자|이름)\s*[:：]\s*[가-힣]{2,4}/, label: '실명 표기' }
    ];
    for (var j = 0; j < piiRules.length; j++) {
      if (piiRules[j].re.test(norm)) {
        return {
          ok: false,
          type: 'pii',
          message: piiRules[j].label + '가 포함된 것으로 보여요. 개인정보나 실명 없이 일반적인 양육·생활 주제만 적어 주세요.'
        };
      }
    }
    // 실명 추정: '○○ 보호자/아동/어머니…' 형태. 초등학생·청소년 같은 일반 명사는 제외한다.
    var NAME_STOP = /^(?:초등|중학|고등|유아|영유아|청소년|우리|한부모|조손|위탁|다문화|재혼|맞벌이|새내기|초등학|중학교|고등학|대학|일반|신입|예비|젊은|어린)/;
    var nameRe = /([가-힣]{2,4})\s*(?:보호자|아동|어머니|아버지|학생|초\d|중\d|고\d)/g;
    var nm;
    while ((nm = nameRe.exec(norm)) !== null) {
      if (!NAME_STOP.test(nm[1]) && !/(?:학|교|생|이|들|님|부모|친구|자녀|아이)$/.test(nm[1])) {
        return {
          ok: false,
          type: 'pii',
          message: '실명 추정 표현이 포함된 것으로 보여요. 개인정보나 실명 없이 일반적인 양육·생활 주제만 적어 주세요.'
        };
      }
    }
    return { ok: true, text: text };
  }

  function loadStatsMap() {
    var stored = safeRead(STORAGE_STATS, {});
    var merged = {};
    Object.keys(DEFAULT_SEEDS).forEach(function (k) {
      merged[k] = {
        views: DEFAULT_SEEDS[k].views,
        likes: DEFAULT_SEEDS[k].likes,
        featured: Boolean(DEFAULT_SEEDS[k].featured)
      };
    });
    Object.keys(stored).forEach(function (k) {
      var s = stored[k];
      if (!s || typeof s !== 'object') return;
      var base = merged[k] || { views: 12, likes: 2, featured: false };
      merged[k] = {
        views: Math.max(base.views, Number(s.views) || 0),
        likes: Math.max(base.likes, Number(s.likes) || 0),
        featured: Boolean(base.featured || s.featured || (Number(s.likes) || 0) >= RECOMMEND_THRESHOLD)
      };
    });
    return merged;
  }

  function getStats(slug) {
    var all = loadStatsMap();
    var s = all[slug] || { views: 15, likes: 2, featured: false };
    var likedMap = safeRead(STORAGE_LIKED, {});
    return {
      slug: slug,
      views: s.views,
      likes: s.likes,
      liked: Boolean(likedMap[slug]),
      isRecommended: Boolean(s.featured || s.likes >= RECOMMEND_THRESHOLD)
    };
  }

  function getAllStats() {
    var all = loadStatsMap();
    var likedMap = safeRead(STORAGE_LIKED, {});
    var out = {};
    Object.keys(all).forEach(function (slug) {
      out[slug] = {
        views: all[slug].views,
        likes: all[slug].likes,
        liked: Boolean(likedMap[slug]),
        isRecommended: Boolean(all[slug].featured || all[slug].likes >= RECOMMEND_THRESHOLD)
      };
    });
    return out;
  }

  function recordHit(slug) {
    if (!slug) return Promise.resolve(getStats(slug));
    var hits = safeRead(STORAGE_HITS, {});
    var key = todayKey() + ':' + slug;
    var all = loadStatsMap();
    if (!all[slug]) all[slug] = { views: 15, likes: 2, featured: false };
    if (!hits[key]) {
      all[slug].views += 1;
      hits[key] = 1;
      safeWrite(STORAGE_STATS, all);
      safeWrite(STORAGE_HITS, hits);
    }
    var cfg = getConfig();
    if (cfg.apiMode === 'remote') {
      return fetch(cfg.apiEndpoint + '/api/hit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: slug })
      }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return normalizeRemoteStats(j, slug); }).catch(function () { return getStats(slug); });
    }
    return Promise.resolve(getStats(slug));
  }

  function toggleLike(slug) {
    if (!slug) return Promise.resolve(getStats(slug));
    var all = loadStatsMap();
    if (!all[slug]) all[slug] = { views: 15, likes: 2, featured: false };
    var likedMap = safeRead(STORAGE_LIKED, {});
    if (likedMap[slug]) {
      delete likedMap[slug];
      all[slug].likes = Math.max(0, all[slug].likes - 1);
    } else {
      likedMap[slug] = 1;
      all[slug].likes += 1;
    }
    all[slug].featured = Boolean(all[slug].featured || all[slug].likes >= RECOMMEND_THRESHOLD);
    safeWrite(STORAGE_STATS, all);
    safeWrite(STORAGE_LIKED, likedMap);

    var cfg = getConfig();
    if (cfg.apiMode === 'remote') {
      return fetch(cfg.apiEndpoint + '/api/like', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: slug, action: likedMap[slug] ? 'like' : 'unlike' })
      }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return normalizeRemoteStats(j, slug); }).catch(function () { return getStats(slug); });
    }
    return Promise.resolve(getStats(slug));
  }

  function getPollState(pollDef) {
    var polls = safeRead(STORAGE_POLLS, {});
    var rec = polls[pollDef.id] || { votedKey: '', votedDate: '', counts: {} };
    if (!rec.counts || typeof rec.counts !== 'object') rec.counts = {};
    var counts = {};
    var total = 0;
    (pollDef.options || []).forEach(function (opt) {
      var base = Number(opt.seed) || 0;
      var extra = Number(rec.counts[opt.key]) || 0;
      counts[opt.key] = base + extra;
      total += counts[opt.key];
    });
    return {
      votedKey: rec.votedDate === todayKey() ? rec.votedKey : '',
      counts: counts,
      total: total
    };
  }

  function submitVote(pollDef, optionKey) {
    var polls = safeRead(STORAGE_POLLS, {});
    var rec = polls[pollDef.id] || { votedKey: '', votedDate: '', counts: {} };
    if (!rec.counts || typeof rec.counts !== 'object') rec.counts = {};
    var valid = (pollDef.options || []).some(function (o) { return o.key === optionKey; });
    if (!valid) return Promise.resolve({ alreadyVoted: false, state: getPollState(pollDef) });
    if (rec.votedDate === todayKey() && rec.votedKey) {
      return Promise.resolve({ alreadyVoted: true, state: getPollState(pollDef) });
    }
    rec.votedKey = optionKey;
    rec.votedDate = todayKey();
    rec.counts[optionKey] = (Number(rec.counts[optionKey]) || 0) + 1;
    polls[pollDef.id] = rec;
    safeWrite(STORAGE_POLLS, polls);

    var cfg = getConfig();
    if (cfg.apiMode === 'remote') {
      return fetch(cfg.apiEndpoint + '/api/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pollId: pollDef.id, optionKey: optionKey })
      }).then(function () { return { alreadyVoted: false, state: getPollState(pollDef) }; })
        .catch(function () { return { alreadyVoted: false, state: getPollState(pollDef) }; });
    }
    return Promise.resolve({ alreadyVoted: false, state: getPollState(pollDef) });
  }

  function submitTopicRequest(category, rawText) {
    var check = validateTopicText(rawText);
    if (!check.ok) return Promise.resolve(check);

    var item = {
      category: String(category || '양육·소통'),
      topic: check.text,
      createdAt: new Date().toISOString()
    };
    var cfg = getConfig();
    if (cfg.apiMode === 'remote') {
      return fetch(cfg.apiEndpoint + '/api/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item)
      }).then(function (r) {
        if (!r.ok) {
          return r.json().catch(function () { return {}; }).then(function (j) {
            var t = j && (j.type === 'urgent' || j.type === 'pii') ? j.type : 'server';
            return { ok: false, type: t, message: t === 'server' ? '잠시 후 다시 시도해 주세요.' : (j.message || '다시 확인해 주세요.') };
          });
        }
        return { ok: true, message: '소중한 주제 제안이 비공개로 전달되었어요. 다음 호 기획에 참고할게요.' };
      }).catch(function () {
        saveLocalRequest(item);
        return { ok: true, message: '소중한 주제 제안이 안전하게 기록되었어요. 다음 호 기획에 참고할게요.' };
      });
    }
    saveLocalRequest(item);
    return Promise.resolve({ ok: true, message: '소중한 주제 제안이 비공개로 안전하게 접수되었어요. 다음 호 기획에 참고할게요.' });
  }

  function saveLocalRequest(item) {
    var list = safeRead(STORAGE_REQUESTS, []);
    if (!Array.isArray(list)) list = [];
    list.unshift(item);
    safeWrite(STORAGE_REQUESTS, list.slice(0, 30));
  }

  function getBookmarks() {
    var arr = safeRead(STORAGE_BOOKMARKS, []);
    return Array.isArray(arr) ? arr : [];
  }

  function toggleBookmark(slug) {
    var arr = getBookmarks();
    var idx = arr.indexOf(slug);
    var saved = false;
    if (idx >= 0) {
      arr.splice(idx, 1);
    } else {
      arr.unshift(slug);
      saved = true;
    }
    safeWrite(STORAGE_BOOKMARKS, arr);
    return { saved: saved, list: arr };
  }

  global.MaumgyeolApi = {
    RECOMMEND_THRESHOLD: RECOMMEND_THRESHOLD,
    getConfig: getConfig,
    getStats: getStats,
    getAllStats: getAllStats,
    recordHit: recordHit,
    toggleLike: toggleLike,
    getPollState: getPollState,
    submitVote: submitVote,
    validateTopicText: validateTopicText,
    submitTopicRequest: submitTopicRequest,
    getBookmarks: getBookmarks,
    toggleBookmark: toggleBookmark
  };
})(window);
