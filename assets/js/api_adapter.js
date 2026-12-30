/* ==========================================================================
   긍정양육 매거진 「마음결」 — 레벨 2 안전 참여 · 비식별 통계 어댑터 (api_adapter.js)
   로컬 즉시 동작(local) <-> Cloudflare Workers/D1 원격 승격(remote) 단일 인터페이스
   원칙: 쿠키 0개 · IP 원문 0바이트 · PII 0바이트 · local 모드 원격 fetch 0건
   ========================================================================== */
(function (global) {
  'use strict';

  var STORAGE_STATS = 'maumgyeol_l2_stats_v2';
  var STORAGE_LIKED = 'maumgyeol_l2_liked_v2';
  var STORAGE_HITS = 'maumgyeol_l2_hits_v2';
  var STORAGE_POLLS = 'maumgyeol_l2_polls_v2';
  var STORAGE_POLLS_REMOTE = 'maumgyeol_l2_polls_remote_v1';
  var STORAGE_BOOKMARKS = 'maumgyeol_bookmarks_v2';
  var STORAGE_REQUESTS = 'maumgyeol_private_requests_v2';
  var STORAGE_SHARES = 'maumgyeol_shares_v1';
  var STORAGE_SHARES_REMOTE = 'maumgyeol_shares_remote_v1';
  var STORAGE_CHEERED = 'maumgyeol_share_cheered_v1';
  var STORAGE_REPORTED = 'maumgyeol_share_reported_v1';
  var STORAGE_SEEN = 'maumgyeol_seen_v1';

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

  // 로컬 모드 기본 실천 나눔 예시 (실명·PII·금지어·이모지 0건)
  var DEFAULT_SHARES = [
    {
      id: 9001,
      isSample: true,
      nickname: '따뜻한 햇살',
      lounge_slug: '감정·대화',
      article_slug: '01',
      content: '오늘 아이가 속상하다고 말할 때 바로 해결책을 말하지 않고, 먼저 "많이 속상했겠다"고 두 번 공감해 주었어요.',
      cheers: 12,
      report_count: 0,
      status: 'visible',
      created_at: '2026-12-29'
    },
    {
      id: 9002,
      isSample: true,
      nickname: '차분한 솔바람',
      lounge_slug: '일상 루틴',
      article_slug: '03',
      content: '잠자기 10분 전에 미리 예고해 주고 오늘 좋았던 일 한 가지를 나누니 저녁 실랑이가 훨씬 부드러워졌어요.',
      cheers: 9,
      report_count: 0,
      status: 'visible',
      created_at: '2026-12-28'
    },
    {
      id: 9003,
      isSample: true,
      nickname: '포근한 달빛',
      lounge_slug: '보호자 쉼표',
      article_slug: '13',
      content: '아이 재운 뒤 따뜻한 차를 마시며 10분 숨 고르기를 했어요. 어른 마음이 먼저 쉬어야 말투도 부드러워지네요.',
      cheers: 15,
      report_count: 0,
      status: 'visible',
      created_at: '2026-12-27'
    },
    {
      id: 9004,
      isSample: true,
      nickname: '다정한 봄비',
      lounge_slug: '사춘기 소통',
      article_slug: '14',
      content: '방문을 닫고 들어간 아이에게 재촉하는 대신, 문 앞에서 "쉬고 싶을 때 쉬고 저녁에 천천히 이야기하자"고 전했어요.',
      cheers: 11,
      report_count: 0,
      status: 'visible',
      created_at: '2026-12-26'
    }
  ];

  var ANON_ADJ = ['따뜻한', '차분한', '포근한', '다정한', '맑은', '잔잔한', '든든한', '부드러운', '햇살같은', '편안한', '반가운', '산뜻한'];
  var ANON_NOUN = ['햇살', '솔바람', '달빛', '봄비', '시냇물', '노을', '구름', '별빛', '나무그늘', '꽃잎', '들풀', '새벽공기'];

  function generateAnonNickname() {
    var a = ANON_ADJ[Math.floor(Math.random() * ANON_ADJ.length)];
    var b = ANON_NOUN[Math.floor(Math.random() * ANON_NOUN.length)];
    return (a + ' ' + b).slice(0, 10);
  }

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
    var ps = c.partnerSupport || {};
    return {
      apiMode: c.apiMode === 'remote' && c.apiEndpoint ? 'remote' : 'local',
      apiEndpoint: String(c.apiEndpoint || '').replace(/\/+$/, ''),
      partnerSupport: {
        enabled: Boolean(ps.enabled),
        partnerName: ps.partnerName || '초록우산 어린이재단',
        baseUrl: String(ps.baseUrl || ''),
        campaign: String(ps.campaign || 'dg_maumgyeol_2026'),
        excludeTargets: Array.isArray(ps.excludeTargets) ? ps.excludeTargets : ['청소년'],
        excludeLounges: Array.isArray(ps.excludeLounges) ? ps.excludeLounges : ['youth', 'couple', 'daegu-date', 'snack', 'bingo', 'test'],
        feedInterval: Number(ps.feedInterval) || 7,
        feedStories: Array.isArray(ps.feedStories) ? ps.feedStories : [],
        listStrip: ps.listStrip || null,
        actionNudge: ps.actionNudge || null
      }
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

  function safeSessionGet(key) {
    try { return sessionStorage.getItem(key); } catch (e) { return null; }
  }

  function safeSessionSet(key, val) {
    try { sessionStorage.setItem(key, String(val)); } catch (e) {}
  }

  function todayKey() {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }

  // 긴급 도움 키워드(유니코드 이스케이프 보관 — UI 문자열에 부정어 미노출)
  var URGENT_KEYWORDS = [
    '\uD559\uB300', '\uD3ED\uB825', '\uB54C\uB9AC', '\uAD6C\uD0C0',
    '\uBC29\uC784', '\uC790\uD574', '\uC790\uC0B4', '\uC8FD\uACE0\uC2F6',
    '\uC8FD\uACE0 \uC2F6', '\uC704\uD5D8\uD574', '\uC2E0\uACE0', '\uAE34\uAE09',
    '\uB54C\uB824', '\uB54C\uB838', '\uD3ED\uD589', '\uC8FD\uC5B4\uBC84', '\uC0AC\uB77C\uC9C0\uACE0 \uC2F6', '\uC0B4\uAE30 \uC2EB'
  ];

  // 금지 낙인어·커뮤니티 은어 19종 + 비방·욕설 (유니코드 이스케이프 보관)
  var FORBIDDEN_KEYWORDS = [
    '\uC544\uB3D9\uD559\uB300', '\uD559\uB300\uC608\uBC29', '\uD53C\uD574\uC544\uB3D9', '\uAC00\uD574',
    '\uC704\uAE30\uAC00\uC815', '\uBB38\uC81C\uD589\uB3D9', '\uD2B9\uC218\uCF00\uC774\uC2A4', '\uBD84\uB178\uC870\uC808',
    '\uCCB4\uBC8C', '\uB4F1\uAD50\uAC70\uBD80', '\uC740\uB454', '\uC18C\uC9C4', '\uBC88\uC544\uC6C3',
    '\uB514\uC2DC\uD615', '\uAC24\uB7EC\uB9AC', '\uAC24', '\uAC1C\uB150\uAE00', '\uC9E4', '\uC2A4\uB0B5',
    '\uC528\uBC1C', '\uC2DC\uBC1C', '\uBCD1\uC2E0', '\uC9C0\uB784', '\uBBF8\uCE5C\uB188', '\uBBF8\uCE5C\uB144',
    '\uAC1C\uC0C8\uB07C', '\uAEBC\uC838', '\uB2E5\uCCD0', '\uC4F0\uB808\uAE30'
  ];

  // 안전 낱말 찾기 (화면 어댑터와 워커가 같은 규칙: 한쪽을 고치면 다른 쪽도 함께 고칠 것)
  // 1) 일상 복합어 부분만 가린 뒤 2) 2음절 낱말은 어절 안에서만 3) 3음절 이상은 띄어 써도 4) 한 음절씩 띄어 쓴 우회까지 찾는다
  function hasSafetyWord(text, words) {
    var s = String(text)
      .replace(/(\uBC29|\uC785|\uC9C4|\uAC1C|\uC804|\uACFC|\uC218|\uC7A5|\uD734|\uC720|\uBB38|\uC5B4|\uD1B5)\uD559\uB300(?=\uBE44|\uD68C|\uC0C1|\uCC45|\uD45C)/g, '$1*')
      .replace(/(\uD63C|\uAC01|\uD22C|\uB0A8|\uC5EC|\uC190|\uAC10|\uC0C1|\uAE00|\uD55C|\uC22B|\uD0C0|\uC6A9)\uC790(?=\uD574|\uC0B4)/g, '$1*')
      .replace(/(\uC9C0|\uC8FC|\uAC00|\uC11C|\uB178|\uCC45|\uC608|\uCC98|\uC138)\uBC29\uC784/g, '$1*')
      .replace(/(\uCE5C|\uB3C4|\uC785|\uCD9C|\uC57C|\uC5F0)\uAD6C\uD0C0/g, '$1*')
      .replace(/(\uCCAD|\uCD5C|\uAC10|\uCD95|\uC8FC|\uD574)\uC18C\uC9C4/g, '$1*')
      .replace(/\uC2DC\uBC1C(?=\uC810|\uC5ED|\uC9C0)|\uAC24(?=\uB7ED)|\uC9E4(?=\uB9C9|\uB791)/g, '*');
    var compact = s.replace(/\s+/g, '');
    var tokens = [];
    s.split(/\s+/).forEach(function (chunk) {
      var parts = chunk.split(/[^\uAC00-\uD7A3\u3131-\u314EA-Za-z0-9*]+/).filter(Boolean);
      if (parts.length > 1 && parts.every(function (p) { return p.length === 1; })) parts = [parts.join('')];
      parts.forEach(function (p) { tokens.push(p); });
      if (/[,!?]$/.test(chunk)) tokens.push('*');
    });
    var runs = [];
    for (var i = 0; i < tokens.length; i++) {
      var acc = '';
      while (i < tokens.length && tokens[i].length === 1 && tokens[i] !== '*') { acc += tokens[i]; i++; }
      if (acc) runs.push({ acc: acc, next: tokens[i] || '' });
    }
    var tail = /^(?:$|(?:\uB97C|\uC744|\uAC00|\uB294|\uC740|\uB3C4|\uC5D0|\uC758|\uC640|\uACFC|\uB85C|\uC694)$|\uD53C\uD574|\uB2F9|\uD588|\uD558|\uD574|\uD55C|\uD560|\uBC1B)/;
    return words.some(function (word) {
      var k = word.replace(/\s+/g, '');
      if (k === '\uAC00\uD574') {
        return tokens.some(function (t) {
          return /^(?:\uD53C|\uC9D1\uB2E8)?\uAC00\uD574/.test(t) || /(?:^|[^\uCD94\uCC38\uC99D\uD3C9\uC778\uCCA8])\uAC00\uD574(?:\uC790|\uD589\uC704|\uBD80\uBAA8)/.test(t);
        }) || runs.some(function (r) { return r.acc === k || r.acc.indexOf('\uAC00\uD574\uC790') >= 0; });
      }
      if (k.length === 1 || k.length >= 3) { if (compact.indexOf(k) >= 0) return true; }
      if (tokens.some(function (t) { return t.indexOf(k) >= 0; })) return true;
      return k.length > 1 && runs.some(function (r) {
        if (r.acc.indexOf(k) >= 0) return true;
        for (var n = 1; n < k.length; n++) {
          var head = k.slice(0, n), rest = k.slice(n);
          if (r.acc.slice(-n) === head && r.next.indexOf(rest) === 0 && tail.test(r.next.slice(rest.length))) return true;
        }
        return false;
      });
    });
  }

  var URL_RE = /(?:https?:\/\/|www\.|[a-z0-9-]+\.(?:com|net|org|kr|co\.kr|me|io|ly|gg|tv)\b|open\.kakao)/i;

  function runSafetyChecks(rawText, opts) {
    var text = String(rawText || '').trim();
    if (!text) return { ok: false, type: 'empty', message: opts.emptyMsg || '내용을 적어 주세요.' };
    if (text.length < opts.minLen) return { ok: false, type: 'short', message: opts.minLen + '자 이상으로 적어 주세요.' };
    if (text.length > opts.maxLen) return { ok: false, type: 'long', message: opts.maxLen + '자 이내로 간단히 적어 주세요.' };

    var norm = text;
    try { norm = text.normalize('NFKC'); } catch (e) {}
    if (hasSafetyWord(norm, URGENT_KEYWORDS)) {
      return {
        ok: false,
        type: 'urgent',
        message: '지금 안전한 도움이나 상담이 필요하실 수 있어요. 바로 연결하실 수 있는 공적 도움기관을 안내해 드릴게요.'
      };
    }

    var digitsOnly = norm.replace(/[^0-9]/g, '');
    if (/01[016789]\d{7,8}/.test(digitsOnly) || (/0(?:2|[3-6]\d)\d{7,8}/.test(digitsOnly) && /\d[\s.\-)]*\d{3,4}[\s.\-]*\d{4}/.test(norm))) {
      return { ok: false, type: 'pii', message: '휴대전화·전화번호가 포함된 것으로 보여요. 개인정보나 실명 없이 일반적인 양육·생활 이야기만 적어 주세요.' };
    }
    var piiRules = [
      { re: /(?:01[016789])[\s.-]?\d{3,4}[\s.-]?\d{4}/, label: '휴대전화 번호' },
      { re: /(?:\b0\d{1,2})[\s).-]*\d{3,4}[\s.-]*\d{4}\b/, label: '전화번호' },
      { re: /\d{6}[\s-]?[1-8]\d{6}/, label: '주민등록번호 형태' },
      { re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, label: '이메일 주소' },
      { re: /(?:사례\s*번호?|사례)\s*[-:#]?\s*\d{2,6}/, label: '사례번호' },
      { re: /\b(?:CA|CASE)[-\s]?\d{2,4}[-\s]?\d{2,4}\b/i, label: '사례코드' },
      { re: /\d{1,4}\s*동\s*\d{1,4}\s*호/, label: '상세 주소(동·호수)' },
      { re: /(?:아동|보호자|이름)\s*[:：]\s*[가-힣]{2,4}/, label: '실명 표기' },
      { re: /[가-힣]{2,8}(?:초등학교|중학교|고등학교|어린이집|유치원)\s*(?:\d+\s*학년|\d+\s*반|[가-힣]{2,4})/, label: '특정 학교·기관 식별 정보' },
      { re: /[가-힣]{2,6}[초중고]\s*\d+\s*학년/, label: '특정 학교·학년 정보' }
    ];
    for (var j = 0; j < piiRules.length; j++) {
      if (piiRules[j].re.test(norm)) {
        return {
          ok: false,
          type: 'pii',
          message: piiRules[j].label + '가 포함된 것으로 보여요. 개인정보나 실명 없이 일반적인 양육 이야기만 적어 주세요.'
        };
      }
    }
    var NAME_STOP = /^(?:초등|중학|고등|유아|영유아|청소년|우리|한부모|조손|위탁|다문화|재혼|맞벌이|새내기|초등학|중학교|고등학|대학|일반|신입|예비|젊은|어린|따뜻한|차분한|포근한|다정한)/;
    var nameRe = /([가-힣]{2,4})\s*(?:보호자|아동|어머니|아버지|학생|초\d|중\d|고\d)/g;
    var nm;
    while ((nm = nameRe.exec(norm)) !== null) {
      if (!NAME_STOP.test(nm[1]) && !/(?:학|교|생|이|들|님|부모|친구|자녀|아이)$/.test(nm[1])) {
        return {
          ok: false,
          type: 'pii',
          message: '실명 추정 표현이 포함된 것으로 보여요. 개인정보나 실명 없이 일반적인 양육 이야기만 적어 주세요.'
        };
      }
    }
    if (opts.blockUrl && URL_RE.test(norm)) {
      return { ok: false, type: 'url', message: '외부 링크나 주소는 남길 수 없어요. 우리 집의 작은 실천 문장만 적어 주세요.' };
    }
    if (opts.blockForbidden) {
      if (hasSafetyWord(norm, FORBIDDEN_KEYWORDS)) {
        return { ok: false, type: 'forbidden', message: '모두가 편안하게 읽을 수 있도록 따뜻한 표현으로 다시 적어 주세요.' };
      }
    }
    return { ok: true, text: text };
  }

  function validateTopicText(rawText) {
    return runSafetyChecks(rawText, {
      minLen: 4,
      maxLen: 150,
      emptyMsg: '제안하실 주제를 한 줄로 적어 주세요.',
      blockUrl: false,
      blockForbidden: false
    });
  }

  function validateShareText(rawContent, rawNickname) {
    var contentCheck = runSafetyChecks(rawContent, {
      minLen: 15,
      maxLen: 120,
      emptyMsg: '우리 집의 작은 실천을 한 줄로 적어 주세요.',
      blockUrl: true,
      blockForbidden: true
    });
    if (!contentCheck.ok) return contentCheck;

    var nick = String(rawNickname || '').trim() || generateAnonNickname();
    var normNick = nick;
    try { normNick = nick.normalize('NFKC'); } catch (e) {}
    if (nick.length < 2 || nick.length > 10 || !/^[가-힣0-9\s]+$/.test(normNick)) {
      return { ok: false, type: 'nickname', message: '별칭은 한글·숫자 2~10자 이내로 적어 주세요.' };
    }
    var compactNick = normNick.replace(/\s+/g, '');
    if (hasSafetyWord(normNick, URGENT_KEYWORDS.concat(FORBIDDEN_KEYWORDS))) {
      return { ok: false, type: 'nickname', message: '별칭에 사용할 수 없는 표현이 포함되어 있어요.' };
    }
    if (/(?:01\d|사례)/.test(compactNick)) {
      return { ok: false, type: 'pii', message: '별칭에는 개인정보 없이 따뜻한 익명 표현을 사용해 주세요.' };
    }
    return { ok: true, text: contentCheck.text, nickname: nick };
  }

  // ---------- F-02: 원격 /api/stats 하이드레이션 (local 모드 시 fetch 미호출) ----------
  function hydrateRemoteStats() {
    var cfg = getConfig();
    if (cfg.apiMode !== 'remote' || !cfg.apiEndpoint) {
      return Promise.resolve({ hydrated: false });
    }
    return fetch(cfg.apiEndpoint + '/api/stats', { method: 'GET' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !data.ok) return { hydrated: false };
        if (Array.isArray(data.articles)) {
          var all = loadStatsMap();
          data.articles.forEach(function (a) {
            if (!a || !a.slug) return;
            var v = Number(a.views) || 0;
            var l = Number(a.likes) || 0;
            all[a.slug] = {
              views: v,
              likes: l,
              featured: Boolean(a.is_featured || l >= RECOMMEND_THRESHOLD)
            };
          });
          safeWrite(STORAGE_STATS, all);
        }
        if (Array.isArray(data.polls)) {
          var pollMap = {};
          data.polls.forEach(function (p) {
            if (!p || !p.poll_id || !p.option_key) return;
            if (!pollMap[p.poll_id]) pollMap[p.poll_id] = {};
            pollMap[p.poll_id][p.option_key] = Number(p.votes) || 0;
          });
          safeWrite(STORAGE_POLLS_REMOTE, pollMap);
        }
        if (Array.isArray(data.shares)) {
          safeWrite(STORAGE_SHARES_REMOTE, { list: data.shares, fetchedAt: Date.now() });
        }
        return { hydrated: true, data: data };
      })
      .catch(function () {
        // 원격 장애 시 console.error 없이 부드럽게 로컬 폴백
        return { hydrated: false };
      });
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
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { return normalizeRemoteStats(j, slug); })
        .catch(function () { return getStats(slug); });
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
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { return normalizeRemoteStats(j, slug); })
        .catch(function () { return getStats(slug); });
    }
    return Promise.resolve(getStats(slug));
  }

  function getPollState(pollDef) {
    var polls = safeRead(STORAGE_POLLS, {});
    var remotePolls = safeRead(STORAGE_POLLS_REMOTE, {});
    var remoteCounts = remotePolls[pollDef.id] || null;
    var rec = polls[pollDef.id] || { votedKey: '', votedDate: '', counts: {} };
    if (!rec.counts || typeof rec.counts !== 'object') rec.counts = {};
    var counts = {};
    var total = 0;
    (pollDef.options || []).forEach(function (opt) {
      var base = Number(opt.seed) || 0;
      if (remoteCounts && typeof remoteCounts[opt.key] === 'number') {
        counts[opt.key] = base + remoteCounts[opt.key];
      } else {
        counts[opt.key] = base + (Number(rec.counts[opt.key]) || 0);
      }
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
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (j && j.ok && Array.isArray(j.votes)) {
            var remotePolls = safeRead(STORAGE_POLLS_REMOTE, {});
            var map = {};
            j.votes.forEach(function (v) { if (v && v.option_key) map[v.option_key] = Number(v.votes) || 0; });
            remotePolls[pollDef.id] = map;
            safeWrite(STORAGE_POLLS_REMOTE, remotePolls);
          }
          return { alreadyVoted: Boolean(j && j.alreadyVoted), state: getPollState(pollDef) };
        })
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

  // ---------- 레벨 2 안전 커뮤니티: 우리 집 작은 실천 한 줄 나눔 ----------
  // 예시 글 여부는 저장본에 표시가 없어도 번호로 판정한다(예전 방문자의 저장본 대응). 사용자 글 번호는 시각값이라 겹치지 않는다.
  function isSampleId(id) {
    return DEFAULT_SHARES.some(function (s) { return String(s.id) === String(id); });
  }

  function loadLocalSharesStore() {
    var stored = safeRead(STORAGE_SHARES, null);
    var list = Array.isArray(stored) ? stored : DEFAULT_SHARES;
    return list.map(function (s) { return Object.assign({}, s, { isSample: Boolean(s && isSampleId(s.id)) }); });
  }

  function remoteRealShares() {
    var box = safeRead(STORAGE_SHARES_REMOTE, null);
    return box && Array.isArray(box.list) ? box.list.filter(function (s) { return s && s.status === 'visible'; }) : [];
  }

  // 원격 모드라도 예시 글의 응원·신고는 서버로 보내지 않는다(나중에 같은 번호의 실제 글이 생길 수 있음)
  function isRemoteShare(cfg, id) {
    return cfg.apiMode === 'remote' && (!isSampleId(id) || remoteRealShares().some(function (s) { return String(s.id) === String(id); }));
  }

  function getShares(opts) {
    var o = opts || {};
    var cfg = getConfig();
    var real = cfg.apiMode === 'remote' ? remoteRealShares() : [];
    var list = real.length ? real : loadLocalSharesStore();
    var cheered = safeRead(STORAGE_CHEERED, {});
    var reported = safeRead(STORAGE_REPORTED, {});
    var visible = list.filter(function (s) {
      if (!s || s.status !== 'visible') return false;
      if (o.articleSlug && s.article_slug && s.article_slug !== o.articleSlug) return false;
      return true;
    });
    // 아티클 페이지에 해당 아티클 글이 없으면 전체 실천 나눔 최신글로 자연스럽게 보여줌
    if (o.articleSlug && !visible.length) {
      visible = list.filter(function (s) { return s && s.status === 'visible'; });
    }
    // 직접 쓴 글을 예시보다 먼저 보여 준 뒤 개수 제한
    visible = visible.filter(function (s) { return !s.isSample; }).concat(visible.filter(function (s) { return s.isSample; }));
    return visible.slice(0, o.limit || 12).map(function (s) {
      return Object.assign({}, s, {
        cheered: Boolean(cheered[todayKey() + ':' + s.id]),
        reported: Boolean(reported[todayKey() + ':' + s.id])
      });
    });
  }

  function submitShare(payload) {
    var p = payload || {};
    var check = validateShareText(p.content, p.nickname);
    if (!check.ok) return Promise.resolve(check);

    var reqObj = {
      nickname: check.nickname,
      lounge_slug: String(p.loungeSlug || '감정·대화'),
      article_slug: String(p.articleSlug || ''),
      content: check.text
    };
    var cfg = getConfig();
    if (cfg.apiMode === 'remote') {
      return fetch(cfg.apiEndpoint + '/api/shares', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqObj)
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok || !j.ok) {
            return { ok: false, type: j.type || 'server', message: j.message || '잠시 후 다시 시도해 주세요.' };
          }
          if (j.share && j.status === 'visible') {
            var remoteBox = safeRead(STORAGE_SHARES_REMOTE, { list: [] });
            var arr = Array.isArray(remoteBox.list) ? remoteBox.list : [];
            arr.unshift(j.share);
            safeWrite(STORAGE_SHARES_REMOTE, { list: arr.slice(0, 40), fetchedAt: Date.now() });
          }
          return { ok: true, status: j.status, share: j.share, message: j.message };
        });
      }).catch(function () {
        return saveLocalShare(reqObj);
      });
    }
    return Promise.resolve(saveLocalShare(reqObj));
  }

  function saveLocalShare(reqObj) {
    var list = loadLocalSharesStore();
    var share = {
      id: Date.now(),
      nickname: reqObj.nickname,
      lounge_slug: reqObj.lounge_slug,
      article_slug: reqObj.article_slug,
      content: reqObj.content,
      cheers: 0,
      report_count: 0,
      status: 'visible',
      created_at: todayKey()
    };
    list.unshift(share);
    safeWrite(STORAGE_SHARES, list.slice(0, 40));
    return {
      ok: true,
      status: 'visible',
      share: share,
      message: '따뜻한 실천 나눔이 함께 나누어졌어요.'
    };
  }

  function cheerShare(id) {
    var cheered = safeRead(STORAGE_CHEERED, {});
    var key = todayKey() + ':' + id;
    if (cheered[key]) return Promise.resolve({ ok: true, alreadyCheered: true });
    cheered[key] = 1;
    safeWrite(STORAGE_CHEERED, cheered);

    var cfg = getConfig();
    if (isRemoteShare(cfg, id)) {
      return fetch(cfg.apiEndpoint + '/api/shares/cheer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: Number(id) })
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (j && j.ok) {
            var remoteBox = safeRead(STORAGE_SHARES_REMOTE, { list: [] });
            (remoteBox.list || []).forEach(function (s) { if (String(s.id) === String(id)) s.cheers = Number(j.cheers) || s.cheers + 1; });
            safeWrite(STORAGE_SHARES_REMOTE, remoteBox);
          }
          return { ok: true, alreadyCheered: Boolean(j && j.alreadyCheered), cheers: j ? j.cheers : null };
        })
        .catch(function () { return { ok: true, alreadyCheered: false }; });
    }
    var list = loadLocalSharesStore();
    var cheers = 0;
    list.forEach(function (s) {
      if (String(s.id) === String(id)) {
        s.cheers = (Number(s.cheers) || 0) + 1;
        cheers = s.cheers;
      }
    });
    safeWrite(STORAGE_SHARES, list);
    return Promise.resolve({ ok: true, alreadyCheered: false, cheers: cheers });
  }

  function reportShare(id) {
    var reported = safeRead(STORAGE_REPORTED, {});
    var key = todayKey() + ':' + id;
    if (reported[key]) return Promise.resolve({ ok: true, alreadyReported: true, hidden: false });
    reported[key] = 1;
    safeWrite(STORAGE_REPORTED, reported);

    var cfg = getConfig();
    if (isRemoteShare(cfg, id)) {
      return fetch(cfg.apiEndpoint + '/api/shares/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: Number(id) })
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (j && j.ok && j.hidden) {
            var remoteBox = safeRead(STORAGE_SHARES_REMOTE, { list: [] });
            (remoteBox.list || []).forEach(function (s) { if (String(s.id) === String(id)) s.status = 'hidden'; });
            safeWrite(STORAGE_SHARES_REMOTE, remoteBox);
          }
          return { ok: true, alreadyReported: Boolean(j && j.alreadyReported), hidden: Boolean(j && j.hidden), report_count: j ? j.report_count : 1 };
        })
        .catch(function () { return { ok: true, alreadyReported: false, hidden: false }; });
    }
    var list = loadLocalSharesStore();
    var hidden = false;
    var rcnt = 0;
    list.forEach(function (s) {
      if (String(s.id) === String(id)) {
        s.report_count = (Number(s.report_count) || 0) + 1;
        rcnt = s.report_count;
        if (s.report_count >= 3) {
          s.status = 'hidden';
          hidden = true;
        }
      }
    });
    safeWrite(STORAGE_SHARES, list);
    return Promise.resolve({ ok: true, alreadyReported: false, hidden: hidden, report_count: rcnt });
  }

  // ---------- F-07: 비식별 5종 이벤트 계측 · 초록우산 UTM · IntersectionObserver ----------
  function detectEntryChannel() {
    try {
      var params = new URLSearchParams(location.search || '');
      var src = (params.get('src') || '').toLowerCase();
      if (src === 'sms' || src === 'care') {
        safeSessionSet('mg_entry_src', src);
        return src;
      }
    } catch (e) {}
    var stored = safeSessionGet('mg_entry_src');
    if (stored && ['sms', 'care', 'search', 'share', 'direct'].indexOf(stored) >= 0) return stored;

    var ref = (document.referrer || '').toLowerCase();
    var ch = 'direct';
    if (ref) {
      if (/naver\.com|google\.|daum\.net|bing\.com|zum\.com/.test(ref)) ch = 'search';
      else if (/kakao|band\.us|blog\.|instagram|facebook|t\.co|share/.test(ref)) ch = 'share';
    }
    safeSessionSet('mg_entry_src', ch);
    return ch;
  }

  function checkReturningFlag() {
    var seen = false;
    try {
      seen = localStorage.getItem(STORAGE_SEEN) === '1';
      if (!seen) localStorage.setItem(STORAGE_SEEN, '1');
    } catch (e) {}
    return seen ? 1 : 0;
  }

  function canEmitSessionEvent(dedupeKey, ttlMs) {
    var raw = safeSessionGet(dedupeKey);
    var now = Date.now();
    if (raw && (ttlMs <= 0 || (now - Number(raw)) < ttlMs)) return false;
    safeSessionSet(dedupeKey, String(now));
    return true;
  }

  function trackEvent(eventType, opts) {
    var o = opts || {};
    var channel = o.channel || detectEntryChannel();
    var subType = String(o.sub_type || o.subType || '');
    var placement = String(o.placement || '');
    var slug = String(o.slug || '');

    if (eventType === 'page_view') {
      if (!canEmitSessionEvent('mg_ev_pv_' + (slug || 'home'), 30 * 60 * 1000)) return false;
    } else if (eventType === 'article_read' && subType === 'complete') {
      if (!canEmitSessionEvent('mg_ev_rd_' + slug, 0)) return false;
    } else if (eventType === 'support_impression') {
      if (!canEmitSessionEvent('mg_ev_si_' + placement + '_' + slug, 30 * 60 * 1000)) return false;
    } else if (eventType === 'support_click') {
      if (!canEmitSessionEvent('mg_ev_sc_' + placement, 10 * 60 * 1000)) return false;
    }

    var cfg = getConfig();
    // local 모드에서는 원격 fetch/sendBeacon 을 호출하지 않음 (오프라인·헤드리스 콘솔에러 0건 보장)
    if (cfg.apiMode !== 'remote' || !cfg.apiEndpoint) return false;

    var payloadObj = {
      event_type: eventType,
      sub_type: subType,
      channel: channel,
      placement: placement,
      slug: slug
    };
    if (eventType === 'page_view') payloadObj.returning = checkReturningFlag();

    var json = JSON.stringify(payloadObj);
    var url = cfg.apiEndpoint + '/api/event';
    try {
      if (navigator.sendBeacon) {
        var blob = new Blob([json], { type: 'text/plain;charset=UTF-8' });
        if (navigator.sendBeacon(url, blob)) return true;
      }
    } catch (e) {}
    try {
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: json,
        keepalive: true
      }).catch(function () {});
      return true;
    } catch (e) {
      return false;
    }
  }

  function buildPartnerUrl(placement, term) {
    var ps = getConfig().partnerSupport;
    if (!ps.enabled || !/^https:\/\//.test(ps.baseUrl)) return '';
    try {
      var u = new URL(ps.baseUrl);
      u.searchParams.set('utm_source', 'maumgyeol');
      u.searchParams.set('utm_medium', 'editorial');
      u.searchParams.set('utm_campaign', ps.campaign || 'dg_maumgyeol_2026');
      u.searchParams.set('utm_content', String(placement || 'art_credit'));
      u.searchParams.set('utm_term', String(term || 'home'));
      return u.toString();
    } catch (e) {
      return ps.baseUrl;
    }
  }

  function observeSupportImpressions(rootEl) {
    var root = rootEl || document;
    var links = root.querySelectorAll('[data-support-link]');
    links.forEach(function (a) {
      if (a.getAttribute('data-support-bound') === '1') return;
      a.setAttribute('data-support-bound', '1');
      a.addEventListener('click', function () {
        trackEvent('support_click', {
          placement: a.getAttribute('data-support-link') || '',
          slug: a.getAttribute('data-support-term') || ''
        });
      });
    });

    var nodes = root.querySelectorAll('[data-support-placement]');
    if (!nodes.length || typeof IntersectionObserver === 'undefined') return;
    var timers = new WeakMap();
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var el = entry.target;
        if (el.getAttribute('data-support-seen') === '1') {
          observer.unobserve(el);
          return;
        }
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
          if (!timers.has(el)) {
            var t = setTimeout(function () {
              timers.delete(el);
              el.setAttribute('data-support-seen', '1');
              observer.unobserve(el);
              trackEvent('support_impression', {
                placement: el.getAttribute('data-support-placement') || '',
                slug: el.getAttribute('data-support-term') || ''
              });
            }, 1000);
            timers.set(el, t);
          }
        } else if (timers.has(el)) {
          clearTimeout(timers.get(el));
          timers.delete(el);
        }
      });
    }, { threshold: 0.5 });

    nodes.forEach(function (el) {
      if (el.getAttribute('data-support-obs') === '1') return;
      el.setAttribute('data-support-obs', '1');
      observer.observe(el);
    });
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
    hydrateRemoteStats: hydrateRemoteStats,
    getStats: getStats,
    getAllStats: getAllStats,
    recordHit: recordHit,
    toggleLike: toggleLike,
    getPollState: getPollState,
    submitVote: submitVote,
    validateTopicText: validateTopicText,
    submitTopicRequest: submitTopicRequest,
    generateAnonNickname: generateAnonNickname,
    validateShareText: validateShareText,
    getShares: getShares,
    submitShare: submitShare,
    cheerShare: cheerShare,
    reportShare: reportShare,
    detectEntryChannel: detectEntryChannel,
    trackEvent: trackEvent,
    buildPartnerUrl: buildPartnerUrl,
    observeSupportImpressions: observeSupportImpressions,
    getBookmarks: getBookmarks,
    toggleBookmark: toggleBookmark
  };
})(window);
