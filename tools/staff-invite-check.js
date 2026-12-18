// node tools/staff-invite-check.js — 근태앱 무료 기간 계산(staffInvite.js) 확인. 실패하면 오류로 끝난다
const assert = require('assert');
const S = require('../staffInvite.js');
const DAY = S.DAY, now = Date.parse('2026-12-18T03:00:00Z'), CODES = { '2026-11': 'OLDCODE', '2026-12': 'THISMONTH' };

// 이번 달 코드 = 14일(평생 아님), 코드마다 1번
let r = S.applyCode({}, ' thismonth ', now, false, 'KUN-AAAA', CODES);
assert(r.ok && !r.lifetime && r.patch.staffFreeUntil === now + 14 * DAY);
assert.deepStrictEqual(r.patch.staffUsedCodes, ['THISMONTH']);
let b = { ...r.patch };
assert(S.isFree(b, now) && !S.isLifetime(b) && S.daysLeft(b, now) === 14);
assert(!S.applyCode(b, 'THISMONTH', now, false, '', CODES).ok, '같은 코드 두 번');
assert(!S.applyCode({}, 'OLDCODE', now, false, '', CODES).ok, '지난달 코드');
assert(!S.applyCode({}, 'NOPE', now, false, '', CODES).ok);
// 남은 기간 위에 이어 붙임
r = S.applyCode({ staffFreeUntil: now + 3 * DAY }, 'THISMONTH', now, false, '', CODES);
assert(r.patch.staffFreeUntil === now + 17 * DAY);
assert(!S.isFree({ staffFreeUntil: now + 14 * DAY }, now + 15 * DAY), '14일 지나면 끝');

// 마스터 = 평생
r = S.applyCode({}, 'anything', now, true, '', CODES);
assert(r.ok && r.lifetime === 'master' && !r.patch);
assert(S.isLifetime({ staffLifetime: true }) && S.daysLeft({ staffLifetime: true }, now) === -1);

// 친구 코드 입력
assert(S.applyCode({}, 'kun-bcde', now, false, 'KUN-AAAA', CODES).ref === 'KUN-BCDE');
assert(!S.applyCode({}, 'KUN-AAAA', now, false, 'KUN-AAAA', CODES).ok, '내 코드');
assert(!S.applyCode({ staffRefSent: true }, 'KUN-BCDE', now, false, '', CODES).ok, '이미 받음');

// 초대받은 사장님 +7일 1번
assert(S.canSendRef({}, 'KUN-BCDE', 'KUN-AAAA'));
assert(!S.canSendRef({ staffRefSent: true }, 'KUN-BCDE', ''));
assert(!S.canSendRef({}, 'KUN-AAAA', 'KUN-AAAA'));
assert(!S.canSendRef({}, 'KOK-BCDE', ''), '가게콕핏 코드는 근태앱 초대가 아님');
const j = S.joinPatch({ staffFreeUntil: now + 14 * DAY }, 'KUN-BCDE', now);
assert(j.staffRefSent && j.staffFreeUntil === now + 21 * DAY);

// 초대한 사장님: 친구마다 +7일, 중복·나 자신·다른 코드 제외
const me = { staffInviteCode: 'KUN-AAAA' };
const refs = [{ refCode: 'KUN-AAAA', newUid: 'a' }, { refCode: 'KUN-AAAA', newUid: 'b' }, { refCode: 'KUN-AAAA', newUid: 'a' },
  { refCode: 'KUN-AAAA', newUid: 'me' }, { refCode: 'KUN-ZZZZ', newUid: 'c' }];
let p = S.creditPatch(me, refs, 'me', now);
assert(p.staffInviteCount === 2 && p.staffFreeUntil === now + 14 * DAY);
assert.deepStrictEqual(p.staffCreditedRefs, ['a', 'b']);
assert(S.creditPatch({ ...me, ...p }, refs, 'me', now) === null, '두 번 세지 않음');

// 코드 모양
assert(S.REF_RE.test(S.codeFromHex('00'.repeat(32), 4)) && S.codeFromHex('ff'.repeat(32), 6).length === 10);
console.log('staff-invite-check: 모두 통과');
