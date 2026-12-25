/* ==========================================================================
   긍정양육 매거진 「마음결」 — 개별 정독 아티클 인터랙션 (article.js)
   ========================================================================== */
(function (global) {
  'use strict';

  function initArticle() {
    var slug = document.body.getAttribute('data-article-slug');
    if (!slug || !global.MaumgyeolApi) return;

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
        var heart = global.MaumgyeolIcons ? global.MaumgyeolIcons.icon('heart', { filled: st.liked }) : '';
        likeBtn.innerHTML = heart + '<span>' + (st.liked ? '공감했어요 (' : '공감해요 (') + Number(st.likes || 0) + ')</span>';
      }
    }

    global.MaumgyeolApi.recordHit(slug).then(syncStats);

    if (likeBtn) {
      likeBtn.addEventListener('click', function () {
        global.MaumgyeolApi.toggleLike(slug).then(function (st) {
          syncStats(st);
          if (global.MaumgyeolUI) {
            global.MaumgyeolUI.showToast(st.liked ? '따뜻한 공감을 남겨 주셨어요.' : '공감을 취소했어요.');
          }
        });
      });
    }

    var isLite = document.body.getAttribute('data-article-format') === 'lite';
    var bmNoun = (bmBtn && bmBtn.getAttribute('data-bm-label')) || (isLite ? '책갈피' : '북마크');

    function syncBookmark() {
      if (!bmBtn) return;
      var saved = global.MaumgyeolApi.getBookmarks().indexOf(slug) >= 0;
      var bi = global.MaumgyeolIcons ? global.MaumgyeolIcons.icon('bookmark', { filled: saved }) : '';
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

    // 자가점검 체크리스트 localStorage 저장
    var checkKey = 'maumgyeol_check_' + slug;
    var checkboxes = document.querySelectorAll('[data-self-check-idx]');
    var progEl = document.getElementById('self-check-progress');
    if (checkboxes.length) {
      var savedMap = {};
      try { savedMap = JSON.parse(localStorage.getItem(checkKey) || '{}') || {}; } catch (e) {}
      function updateProg() {
        var cnt = 0;
        checkboxes.forEach(function (cb) { if (cb.checked) cnt++; });
        if (progEl) progEl.textContent = '현재 ' + cnt + ' / ' + checkboxes.length + ' 항목을 살펴보았어요.';
      }
      checkboxes.forEach(function (cb) {
        var idx = cb.getAttribute('data-self-check-idx');
        cb.checked = Boolean(savedMap[idx]);
        cb.addEventListener('change', function () {
          savedMap[idx] = cb.checked;
          try { localStorage.setItem(checkKey, JSON.stringify(savedMap)); } catch (e) {}
          updateProg();
        });
      });
      updateProg();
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
