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

  // V53.12 급여 주기 · 월급제 일할 계산 · 첫 화면 카드: 화면 파일의 함수를 가짜 화면·가짜 목록으로 실행
  const minWageSrc = cut('const MINIMUM_WAGE_BY_YEAR', 'function applyMinimumWageDefault(');
  const world = ({ contracts = [], records = [], slips = [], staff = {}, today = '2026-12-30' }) => {
    const els = {}, el = id => els[id] = els[id] || { textContent: '', dataset: {}, classList: { toggle() {} }, set innerHTML(h) { this.textContent = h.replace(/<[^>]+>/g, ''); } };
    const src = [cut('function kstShiftDateKey(', 'const firebaseConfig'), cut('function getLatestStaffContract(', 'function renderStaffContractHistory('), cut('function getStaffEffectiveTerms(', 'function formatWorkDays('), minWageSrc,
      cut('function getHireContract(', 'function getLeaveServiceInfo('), cut('function isRecordInDateRange(', '// 계약서 한 건에서'), cut('function generatePayslipDataByPeriod(', 'function openAdminPayslipModal('),
      cut('function soloSetHtml(', 'function renderSoloKpi('), cut('function soloEstNote(', '// 큰 [⏰ 출근]')].join('\n');
    const env = { document: { getElementById: el, addEventListener() {} }, currentUser: { role: 'staff', id: 's1', name: '민수' }, contractList: contracts.map(c => ({ staffId: 's1', isStaffSigned: true, ...c })), attendanceList: records, leaveList: [],
      staffList: [{ id: 's1', name: '민수', wage: 10320, ...staff }], getKstDateKey: () => today, getRecordMinutes: r => r.minutes, getRecordBasePay: r => r.pay || 0, getRecordExtraPay: () => 0, calculateWeeklyAllowance: () => 0,
      calculateMonthlyScheduleVariance: () => ({ available: false }), calculateMonthlyPremiums: () => ({ statutoryRequired: 50000, overtimeMinutes: 0, nightMinutes: 0, holidayMinutes: 0, overtimePay: 0, nightPay: 0, holidayPay: 0 }), storeLocalGet: () => '',
      payslipSorted: () => slips.slice().sort((a, b) => b.periodEnd.localeCompare(a.periodEnd)), payslipNet: p => p.payload.netPay, soloPunchDraft: () => '', attendanceCtx: null, attendanceFullLoaded: false, attendanceLoadedFrom: null, attendanceFailedNeed: null,
      ATTENDANCE_MARGIN_DAYS: 14, attShiftDays: s => s, ensureAttendanceFrom: async () => true, console: { warn() {} } };
    const f = new Function(...Object.keys(env), src + '\nreturn { cycles: t => getStaffPayCycles("s1", t), gen: generatePayslipDataByPeriod, move: soloCycleMove, payCycle: contractPayCycle };')(...Object.values(env));
    const show = step => { f.move(step); const t = k => els[k].textContent; return { range: t('soloCycleRange'), sub: t('soloCycleSub'), cap: t('soloCycleCap'), pay: t('soloStaffEstPay'), days: t('soloStaffWorkDays'), hrs: t('soloStaffHours'), note: t('soloStaffEstNote'), prev: !els.soloCyclePrev.disabled, next: !els.soloCycleNext.disabled, back: !els.soloCycleToday.hidden, slip: els.soloCycleSlipBtn.hidden ? '' : els.soloCycleSlipBtn.dataset.id, fine: !els.soloCycleFine.hidden }; };
    return { ...f, show, cyc: t => f.cycles(t || today).map(c => c.start.slice(5) + '~' + c.end.slice(5) + (c.isCurrent ? '*' : '')).join(' ') };
  };
  const cyc = (startDate, payDay, today, more = {}) => world({ contracts: [{ startDate, payDay, ...more }], today }).cyc();
  const eq = (name, got, want) => ok(name, got === want, { got, want });
  eq('주기: 매월 10일 · 12.15 입사', cyc('2026-12-15', '매월 10일 지급', '2026-12-30'), '12-15~01-10*');
  eq('주기: 급여일 당일까지 그 주기 · 다음 날 새 주기', cyc('2026-12-15', '매월 10일 지급', '2027-01-10') + ' / ' + cyc('2026-12-15', '매월 10일 지급', '2027-01-11'), '12-15~01-10* / 12-15~01-10 01-11~02-10*');
  eq('주기: 말일', cyc('2026-12-15', '매월 말일 지급', '2027-01-05'), '12-15~12-31 01-01~01-31*');
  eq('주기: 31일 지급은 짧은 달에 말일', cyc('2027-01-31', '매월 31일 지급', '2027-03-01'), '01-31~01-31 02-01~02-28 03-01~03-31*');
  eq('주기: 「1일~말일 정산 익월 10일 지급」은 10일', cyc('2026-12-15', '매월 1일~말일 정산, 익월 10일 지급', '2026-12-30'), '12-15~01-10*');
  eq('주기: 못 읽는 지급일은 달력 월', ['', '협의', '정산 지정일', undefined].map(p => cyc('2026-12-15', p, '2026-12-30')).join(), Array(4).fill('12-15~12-31*').join());
  eq('주기: 매주 월요일(예전 계약서도 글에서 추론) → 화~월', cyc('2026-12-15', '매주 월요일 지급', '2026-12-30'), '12-15~12-21 12-22~12-28 12-29~01-04*');
  eq('주기: 매주 요일 모름 → 입사일부터 7일', cyc('2026-12-16', '협의', '2026-12-30', { payCycle: 'weekly' }), '12-16~12-22 12-23~12-29 12-30~01-05*');
  eq('주기: 격주 월요일', cyc('2026-12-10', '격주 월요일 지급', '2026-12-30'), '12-10~12-14 12-15~12-28 12-29~01-11*');
  eq('주기: 격주 요일 모름 → 14일', cyc('2026-12-10', '협의', '2026-12-30', { payCycle: 'biweekly' }), '12-10~12-23 12-24~01-06*');
  eq('주기: 월급제는 늘 매월', cyc('2026-12-15', '매주 월요일 지급', '2026-12-30', { wageType: 'monthly', payCycle: 'weekly' }), '12-15~12-31*');
  eq('주기: 계약 없음 · 입사 전 → 달력 월 6개월', world({}).cyc() + '|' + cyc('2027-01-04', '매월 10일', '2026-12-30'), Array(2).fill('07-01~07-31 08-01~08-31 09-01~09-30 10-01~10-31 11-01~11-30 12-01~12-31*').join('|'));
  eq('주기: 입사일은 가장 이른 서명 계약서 · 지급일은 최근 계약서', world({ contracts: [{ startDate: '2026-12-01', payDay: '매월 20일', createdAt: '2' }, { startDate: '2026-11-05', payDay: '매월 10일', createdAt: '1' }, { startDate: '2026-01-01', isStaffSigned: false, createdAt: '0' }] }).cyc(), '11-05~11-20 11-21~12-20 12-21~01-20*');

  const mon = { startDate: '2026-12-15', wageType: 'monthly', monthlyBasePay: 3000000, payDay: '매월 말일 지급' }, gen = (from, to, c = {}, staff = {}) => world({ contracts: [{ ...mon, ...c }], staff }).gen('s1', from, to);
  eq('월급제 12.15 입사 300만: 17일분 · 달 전체로 정산해도 같음 · 입사 전 0원', [['2026-12-15', '2026-12-31'], ['2026-12-01', '2026-12-31'], ['2026-12-01', '2026-12-10']].map(([a, b]) => gen(a, b).totalPay).join(), '1645161,1645161,0');
  ok('월급제: 입사 전 기간은 5인 이상 추가수당도 0 · 안내', (d => d.totalPay === 0 && d.basePay === 0 && d.extraPay === 0 && /겹치지 않아/.test(d.payslipNote))(gen('2026-12-01', '2026-12-10', { companyType: 'over5' })));
  eq('월급제: 퇴사일 뒤 제외 · 온전한 달은 전액 · 기간 없으면 전액', [gen('2026-12-01', '2026-12-31', { startDate: '2026-01-01' }, { resignedAt: '2026-12-10' }), gen('2027-01-01', '2027-01-31'), gen('', '')].map(d => d.totalPay).join(), '967742,3000000,3000000');
  eq('월급제: 조건 변경 계약서가 있어도 입사일은 처음 계약서', world({ contracts: [{ ...mon, createdAt: '2' }, { ...mon, startDate: '2026-06-01', createdAt: '1' }] }).gen('s1', '2026-12-01', '2026-12-31').totalPay + '', '3000000');

  const rec = (day, minutes = 60, pay = 10320, staffId = 's1') => ({ staffId, startTime: day + 'T10:00', minutes, pay }), hourly = { startDate: '2026-10-15', payDay: '매월 10일 지급', wage: 10320 };
  const slip = (id, periodStart, periodEnd) => ({ id, periodStart, periodEnd, payload: { netPay: 777000, records: [{ startTime: periodEnd + 'T10:00', minutes: 90 }, { startTime: periodEnd + 'T15:00', minutes: 30 }] } });
  let hw = world({ contracts: [hourly], records: [rec('2026-12-11', 120, 1234567), rec('2026-12-11', 30, 0), rec('2026-12-30'), rec('2026-12-10'), rec('2026-11-01'), rec('2026-12-12', 60, 9, 's2'), {}] });
  x = hw.show(0);
  ok('카드: 현재 주기 · 같은 날 두 번 = 1일 · 본인 것만', x.range === '12.11 ~ 1.10' && x.sub === '3번째 달 · 매월 10일 지급' && x.days === '2일' && x.hrs === '3시간 30분' && x.pay === '1,244,887원' && x.cap === '지금까지 쌓인 예상 급여 세전' && x.prev && !x.next && !x.back && x.fine && x.note === '시급 10,320원 기준', x);
  x = hw.show(1); ok('카드: ‹ 지난 주기', x.range === '11.11 ~ 12.10' && x.days === '1일' && x.cap === '예상 급여 세전' && x.next && x.back, x);
  x = hw.show(1); ok('카드: 첫 주기는 입사일부터 · ‹ 막힘', x.range === '10.15 ~ 11.10' && !x.prev && hw.show(1).range === x.range, x);
  ok('카드: [이번 주기로]', hw.show(0).range === '12.11 ~ 1.10');
  x = world({ contracts: [hourly], records: [rec('2026-12-30')], today: '2027-01-11' }).show(0);
  ok('카드: 급여일 다음 날 0원 · 0일로 새로 시작', x.range === '1.11 ~ 2.10' && x.pay === '0원' && x.days === '0일' && x.hrs === '0시간 0분', x);
  hw = world({ contracts: [hourly], records: [rec('2026-12-15')], slips: [slip('a', '2026-11-01', '2026-11-30'), slip('b', '2026-11-11', '2026-12-10'), slip('c', '2026-10-01', '2026-10-31'), slip('d', '2026-12-01', '2026-12-29')] });
  x = hw.show(0); ok('카드: 기간이 다른 명세서가 현재 주기를 가리지 않음', x.slip === '' && x.days === '1일' && x.fine, x);
  x = hw.show(1); ok('카드: 기간이 같은 확정 명세서 우선 · 명세서의 금액·일수·시간', x.slip === 'b' && x.cap === '확정 · 실수령' && x.pay === '777,000원' && x.days === '1일' && x.hrs === '2시간 0분' && x.note === '사장님 명세서 11.11 ~ 12.10' && !x.fine, x);
  x = hw.show(1); ok('카드: 끝나는 날이 주기 안이면 확정', x.slip === 'c' && x.note === '사장님 명세서 10.1 ~ 10.31', x);
  x = world({ contracts: [{ ...mon, startDate: '2026-12-01' }], today: '2026-12-10' }).show(0);
  ok('카드: 월급제 현재 주기는 오늘까지만', x.pay === '967,742원' && x.note === '월급제 · 일할 계산', x);
  ok('카드: 예상 금액 안내 · 저장하지 않음', one('출퇴근 기록 기준 예상 금액 · 확정은 사장님이 보낸 명세서 기준') && !/getDBRef|payslipList/.test(cut('function soloEstNote(', '// 큰 [⏰ 출근]')));
  ok('계약서: 지급 주기 칸 · 저장 · 월급제는 매월만', one('id="contractPayCycle"') && one('                payCycle,\n') && html.includes("wageType === 'monthly' && payCycle !== 'monthly'") && html.includes('payWord && payWord !== payCycle'));

  // V53.13 최저시급 연도별 값 · 시급 변경 계약과 주휴수당
  const mw = new Function('getKstParts', minWageSrc + '; return getMinimumWage;')(() => ({ year: 2027 }));
  ok('최저시급: 올해 = 2027년 10,700원 · 2026년은 10,320원 그대로', mw().wage === 10700 && mw(2026).wage === 10320 && mw(2028).year === 2027);
  ok('새 직원 시급 칸·체험 시급도 올해 값', one('id="newStaffWage" value="10700"') && one('const DEMO_WAGE = 10700;'));
  const weekly = (contracts, from, to) => {
    const list = contracts.map(c => ({ staffId: 's1', isStaffSigned: true, scheduleDays: ['월', '화', '수', '목', '금'], dailyHours: 8, createdAt: c.startDate, ...c })), recs = [];
    for (let d = Date.UTC(2026, 10, 30, 12); d < Date.UTC(2027, 0, 16); d += 864e5) { const t = new Date(d); if (t.getUTCDay() % 6) recs.push({ staffId: 's1', startTime: t.toISOString().slice(0, 10) + 'T10:00' }); }
    const fn = new Function('contractList', 'getRecordMinutes', [cut('function getLatestStaffContract(', 'function renderStaffContractHistory('), cut('function parseWorkDays(', 'function formatWorkDays('), cut('function getHireContract(', '/* ===== V53.12 급여 주기'),
      minWageSrc, cut('// 계약서 한 건에서', '// 월급제 계약상 예정')].join('\n') + '; return calculateWeeklyAllowance;')(list, () => 480), last = list.at(-1);
    return fn(recs, last.wage, last, from, to);
  };
  const c26 = { startDate: '2026-06-01', wage: 10320 }, c27 = { startDate: '2027-01-01', wage: 10700 }, DEC = ['2026-12-01', '2026-12-31'], JANU = ['2027-01-01', '2027-01-16'];
  ok('주휴: 새 시급 계약을 맺어도 12월은 그대로(4주 × 8시간 × 10,320)', weekly([c26], ...DEC) === 330240 && weekly([c26, c27], ...DEC) === 330240, weekly([c26, c27], ...DEC));
  ok('주휴: 해가 걸친 주(1/3 주휴일)부터 새 시급', weekly([c26, c27], ...JANU) === 2 * 8 * 10700, weekly([c26, c27], ...JANU));
  ok('주휴: 계약을 늦게 써도 시작일 기준', weekly([c26, { ...c27, createdAt: '2027-01-10' }], ...JANU) === 2 * 8 * 10700);
  ok('주휴: 진짜 입사 첫 주(주 중간 입사)는 그대로 제외', weekly([{ startDate: '2026-12-02', wage: 10320 }], ...DEC) === 3 * 8 * 10320);

  // V53.13 최저시급 미달 자동 인상 · 첫 접속 알림: 화면 파일의 계산·알림 함수를 그대로 실행
  const raiseWorld = ({ role = 'admin', id = 's1', staffs = [{ id: 's1', name: '민수', wage: 10320 }], contracts = [], records = [], today = '2027-01-02', store = {} }) => {
    const els = {}, el = k => els[k] = els[k] || { textContent: '', cls: ['hidden'], classList: { replace(a, b) { const c = els[k].cls, i = c.indexOf(a); if (i >= 0) c[i] = b; } } };
    const env = { document: { getElementById: el }, localStorage: { getItem: k => store[k] || null, setItem: (k, x) => { store[k] = x; } }, isStaffDemoMode: false, isResigned: s => !!s.resignedAt, getKstDateKey: () => today, getKstParts: () => ({ year: Number(today.slice(0, 4)) }),
      currentUser: { role, id, uid: 'u-' + role + id, wage: (staffs.find(s => s.id === id) || {}).wage }, staffList: staffs, contractList: contracts.map(c => ({ staffId: 's1', isStaffSigned: true, startDate: '2026-06-01', createdAt: '1', scheduleDays: ['월', '화', '수', '목', '금'], dailyHours: 8, ...c })), attendanceList: records, leaveList: [], storeLocalGet: () => '' };
    const src = [minWageSrc, cut('function calculateDetailedWork(', 'function renderAdminStaffSelectOptions('), cut('function isRecordInDateRange(', '// 월급제 계약상 예정'), cut('function getLatestStaffContract(', 'function renderStaffContractHistory('), cut('function getStaffEffectiveTerms(', 'function formatWorkDays('),
      cut('function getHireContract(', '/* ===== V53.12 급여 주기'), cut('function generatePayslipDataByPeriod(', 'function openAdminPayslipModal('), cut('let minWageNoticeSeen', 'function resetStaffWageSyncSession(')].join('\n');
    const f = new Function(...Object.keys(env), src + '\nreturn { terms: getStaffEffectiveTerms, pay: getRecordPay, base: getRecordBasePay, extra: getRecordExtraPay, gen: generatePayslipDataByPeriod, notice: showMinWageNotice, close: closeMinWageNotice, work: calculateDetailedWork };')(...Object.values(env));
    return { ...f, store, open: () => el('minWageNoticeModal').cls[0] === 'flex', body: () => el('minWageNoticeBody').textContent, title: () => el('minWageNoticeTitle').textContent };
  };
  const calc = raiseWorld({}).work, day = (date, wage = 10320, end = '19:00', extraOn = false) => { const w = calc(`${date}T10:00`, `${date}T${end}`, 60, extraOn, wage); return { staffId: 's1', startTime: `${date}T10:00`, endTime: `${date}T${end}`, breakOption: 60, breakMinutes: 60, isExtraPayChecked: extraOn, wageAtTime: wage, minutes: w.minutes, basePay: w.basePay, extraPay: w.extraPay, pay: w.totalPay }; };
  const weekdays = (from, to, wage) => { const out = []; for (let d = Date.parse(from + 'T12:00Z'); d <= Date.parse(to + 'T12:00Z'); d += 864e5) if (new Date(d).getUTCDay() % 6) out.push(day(new Date(d).toISOString().slice(0, 10), wage)); return out; };
  let rw = raiseWorld({ contracts: [{ wage: 10320 }] });
  eq('인상: 10,320원 계약은 2026년 근무 그대로 · 2027년 근무부터 10,700원', [rw.terms({ id: 's1' }, '2026-12-31').wage, rw.terms({ id: 's1' }, '2027-01-01').wage, rw.terms({ id: 's1' }).baseWage].join(), '10320,10700,10320');
  eq('인상: 10,700원·12,000원은 그대로 · 월급제 통상시급은 건드리지 않음', [{ wage: 10700 }, { wage: 12000 }, { wage: 10320, wageType: 'monthly' }].map(c => raiseWorld({ contracts: [c] }).terms({ id: 's1' }).wage).join(), '10700,12000,10320');
  eq('인상: 계약서 없는 직원은 설정 시급으로 판단', String(raiseWorld({}).terms({ id: 's1', wage: 10320 }).wage), '10700');
  const janOld = day('2027-01-01', 10320, '23:30', true), janNew = day('2027-01-01', 10700, '23:30', true), before = JSON.stringify(janOld);
  ok('인상: 예전 시급으로 찍힌 1월 1일 기록도 새 시급(가산 포함)으로 · 원본 기록은 그대로 · 두 번 읽어도 같음', [1, 2].every(() => rw.pay(janOld) === janNew.pay && rw.base(janOld) === janNew.basePay && rw.extra(janOld) === janNew.extraPay) && JSON.stringify(janOld) === before && janNew.extraPay > 0);
  ok('인상: 2026년 기록·이미 높은 기록은 그대로', rw.pay(day('2026-12-31')) === 82560 && rw.pay(day('2027-01-04', 12000)) === 96000);
  const recs = [...weekdays('2026-11-30', '2026-12-31', 10320), ...weekdays('2027-01-01', '2027-01-31', 10320)];
  const slipOf = (contracts, from, to) => raiseWorld({ contracts, records: recs, today: '2027-02-01' }).gen('s1', from, to);
  x = slipOf([{ wage: 10320 }], '2026-12-01', '2026-12-31');
  eq('명세서: 2월에 뽑아도 12월은 10,320원(23일 + 주휴 4주)', [x.wage, x.basePay, x.allowancePay, x.payslipNote].join(), [10320, 23 * 82560, 4 * 82560, ''].join());
  x = slipOf([{ wage: 10320 }], '2027-01-01', '2027-01-31');
  eq('명세서: 1월은 10,700원(21일 + 주휴 5주)', [x.wage, x.basePay, x.allowancePay].join(), [10700, 21 * 85600, 5 * 85600].join());
  x = slipOf([{ wage: 10320 }], '2026-12-11', '2027-01-10');
  ok('명세서: 해를 걸친 급여 주기는 날짜별로 나눠 계산 · 안내', x.basePay === 15 * 82560 + 6 * 85600 && x.allowancePay === 3 * 82560 + 2 * 85600 && x.payslipNote.includes('2026년 근무는 시급 10,320원, 2027년 근무는 10,700원'), [x.basePay, x.allowancePay, x.payslipNote]);
  x = slipOf([{ wage: 10320 }, { wage: 10700, startDate: '2027-01-01', createdAt: '2' }], '2026-12-01', '2026-12-31');
  eq('명세서: 새 계약을 맺은 뒤에도 12월 그대로', [x.wage, x.allowancePay].join(), [10320, 4 * 82560].join());

  const team = { staffs: [{ id: 's1', name: '민수', wage: 10320 }, { id: 's2', name: '지은', wage: 11000 }, { id: 's3', name: '퇴사한', wage: 10320, resignedAt: '2026-12-01' }, { id: 's4', name: '월급이', wage: 10320 }], contracts: [{ wage: 10320 }, { staffId: 's2', wage: 11000 }, { staffId: 's4', wageType: 'monthly', wage: 10320, monthlyBasePay: 2156880, monthlyOrdinaryHours: 209 }] };
  rw = raiseWorld(team); rw.notice();
  ok('알림(사장님): 바뀌는 사람만 이름·금액 · 월급제는 확인 안내 · 퇴사자 제외', rw.open() && rw.title() === '2027년 최저시급은 10,700원이에요' && rw.body().includes('바뀌는 알바생 1명\n민수: 10,320원 → 10,700원') && /확인해 주세요: 월급이$/.test(rw.body()) && !/지은|퇴사한/.test(rw.body()), rw.body());
  rw.close(); rw.notice(); ok('알림: 확인하면 다시 안 뜸', !rw.open() && Object.keys(rw.store).length === 1);
  const again = raiseWorld({ ...team, store: rw.store }); again.notice(); ok('알림: 다음 접속에도 안 뜸', !again.open());
  rw = raiseWorld({ ...team, role: 'staff', store: rw.store }); rw.notice();
  ok('알림(직원): 따로 한 번 · 본인 시급만', rw.open() && rw.body().endsWith('내 시급: 10,320원 → 10,700원') && !/민수|지은|월급이/.test(rw.body()), rw.body());
  rw = raiseWorld({ ...team, role: 'staff', id: 's2' }); rw.notice(); ok('알림(직원): 이미 높으면 그대로라고 안내', rw.body().endsWith('내 시급: 11,000원 (그대로)'), rw.body());
  rw = raiseWorld({ ...team, today: '2026-12-31' }); rw.notice(); ok('알림: 2026년에는 안 뜸', !rw.open());

  // V53.14 4대보험 요율: 급여 기간의 연도로 고르고, 보낸 명세서는 그때 요율로 표시
  const ins = (() => {
    const els = {}, el = id => els[id] = els[id] || { textContent: '', previousElementSibling: { textContent: '' } };
    const f = new Function('window', 'document', 'lookupWageTax', cut('const INSURANCE_RATES', '/* 근로소득 간이세액표') + cut('const cut10 =', 'function checkInsuranceWarning(') + cut('function renderDeductionsDOM(', '// 월급제 계약: 정산기간')
      + '\nreturn { calc: calculateDeductions, render: renderDeductionsDOM };')({}, { getElementById: el }, () => 0);
    return { ...f, show: d => { f.render({ deductions: d, netPay: 0 }); return ['NP', 'HI', 'LTC', 'EI'].map(k => el('psDed' + k).previousElementSibling.textContent.split('× ')[1]).join() + ' ' + el('psDedFootnote').textContent.match(/(\d{4})년 요율/)[1]; } };
  })();
  const insC = { insNP: true, insHI: true, insEI: true, taxType: 'none' }, insOf = (end, gross = 2000000) => { const d = ins.calc(insC, gross, 0, end); return [d.np, d.hi, d.ltc, d.ei, d.employeeTotal, d.employer.np, d.employer.ei].join(); };
  eq('4대보험: 12월 200만원은 2026년 요율 그대로', insOf('2026-12-31'), '95000,71900,9440,18000,194340,95000,23000');
  eq('4대보험: 1월 200만원은 2027년 요율', insOf('2027-01-31'), '100000,71900,9990,20000,201890,100000,25000');
  eq('4대보험: 해를 걸친 기간은 끝나는 날 · 모르는 해는 가장 가까운 요율', [insOf('2027-01-10') === insOf('2027-01-31'), insOf('2028-01-31') === insOf('2027-01-31'), insOf('2025-12-31') === insOf('2026-12-31')].join(), 'true,true,true');
  eq('4대보험: 가입 안 한 직원은 0원', ins.calc({ taxType: 'none' }, 2000000, 0, '2027-01-31').employeeTotal, 0);
  const dec = ins.calc(insC, 2000000, 0, '2026-12-31'), { rateYear, ...sentBefore } = dec;
  eq('4대보험: 명세서 표시도 그 해 요율', ins.show(ins.calc(insC, 2000000, 0, '2027-01-31')), '5%,3.595%,13.9%,1% 2027');
  eq('4대보험: 12월 명세서·예전에 보낸 명세서는 2026년 표시', [ins.show(dec), ins.show(sentBefore)].join(' / '), '4.75%,3.595%,13.14%,0.9% 2026 / 4.75%,3.595%,13.14%,0.9% 2026');
  ok('4대보험: 급여 계산이 정산기간 끝나는 날을 넘김', one('calculateDeductions(c, d.grossPay, mealFree, d.endDate)'));

  const v = JSON.parse(fs.readFileSync(root + 'version.json', 'utf8')).version;
  ok('버전 세 곳 같음', one(`const APP_VERSION = '${v}';`) && one(`id="v50VerText">${v}<`), v);

  console.log(fail ? fail + '개 실패' : '모두 통과'); process.exit(fail ? 1 : 0);
})();
