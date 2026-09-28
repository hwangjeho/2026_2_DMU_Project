/* 로그인 / 회원가입 화면 */
const Auth = (() => {
  const screen = $('#auth-screen');
  const forms = { login: $('#login-form'), signup: $('#signup-form') };
  const tabs = $$('[data-auth-tab]');
  const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  function show() {
    screen.hidden = false;
    $('#demo-notice').hidden = Api.mode !== 'demo';
    if (Api.bootError) setMessage(forms.login, Api.bootError);
    if (!isMobileLayout()) forms.login.email.focus();
  }

  function hide() {
    screen.hidden = true;
    Object.values(forms).forEach((form) => { form.reset(); setMessage(form, ''); });
    switchTab('login', { focus: false });
  }

  function switchTab(name, { focus = true } = {}) {
    tabs.forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.authTab === name)));
    Object.entries(forms).forEach(([key, form]) => { form.hidden = key !== name; });
    if (focus) forms[name].querySelector('input').focus();
  }

  function setMessage(form, text, type = 'error') {
    const el = form.querySelector('.form-msg');
    el.textContent = text;
    el.classList.toggle('is-success', type === 'success');
  }

  // 비밀번호를 뺀 값은 앞뒤 공백을 지웁니다
  function readForm(form) {
    return Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, key.startsWith('password') ? value : value.trim()]));
  }

  // 제출 중에는 버튼을 막고, 실패하면 오류 문구를 폼 아래에 표시
  async function submit(form, action) {
    const button = form.querySelector('[type="submit"]');
    const label = button.textContent;
    button.disabled = true;
    button.textContent = '잠시만요…';
    setMessage(form, '');
    try {
      await action();
    } catch (error) {
      setMessage(form, error.message);
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  }

  tabs.forEach((tab) => tab.addEventListener('click', () => switchTab(tab.dataset.authTab)));

  forms.login.addEventListener('submit', (e) => {
    e.preventDefault();
    const { email, password } = readForm(forms.login);
    if (!email || !password) return setMessage(forms.login, '이메일과 비밀번호를 입력해 주세요.');
    // 성공하면 Api.auth.onChange가 알아서 데스크탑 화면으로 바꿉니다 (main.js)
    submit(forms.login, () => Api.auth.signIn({ email, password }));
  });

  forms.signup.addEventListener('submit', (e) => {
    e.preventDefault();
    const { username, email, password, passwordConfirm } = readForm(forms.signup);
    const problem =
      username.length < 2 || username.length > 20 ? '닉네임은 2~20자로 입력해 주세요.'
      : !isEmail(email) ? '올바른 이메일 주소를 입력해 주세요.'
      : password.length < 6 ? '비밀번호는 6자 이상이어야 해요.'
      : password !== passwordConfirm ? '비밀번호가 서로 달라요.'
      : '';
    if (problem) return setMessage(forms.signup, problem);

    submit(forms.signup, async () => {
      const { needsConfirm } = await Api.auth.signUp({ email, password, username });
      if (!needsConfirm) return; // 바로 로그인됨
      forms.signup.reset();
      switchTab('login');
      forms.login.email.value = email;
      forms.login.password.focus();
      setMessage(forms.login, '가입 완료! 메일함의 인증 링크를 누른 뒤 로그인해 주세요.', 'success');
    });
  });

  return { show, hide };
})();
