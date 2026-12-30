// 근태앱 v53.6 무료 체험·무료코드·친구 초대·코드 잠금 계산 확인(무의존). 실행: node tools/staff-invite-check.js — 실패가 하나라도 있으면 exit 1
// 사장님 코드·평생코드는 원문을 저장소에 두지 않으므로 선택: MASTER=코드원문 FAMILY=코드원문 node tools/staff-invite-check.js
const S = require('../staffInvite.js'), fs = require('fs'), root = __dirname + '/../';
const DAY = 864e5, MIN = 6e4, NOW = Date.parse('2026-12-17T03:00:00Z'); // 한국 2026-12-17 12:00
const [ALWAYS, MONTHLY] = S.FREE_CODES.map(c => c.code), JAN = Date.parse('2027-01-02T00:00:00Z');
let fail = 0;
const ok = (name, pass, info) => { if (!pass) fail++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : '  — ' + JSON.stringify(info))); };

(async () => {
  // 첫 7일
  const w = S.welcomePatch({}, NOW);
  ok('새 계정 → 7일 · welcomeAt', w.staffFreeUntil === NOW + 7 * DAY && w.staffWelcomeAt === NOW && Object.keys(w).length === 2, w);
  ok('등록 횟수·초대 코드만 있는 계정도 7일', !!S.welcomePatch({ totalStaffCreatedCount: 5, staffInviteCode: 'KUN-ABCD' }, NOW));
  ok('무료 기록이 하나라도 있으면 null', [{ staffFreeUntil: NOW - 30 * DAY }, { staffWelcomeAt: 1 }, { staffLifetime: true }, { isMaster: true }, w].every(b => S.welcomePatch(b, NOW) === null));
  ok('읽기 실패(null)면 주지 않음', S.welcomePatch(null, NOW) === null);

  // 무료코드
  let a = S.applyCode({}, ' ' + ALWAYS.toLowerCase().replace('pit', 'pit ') + ' ', NOW);
  ok('상시 코드 +14일 · 대소문자·띄어쓰기 무관 · 평생 아님', a.ok && a.patch.staffFreeUntil === NOW + 14 * DAY && a.patch.staffUsedCodes.join() === ALWAYS && !('staffLifetime' in a.patch), a);
  ok('14일 문구', a.msg === '2026년 12월 31일까지 무료로 쓰실 수 있어요 🎉', a.msg);
  a = S.applyCode(w, ALWAYS, NOW);
  ok('첫 7일 위에 = 21일', a.patch.staffFreeUntil === NOW + 21 * DAY, a);
  ok('1계정 1회', (r => !r.ok && r.had && !r.patch)(S.applyCode({ ...w, ...a.patch }, ALWAYS, NOW)));
  ok('상시 코드는 월 제한 없음', ['2026-01-05', '2027-06-01', '2030-12-31'].every(d => S.applyCode({}, ALWAYS, Date.parse(d)).ok));
  ok('지난 무료 기간이면 오늘부터 14일', S.applyCode({ staffFreeUntil: NOW - 30 * DAY }, ALWAYS, NOW).patch.staffFreeUntil === NOW + 14 * DAY);
  a = S.applyCode({ staffUsedCodes: [ALWAYS] }, MONTHLY, NOW);
  ok('월 코드: 이번 달 +14일 · 받은 코드 누적', a.ok && a.patch.staffFreeUntil === NOW + 14 * DAY && a.patch.staffUsedCodes.join() === ALWAYS + ',' + MONTHLY, a);
  ok('월 코드: 한국 시간 기준 달', S.applyCode({}, MONTHLY, Date.parse('2026-11-30T15:00:00Z')).ok && !S.applyCode({}, MONTHLY, Date.parse('2026-12-31T15:00:00Z')).ok);
  ok('월 코드: 지난달이면 안내', (r => !r.ok && !r.had && /지난달/.test(r.msg))(S.applyCode({}, MONTHLY, JAN)));
  ok('모르는 코드', (r => !r.ok && !r.had && r.msg === S.NOPE)(S.applyCode({}, 'NOPE1', NOW)));
  ok('빈 칸', (r => !r.ok && r.blank && /먼저 적어/.test(r.msg))(S.applyCode({}, '  ', NOW)));

  // 평생코드·사장님 코드
  a = S.applyCode({ staffUsedCodes: [ALWAYS] }, 'x', NOW, false, '', true);
  ok('평생코드 → staffLifetime · family · 이름표만', a.ok && a.patch.staffLifetime === true && a.patch.staffLifetimeBy === 'family' && a.patch.staffLifetimeAt === new Date(NOW).toISOString() && a.patch.staffUsedCodes.join() === ALWAYS + ',FAMILY' && Object.keys(a.patch).length === 4, a);
  ok('이미 평생이면 안내만', [{ staffLifetime: true, staffLifetimeBy: 'play' }, { isMaster: true }].every(b => (r => r.ok && r.had && !r.patch && r.msg === '이미 평생 무료 코드가 적용돼 있어요 👑')(S.applyCode(b, 'x', NOW, false, '', true))));
  a = S.applyCode({}, 'x', NOW, true);
  ok('사장님 코드 → 평생(master) · isMaster 는 쓰지 않음', a.ok && a.patch.staffLifetime && a.patch.staffLifetimeBy === 'master' && !('isMaster' in a.patch), a);
  ok('해시: 64자리 · 서로 다름 · 무료코드와 다름', [S.FAMILY_HASH, S.STAFF_MASTER_HASH].every(h => /^[0-9a-f]{64}$/.test(h)) && new Set([S.FAMILY_HASH, S.STAFF_MASTER_HASH, await S.sha256(ALWAYS), await S.sha256(MONTHLY)]).size === 4);
  for (const [name, hash] of [['FAMILY', S.FAMILY_HASH], ['MASTER', S.STAFF_MASTER_HASH]]) {
    const raw = process.env[name]; if (!raw) continue;
    ok(name + ' 원문 → 해시 일치(대소문자·띄어쓰기 무관)', (await S.sha256(S.norm(' ' + raw.toLowerCase() + ' '))) === hash);
    const files = require('child_process').execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n').filter(f => f && fs.existsSync(root + f));
    const hit = files.filter(f => fs.readFileSync(root + f).toString('latin1').toUpperCase().includes(S.norm(raw)));
    ok(name + ' 원문이 저장소 파일에 없음', !hit.length, hit);
  }

  // 기간·상태
  ok('isFree', S.isFree({ staffFreeUntil: NOW + 1 }, NOW) && !S.isFree({ staffFreeUntil: NOW }, NOW) && !S.isFree({}, NOW) && !S.isFree(null, NOW) && S.isFree({ staffLifetime: true }, NOW) && S.isFree({ isMaster: true }, NOW));
  ok('daysLeft', S.daysLeft(w, NOW) === 7 && S.daysLeft({ staffFreeUntil: NOW + DAY - 1 }, NOW) === 0 && S.daysLeft({ staffFreeUntil: NOW + DAY }, NOW) === 1 && S.daysLeft({}, NOW) === 0 && S.daysLeft({ isMaster: true }, NOW) === Infinity);
  ok('상태 줄', S.statusText({ staffFreeUntil: NOW + 5 * DAY }, NOW) === '무료 5일 남음 · 초대 0명' && S.statusText({ staffLifetime: true }, NOW) === '👑 평생 무료' && S.statusText({ staffInviteCount: 2 }, NOW) === '무료 기간이 끝났어요 · 초대 2명' && S.statusText({ staffFreeUntil: NOW + 1000 }, NOW) === '무료 오늘 만료 · 초대 0명');

  // 연속 오입력 잠금
  const bad = S.applyCode({}, 'NOPE1', NOW), hit = (g, n, t) => { for (let i = 0; i < n; i++) g = S.guardNext(g, bad, t); return g; };
  let g = hit(null, 4, NOW);
  ok('4회까지 통과 · 1번 남음 알림', S.guardLeft(g, NOW) === 0 && g.fails === 4 && S.warnText(g) === ' · 1번 더 틀리면 10분 동안 잠겨요', g);
  ok('2회에는 알림 없음 · 3회부터', S.warnText(hit(null, 2, NOW)) === '' && /2번 더/.test(S.warnText(hit(null, 3, NOW))));
  g = hit(g, 1, NOW);
  ok('5회째 10분 잠금 · 안내', S.guardLeft(g, NOW) === 10 * MIN && S.lockText(S.guardLeft(g, NOW)) === '입력이 너무 많아요. 10분 뒤에 다시 시도해 주세요 🐾', g);
  ok('10분 지나면 다시 가능', S.guardLeft(g, NOW + 10 * MIN - 1) === 1 && S.guardLeft(g, NOW + 10 * MIN) === 0 && S.lockText(0) === '');
  let t = NOW; g = null; const mins = [0, 1, 2, 3, 4].map(() => { g = hit(g, 5, t); const l = S.guardLeft(g, t); t += l; return l / MIN; });
  ok('반복하면 10·20·40·60·60분', mins.join() === '10,20,40,60,60', mins);
  g = hit(null, 4, NOW);
  ok('맞는 코드면 처음으로', [S.applyCode({}, ALWAYS, NOW), S.applyCode({}, 'x', NOW, false, '', true), S.applyCode({}, 'x', NOW, true), { ok: true }].every(r => r.ok && S.guardNext(g, r, NOW) === null));
  ok('빈 칸·이미 받은 코드·내 초대 코드는 세지 않음', [S.applyCode({}, ' ', NOW), S.applyCode({ staffUsedCodes: [ALWAYS] }, ALWAYS, NOW), S.applyCode({}, 'KUN-ZZZZ', NOW, false, 'KUN-ZZZZ')].every(r => !r.ok && S.guardNext(g, r, NOW).fails === 4));
  ok('확인 전 친구 코드는 횟수를 되돌리지 않음', S.guardNext(g, S.applyCode({}, 'KUN-ABCD', NOW), NOW).fails === 4);
  ok('지난달 코드는 실패로 셈', S.guardNext(null, S.applyCode({}, MONTHLY, JAN), NOW).fails === 1);
  ok('기록이 깨졌거나 시계가 바뀌면 잠그지 않음', [null, { until: 'x' }, { until: NOW + 61 * MIN }].every(x => S.guardLeft(x, NOW) === 0));

  // 주소
  ok('?code=·?promo= 파싱(code 먼저)', S.urlCode('?code=cockpit%202027') === ALWAYS && S.urlCode('?promo=' + ALWAYS + '&x=1') === ALWAYS && S.urlCode('?code=' + ALWAYS + '&promo=OTHER1') === ALWAYS);
  ok('모양이 아니면 무시', ['', '?code=', '?code=ab', '?code=%3Cimg%20src%3Dx%3E', '?ref=KUN-ABCD'].every(q => S.urlCode(q) === ''));
  ok('?ref= 는 code 와 함께 와도 둘 다', (q => S.urlRef(q) === 'KUN-ABCD' && S.urlCode(q) === ALWAYS)('?ref=kun-abcd&code=' + ALWAYS) && S.urlRef('?ref=KOK-ABCD') === '');

  // 친구 초대
  a = S.applyCode({}, 'kun-abcd', NOW, false, 'KUN-ZZZZ');
  ok('친구 코드 → ref', a.ok && a.ref === 'KUN-ABCD' && !a.patch, a);
  ok('내 코드·이미 받음은 막음', !S.applyCode({}, 'KUN-ZZZZ', NOW, false, 'KUN-ZZZZ').ok && !S.applyCode({ staffRefSent: true }, 'KUN-ABCD', NOW).ok);
  ok('canSendRef', S.canSendRef({}, 'KUN-ABCD', '') && !S.canSendRef({ staffRefSent: true }, 'KUN-ABCD', '') && !S.canSendRef({}, 'KUN-ZZZZ', 'KUN-ZZZZ') && !S.canSendRef(null, 'KUN-ABCD', '') && !S.canSendRef({}, ALWAYS, '') && !S.canSendRef({}, null, ''));
  const j = S.joinPatch(w, 'KUN-ABCD', NOW);
  ok('초대받은 쪽 7 + 7일', j.staffRefSent && j.staffRefCode === 'KUN-ABCD' && j.staffFreeUntil === NOW + 14 * DAY, j);
  const me = { staffInviteCode: 'KUN-ZZZZ' }, ref = (refCode, newUid) => ({ refCode, newUid });
  const refs = [ref('KUN-ZZZZ', 'b'), ref('KUN-ZZZZ', 'b'), ref('KUN-ZZZZ', 'me'), ref('KUN-OTHER', 'c'), ref('KUN-ZZZZ', 'd')];
  const p = S.creditPatch(me, refs, 'me', NOW);
  ok('초대한 쪽: 중복·나·다른 코드 제외 2명 +14일', p.staffInviteCount === 2 && p.staffFreeUntil === NOW + 14 * DAY && p.staffCreditedRefs.join() === 'b,d', p);
  ok('이미 센 사람만 있으면 null', S.creditPatch({ ...me, ...p }, refs, 'me', NOW) === null);
  const h = await S.sha256('some-uid');
  ok('초대 코드 모양(헷갈리는 글자 없음)', /^KUN-[A-HJ-NP-Z2-9]{4}$/.test(S.codeFromHex(h, 4)) && S.REF_RE.test(S.codeFromHex(h, 6)));
  ok('초대 링크', S.inviteUrl('KUN-ABCD') === 'https://staff.gagecockpit.com/?ref=KUN-ABCD');

  // 화면 파일
  const html = fs.readFileSync(root + 'index.html', 'utf8'), one = x => html.split(x).length === 2;
  ok('잠금 스위치 꺼짐', one('const PAYWALL_ENABLED = false;'));
  ok('코드 칸 하나 · 라벨 · placeholder · [등록]', one('>🎟️ 무료이용 코드 넣기</p>') && one('placeholder="코드를 입력해 주세요" aria-label="코드 입력"') && one('onclick="redeemStaffCode()"') && !/무료코드 입력|받은 코드를 넣어 주세요/.test(html));
  ok('화면 파일에 예시 코드 없음', ['index.html', 'intro.html'].every(f => !/COCKPIT\d{4}/i.test(fs.readFileSync(root + f, 'utf8'))));
  // V53.9 「평생 이용」 = 서비스 운영 기간 중
  ok('약관 제4조의2·제13조: 평생 이용의 뜻 · 종료 시 처리', one('"평생 이용"은 서비스가 정상적으로 운영되는 기간 동안 추가 기간 제한 없이 이용하는 것을 의미하며, 서비스 종료·운영 중단 시에는 제13조(서비스의 변경·중단)에 따른 사전 공지') && one('4. 서비스를 종료하는 경우 유료 이용권(제4조의2 제3항의 평생 이용 포함)의 환불'));
  ok('안내 문구: 서비스가 운영되는 동안(잠금 안내·구매 버튼 아래·소개 FAQ)', one('9,900원 한 번 결제로 서비스가 운영되는 동안 기간 제한 없이') && one('id="staffGateBuyNote"') && fs.readFileSync(root + 'intro.html', 'utf8').includes('9,900원을 한 번만 결제하고 서비스가 운영되는 동안 기간 제한 없이') && !/평생 쓰/.test(html + fs.readFileSync(root + 'intro.html', 'utf8')));
  // V53.10 직원 비밀번호 변경: 화면 연결 + 저장 함수를 가짜 Auth·Firestore 로 실행(실제 서버에는 닿지 않음)
  const cut = (from, to) => html.slice(html.indexOf(from), html.indexOf(to)), head = cut('function v50RenderStaffHead()', '/* ── 급여 계좌'), pwCode = cut('async function resetStaffPassword(', 'async function deleteStaff(');
  ok('직원 상세 [비밀번호 변경] · 퇴사자에게는 숨김', /\$\{gone \? '' : `[^`]*data-v50act="password">비밀번호 변경</.test(head) && head.includes("act === 'password') openStaffPwModal(staffId)"));
  ok('변경 창 · 안내 · 다시 보내기 버튼', one('id="staffPwModal"') && one('비밀번호를 바꾸면 새 직원 코드가 함께 나와요. 예전 코드와 비밀번호는 바로 쓸 수 없어요.') && one('onclick="sendStaffPwInvite()"') && pwCode.includes("openStaffInviteModal(staffId, { kind: 'login' })"));
  ok('퇴사자 차단(열 때·저장할 때)', pwCode.split('isResigned(staff)').length === 3);
  ok('사장님 로그인·저장소를 건드리지 않음', !/(^|[^.\w])auth\.|localStorage|sessionStorage/.test(pwCode.replace(/\/\/.*/g, '')));
  const runReset = async (demo, failAt) => {
    const log = [], staff = { id: 's1', name: '민수', authUid: 'old', loginCode: '11111111', wage: 10320 }, pw = {}, boom = at => { if (failAt === at) throw new Error(at); };
    const batch = { update: (d, v) => log.push(['update', d, v]), set: (d, v) => log.push(['set', d, v]), delete: d => log.push(['delete', d]), commit: async () => { boom('commit'); log.push(['commit']); } };
    const fn = new Function('crypto', 'isStaffDemoMode', 'staffProvisioningAuth', 'staffAuthEmail', 'ownerUid', 'db', 'getDBRef', 'staffInvitePw', 'staffList', 'recentNewStaff',
      cut('async function resetStaffPassword(', 'let staffPwBusy') + '; return resetStaffPassword;')(require('crypto').webcrypto, demo,
      { createUserWithEmailAndPassword: async (e, p) => { boom('create'); log.push(['create', e, p]); return { user: { uid: 'new' } }; }, signOut: async () => { log.push(['signOut']); } },
      (s, c) => s + '-' + c, 'own', { batch: () => batch }, c => ({ doc: id => c + '/' + id }), pw, [staff], {});
    let code = null, err = null; try { code = await fn(staff, 'newpass12'); } catch (e) { err = e.message; }
    return { log, staff, pw, code, err };
  };
  let x = await runReset(false);
  const [cr, up, st, del] = x.log;
  ok('저장: staffs 세 칸만 · staffAuth 새 문서/옛 문서 · 보조 앱 로그아웃', /^\d{8}$/.test(x.code) && x.log.map(l => l[0]).join() === 'create,update,set,delete,commit,signOut' && cr[1] === 'own-' + x.code && up[1] === 'staffs/s1' && Object.keys(up[2]).sort().join() === 'authUid,authVersion,loginCode'
    && up[2].authUid === 'new' && up[2].loginCode === x.code && st[1] === 'staffAuth/new' && st[2].staffId === 's1' && st[2].active === true && del[1] === 'staffAuth/old', x.log);
  ok('비밀번호는 Firestore 로 안 감 · 메모리에만 · 초대문자용 새 코드 바로 반영', !JSON.stringify(x.log.slice(1)).includes('newpass12') && x.pw.s1 === 'newpass12' && x.staff.loginCode === x.code && x.staff.wage === 10320, x);
  for (const at of ['create', 'commit']) { x = await runReset(false, at); ok('실패(' + at + '): 옛 정보 그대로 · 보조 앱 로그아웃', x.err === at && x.staff.loginCode === '11111111' && !x.pw.s1 && x.log.at(-1)[0] === 'signOut', x); }
  x = await runReset(true);
  ok('체험 모드: 서버 호출 0 · 메모리만', !x.log.length && x.staff.loginCode === x.code && x.pw.s1 === 'newpass12', x);

  // V53.11 알바 첫 화면 예상 급여: 화면 함수를 가짜 화면·가짜 계산기로 실행
  const home = (records, gen) => {
    const els = {}, el = id => els[id] = els[id] || { textContent: '', className: '', classList: { toggle() {} }, set innerHTML(h) { this.textContent = h.replace(/<[^>]+>/g, ''); } }, calls = [];
    new Function('document', 'currentUser', 'attendanceList', 'getKstParts', 'getKstDateKey', 'getRecordMinutes', 'generatePayslipDataByPeriod', 'payslipSorted', 'getLatestStaffContract', 'soloPunchDraft', 'console',
      cut('function soloSetHtml(', 'function renderSoloKpi(') + cut('function soloEstNote(', '// 큰 [⏰ 출근]') + '; renderSoloStaffToday();')(
      { getElementById: el }, { role: 'staff', id: 's1', name: '민수' }, records, () => ({ monthKey: '2026-12', month: 12 }), () => '2026-12-17', r => r.minutes,
      (...a) => { calls.push(a.join()); return gen(); }, () => [], () => ({ isStaffSigned: true }), () => '', { warn() {} });
    return { calls, ...Object.fromEntries(['Pay', 'WorkDays', 'Hours', 'EstPay', 'EstNote'].map(k => [k, els['soloStaff' + k].textContent])) };
  };
  const rec = (startTime, minutes, staffId = 's1') => ({ staffId, startTime, minutes }), pay = o => () => ({ wageType: 'hourly', wage: 10320, extraPay: 0, allowancePay: 0, leavePayoutTotal: 0, totalPay: 0, ...o });
  x = home([rec('2026-12-01T10:00', 120), rec('2026-12-01T18:00', 90), rec('2026-12-03T10:00', 60), rec('2026-11-30T10:00', 60), rec('2026-12-04T10:00', 60, 's2'), {}], pay({ totalPay: 1234567.4, allowancePay: 5 }));
  ok('첫 화면: 같은 날 두 번 = 1일 · 이번 달 본인 기록만 · 1일~오늘로 계산', x.WorkDays === '2일' && x.Hours === '4시간 30분' && x.EstPay === '1,234,567원' && x.calls.join('|') === 's1,2026-12-01,2026-12-17' && x.EstNote === '시급 10,320원 · 주휴수당 포함', x);
  ok('첫 화면: 기록 없음·계산 실패도 0', [pay(), () => null, () => { throw new Error('x'); }, pay({ totalPay: NaN })].every(g => (h => h.WorkDays === '0일' && h.Hours === '0시간 0분' && h.EstPay === '0원' && h.Pay === '-')(home([], g))));
  ok('첫 화면: 월급제 문구', home([], pay({ wageType: 'monthly' })).EstNote === '월급제 · 이번 달 일할 계산');
  ok('첫 화면: 예상 금액 안내 · 저장하지 않음', one('출퇴근 기록 기준 예상 금액 · 확정은 사장님이 보낸 명세서 기준') && !/getDBRef|payslipList/.test(cut('function soloEstNote(', '// 큰 [⏰ 출근]')));

  const v = JSON.parse(fs.readFileSync(root + 'version.json', 'utf8')).version;
  ok('버전 세 곳 같음', one(`const APP_VERSION = '${v}';`) && one(`id="v50VerText">${v}<`), v);

  console.log(fail ? fail + '개 실패' : '모두 통과'); process.exit(fail ? 1 : 0);
})();
