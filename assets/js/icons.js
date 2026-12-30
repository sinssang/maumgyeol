/* ==========================================================================
   긍정양육 매거진 「마음결」 — 단색 모노라인 SVG 아이콘 세트 (icons.js)
   - 16px 기준, stroke=currentColor, 채움 없음(하트 on 상태만 currentColor 채움)
   - 브라우저(window.MaumgyeolIcons)와 빌드 스크립트(require) 양쪽에서 동일 사용
   - 장식용이므로 aria-hidden="true", 의미는 인접 텍스트/aria-label 이 담당
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MaumgyeolIcons = api;
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var PATHS = {
    search: '<circle cx="7" cy="7" r="4.6"/><path d="M10.6 10.6 14 14"/>',
    sparkle: '<path d="M8 1.8l1.5 3.9 3.9 1.5-3.9 1.5L8 12.6 6.5 8.7 2.6 7.2l3.9-1.5z"/><path d="M12.6 11.4v2.4M11.4 12.6h2.4"/>',
    bookmark: '<path d="M4 2.2h8v11.6L8 11 4 13.8z"/>',
    moon: '<path d="M13.4 9.6A5.6 5.6 0 0 1 6.4 2.6a5.6 5.6 0 1 0 7 7z"/>',
    sun: '<circle cx="8" cy="8" r="2.8"/><path d="M8 1.4v1.6M8 13v1.6M1.4 8H3M13 8h1.6M3.3 3.3l1.1 1.1M11.6 11.6l1.1 1.1M3.3 12.7l1.1-1.1M11.6 4.4l1.1-1.1"/>',
    menu: '<path d="M2.4 4h11.2M2.4 8h11.2M2.4 12h11.2"/>',
    phone: '<path d="M3.2 2.4h2.4l1.1 2.9-1.5 1a8 8 0 0 0 3.5 3.5l1-1.5 2.9 1.1v2.4a1.4 1.4 0 0 1-1.5 1.4A10.6 10.6 0 0 1 1.8 3.9a1.4 1.4 0 0 1 1.4-1.5z"/>',
    mail: '<rect x="2" y="3.4" width="12" height="9.2" rx="1.6"/><path d="M2.4 4.6 8 9l5.6-4.4"/>',
    chat: '<path d="M2.6 3h10.8a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H8L5 13.6V11H2.6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/>',
    chevron: '<path d="M4 6l4 4 4-4"/>',
    heart: '<path d="M8 13.6S2.2 10 2.2 6a3 3 0 0 1 5.8-1.1A3 3 0 0 1 13.8 6c0 4-5.8 7.6-5.8 7.6z"/>',
    link: '<path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2.4-2.4a2.6 2.6 0 0 0-3.7-3.7l-.8.8"/><path d="M9.2 6.8a2.6 2.6 0 0 0-3.7 0L3.1 9.2a2.6 2.6 0 0 0 3.7 3.7l.8-.8"/>',
    image: '<rect x="2" y="2.8" width="12" height="10.4" rx="1.6"/><circle cx="5.6" cy="6.2" r="1.2"/><path d="M2.4 12l3.6-3.4 2.6 2.4 2-1.8 3 2.8"/>',
    printer: '<path d="M4.4 5.4V2.4h7.2v3"/><rect x="2" y="5.4" width="12" height="5.4" rx="1.4"/><path d="M4.4 9.4h7.2v4.2H4.4z"/>',
    check: '<path d="M3 8.4l3.2 3.2L13 4.6"/>',
    circle: '<circle cx="8" cy="8" r="5.2"/>',
    arrowRight: '<path d="M2.6 8h10.4M9 4l4 4-4 4"/>',
    arrowLeft: '<path d="M13.4 8H3M7 4 3 8l4 4"/>',
    flag: '<path d="M3.4 14V2.4M3.4 2.8h8.4l-1.8 2.8 1.8 2.8H3.4"/>',
    route: '<circle cx="3.6" cy="12.4" r="1.6"/><circle cx="12.4" cy="3.6" r="1.6"/><path d="M5.2 12.4h4.2a2.2 2.2 0 0 0 0-4.4H6.6a2.2 2.2 0 0 1 0-4.4h4.2"/>',
    users: '<circle cx="6" cy="5.6" r="2.2"/><path d="M1.8 13.4a4.2 4.2 0 0 1 8.4 0"/><circle cx="11.6" cy="6.4" r="1.7"/><path d="M11.4 9.6a3.4 3.4 0 0 1 3 3.6"/>',
    tool: '<path d="M10.2 2.6a3.2 3.2 0 0 0-3 4.4L2.6 11.6a1.4 1.4 0 0 0 2 2l4.6-4.6a3.2 3.2 0 0 0 4.4-3l-2 2-2-.6-.6-2z"/>',
    leaf: '<path d="M3 13C3 7.5 6.8 3.2 13 3c-.2 6.2-4.5 10-10 10z"/><path d="M3 13l5.5-5.5"/>',
    close: '<path d="M4 4l8 8M12 4l-8 8"/>',
    shield: '<path d="M8 2.2 3.2 4.2v3.6c0 3 2 5.2 4.8 6 2.8-.8 4.8-3 4.8-6V4.2z"/>',
    refresh: '<path d="M13 8a5 5 0 1 1-1.4-3.5"/><path d="M13 2.8v2.8h-2.8"/>',
    external: '<path d="M9.5 3H13v3.5"/><path d="M13 3 7.5 8.5"/><path d="M11.5 9.2V12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1h2.8"/>',
    calendar: '<rect x="2.4" y="3.4" width="11.2" height="10.2" rx="1.6"/><path d="M5.2 2v2.6M10.8 2v2.6M2.4 6.6h11.2"/>'
  };

  function icon(name, opts) {
    var p = PATHS[name];
    if (!p) return '';
    var o = opts || {};
    var cls = 'ico' + (o.cls ? ' ' + o.cls : '');
    var fill = o.filled ? 'currentColor' : 'none';
    return '<svg class="' + cls + '" viewBox="0 0 16 16" width="16" height="16" fill="' + fill +
      '" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      p + '</svg>';
  }

  return { icon: icon, names: Object.keys(PATHS) };
});
