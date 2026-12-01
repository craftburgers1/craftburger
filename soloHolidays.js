/* soloHolidays.js — 🇰🇷 달력의 빨간 날(관공서 공휴일·대체공휴일) 판정. 가계부 2D·3D와 근태관리 앱이 같은 파일을 쓴다.
   - 음력 명절(설날·부처님오신날·추석)은 계산이 아니라 날짜표다: 2023~2030년만 들어 있다(2027년까지는 월력요항 확인, 2028~2030년은 예정값).
     그 밖의 해는 양력 공휴일과 그 대체공휴일만 표시된다. 매년 6월 말 다음 해 월력요항이 나오면 LUNAR 에 한 줄 추가.
   - 대체공휴일: 설·추석 연휴는 일요일/다른 공휴일과 겹칠 때, 3·1절·어린이날·부처님오신날·광복절·개천절·한글날·성탄절은
     토·일/다른 공휴일과 겹칠 때 다음 첫 평일. 노동절(5/1)·제헌절(7/17)은 2026년부터 공휴일(대체공휴일 포함). 신정·현충일은 대체 없음.
   - 선거일·임시공휴일은 EXTRA 에 확정된 것만 적는다. */
(function () {
  'use strict';
  var LUNAR = { // [설날, 부처님오신날, 추석] (양력 MM-DD)
    2023: ['01-22', '05-27', '09-29'], 2024: ['02-10', '05-15', '09-17'], 2025: ['01-29', '05-05', '10-06'], 2026: ['02-17', '05-24', '09-25'],
    2027: ['02-07', '05-13', '09-15'], 2028: ['01-27', '05-02', '10-03'], 2029: ['02-13', '05-20', '09-22'], 2030: ['02-03', '05-09', '09-12']
  };
  var EXTRA = { '2023-10-02': '임시공휴일', '2024-04-10': '국회의원 선거일', '2024-10-01': '임시공휴일(국군의 날)', '2025-01-27': '임시공휴일', '2025-06-03': '대통령 선거일', '2026-06-03': '지방선거일', '2028-04-12': '국회의원 선거일' };
  var cache = {};
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function key(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function mk(y, md) { return new Date(y, +md.slice(0, 2) - 1, +md.slice(3, 5), 12); }
  function shift(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }

  function build(y) {
    var map = {}, cnt = {}, done = {}, subs = []; // subs: { days:[Date…], name, sat:bool }
    function add(d, name) { var k = key(d); map[k] = map[k] ? map[k] + ', ' + name : name; cnt[k] = (cnt[k] || 0) + 1; }
    function one(md, name, sub) { var d = mk(y, md); add(d, name); if (sub) subs.push({ days: [d], name: name, sat: true }); }
    one('01-01', '신정', false);
    one('03-01', '3·1절', true);
    if (y >= 2026) one('05-01', '노동절', true);
    one('05-05', '어린이날', true);
    one('06-06', '현충일', false);
    if (y >= 2026) one('07-17', '제헌절', true);
    one('08-15', '광복절', true);
    one('10-03', '개천절', true);
    one('10-09', '한글날', true);
    one('12-25', '성탄절', true);
    var L = LUNAR[y];
    if (L) {
      var s = mk(y, L[0]), c = mk(y, L[2]), sd = [shift(s, -1), s, shift(s, 1)], cd = [shift(c, -1), c, shift(c, 1)];
      sd.forEach(function (d, i) { if (d.getFullYear() === y) add(d, i === 1 ? '설날' : '설 연휴'); });
      cd.forEach(function (d, i) { add(d, i === 1 ? '추석' : '추석 연휴'); });
      subs.push({ days: sd, name: '설날', sat: false }, { days: cd, name: '추석', sat: false });
      one(L[1], '부처님오신날', true);
    }
    Object.keys(EXTRA).forEach(function (k) { if (+k.slice(0, 4) === y) map[k] = map[k] ? map[k] + ', ' + EXTRA[k] : EXTRA[k]; });
    // 대체공휴일: 겹친 날 수만큼, 그 공휴일(연휴) 뒤의 첫 평일부터 채운다
    subs.sort(function (a, b) { return a.days[0] - b.days[0]; }).forEach(function (h) {
      var need = 0;
      h.days.forEach(function (d) { var w = d.getDay(), k = key(d); if (done[k]) return; // 두 공휴일이 겹친 날의 대체공휴일은 하루만
        if (w === 0 || (h.sat && w === 6) || cnt[k] > 1) { need++; done[k] = 1; } });
      var cur = h.days[h.days.length - 1];
      while (need > 0) { cur = shift(cur, 1); var w2 = cur.getDay(), k2 = key(cur); if (w2 === 0 || w2 === 6 || map[k2]) continue; if (cur.getFullYear() === y) map[k2] = '대체공휴일(' + h.name + ')'; need--; }
    });
    return map;
  }
  function year(y) { y = +y; if (!(y > 1900 && y < 2200)) return {}; return cache[y] || (cache[y] = build(y)); }
  // 'YYYY-MM-DD' → 공휴일 이름('' 이면 공휴일 아님). 일요일은 여기서 따지지 않는다.
  // 한국 공휴일은 한국어 화면에서만 표시한다. 영어·일본어 화면은 토요일(파랑)·일요일(빨강)만.
  function korean() { try { var i = window.soloI18n; return !(i && typeof i.ads === 'function') || !!i.ads(); } catch (e) { return true; } }
  function name(ds) { if (!korean()) return ''; ds = String(ds || ''); return year(ds.slice(0, 4))[ds.slice(0, 10)] || ''; }
  // 달력 글자색 구분: 'red'(일요일·공휴일) | 'blue'(토요일) | ''
  function tone(ds) { ds = String(ds || '').slice(0, 10); var p = ds.split('-'); if (p.length !== 3) return ''; if (name(ds)) return 'red'; var w = new Date(+p[0], +p[1] - 1, +p[2], 12).getDay(); return w === 0 ? 'red' : w === 6 ? 'blue' : ''; }
  window.soloHolidays = { name: name, tone: tone, year: year, hasLunar: function (y) { return !!LUNAR[+y]; } };
})();
