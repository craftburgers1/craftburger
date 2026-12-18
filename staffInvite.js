/* staffInvite.js — 근태앱 v52.2 무료 기간 계산(화면 없이 node tools/staff-invite-check.js 로 확인)
 * 가게콕핏(soloInvite.js)과 같은 규칙을 근태앱 자기 데이터베이스(craftburgers-database) 안에서 돌린다.
 *   - 이번 달 무료코드: 14일 무료(한 계정에 코드마다 1번, 그 달 한국 시간에만). 평생이 아님
 *   - 친구 초대: 친구가 내 링크(또는 코드)로 사장님 로그인을 마치면 친구 +7일 1번, 나 +7일(친구마다)
 *   - 9,900원 결제·마스터 코드: 평생 무료(staffLifetime) — 그대로
 * 저장: users/{ownerUid}/settings/billing = { staffFreeUntil(ms), staffUsedCodes[], staffInviteCode, staffInviteCount,
 *        staffCreditedRefs[], staffRefSent, staffRefCode, staffLifetime, isMaster, totalStaffCreatedCount }
 *       staffInviteCodes/{KUN-XXXX} = { uid, at }                     — 코드 주인 확인(겹치면 5~6자리)
 *       staffReferrals/{새 사장님 uid} = { refCode, refUid, newUid, at } — 새 사장님이 자기 이름으로 1번만 만든다
 * 가게콕핏 계정(alluser-77808)과는 데이터베이스가 달라 서로 읽지 못한다. 코드 머리글도 KUN- 로 달리해 섞이지 않게 한다. */
(function (root) {
  'use strict';
  const DAY = 864e5, REF_DAYS = 7, CODE_DAYS = 14;
  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 헷갈리는 0·O·1·I 없음
  const REF_RE = /^KUN-[A-Z2-9]{4,6}$/;
  const norm = s => String(s == null ? '' : s).toUpperCase().replace(/\s+/g, '');
  const kstMonth = now => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).format(new Date(now)).slice(0, 7);
  function fmtDate(ms) { const p = {}; new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; }); return p.year + '년 ' + p.month + '월 ' + p.day + '일'; }
  const isLifetime = b => !!(b && (b.staffLifetime === true || b.isMaster === true));
  const isFree = (b, now) => isLifetime(b) || Number((b && b.staffFreeUntil) || 0) > now;
  const ext = (b, now, days) => Math.max(Number((b && b.staffFreeUntil) || 0), now) + days * DAY;
  const kstDay = ms => Math.floor((ms + 9 * 36e5) / DAY);
  // 남은 날(한국 날짜 차이). 평생이면 -1, 끝났으면 0
  function daysLeft(b, now) {
    if (isLifetime(b)) return -1;
    const fu = Number((b && b.staffFreeUntil) || 0);
    if (fu <= now) return 0;
    return Math.max(1, kstDay(fu) - kstDay(now));
  }
  function codeFromHex(hex, len) { let s = ''; for (let i = 0; i < len; i++) s += ALPHA[parseInt(hex.substr(i * 2, 2), 16) & 31]; return 'KUN-' + s; }
  // 코드 넣기 → { ok, msg, patch?, ref?, lifetime? }. freeCodes = { 'YYYY-MM': 'CODE' }, masterOk = 해시가 맞았는지
  function applyCode(b, raw, now, masterOk, myCode, freeCodes) {
    b = b || {}; const code = norm(raw);
    if (!code) return { ok: false, msg: '코드를 넣어 주세요.' };
    if (masterOk) return isLifetime(b) ? { ok: true, msg: '이미 평생 무료예요.' } : { ok: true, lifetime: 'master', msg: '확인됐어요! 이 매장은 알바 등록이 계속 무료예요' };
    if (REF_RE.test(code)) {
      if (code === myCode) return { ok: false, msg: '내 초대 코드는 친구 사장님에게 보내 주세요. 친구가 넣으면 둘 다 7일씩 더 받아요.' };
      if (b.staffRefSent) return { ok: false, msg: '친구 초대 혜택은 이미 받으셨어요. 이번엔 내 코드를 친구에게 보내 보세요.' };
      return { ok: true, ref: code, msg: '친구 코드를 받았어요. 친구와 함께 7일씩 더 드릴게요.' };
    }
    const month = kstMonth(now), cur = (freeCodes || {})[month];
    if (code !== cur) {
      const other = Object.keys(freeCodes || {}).some(k => k !== month && freeCodes[k] === code);
      return { ok: false, msg: other ? '이 코드는 이번 달 코드가 아니에요. 인스타에 올라온 이번 달 코드를 넣어 주세요.' : '맞지 않는 코드예요. 다시 한 번 확인해 주세요.' };
    }
    const used = Array.isArray(b.staffUsedCodes) ? b.staffUsedCodes : [];
    if (used.indexOf(code) >= 0) return { ok: false, msg: '이 코드는 이미 받으셨어요. 다음 달 새 코드를 기다려 주세요.' };
    const until = ext(b, now, CODE_DAYS);
    return { ok: true, msg: fmtDate(until) + '까지 알바 등록이 무료예요', patch: { staffFreeUntil: until, staffUsedCodes: used.concat(code) } };
  }
  // 초대받은 사장님: 친구 링크로 로그인만 마치면 1번, 7일. 이미 받음·내 코드는 막는다
  const canSendRef = (b, pending, myCode) => !!b && !b.staffRefSent && REF_RE.test(pending || '') && pending !== myCode;
  const joinPatch = (b, code, now) => ({ staffRefSent: true, staffRefCode: code, staffFreeUntil: ext(b, now, REF_DAYS) });
  // 초대한 사장님: 내 코드로 들어온 staffReferrals 중 아직 안 센 사람마다 +1명 · +7일. 나 자신·중복 제외
  function creditPatch(b, refs, uid, now) {
    b = b || {}; const done = (b.staffCreditedRefs || []).slice(); let n = b.staffInviteCount || 0, fu = Number(b.staffFreeUntil || 0), add = 0;
    (refs || []).forEach(r => { if (!r || r.refCode !== b.staffInviteCode || !r.newUid || r.newUid === uid || done.indexOf(r.newUid) >= 0) return; done.push(r.newUid); n++; fu = Math.max(fu, now) + REF_DAYS * DAY; add++; });
    return add ? { staffInviteCount: n, staffFreeUntil: fu, staffCreditedRefs: done } : null;
  }
  const api = { DAY, REF_DAYS, CODE_DAYS, REF_RE, norm, kstMonth, fmtDate, isLifetime, isFree, daysLeft, codeFromHex, applyCode, canSendRef, joinPatch, creditPatch };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StaffInvite = api;
})(typeof window !== 'undefined' ? window : globalThis);
