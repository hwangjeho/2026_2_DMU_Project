const RESERVED = ['admin', 'administrator', 'root', 'system', 'support', 'help', 'master', 'manager', 'operator',
  'staff', 'official', 'null', 'undefined', 'test', '운영자', '관리자', '운영진', '공식', '냉장고퍼먹기'];
const isReserved = (v) => RESERVED.includes(v.trim().toLowerCase());

const RULES = {
  fullName: {
    help: '실명 2~20자 (한글 또는 영문)',
    check: (v) => (!v ? '이름을 적어 주세요.'
      : !/^[가-힣a-zA-Z]+( [가-힣a-zA-Z]+)*$/.test(v) ? '이름은 한글이나 영문만 쓸 수 있어요.'
      : v.length < 2 || v.length > 20 ? '이름은 2~20자로 적어 주세요.' : ''),
  },
  nickname: {
    help: '다른 사람에게 보이는 이름. 2~12자, 한글 · 영문 · 숫자 · _',
    check: (v) => (!v ? '닉네임을 적어 주세요.'
      : !/^[가-힣a-zA-Z0-9_]+$/.test(v) ? '닉네임은 한글, 영문, 숫자, _만 쓸 수 있어요. (띄어쓰기 불가)'
      : v.length < 2 || v.length > 12 ? '닉네임은 2~12자로 적어 주세요.'
      : isReserved(v) ? '쓸 수 없는 닉네임이에요.' : ''),
  },
  username: {
    help: '로그인할 때 쓰는 아이디. 영문 소문자로 시작, 4~16자 (소문자 · 숫자 · _). 가입 후 바꿀 수 없어요.',
    check: (v) => (!v ? '아이디를 적어 주세요.'
      : /[A-Z]/.test(v) ? '아이디는 영문 소문자로 적어 주세요.'
      : !/^[a-z]/.test(v) ? '아이디는 영문 소문자로 시작해야 해요.'
      : !/^[a-z][a-z0-9_]*$/.test(v) ? '아이디는 영문 소문자, 숫자, _만 쓸 수 있어요.'
      : v.length < 4 || v.length > 16 ? '아이디는 4~16자로 적어 주세요.'
      : isReserved(v) ? '쓸 수 없는 아이디예요.' : ''),
  },
  email: {
    help: '가입 확인과 비밀번호 찾기에 써요. 다른 사람에게 공개되지 않아요.',
    check: (v) => (!v ? '이메일을 적어 주세요.'
      : v.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '이메일 주소를 확인해 주세요.' : ''),
  },
};

function passwordChecks(pw, { username = '', email = '' } = {}) {
  const local = email.split('@')[0].toLowerCase();
  const lower = pw.toLowerCase();
  return [
    { ok: pw.length >= 8 && pw.length <= 64, text: '8~64자' },
    { ok: /[A-Z]/.test(pw), text: '영문 대문자' },
    { ok: /[a-z]/.test(pw), text: '영문 소문자' },
    { ok: /\d/.test(pw), text: '숫자' },
    { ok: /[^a-zA-Z0-9\s]/.test(pw), text: '특수문자' },
    { ok: !!pw && !/\s/.test(pw) && !/(.)\1\1/.test(pw), text: '공백 · 같은 문자 3번 연속 없음' },
    { ok: !!pw && !(username.length >= 4 && lower.includes(username.toLowerCase())) && !(local.length >= 4 && lower.includes(local)), text: '아이디 · 이메일이 들어가지 않음' },
  ];
}

const authDialog = $('#auth-dialog');
const authForm = $('#auth-form');
const auth = { mode: 'signin', touched: new Set(), taken: { username: '', nickname: '' }, checking: {} };

const MODES = {
  signin: { title: '로그인', submit: '로그인', switch: '계정이 없나요? <b>회원가입</b>' },
  signup: { title: '회원가입', submit: '가입하기', switch: '이미 계정이 있나요? <b>로그인</b>' },
  profile: { title: '회원 정보 완성', submit: '저장하기', switch: '' },
  account: { title: '내 정보', submit: '탈퇴하기', switch: '' },
  forgot: { title: '비밀번호 찾기', submit: '재설정 메일 보내기', switch: '로그인으로 돌아가기' },
  reset: { title: '새 비밀번호 설정', submit: '비밀번호 바꾸기', switch: '' },
};

// 바깥을 눌러도 닫히지 않는 창 (적던 내용이 사라지지 않게)
const STICKY_MODES = ['signup', 'profile', 'reset'];

// 작성 중인 회원가입 · 정보 완성 내용 (비밀번호는 저장하지 않음). 이 탭을 닫으면 사라짐
const DRAFT_KEY = 'fridge:auth-draft';
const DRAFT_FIELDS = ['fullName', 'nickname', 'username', 'email'];
const DRAFT_CHECKS = ['agreeAge', 'agreeTerms', 'agreePrivacy'];

function readDrafts() {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveDraft() {
  if (auth.mode !== 'signup' && auth.mode !== 'profile') return;
  const all = readDrafts();
  all[auth.mode] = {
    ...Object.fromEntries(DRAFT_FIELDS.map((n) => [n, val(n)])),
    ...Object.fromEntries(DRAFT_CHECKS.map((n) => [n, Boolean(authForm.querySelector(`[name="${n}"]`)?.checked)])),
  };
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(all));
  } catch {}
}

function clearDraft(mode) {
  const all = readDrafts();
  delete all[mode];
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(all));
  } catch {}
}

function restoreDraft() {
  const d = readDrafts()[auth.mode];
  if (!d) return;
  DRAFT_FIELDS.forEach((n) => {
    const input = authForm.querySelector(`[name="${n}"]`);
    if (!input || !d[n]) return;
    input.value = d[n];
    auth.touched.add(n);
    if (n === 'username' || n === 'nickname') checkTaken(n);
    else showField(n);
  });
  DRAFT_CHECKS.forEach((n) => {
    const box = authForm.querySelector(`[name="${n}"]`);
    if (box) box.checked = Boolean(d[n]);
  });
  syncAgreeAll();
  renderPwRules();
}

const isDirty = () => [...authForm.querySelectorAll('input:not([type="checkbox"])')].some((i) => i.value.trim());

function accountHTML(message) {
  const p = Store.profile;
  const row = (k, v) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`;
  return `
    <button type="button" class="btn-icon dialog-close" data-close aria-label="닫기">${icon('x')}</button>
    <h2 id="auth-title">내 정보</h2>
    <dl class="account-info">
      ${p ? row('닉네임', p.nickname) + row('아이디', p.username) + row('이름', p.full_name) : ''}
      ${row('이메일', Store.user?.email || '')}
    </dl>
    <button type="button" class="btn btn-ghost btn-block" data-action="logout">${icon('sign-out')}로그아웃</button>
    <details class="danger-zone" ${message ? 'open' : ''}>
      <summary>${icon('warning')}회원 탈퇴</summary>
      <p>탈퇴하면 아래 정보가 <b>바로 모두 지워지고 되돌릴 수 없어요.</b></p>
      <ul class="danger-list">
        <li>회원 정보 (이름, 닉네임, 아이디, 이메일)</li>
        <li>즐겨찾기</li>
        <li>내가 올린 레시피와 그 레시피가 받은 추천</li>
        <li>내가 쓴 후기와 후기 사진, 내가 누른 추천</li>
      </ul>
      ${fieldHTML('password', '비밀번호 확인', { type: 'password', autocomplete: 'current-password', maxlength: 72, extra: eyeButton('password') })}
      <label class="consent"><input type="checkbox" name="clearLocal" checked /><span>이 기기에 남은 요리 기록 · 장보기 목록 · 식단도 지우기</span></label>
      <label class="consent"><input type="checkbox" name="confirmDelete" /><span>위 내용을 확인했고, 탈퇴할게요</span></label>
      <p id="auth-msg" class="auth-msg" role="alert">${esc(message)}</p>
      <button type="submit" id="auth-submit" class="btn btn-danger btn-block">탈퇴하기</button>
    </details>`;
}

/* ================= 화면 ================= */
function fieldHTML(id, label, { type = 'text', autocomplete = 'off', help = '', maxlength = '', extra = '' } = {}) {
  return `
    <div class="field" data-field="${id}">
      <label for="auth-${id}">${label}</label>
      <div class="field-control">
        <input id="auth-${id}" name="${id}" type="${type}" autocomplete="${autocomplete}" ${maxlength ? `maxlength="${maxlength}"` : ''}
          aria-describedby="auth-${id}-msg" spellcheck="false" autocapitalize="off" />
        ${extra}
      </div>
      <p id="auth-${id}-msg" class="field-help" data-help="${esc(help)}">${esc(help)}</p>
    </div>`;
}

const eyeButton = (id) => `<button type="button" class="field-eye" data-auth="toggle-pw" data-target="auth-${id}" aria-label="비밀번호 보기" aria-pressed="false">${icon('eye')}</button>`;

function renderAuthForm(message = '') {
  const m = MODES[auth.mode];
  auth.touched.clear();
  auth.taken = { username: '', nickname: '' };
  if (auth.mode === 'account') {
    authForm.innerHTML = accountHTML(message);
    return;
  }
  const signin = auth.mode === 'signin';
  const signup = auth.mode === 'signup';
  const newPassword = `
        ${fieldHTML('password', auth.mode === 'reset' ? '새 비밀번호' : '비밀번호', { type: 'password', autocomplete: 'new-password', maxlength: 64, extra: eyeButton('password') })}
        <ul id="auth-pw-rules" class="pw-rules" aria-label="비밀번호 조건"></ul>
        ${fieldHTML('password2', auth.mode === 'reset' ? '새 비밀번호 확인' : '비밀번호 확인', { type: 'password', autocomplete: 'new-password', maxlength: 64, extra: eyeButton('password2') })}`;
  authForm.innerHTML = `
    <button type="button" class="btn-icon dialog-close" data-close aria-label="닫기">${icon('x')}</button>
    <h2 id="auth-title">${m.title}</h2>
    ${auth.mode === 'profile' ? '<p class="auth-lead">아이디로 로그인하고 닉네임으로 활동하려면 아래 정보를 한 번만 채워 주세요.</p>' : ''}
    ${auth.mode === 'forgot' ? `
      <p class="auth-lead">가입한 아이디나 이메일을 적으면, 가입할 때 쓴 이메일로 비밀번호를 다시 정하는 링크를 보내 드려요.</p>
      ${fieldHTML('identifier', '아이디 또는 이메일', { autocomplete: 'username', maxlength: 254 })}
    ` : auth.mode === 'reset' ? `
      <p class="auth-lead">${esc(Store.user?.email || '')} 계정의 새 비밀번호를 정해 주세요. 가입할 때와 같은 조건이에요.</p>
      ${newPassword}
    ` : signin ? `
      ${fieldHTML('identifier', '아이디 또는 이메일', { autocomplete: 'username', maxlength: 254 })}
      ${fieldHTML('password', '비밀번호', { type: 'password', autocomplete: 'current-password', maxlength: 72, extra: eyeButton('password') })}
      <button type="button" class="btn-link auth-forgot" data-auth="forgot">비밀번호를 잊었나요?</button>
    ` : `
      ${fieldHTML('fullName', '이름', { autocomplete: 'name', help: RULES.fullName.help, maxlength: 20 })}
      ${fieldHTML('nickname', '닉네임', { autocomplete: 'nickname', help: RULES.nickname.help, maxlength: 12 })}
      ${fieldHTML('username', '아이디', { autocomplete: 'username', help: RULES.username.help, maxlength: 16 })}
      ${signup ? `
        ${fieldHTML('email', '이메일', { type: 'email', autocomplete: 'email', help: RULES.email.help, maxlength: 254 })}
        ${newPassword}
      ` : ''}
      <fieldset class="consents">
        <legend class="visually-hidden">약관 동의</legend>
        <label class="consent consent-all"><input type="checkbox" data-auth="agree-all" /><span>모두 동의해요</span></label>
        <label class="consent"><input type="checkbox" name="agreeAge" /><span><b>[필수]</b> 만 14세 이상이에요</span></label>
        <label class="consent"><input type="checkbox" name="agreeTerms" /><span><b>[필수]</b> 이용약관에 동의해요 <a href="/terms" target="_blank" rel="noopener">내용 보기</a></span></label>
        <label class="consent"><input type="checkbox" name="agreePrivacy" /><span><b>[필수]</b> 개인정보 수집 · 이용에 동의해요 <a href="/privacy" target="_blank" rel="noopener">내용 보기</a></span></label>
      </fieldset>
    `}
    <p id="auth-msg" class="auth-msg" role="alert">${esc(message)}</p>
    <button type="submit" id="auth-submit" class="btn btn-primary btn-block">${m.submit}</button>
    ${m.switch ? `<button type="button" id="auth-switch" class="btn-link auth-switch" data-auth="switch">${m.switch}</button>` : ''}`;
  renderPwRules();
}

function openAuth(message = '', mode = 'signin') {
  auth.mode = mode;
  renderAuthForm(message);
  restoreDraft();
  if (!authDialog.open) authDialog.showModal();
  (mode === 'account' ? authForm.querySelector('[data-action="logout"]') : authForm.querySelector('input'))?.focus();
}

function val(name) {
  return authForm.querySelector(`[name="${name}"]`)?.value ?? '';
}

// 비밀번호에 들어가면 안 되는 아이디 · 이메일 (재설정할 때는 로그인한 계정의 것)
const pwContext = () => ({
  username: val('username') || Store.profile?.username || '',
  email: val('email') || (auth.mode === 'reset' ? Store.user?.email || '' : ''),
});

function renderPwRules() {
  const box = $('#auth-pw-rules');
  if (!box) return;
  const pw = val('password');
  box.innerHTML = passwordChecks(pw, pwContext())
    .map((c) => `<li class="${c.ok ? 'ok' : pw ? 'bad' : ''}">${icon(c.ok ? 'check-circle' : 'circle')}${c.text}</li>`).join('');
}

/* ================= 검사 ================= */
function fieldError(name) {
  const v = name === 'password' || name === 'password2' ? val(name) : val(name).trim();
  if (RULES[name]) {
    const e = RULES[name].check(v);
    if (e) return e;
    if ((name === 'username' || name === 'nickname') && auth.taken[name] && auth.taken[name] === v.toLowerCase()) {
      return name === 'username' ? '이미 쓰이고 있는 아이디예요.' : '이미 쓰이고 있는 닉네임이에요.';
    }
    return '';
  }
  if (name === 'password') {
    if (auth.mode !== 'signup' && auth.mode !== 'reset') return v ? '' : '비밀번호를 적어 주세요.';
    return passwordChecks(v, pwContext()).every((c) => c.ok) ? '' : '비밀번호 조건을 모두 맞춰 주세요.';
  }
  if (name === 'password2') return !v ? '비밀번호를 한 번 더 적어 주세요.' : v !== val('password') ? '비밀번호가 서로 달라요.' : '';
  if (name === 'identifier') {
    const t = v.trim();
    return !t ? '아이디 또는 이메일을 적어 주세요.' : t.includes('@') ? RULES.email.check(t) : RULES.username.check(t.toLowerCase());
  }
  return '';
}

function showField(name, okText = '') {
  const box = authForm.querySelector(`[data-field="${name}"]`);
  if (!box) return '';
  const err = fieldError(name);
  const msg = box.querySelector('.field-help');
  const input = box.querySelector('input');
  const show = auth.touched.has(name);
  box.classList.toggle('is-error', Boolean(err) && show);
  box.classList.toggle('is-ok', !err && show && Boolean(okText));
  input.setAttribute('aria-invalid', String(Boolean(err) && show));
  msg.textContent = show && err ? err : show && okText ? okText : msg.dataset.help;
  return err;
}

async function checkTaken(name) {
  const v = val(name).trim();
  if (fieldError(name) || !v) return showField(name);
  const key = name === 'username' ? 'username' : 'nickname';
  const seq = (auth.checking[name] = (auth.checking[name] || 0) + 1);
  const res = await Store.checkAvailable({ [key]: name === 'username' ? v.toLowerCase() : v });
  if (seq !== auth.checking[name] || val(name).trim() !== v) return;
  if (res && res[key] === false) auth.taken[name] = v.toLowerCase();
  showField(name, res && res[key] ? (name === 'username' ? '쓸 수 있는 아이디예요.' : '쓸 수 있는 닉네임이에요.') : '');
}

const FIELDS = {
  signin: ['identifier', 'password'],
  signup: ['fullName', 'nickname', 'username', 'email', 'password', 'password2'],
  profile: ['fullName', 'nickname', 'username'],
  account: ['password'],
  forgot: ['identifier'],
  reset: ['password', 'password2'],
};

/* ================= 이벤트 ================= */
authForm.addEventListener('input', (e) => {
  const name = e.target.name;
  if (!name) return;
  $('#auth-msg').textContent = '';
  if (name === 'username') {
    const pos = e.target.selectionStart;
    e.target.value = e.target.value.toLowerCase();
    e.target.setSelectionRange(pos, pos);
  }
  if (['password', 'username', 'email'].includes(name)) {
    renderPwRules();
    if (auth.touched.has('password')) showField('password');
    if (auth.touched.has('password2')) showField('password2');
  }
  if (name === 'username' || name === 'nickname') auth.taken[name] = '';
  if (auth.touched.has(name)) showField(name);
  if (e.target.type === 'checkbox') syncAgreeAll();
  saveDraft();
});

authForm.addEventListener('focusout', (e) => {
  const name = e.target.name;
  if (!name || e.target.type === 'checkbox' || !e.target.value) return;
  auth.touched.add(name);
  if ((name === 'username' || name === 'nickname') && auth.mode !== 'signin') checkTaken(name);
  else showField(name);
});

function syncAgreeAll() {
  const all = authForm.querySelector('[data-auth="agree-all"]');
  if (!all) return;
  const boxes = [...authForm.querySelectorAll('.consent:not(.consent-all) input')];
  all.checked = boxes.every((b) => b.checked);
}

authForm.addEventListener('change', (e) => {
  if (e.target.matches('[data-auth="agree-all"]')) {
    authForm.querySelectorAll('.consent:not(.consent-all) input').forEach((b) => (b.checked = e.target.checked));
  } else if (e.target.type === 'checkbox') syncAgreeAll();
  saveDraft();
});

authForm.addEventListener('click', (e) => {
  const el = e.target.closest('[data-auth]');
  if (!el) return;
  if (el.dataset.auth === 'switch') {
    openAuth('', auth.mode === 'signin' ? 'signup' : 'signin');
  } else if (el.dataset.auth === 'forgot') {
    const id = val('identifier');
    openAuth('', 'forgot');
    authForm.querySelector('[name="identifier"]').value = id;
  } else if (el.dataset.auth === 'toggle-pw') {
    const input = $(`#${el.dataset.target}`);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    el.setAttribute('aria-pressed', String(show));
    el.setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 보기');
    el.innerHTML = icon(show ? 'eye-slash' : 'eye');
  }
});

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('#auth-msg');
  const fields = FIELDS[auth.mode];
  fields.forEach((f) => auth.touched.add(f));
  const bad = fields.filter((f) => showField(f));
  const first = bad[0];
  if (first) {
    msg.textContent = '입력한 내용을 확인해 주세요.';
    $(`#auth-${first}`).focus();
    return;
  }
  if (auth.mode === 'account' && !authForm.querySelector('[name="confirmDelete"]').checked) {
    msg.textContent = '탈퇴 내용을 확인했다고 체크해 주세요.';
    authForm.querySelector('[name="confirmDelete"]').focus();
    return;
  }
  if (auth.mode === 'signup' || auth.mode === 'profile') {
    const agreed = ['agreeAge', 'agreeTerms', 'agreePrivacy'].every((n) => authForm.querySelector(`[name="${n}"]`).checked);
    if (!agreed) {
      msg.textContent = '필수 항목에 동의해 주세요.';
      authForm.querySelector('.consent-all input').focus();
      return;
    }
    const res = await Store.checkAvailable({ username: val('username').trim().toLowerCase(), nickname: val('nickname').trim() });
    if (res) {
      if (res.username === false) auth.taken.username = val('username').trim().toLowerCase();
      if (res.nickname === false) auth.taken.nickname = val('nickname').trim().toLowerCase();
      const bad = ['nickname', 'username'].find((f) => showField(f));
      if (bad) {
        msg.textContent = '이미 쓰이고 있어요. 다른 것으로 바꿔 주세요.';
        $(`#auth-${bad}`).focus();
        return;
      }
    }
  }

  const submit = $('#auth-submit');
  submit.disabled = true;
  msg.textContent = '';
  msg.classList.remove('is-ok');
  try {
    if (auth.mode === 'forgot') {
      msg.textContent = await Store.requestPasswordReset(val('identifier'));
      msg.classList.add('is-ok');
    } else if (auth.mode === 'reset') {
      await Store.updatePassword(val('password'));
      authDialog.close();
      toast('비밀번호를 바꿨어요. 다음부터 새 비밀번호로 로그인해 주세요.');
    } else if (auth.mode === 'signin') {
      await Store.signIn(val('identifier'), val('password'));
      authDialog.close();
      toast('로그인했어요.');
    } else if (auth.mode === 'signup') {
      const loggedIn = await Store.signUp({
        email: val('email').trim(),
        password: val('password'),
        username: val('username').trim().toLowerCase(),
        nickname: val('nickname').trim(),
        fullName: val('fullName').trim(),
      });
      clearDraft('signup');
      if (loggedIn) {
        authDialog.close();
        toast(`${val('nickname').trim()} 님, 가입을 환영해요!`);
      } else {
        const id = val('username').trim().toLowerCase();
        openAuth('가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.', 'signin');
        authForm.querySelector('[name="identifier"]').value = id;
      }
    } else if (auth.mode === 'account') {
      await Store.deleteAccount(val('password'), { clearLocal: authForm.querySelector('[name="clearLocal"]').checked });
      authDialog.close();
      toast('탈퇴가 끝났어요. 그동안 이용해 주셔서 고마워요.');
      setTimeout(() => location.reload(), 2000);
    } else {
      await Store.completeProfile({
        username: val('username').trim().toLowerCase(),
        nickname: val('nickname').trim(),
        fullName: val('fullName').trim(),
      });
      clearDraft('profile');
      authDialog.close();
      toast('회원 정보를 저장했어요. 이제 아이디로도 로그인할 수 있어요.');
    }
  } catch (err) {
    msg.textContent = err.message;
  } finally {
    submit.disabled = false;
    const pw = authForm.querySelector('[name="password"]');
    if (pw && (auth.mode === 'signin' || auth.mode === 'account')) pw.value = '';
  }
});

authDialog.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]')) return authDialog.close();
  if (e.target !== authDialog) return;
  // 적던 회원가입 · 정보 완성 · 새 비밀번호 창은 바깥을 눌러도 닫지 않음 (닫기 버튼으로만)
  if (STICKY_MODES.includes(auth.mode) && isDirty()) {
    authForm.classList.remove('nudge');
    void authForm.offsetWidth;
    authForm.classList.add('nudge');
    return;
  }
  authDialog.close();
});

// 비밀번호 재설정 메일의 링크로 돌아왔을 때 · 링크가 만료됐을 때
function handleMailLink() {
  if (Store.isDemo) return;
  if (Store.user && Store.takeRecovery()) return openAuth('', 'reset');
  const err = Store.takeLinkError();
  if (err) openAuth(`${err} 비밀번호 찾기를 다시 하거나, 가입 인증이었다면 먼저 로그인해 보세요.`, 'signin');
}
Store.ready.then(handleMailLink);
Store.onAuthChange(handleMailLink);

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-action="account"]') && Store.user) openAuth('', 'account');
});
Store.onAuthChange(() => {
  if (!Store.user && authDialog.open && auth.mode === 'account') authDialog.close();
});

function promptProfile() {
  if (Store.isDemo || !Store.user || Store.profileState !== 'missing' || authDialog.open) return;
  openAuth('', 'profile');
}
Store.ready.then(promptProfile);
Store.onAuthChange(promptProfile);
