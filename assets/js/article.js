/* ==========================================================================
   긍정양육 매거진 「마음결」 — 개별 정독 아티클 인터랙션 (article.js)
   F-07 비식별 완독·자산저장 계측 + 배치 3-A 조용한 연결 한 줄(세션 1회)
   ========================================================================== */
(function (global) {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function ico(name, opts) {
    return global.MaumgyeolIcons ? global.MaumgyeolIcons.icon(name, opts) : '';
  }

  function initArticle() {
    var slug = document.body.getAttribute('data-article-slug');
    if (!slug || !global.MaumgyeolApi) return;

    var target = document.body.getAttribute('data-article-target') || '보호자';
    var lounge = document.body.getAttribute('data-article-lounge') || '';

    // F-07: 페이지 열람 계측 + 후원 영역 실노출 관찰 시작
    global.MaumgyeolApi.trackEvent('page_view', { sub_type: 'article', slug: slug });
    global.MaumgyeolApi.observeSupportImpressions(document);

    // 배치 3-A: 공감/자가점검/실천 나눔 완료 후 조용한 연결 한 줄 (보호자용 한정, 세션당 1회)
    function maybeShowActionNudge() {
      var cfg = global.MaumgyeolApi.getConfig();
      var ps = cfg.partnerSupport;
      if (!ps || !ps.enabled) return;
      if ((ps.excludeTargets || []).indexOf(target) >= 0) return;
      if ((ps.excludeLounges || []).indexOf(lounge) >= 0) return;
      try {
        if (sessionStorage.getItem('mg_action_nudge_shown') === '1') return;
      } catch (e) {}

      var slot = document.getElementById('action-nudge-slot');
      if (!slot || slot.querySelector('.action-nudge-bar')) return;

      var term = 'card_' + slug;
      var href = global.MaumgyeolApi.buildPartnerUrl('action_nudge', term);
      if (!href) return;

      var copy = ps.actionNudge || {
        text: '오늘 우리 집의 따뜻한 실천이 다른 아이의 내일을 지키는 응원으로도 이어질 수 있어요.',
        linkLabel: '초록우산 함께 알아보기'
      };

      try { sessionStorage.setItem('mg_action_nudge_shown', '1'); } catch (e) {}

      slot.innerHTML =
        '<div class="action-nudge-bar" data-support-placement="action_nudge" data-support-term="' + esc(term) + '">' +
          '<div class="action-nudge-text">' + ico('leaf') + '<span>' + esc(copy.text) + '</span></div>' +
          '<div class="action-nudge-actions">' +
            '<a class="action-nudge-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" data-support-link="action_nudge" data-support-term="' + esc(term) + '">' +
              '<span>' + esc(copy.linkLabel) + '</span>' + ico('arrowRight') +
            '</a>' +
            '<button type="button" class="action-nudge-close" aria-label="안내 닫기">' + ico('close') + '</button>' +
          '</div>' +
        '</div>';

      var closeBtn = slot.querySelector('.action-nudge-close');
      if (closeBtn) {
        closeBtn.addEventListener('click', function () {
          slot.innerHTML = '';
        });
      }
      global.MaumgyeolApi.observeSupportImpressions(slot);
    }

    // 실천 한 줄 나눔 등록 완료 이벤트 수신 -> 조용한 연결 한 줄 트리거
    document.addEventListener('mg:share-created', function () {
      maybeShowActionNudge();
    });

    // F-07: 스크롤 75% 도달 + 20초 이상 체류 시 완독(complete) 1회 전송
    var readSent = false;
    var dwellReady = false;
    var scrollReady = false;
    function checkReadComplete() {
      if (readSent || !dwellReady || !scrollReady) return;
      readSent = true;
      global.MaumgyeolApi.trackEvent('article_read', { sub_type: 'complete', slug: slug });
    }
    setTimeout(function () {
      dwellReady = true;
      checkReadComplete();
    }, 20000);
    function onScroll() {
      var docH = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
      var ratio = (window.scrollY || window.pageYOffset || 0) / docH;
      if (ratio >= 0.75) {
        scrollReady = true;
        window.removeEventListener('scroll', onScroll);
        checkReadComplete();
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });

    var viewsEl = document.getElementById('art-views');
    var likesEl = document.getElementById('art-likes');
    var recBadge = document.getElementById('art-rec-badge');
    var likeBtn = document.getElementById('btn-like-article');
    var bmBtn = document.getElementById('btn-bookmark-article');
    var copyBtn = document.getElementById('btn-copy-link');

    function syncStats(st) {
      if (viewsEl) viewsEl.textContent = String(Number(st.views) || 0);
      if (likesEl) likesEl.textContent = String(Number(st.likes) || 0);
      if (recBadge) recBadge.style.display = st.isRecommended ? 'inline-flex' : 'none';
      if (likeBtn) {
        likeBtn.classList.toggle('primary', st.liked);
        likeBtn.classList.toggle('secondary', !st.liked);
        likeBtn.setAttribute('aria-pressed', st.liked ? 'true' : 'false');
        var heart = ico('heart', { filled: st.liked });
        likeBtn.innerHTML = heart + '<span>' + (st.liked ? '공감했어요 (' : '공감해요 (') + Number(st.likes || 0) + ')</span>';
      }
    }

    global.MaumgyeolApi.recordHit(slug).then(syncStats);

    if (likeBtn) {
      likeBtn.addEventListener('click', function () {
        global.MaumgyeolApi.toggleLike(slug).then(function (st) {
          syncStats(st);
          if (st.liked) {
            maybeShowActionNudge();
          }
          if (global.MaumgyeolUI) {
            global.MaumgyeolUI.showToast(st.liked ? '따뜻한 공감을 남겨 주셨어요.' : '공감을 취소했어요.');
          }
        });
      });
    }

    // 포스터 저장 / 워크북 인쇄 자산 활용 계측
    document.querySelectorAll('.article-action-bar a.btn-cta').forEach(function (a) {
      a.addEventListener('click', function () {
        global.MaumgyeolApi.trackEvent('article_read', { sub_type: 'asset_save', slug: slug });
      });
    });

    var isLite = document.body.getAttribute('data-article-format') === 'lite';
    var bmNoun = (bmBtn && bmBtn.getAttribute('data-bm-label')) || (isLite ? '책갈피' : '북마크');

    function syncBookmark() {
      if (!bmBtn) return;
      var saved = global.MaumgyeolApi.getBookmarks().indexOf(slug) >= 0;
      var bi = ico('bookmark', { filled: saved });
      bmBtn.innerHTML = bi + '<span>' + (saved ? bmNoun + ' 저장됨' : bmNoun + ' 담기') + '</span>';
      bmBtn.setAttribute('aria-pressed', saved ? 'true' : 'false');
    }
    syncBookmark();
    if (bmBtn) {
      bmBtn.addEventListener('click', function () {
        var r = global.MaumgyeolApi.toggleBookmark(slug);
        syncBookmark();
        if (global.MaumgyeolUI) {
          global.MaumgyeolUI.updateBookmarkCount();
          global.MaumgyeolUI.showToast(r.saved ? (isLite ? '책갈피에 담아두었어요.' : '북마크함에 담아두었어요.') : (isLite ? '책갈피에서 뺐어요.' : '북마크함에서 뺐어요.'));
        }
      });
    }

    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var url = location.href;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(function () {
            if (global.MaumgyeolUI) global.MaumgyeolUI.showToast('이 가이드의 링크를 복사했어요.');
          }, function () {
            if (global.MaumgyeolUI) global.MaumgyeolUI.showToast('주소창의 링크를 복사해 공유해 주세요.');
          });
        } else if (global.MaumgyeolUI) {
          global.MaumgyeolUI.showToast('주소창의 링크를 복사해 공유해 주세요.');
        }
      });
    }

    // 자가점검 체크리스트 localStorage 저장 + 전체 완료 시 조용한 연결 한 줄 트리거
    var checkKey = 'maumgyeol_check_' + slug;
    var checkboxes = document.querySelectorAll('[data-self-check-idx]');
    var progEl = document.getElementById('self-check-progress');
    if (checkboxes.length) {
      var savedMap = {};
      try { savedMap = JSON.parse(localStorage.getItem(checkKey) || '{}') || {}; } catch (e) {}
      function updateProg(fromUser) {
        var cnt = 0;
        checkboxes.forEach(function (cb) { if (cb.checked) cnt++; });
        if (progEl) progEl.textContent = '현재 ' + cnt + ' / ' + checkboxes.length + ' 항목을 살펴보았어요.';
        if (fromUser && cnt === checkboxes.length && checkboxes.length > 0) {
          maybeShowActionNudge();
        }
      }
      checkboxes.forEach(function (cb) {
        var idx = cb.getAttribute('data-self-check-idx');
        cb.checked = Boolean(savedMap[idx]);
        cb.addEventListener('change', function () {
          savedMap[idx] = cb.checked;
          try { localStorage.setItem(checkKey, JSON.stringify(savedMap)); } catch (e) {}
          updateProg(true);
        });
      });
      updateProg(false);
    }

    // Q&A 아코디언
    document.querySelectorAll('.qa-q').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var ans = btn.nextElementSibling;
        if (!ans) return;
        var hidden = ans.style.display === 'none';
        ans.style.display = hidden ? 'block' : 'none';
        btn.classList.toggle('collapsed', !hidden);
        btn.setAttribute('aria-expanded', hidden ? 'true' : 'false');
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initArticle);
  } else {
    initArticle();
  }
})(window);
