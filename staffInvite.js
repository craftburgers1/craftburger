/* staffInvite.js — 근태앱 v53.6 무료 체험·무료코드·친구 초대·코드 잠금 계산(화면 없음 · node tools/staff-invite-check.js 로 확인)
 * 가게콕핏 soloInvite.js(v64.42)와 같은 규칙을 근태앱 자기 데이터베이스(craftburgers-database)에서 돌린다. 화면·저장은 index.html 「V53.6」 블록.
 * 저장: users/{ownerUid}/settings/billing = { staffFreeUntil(ms), staffWelcomeAt, staffUsedCodes[], staffInviteCode, staffInviteCount, staffCreditedRefs[],
 *        staffRefSent, staffRefCode, staffLifetime, staffLifetimeBy, staffLifetimeAt, isMaster, totalStaffCreatedCount }
 *       staffInviteCodes/{KUN-XXXX} = { uid, at }                        — 코드 주인 확인(겹치면 5~6자리)
 *       staffReferrals/{새 사장님 uid} = { refCode, refUid, newUid, at }  — 새 사장님이 자기 이름으로 1번만 만든다
 * 근태앱 평생이용(staffLifetime)은 가게콕핏 평생이용·계급과 별개 상품이라 여기서 섞지 않는다. */
(function (root) {
  'use strict';
  const DAY = 864e5, WELCOME_DAYS = 7, REF_DAYS = 7;
  // 무료코드 — 한 계정에 코드마다 1번. month 가 있으면 그 달(한국 시간)에만, 없으면 상시
  const FREE_CODES = [
    { code: 'COCKPIT2027', days: 14 },
    { code: 'COCKPIT2612', month: '2026-12', days: 14 }
  ];
  // 원문은 저장소에 두지 않는다. SHA-256(대문자·띄어쓰기 없앤 코드). 바꿀 때는 그 한 줄만 교체
  const STAFF_MASTER_HASH = 'e65d0ee86c22942da7b35d682ab5ca5c67cb2e88a24d3216fcca2048000a263d'; // 사장님 전용 코드
  const FAMILY_HASH = 'd44f10b9eed26ca64bff68213309d4fe24b9b1e6d78e7eb5f12ed7311156e7ea'; // 평생코드
  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 헷갈리는 0·O·1·I 없음
  const REF_RE = /^KUN-[A-Z2-9]{4,6}$/, CODE_RE = /^[A-Z0-9-]{4,24}$/;
  const NOPE = '앗, 맞는 코드를 찾지 못했어요 — 글자를 한 번만 더 확인해 주세요 🐾';
  const TRIES = 5, LOCK_MIN = 10, LOCK_MAX = 60; // 연속 5회 틀리면 10분, 다시 잠길 때마다 두 배(최대 60분)
  const SHARE_TEXT = '사장님, 제가 쓰는 가게콕핏 근태관리 초대할게요! 이 링크로 들어와서 사장님으로 시작하면 우리 둘 다 7일 무료로 연장돼요. (설치 없이 안드로이드·아이폰 어디서나 바로 열려요)';
  const inviteUrl = code => 'https://staff.gagecockpit.com/?ref=' + code;

  const norm = s => String(s == null ? '' : s).toUpperCase().replace(/\s+/g, '');
  // 주소의 ?code= (없으면 ?promo=) → 대문자·띄어쓰기 없앤 코드, 모양이 아니면 ''
  const urlCode = search => { const q = new URLSearchParams(search), c = norm(q.get('code') || q.get('promo')); return CODE_RE.test(c) ? c : ''; };
  const urlRef = search => { const c = norm(new URLSearchParams(search).get('ref')); return REF_RE.test(c) ? c : ''; };
  const kstMonth = now => new Date(now + 9 * 36e5).toISOString().slice(0, 7); // 한국은 서머타임이 없어 +9시간 고정
  const kstDay = ms => Math.floor((ms + 9 * 36e5) / DAY);
  const fmtDate = ms => { const d = new Date(ms + 9 * 36e5); return d.getUTCFullYear() + '년 ' + (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일'; };

  const freeUntil = b => Number(b && b.staffFreeUntil) || 0;
  const isLifetime = b => !!(b && (b.staffLifetime === true || b.isMaster === true));
  const isFree = (b, now) => isLifetime(b) || freeUntil(b) > now;
  const ext = (b, now, days) => Math.max(freeUntil(b), now) + days * DAY;
  // 남은 날(한국 날짜 차이). 평생 = Infinity, 24시간 미만·끝남 = 0
  const daysLeft = (b, now) => isLifetime(b) ? Infinity : freeUntil(b) - now < DAY ? 0 : kstDay(freeUntil(b)) - kstDay(now);
  function statusText(b, now) {
    if (isLifetime(b)) return '👑 평생 무료';
    const n = daysLeft(b, now);
    return (!isFree(b, now) ? '무료 기간이 끝났어요' : n ? '무료 ' + n + '일 남음' : '무료 오늘 만료') + ' · 초대 ' + ((b && b.staffInviteCount) || 0) + '명';
  }
  // 첫 로그인 7일: 무료 기록이 하나도 없는 계정만. b 없음(읽기 실패)이면 null
  const welcomePatch = (b, now) => !b || b.staffFreeUntil || b.staffWelcomeAt || isLifetime(b) ? null : { staffFreeUntil: now + WELCOME_DAYS * DAY, staffWelcomeAt: now };

  // 코드 넣기 → { ok, msg, patch?, ref?, had?, blank? }. masterOk·familyOk = 해시가 맞았는지(비동기 계산은 부르는 쪽). had = 이미 받은 코드
  function applyCode(b, raw, now, masterOk, myCode, familyOk) {
    b = b || {}; const code = norm(raw), used = Array.isArray(b.staffUsedCodes) ? b.staffUsedCodes : [];
    if (!code) return { ok: false, blank: true, msg: '코드를 먼저 적어 주세요 🐾' };
    if (masterOk || familyOk) {
      if (isLifetime(b)) return { ok: true, had: true, msg: '이미 평생 무료 코드가 적용돼 있어요 👑' };
      const life = by => ({ staffLifetime: true, staffLifetimeBy: by, staffLifetimeAt: new Date(now).toISOString() });
      return masterOk ? { ok: true, msg: '사장님 전용 코드가 확인됐어요 — 평생 무료예요 👑', patch: life('master') }
        : { ok: true, msg: '평생 무료 코드가 확인됐어요 — 평생 무료예요 👑', patch: Object.assign(life('family'), { staffUsedCodes: used.concat('FAMILY') }) }; // 원문 대신 이름표
    }
    if (REF_RE.test(code)) {
      if (code === myCode) return { ok: false, had: true, msg: '내 초대 코드는 친구에게 보내 주세요 — 친구가 넣으면 둘 다 7일씩 더 받아요 🎁' };
      if (b.staffRefSent) return { ok: false, had: true, msg: '친구 초대 혜택은 이미 받으셨어요 — 이번엔 내 코드를 친구에게 보내 보세요' };
      return { ok: true, ref: code, msg: '친구 코드가 확인됐어요 — 친구와 함께 7일씩 더 받아요 🎁' };
    }
    const f = FREE_CODES.find(c => c.code === code);
    if (!f) return { ok: false, msg: NOPE };
    if (f.month && f.month !== kstMonth(now)) return { ok: false, msg: '이 코드는 지난달(또는 다음 달) 코드예요 — 인스타에 올라온 이번 달 코드를 넣어 주세요' };
    if (used.indexOf(code) >= 0) return { ok: false, had: true, msg: '이 코드는 이미 받으셨어요 — ' + (f.month ? '다음 달 새 코드를 기다려 주세요 🐾' : '친구를 초대하면 7일씩 더 늘어나요 🐾') };
    const until = ext(b, now, f.days);
    return { ok: true, msg: fmtDate(until) + '까지 무료로 쓰실 수 있어요 🎉', patch: { staffFreeUntil: until, staffUsedCodes: used.concat(code) } };
  }

  // 🔒 연속 오입력 차단 — 기록 g = { fails, until, level }. 코드 칸과 ?code= 자동 적용이 한 기록을 함께 쓴다
  // shortcut: 이 기기 기록이라 저장 공간을 지우거나 소스의 해시로 따로 맞춰 보는 것은 못 막음, 막으려면 서버 확인으로
  const lockMin = level => Math.min(LOCK_MIN * 2 ** (level || 0), LOCK_MAX);
  // 남은 잠금(ms). 최대 잠금보다 멀면 기기 시계가 바뀐 것이라 잠그지 않는다(영영 잠기는 것 방지)
  const guardLeft = (g, now) => { const n = ((g && g.until) || 0) - now; return n > 0 && n <= LOCK_MAX * 6e4 ? n : 0; };
  // applyCode 결과를 반영한 새 기록(null = 처음으로). 이미 받은 코드·빈 칸·아직 확인 안 된 친구 코드(ref)는 그대로
  function guardNext(g, r, now) {
    g = g || {};
    if (r.ref || r.blank || (r.had && !r.ok)) return g;
    if (r.ok) return null;
    const fails = (g.fails || 0) + 1, level = g.level || 0;
    return fails < TRIES ? { fails, until: 0, level } : { fails: 0, until: now + lockMin(level) * 6e4, level: level + 1 };
  }
  const lockText = left => left > 0 ? '입력이 너무 많아요. ' + Math.ceil(left / 6e4) + '분 뒤에 다시 시도해 주세요 🐾' : '';
  // 두 번 이하로 남으면 미리 알림
  const warnText = g => { const n = TRIES - ((g && g.fails) || 0); return n <= 2 ? ' · ' + n + '번 더 틀리면 ' + lockMin(g.level) + '분 동안 잠겨요' : ''; };

  const codeFromHex = (hex, len) => { let s = 'KUN-'; for (let i = 0; i < len; i++) s += ALPHA[parseInt(hex.substr(i * 2, 2), 16) & 31]; return s; };
  // 초대받은 사장님: 로그인만 마치면 1번, 7일. 이미 받음·내 코드는 막는다
  const canSendRef = (b, pending, myCode) => !!b && !b.staffRefSent && REF_RE.test(pending || '') && pending !== myCode;
  const joinPatch = (b, code, now) => ({ staffRefSent: true, staffRefCode: code, staffFreeUntil: ext(b, now, REF_DAYS) });
  // 초대한 사장님: 내 코드로 들어온 사람 중 아직 안 센 사람마다 +1명 · +7일. 나 자신·중복 제외
  function creditPatch(b, refs, uid, now) {
    b = b || {}; const done = (b.staffCreditedRefs || []).slice(); let n = 0;
    (refs || []).forEach(r => { if (!r || r.refCode !== b.staffInviteCode || !r.newUid || r.newUid === uid || done.indexOf(r.newUid) >= 0) return; done.push(r.newUid); n++; });
    return n ? { staffInviteCount: (b.staffInviteCount || 0) + n, staffFreeUntil: ext(b, now, n * REF_DAYS), staffCreditedRefs: done } : null;
  }
  async function sha256(s) { const d = await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(d), x => x.toString(16).padStart(2, '0')).join(''); }

  const api = { DAY, FREE_CODES, STAFF_MASTER_HASH, FAMILY_HASH, REF_RE, CODE_RE, NOPE, SHARE_TEXT, inviteUrl, norm, urlCode, urlRef, kstMonth, fmtDate, isLifetime, isFree, daysLeft, statusText, welcomePatch, applyCode, guardLeft, guardNext, lockText, warnText, codeFromHex, canSendRef, joinPatch, creditPatch, sha256 };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.staffInvite = api;
})(typeof window !== 'undefined' ? window : globalThis);
