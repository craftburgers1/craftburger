/* soloSns.js — 카카오 로그인 · 구글 G 로고 공용(가게콕핏 · 근태앱 두 저장소에 같은 파일).
 * 시작: soloSns.start({ intent:'login'|'link', onErr }) → 카카오 → auth-kakao.html → 원래 화면
 * state · 시작 시각 · 돌아올 곳은 localStorage 의 soloSns:{state} 에만 둔다(앱을 오가다 새 탭에서 돌아와도 남게).
 *   구글 로그인이 쓰는 soloAuthRedirectAt: 은 화면을 열 때마다 지워져서 같이 쓰지 않는다.
 * 이 파일과 auth-kakao.html 은 sw.js 가 보관하지 않는다(항상 최신). */
(function () {
  'use strict';
  // 서버 함수 주소는 여기 한 곳. 배포한 뒤 실제 주소가 다르면 이 두 줄만 바꾼다
  var API = {
    gage: 'https://asia-northeast3-alluser-77808.cloudfunctions.net/snsAuth',
    staff: 'https://asia-northeast3-craftburgers-database.cloudfunctions.net/snsAuth'
  };
  // 카카오에 등록한 돌아올 주소(한 글자라도 다르면 KOE006). key 는 서버 허용 목록(functions/.env.<projectId>)의 이름
  var SITES = {
    'https://gagecockpit.com': { key: 'gage', api: API.gage, back: 'https://gagecockpit.com/auth-kakao.html' },
    'http://localhost:5000': { key: 'local', api: API.gage, back: 'http://localhost:5000/gagecockpit/auth-kakao.html' },
    'https://staff.gagecockpit.com': { key: 'staff', api: API.staff, back: 'https://staff.gagecockpit.com/auth-kakao.html' }
  };
  var KAKAO_KEY = 'b3f46d8b947849738cd20ed5fb49d573'; // REST API 키(인가 주소에 그대로 보이는 공개 값)
  var PRE = 'soloSns:', LIFE = 600000, site = SITES[location.origin];

  function tr(s) { try { return window.soloI18n ? window.soloI18n.t(s) : s; } catch (e) { return s; } }
  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  // 지금 화면으로 돌아올 주소: 앱 안 파일 이름 + 꼬리표. start=1 이 없으면 소개 화면으로 튕긴다. 탭이 바뀌어도 용돈기입장이 이어지게 mode 도 적는다
  function here() {
    var f = location.pathname.split('/').pop() || 'index.html', q = new URLSearchParams(location.search), m = null;
    if (f !== 'index.html') {
      q.set('start', '1');
      try { m = sessionStorage.getItem('gcc.mode'); } catch (e) {}
      if (f === 'app.html' && (m === 'pocket' || m === 'pro')) q.set('mode', m);
    }
    return f + (String(q) ? '?' + q : '') + location.hash;
  }
  function safeBack(b, fallback) { return /^(2d|3d|app|index)\.html(?=[?#]|$)/.test(b || '') ? b : fallback; }

  // o = { intent, back?, again?(다른 카카오 계정), onErr }
  function start(o) {
    var err = function (m) { if (o.onErr) o.onErr(tr(m)); };
    if (!site) return err('이 주소에서는 카카오로 로그인할 수 없어요. 정식 주소(gagecockpit.com)에서 열어 주세요');
    var a = new Uint8Array(16); crypto.getRandomValues(a);
    var state = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    try {
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf(PRE) === 0) { var r = read(k); if (!r || Date.now() - r.at > LIFE) localStorage.removeItem(k); } });
      localStorage.setItem(PRE + state, JSON.stringify({ at: Date.now(), intent: o.intent, back: o.back || here() }));
    } catch (e) { return err('이 브라우저는 저장이 막혀 있어 로그인할 수 없어요. 시크릿 창이 아닌 일반 창에서 열어 주세요'); }
    location.assign('https://kauth.kakao.com/oauth/authorize?response_type=code&client_id=' + KAKAO_KEY + '&redirect_uri=' + encodeURIComponent(site.back) + '&state=' + state + (o.again ? '&prompt=select_account' : ''));
  }

  // auth-kakao.html: 돌아온 값을 읽자마자 주소에서 지운다(주소창 · 뒤로가기에 코드가 남지 않게)
  var ret = null;
  if (/\/auth-kakao\.html$/.test(location.pathname)) {
    var q = new URLSearchParams(location.search), k = PRE + (q.get('state') || ''), r = read(k);
    ret = { code: q.get('code'), error: q.get('error'), rec: r && Date.now() - r.at <= LIFE ? r : null };
    history.replaceState(null, '', location.pathname);
    try { localStorage.removeItem(k); } catch (e) {}
  }
  // 서버에 코드를 보낸다. 결과 { ok, token, isNew, nickname } · { ok, linked } · { ok:false, error, reason? }
  function exchange(idToken) {
    var h = { 'Content-Type': 'application/json' }; if (idToken) h.Authorization = 'Bearer ' + idToken;
    return fetch(site.api, { method: 'POST', headers: h, body: JSON.stringify({ provider: 'kakao', intent: ret.rec.intent, code: ret.code, redirectKey: site.key }) })
      .then(function (r) { return r.json(); }).catch(function () { return { ok: false, error: 'network' }; });
  }

  // 구글이 붙지 않은 카카오 전용 계정(구글에 연결한 카카오로 들어오면 구글 계정 그대로다)
  function only(user) { return !!user && !(user.providerData || []).some(function (p) { return p.providerId === 'google.com'; }); }

  // 카카오 디자인 가이드: #FEE500 · 검정 85% · 말풍선 심볼 · 「카카오 로그인」 · 모서리 12px. 앱 글꼴 · 종이 테마를 입히지 않는다(색은 화면 테마의 #아이디 규칙보다 앞서게 직접 적음)
  function button(attrs, label) {
    return '<button type="button" class="kko-btn" style="background:#FEE500!important;border-radius:12px!important;color:rgba(0,0,0,.85)!important" ' + (attrs || '') + '><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M9 1.2C4.6 1.2 1 4 1 7.4c0 2.2 1.5 4.2 3.8 5.3L4 15.8c-.1.3.2.5.5.3l3.6-2.4.9.1c4.4 0 8-2.8 8-6.3S13.4 1.2 9 1.2z"/></svg><span>' + (label || '카카오 로그인') + '</span></button>';
  }
  // 구글 로그인 버튼의 공식 4색 G. 모양은 여기 한 곳. kind: '' 18px · 'w' 색이 있는 버튼 위 흰 원형 배지 20px · 's' 작은 버튼 14px · 'i' 가로 정렬(flex)이 아닌 버튼(글자와 사이 띄움). 'w i' 처럼 같이 씀
  function google(kind) {
    return '<svg class="gg' + (kind ? ' gg-' + kind.split(' ').join(' gg-') : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>';
  }
  var css = document.createElement('style');
  css.textContent = 'button.kko-btn{display:flex!important;align-items:center;justify-content:center;gap:8px;width:100%;min-height:48px;padding:0 16px;border:0!important;font:600 15px/1.3 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",Roboto,sans-serif!important;letter-spacing:0!important;box-shadow:none!important;cursor:pointer}' +
    'button.kko-btn *{color:inherit!important;font:inherit!important}button.kko-btn svg{width:18px;height:18px;flex:none;fill:#000}button.kko-btn[disabled]{opacity:.5}button.kko-btn:focus-visible{outline:3px solid #2f6fed;outline-offset:2px}' +
    '.kko-s button.kko-btn{display:inline-flex!important;width:auto;min-height:30px;height:30px;padding:0 10px;gap:5px;font-size:13px!important;white-space:nowrap}.kko-s button.kko-btn svg{width:14px;height:14px}' +
    'svg.gg{display:inline-block;width:18px;height:18px;flex:none;box-sizing:border-box}svg.gg-w{width:20px;height:20px;padding:2px;border-radius:50%;background:#fff}svg.gg-s{width:14px;height:14px}svg.gg-w.gg-s{width:16px;height:16px;padding:1.5px}svg.gg-i{vertical-align:middle;margin:-2px 8px 0 0}';
  document.head.appendChild(css);

  window.soloSns = { start: start, ret: ret, exchange: exchange, only: only, button: button, google: google, safeBack: safeBack };
})();
