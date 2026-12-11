/* EscalaOff — aplicação (rotas, estado, telas). Depende de window.Engine. */
(function () {
  'use strict';

  const E = window.Engine;
  const STORAGE_KEY = 'escalaoff_state_v1';
  const THEME_KEY = 'offshore_theme';

  // ---------- Utilidades ----------

  const $ = (sel) => document.querySelector(sel);
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const today = () => E.startOfDay(new Date());
  const plural = (n, one, many) => `${n} ${Math.abs(n) === 1 ? one : many}`;

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const brlCents = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  // ---------- Classes reutilizadas ----------

  const C = {
    card: 'rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg grid grid-cols-1 gap-gutter-md',
    muted: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    strong: 'text-light-on-surface dark:text-dark-on-surface',
    primaryText: 'text-light-primary dark:text-dark-primary',
    divider: 'border-light-outline-variant dark:border-dark-outline-variant',
    row: 'flex items-center justify-between gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container',
    input: 'w-full rounded border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary focus:ring-light-primary dark:focus:border-dark-primary dark:focus:ring-dark-primary',
    label: 'grid grid-cols-1 gap-gutter-xs font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant',
    btnPrimary: 'inline-flex items-center justify-center gap-gutter-xs px-gutter-lg h-10 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-light-primary',
    btnOutline: 'inline-flex items-center justify-center gap-gutter-xs px-gutter-lg h-10 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-lg hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-state-change',
    btnIcon: 'inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change',
  };

  const STATUS = {
    EMBARCADO: {
      label: 'EMBARCADO',
      icon: 'sailing',
      badge: 'bg-light-embarcado-container dark:bg-dark-embarcado-container text-light-on-embarcado-container dark:text-dark-on-embarcado-container',
      solid: 'bg-light-embarcado dark:bg-dark-embarcado',
      text: 'text-light-embarcado dark:text-dark-embarcado',
    },
    FOLGA: {
      label: 'DE FOLGA',
      icon: 'beach_access',
      badge: 'bg-light-folga-container dark:bg-dark-folga-container text-light-on-folga-container dark:text-dark-on-folga-container',
      solid: 'bg-light-folga dark:bg-dark-folga',
      text: 'text-light-folga dark:text-dark-folga',
    },
    FERIAS: {
      label: 'FÉRIAS',
      icon: 'luggage',
      badge: 'bg-light-ferias-container dark:bg-dark-ferias-container text-light-on-ferias-container dark:text-dark-on-ferias-container',
      solid: 'bg-light-ferias dark:bg-dark-ferias',
      text: 'text-light-ferias dark:text-dark-ferias',
    },
    HOTEL: {
      label: 'HOTEL',
      icon: 'hotel',
      badge: 'bg-light-hotel-container dark:bg-dark-hotel-container text-light-on-hotel-container dark:text-dark-on-hotel-container',
      solid: 'bg-light-hotel dark:bg-dark-hotel',
      text: 'text-light-hotel dark:text-dark-hotel',
    },
  };

  const PRESET_REGIMES = ['14x14', '28x28', '21x21'];
  const CHECK_GROUPS = { docs: 'Documentos', mala: 'Mala', antes: 'Antes de sair' };
  const DEFAULT_CHECKLIST = [
    ['docs', 'Crachá / cartão de acesso'], ['docs', 'Documento com foto'], ['docs', 'ASO e certificados (CBSP, HUET…)'], ['docs', 'Confirmação do voo'],
    ['mala', 'Roupas para o embarque'], ['mala', 'Remédios de uso contínuo'], ['mala', 'Carregador e fones'], ['mala', 'Itens de higiene'],
    ['antes', 'Transporte até a base confirmado'], ['antes', 'Contas do mês pagas'], ['antes', 'Avisar a família do horário do voo'],
  ].map(([group, text], i) => ({ id: 'ck' + i, group, text }));
  const REM_DEFAULT = { on: false, embark: 3, disembark: 1, docs: 30, flights: true, tasks: true };

  // ---------- Estado ----------

  function demoState() {
    const t = today();
    const iso = (d) => E.toISO(d);
    const firstEmbark = E.addDays(t, -8); // hoje = 9º dia embarcado
    const sched = { firstEmbark, work: 14, off: 14 };
    const disembark = E.cycleSummary(t, sched).disembarkDate;
    const monthDay = (d) => iso(new Date(t.getFullYear(), t.getMonth(), Math.min(d, t.getDate())));
    return normalize({
      demo: true,
      profile: { name: 'Rafael Mendes', unit: 'P-74', base: 'Santos', firstEmbark: iso(firstEmbark), work: 14, off: 14 },
      tasks: [
        { id: uid(), title: 'Renovar exame periódico ASO', date: '', priority: 'alta', done: false },
        { id: uid(), title: 'Confirmar transfer aeroporto Macaé', date: iso(disembark), priority: 'media', done: false },
        { id: uid(), title: 'Separar documentos para o próximo embarque', date: iso(E.addDays(disembark, 10)), priority: 'baixa', done: false },
      ],
      courses: [
        { id: uid(), name: 'ASO', category: 'obrigatorio', expires: iso(E.addDays(t, 25)) },
        { id: uid(), name: 'NR-34', category: 'obrigatorio', expires: iso(E.addDays(t, 58)) },
        { id: uid(), name: 'HUET', category: 'obrigatorio', expires: iso(E.addDays(t, 150)) },
        { id: uid(), name: 'NR-35', category: 'obrigatorio', expires: iso(E.addDays(t, 190)) },
        { id: uid(), name: 'CBSP', category: 'obrigatorio', expires: iso(E.addDays(t, 410)) },
        { id: uid(), name: 'Passaporte', category: 'pessoal', number: '', expires: iso(E.addDays(t, 260)) },
      ],
      finances: [
        { id: uid(), date: monthDay(5), desc: 'Salário', amount: 14200 },
        { id: uid(), date: monthDay(6), desc: 'Aluguel', amount: -3200 },
        { id: uid(), date: monthDay(7), desc: 'Passagens aéreas', amount: -1480 },
        { id: uid(), date: monthDay(8), desc: 'Mercado', amount: -1100 },
      ],
      friends: [
        { id: uid(), name: 'Lucas Almeida', firstEmbark: iso(E.addDays(t, -10)), work: 14, off: 14 },
        { id: uid(), name: 'Bruno Costa', firstEmbark: iso(E.addDays(t, -20)), work: 28, off: 28 },
        { id: uid(), name: 'Mariana Silva', firstEmbark: iso(E.addDays(t, -30)), work: 21, off: 21 },
      ],
    });
  }

  function emptyState() {
    return {
      profile: { name: 'Seu nome', unit: '', base: '', firstEmbark: E.toISO(today()), work: 14, off: 14 },
      tasks: [],
      courses: [],
      finances: [],
      friends: [],
      adjustments: [],
      flights: [],
      diary: [],
      checklist: DEFAULT_CHECKLIST.map((c) => Object.assign({}, c)),
      checkDone: { key: '', ids: [] },
      reminders: Object.assign({}, REM_DEFAULT),
      control: { ferias: 30, dobraValue: 0, hourValue: 0 },
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) {}
    return demoState();
  }

  function normalize(data) {
    const base = emptyState();
    const s = Object.assign(base, data || {});
    s.profile = Object.assign(emptyState().profile, s.profile || {});
    ['tasks', 'courses', 'finances', 'friends', 'adjustments', 'flights', 'diary', 'checklist'].forEach((k) => { if (!Array.isArray(s[k])) s[k] = []; });
    if (!s.checkDone || !Array.isArray(s.checkDone.ids)) s.checkDone = { key: '', ids: [] };
    s.reminders = Object.assign({}, REM_DEFAULT, s.reminders || {});
    s.control = Object.assign({ ferias: 30, dobraValue: 0, hourValue: 0 }, s.control || {});
    return s;
  }

  let state = loadState();

  // ---------- Persistência: navegador + conta Claude (quando disponível) ----------
  //  - localStorage guarda uma cópia imediata neste aparelho;
  //  - no claude.ai, os dados também vão para um documento privado da sua conta
  //    (data/users/<id>/escalaoff), para aparecerem no celular e no computador.

  const viewer = () => typeof window.claude === 'object' && window.claude && typeof window.claude.use === 'function';
  const cloud = { ref: null, status: viewer() ? 'connecting' : 'local', writing: false, pending: false };
  // (no site publicado, cloud.ref aponta para a API da conta: veja "Conta" abaixo)

  function saveLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  let remTimer = null;
  function save() {
    state.updatedAt = Date.now();
    state.touched = true;
    saveLocal();
    pushCloud();
    clearTimeout(remTimer);
    remTimer = setTimeout(() => { if (typeof checkReminders === 'function') checkReminders(); }, 1500);
  }

  async function pushCloud() {
    if (!cloud.ref) return;
    if (cloud.writing) { cloud.pending = true; return; }
    cloud.writing = true;
    try {
      await cloud.ref.set({ json: JSON.stringify(state), updatedAt: state.updatedAt || Date.now() });
      cloud.status = 'synced';
    } catch (e) {
      cloud.status = 'error';
    }
    cloud.writing = false;
    if (cloud.pending) { cloud.pending = false; pushCloud(); }
    updateSyncLabel();
  }

  const withTimeout = (promise, ms) => Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

  // fresh = primeiro login desta conta neste aparelho: os dados da conta têm prioridade.
  async function pullCloud(fresh = false) {
    if (!cloud.ref) return;
    const snap = await withTimeout(cloud.ref.get(), 10000);
    if (snap.exists) {
      const d = snap.data();
      let remote;
      try { remote = normalize(JSON.parse(d.json)); } catch (e) { return; }
      remote.updatedAt = d.updatedAt || 0;
      if (!fresh && state.touched && (state.updatedAt || 0) > remote.updatedAt) {
        pushCloud(); // este aparelho tem alterações mais novas
      } else if (fresh || (remote.updatedAt || 0) !== (state.updatedAt || 0) || !state.touched) {
        state = remote;
        state.touched = true;
        saveLocal();
        rerender();
      }
    } else if (!(snap.metadata && snap.metadata.fromCache)) {
      if (signedIn() && (!state.profile.name || state.profile.name === 'Seu nome') && auth.user.name) {
        state.profile.name = auth.user.name;
        saveLocal();
        rerender();
      }
      if (state.touched) pushCloud(); // primeira vez na conta: envia o que já existe neste aparelho
    }
    cloud.status = 'synced';
  }

  async function connectCloud() {
    if (!viewer()) {
      if (!signedIn()) { cloud.status = 'local'; return; }
      cloud.ref = apiRef();
      cloud.status = 'connecting';
      try { await pullCloud(); } catch (e) { if (cloud.ref) cloud.status = 'error'; }
      updateSyncLabel();
      return;
    }
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) { cloud.status = 'local'; updateSyncLabel(); return; }
      const id = await user.id();
      if (!id) { cloud.status = 'local'; updateSyncLabel(); return; }
      cloud.ref = db.collection('data/users/' + id).doc('escalaoff');
      await pullCloud();
    } catch (e) {
      cloud.status = cloud.ref ? 'error' : 'local';
    }
    updateSyncLabel();
  }

  const SYNC_TEXT = {
    connecting: { icon: 'cloud_sync', text: 'Conectando à sua conta…' },
    synced: { icon: 'cloud_done', text: 'Sincronizado com sua conta Claude (celular e computador)' },
    local: { icon: 'smartphone', text: 'Salvo apenas neste aparelho' },
    error: { icon: 'cloud_off', text: 'Sem conexão com a conta: salvo neste aparelho, tentaremos de novo' },
  };

  function syncLabel() {
    const st = cloud.status === 'synced' && !viewer() && signedIn()
      ? { icon: 'cloud_done', text: `Sincronizado com sua conta (${esc(auth.user.email)})` }
      : cloud.status === 'error' && !viewer() ? { icon: 'cloud_off', text: 'Sem conexão: salvo neste aparelho, sincroniza quando a internet voltar' }
      : cloud.status === 'local' && !viewer() ? { icon: 'smartphone', text: 'Salvo apenas neste aparelho (entre na conta para sincronizar)' }
      : SYNC_TEXT[cloud.status];
    return `<span class="material-symbols-outlined text-[16px]" aria-hidden="true">${st.icon}</span><span>${st.text}</span>`;
  }

  function updateSyncLabel() {
    const el = document.getElementById('sync-status');
    if (el) el.innerHTML = syncLabel();
  }

  // ---------- Conta: login com Google ou e-mail e senha (site publicado) ----------
  //  A sessão fica no aparelho; os dados vão para a conta no servidor (/api/data),
  //  para aparecerem em todos os aparelhos em que você entrar.

  const AUTH_KEY = 'escalaoff_auth_v1';
  const OWNER_KEY = 'escalaoff_owner_v1';
  const hosted = () => !viewer() && /^https?:$/.test(location.protocol);

  function loadAuth() {
    try {
      const a = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
      if (a && a.token && a.expires > Date.now()) return a;
      if (a && a.mode === 'local') return a;
    } catch (e) {}
    return null;
  }

  let auth = loadAuth();
  const signedIn = () => !!(auth && auth.token);

  function setAuth(a) {
    auth = a;
    try { if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a)); else localStorage.removeItem(AUTH_KEY); } catch (e) {}
  }

  async function api(path, { method = 'GET', body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = 'Bearer ' + token;
    let res;
    try {
      res = await withTimeout(fetch('/api/' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' }), 20000);
    } catch (e) {
      throw Object.assign(new Error('rede'), { code: 'rede' });
    }
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok || !data) throw Object.assign(new Error('erro'), { code: (data && data.error) || (res.status === 404 ? 'sem_servidor' : 'erro'), status: res.status, data });
    return data;
  }

  // Mesmo formato do documento do claude.ai, para reaproveitar pushCloud/pullCloud.
  function apiRef() {
    const guard = (e) => { if (e.status === 401) sessionExpired(); throw e; };
    return {
      async get() {
        const d = await api('data', { token: auth.token }).catch(guard);
        return { exists: !!d.exists, data: () => ({ json: d.json, updatedAt: d.updatedAt }), metadata: {} };
      },
      async set(doc) { await api('data', { method: 'PUT', body: doc, token: auth.token }).catch(guard); },
    };
  }

  const authUi = { tab: 'entrar', error: '', email: '', clientId: undefined, gisReady: false, recovery: null, busy: false };
  const authVisible = () => !$('#auth').classList.contains('hidden');

  const AUTH_ERRORS = {
    credenciais_invalidas: 'E-mail ou senha incorretos.',
    email_ja_cadastrado: 'Este e-mail já tem conta. Use a aba Entrar.',
    senha_curta: 'A senha precisa ter pelo menos 8 caracteres.',
    email_invalido: 'Confira o e-mail digitado.',
    codigo_invalido: 'E-mail ou código de recuperação incorretos.',
    muitas_tentativas: 'Muitas tentativas erradas. Aguarde 15 minutos e tente de novo.',
    google_nao_configurado: 'O login com Google ainda não foi ativado neste site. Use e-mail e senha.',
    token_expirado: 'O login do Google expirou. Tente de novo.',
    email_nao_verificado: 'Esta conta Google não tem e-mail verificado.',
    rede: 'Sem conexão com o servidor. Verifique a internet e tente de novo.',
    sem_servidor: 'O servidor de contas não está disponível neste endereço. Use o app em escalaoff.netlify.app.',
  };
  const authError = (code) => AUTH_ERRORS[code] || 'Não foi possível concluir agora. Tente de novo.';

  function showAuth(message = '') {
    authUi.error = message;
    authUi.recovery = null;
    $('#app').classList.add('hidden');
    $('#auth').classList.remove('hidden');
    $('#auth').classList.add('flex');
    document.title = 'Entrar — EscalaOff';
    renderAuth();
    loadGoogle();
  }

  function hideAuth() {
    $('#auth').classList.add('hidden');
    $('#auth').classList.remove('flex');
    $('#app').classList.remove('hidden');
    render();
  }

  function sessionExpired() {
    if (!signedIn()) return;
    setAuth(null);
    cloud.ref = null;
    cloud.status = 'local';
    showAuth('Sua sessão expirou. Entre de novo para continuar sincronizando.');
  }

  const GOOGLE_G = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

  function pwField(name, label, autocomplete, placeholder = '') {
    return `<label class="${C.label}">${label}
      <span class="relative block">
        <input name="${name}" type="password" required minlength="${name === 'password' ? 8 : 1}" autocomplete="${autocomplete}" placeholder="${placeholder}" class="${C.input} pr-12">
        <button type="button" data-action="auth-eye" aria-label="Mostrar senha" class="absolute right-1 top-1/2 -translate-y-1/2 ${C.btnIcon}"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">visibility</span></button>
      </span>
    </label>`;
  }

  function emailField() {
    return `<label class="${C.label}">E-mail
      <input name="email" type="email" required autocomplete="email" inputmode="email" value="${esc(authUi.email)}" placeholder="voce@exemplo.com" class="${C.input}">
    </label>`;
  }

  function authFormHtml() {
    const submit = (text) => `<button type="submit" class="${C.btnPrimary} h-11 w-full">${text}</button>`;
    if (authUi.tab === 'cadastrar') {
      return `<form data-form="auth-register" class="grid grid-cols-1 gap-gutter-md" novalidate>
        <label class="${C.label}">Nome
          <input name="name" type="text" required autocomplete="name" maxlength="80" placeholder="Como quer ser chamado" class="${C.input}">
        </label>
        ${emailField()}
        ${pwField('password', 'Senha (mínimo 8 caracteres)', 'new-password')}
        ${submit('Criar conta')}
      </form>`;
    }
    if (authUi.tab === 'recuperar') {
      return `<form data-form="auth-recover" class="grid grid-cols-1 gap-gutter-md" novalidate>
        <p class="font-body text-body-sm ${C.muted}">Use o código de recuperação que apareceu quando você criou a conta. Contas do Google são recuperadas pelo próprio Google.</p>
        ${emailField()}
        <label class="${C.label}">Código de recuperação
          <input name="code" type="text" required autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" class="${C.input} font-mono uppercase">
        </label>
        ${pwField('password', 'Nova senha (mínimo 8 caracteres)', 'new-password')}
        ${submit('Trocar senha e entrar')}
      </form>`;
    }
    return `<form data-form="auth-login" class="grid grid-cols-1 gap-gutter-md" novalidate>
      ${emailField()}
      ${pwField('password', 'Senha', 'current-password')}
      ${submit('Entrar na conta')}
    </form>`;
  }

  function renderAuth() {
    const el = $('#auth');
    const tabs = [['entrar', 'Entrar'], ['cadastrar', 'Cadastrar'], ['recuperar', 'Recuperar']];
    const header = `
      <header class="flex items-center justify-between gap-gutter-md">
        <div class="flex items-center gap-gutter-md min-w-0">
          <span class="w-12 h-12 shrink-0 rounded-lg flex items-center justify-center bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
            <span class="material-symbols-outlined text-[28px]" style="font-variation-settings:'FILL' 1" aria-hidden="true">sailing</span>
          </span>
          <div class="min-w-0">
            <h1 class="font-body text-title-lg ${C.strong}">EscalaOff</h1>
            <p class="font-body text-body-sm ${C.muted}">Sua escala e vida pessoal em sincronia</p>
          </div>
        </div>
        <div class="flex items-center gap-gutter-sm shrink-0">
          <button type="button" data-action="auth-skip" aria-label="Voltar e usar sem conta" title="Usar sem conta" class="${C.btnOutline} !px-0 w-11 h-11"><span class="material-symbols-outlined text-[22px]" aria-hidden="true">arrow_back</span></button>
          <button type="button" data-action="toggle-theme" aria-label="Alternar tema claro ou escuro" class="${C.btnOutline} !px-0 w-11 h-11"><span class="material-symbols-outlined text-[22px]" aria-hidden="true">${document.documentElement.classList.contains('dark') ? 'light_mode' : 'dark_mode'}</span></button>
        </div>
      </header>`;

    if (authUi.recovery) {
      el.innerHTML = `${header}
        <section class="${C.card} rounded-xl">
          <span class="material-symbols-outlined text-[32px] ${C.primaryText}" aria-hidden="true">key</span>
          <h2 class="font-body text-title-md ${C.strong}">Guarde seu código de recuperação</h2>
          <p class="font-body text-body-md ${C.muted}">É a única forma de trocar a senha se você esquecer. Anote ou salve em um lugar seguro: ele não aparece de novo.</p>
          <p id="recovery-code" class="text-center font-mono text-mono-md tracking-widest p-gutter-md rounded bg-light-surface-container dark:bg-dark-surface-container ${C.strong} select-all">${esc(authUi.recovery)}</p>
          <button type="button" data-action="auth-copy-code" class="${C.btnOutline}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">content_copy</span>Copiar código</button>
          <button type="button" data-action="auth-continue" class="${C.btnPrimary} h-11">Já guardei, continuar</button>
        </section>`;
      return;
    }

    el.innerHTML = `${header}
      <section class="${C.card} rounded-xl">
        <div role="tablist" aria-label="Acesso" class="grid grid-cols-3 gap-1 p-1 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
          ${tabs.map(([id, label]) => {
            const on = authUi.tab === id;
            return `<button type="button" role="tab" aria-selected="${on}" data-action="auth-tab" data-tab="${id}" class="h-9 rounded font-label text-label-lg transition-colors duration-state-change ${on
              ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-sm ' + C.strong
              : C.muted + ' hover:' + C.strong.split(' ')[0]}">${label}</button>`;
          }).join('')}
        </div>

        <div id="google-slot" class="grid grid-cols-1 min-h-[44px]">
          <button type="button" data-action="auth-google" class="${C.btnOutline} h-11 w-full gap-gutter-sm bg-light-surface-container dark:bg-dark-surface-container">${GOOGLE_G}<span>Continuar com Google</span></button>
        </div>

        <div class="flex items-center gap-gutter-sm" aria-hidden="true">
          <span class="flex-1 border-t ${C.divider}"></span>
          <span class="font-body text-body-sm ${C.muted}">ou com e-mail e senha</span>
          <span class="flex-1 border-t ${C.divider}"></span>
        </div>

        <p id="auth-error" role="alert" class="${authUi.error ? '' : 'hidden '}font-body text-body-sm p-gutter-sm rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container">${esc(authUi.error)}</p>

        ${authFormHtml()}
      </section>

      <footer class="grid grid-cols-1 gap-gutter-sm text-center">
        <p class="font-body text-body-sm ${C.muted}">Autenticação segura OAuth 2.0 • Senhas criptografadas</p>
        <button type="button" data-action="auth-skip" class="font-label text-label-md ${C.primaryText} underline underline-offset-4">Usar sem conta (dados só neste aparelho)</button>
      </footer>`;
    mountGoogleButton();
  }

  // Botão oficial do Google (Google Identity Services)
  function mountGoogleButton() {
    const slot = $('#google-slot');
    if (!slot || !authUi.gisReady || !(window.google && google.accounts && google.accounts.id)) return;
    const width = Math.min(400, Math.max(200, Math.round(slot.clientWidth)));
    const box = document.createElement('div');
    box.className = 'flex justify-center';
    try {
      google.accounts.id.renderButton(box, {
        type: 'standard', theme: document.documentElement.classList.contains('dark') ? 'filled_black' : 'outline',
        size: 'large', text: 'continue_with', shape: 'rectangular', logo_alignment: 'center', width, locale: 'pt-BR',
      });
      slot.replaceChildren(box);
    } catch (e) {}
  }

  function loadGoogle() {
    if (authUi.clientId === undefined) {
      authUi.clientId = null;
      api('config').then((c) => { authUi.clientId = c.googleClientId || null; loadGoogle(); }).catch(() => {});
      return;
    }
    if (!authUi.clientId || authUi.gisReady) { mountGoogleButton(); return; }
    const init = () => {
      try {
        google.accounts.id.initialize({ client_id: authUi.clientId, callback: onGoogleCredential, ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true, use_fedcm_for_prompt: true });
        authUi.gisReady = true;
        mountGoogleButton();
      } catch (e) {}
    };
    if (window.google && window.google.accounts && window.google.accounts.id) { init(); return; }
    if (document.getElementById('gis-script')) return;
    const s = document.createElement('script');
    s.id = 'gis-script';
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = init;
    s.onerror = () => { authUi.clientId = null; };
    document.head.appendChild(s);
  }

  function setAuthError(msg) {
    authUi.error = msg;
    const el = $('#auth-error');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('hidden', !msg);
  }

  async function onGoogleCredential(resp) {
    setAuthError('');
    try {
      const data = await api('login', { method: 'POST', body: { credential: resp && resp.credential } });
      finishLogin(data);
    } catch (e) {
      setAuthError(authError(e.code));
    }
  }

  async function submitAuthForm(form) {
    if (authUi.busy) return;
    const fd = new FormData(form);
    const kind = form.dataset.form;
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');
    authUi.email = email;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { setAuthError(AUTH_ERRORS.email_invalido); form.email.focus(); return; }
    if (kind === 'auth-register' && !String(fd.get('name') || '').trim()) { setAuthError('Informe seu nome.'); form.name.focus(); return; }
    if (kind === 'auth-recover' && String(fd.get('code') || '').replace(/[^a-z0-9]/gi, '').length < 16) { setAuthError('O código tem 16 letras e números (XXXX-XXXX-XXXX-XXXX).'); form.code.focus(); return; }
    if (!password || (kind !== 'auth-login' && password.length < 8)) { setAuthError(kind === 'auth-login' ? 'Informe a senha.' : AUTH_ERRORS.senha_curta); form.password.focus(); return; }

    const btn = form.querySelector('[type=submit]');
    const label = btn.textContent;
    authUi.busy = true;
    btn.disabled = true;
    btn.textContent = 'Aguarde…';
    setAuthError('');
    try {
      const path = { 'auth-login': 'login-email', 'auth-register': 'register', 'auth-recover': 'recover' }[kind];
      const body = kind === 'auth-register' ? { name: fd.get('name'), email, password }
        : kind === 'auth-recover' ? { email, code: fd.get('code'), password } : { email, password };
      const data = await api(path, { method: 'POST', body });
      authUi.busy = false;
      finishLogin(data);
    } catch (e) {
      authUi.busy = false;
      btn.disabled = false;
      btn.textContent = label;
      setAuthError(authError(e.code));
    }
  }

  function finishLogin(data) {
    let owner = null;
    try { owner = localStorage.getItem(OWNER_KEY); } catch (e) {}
    const sameOwner = owner && owner === data.user.email;
    setAuth({ token: data.token, expires: data.expires, user: data.user });
    try { localStorage.setItem(OWNER_KEY, data.user.email); } catch (e) {}
    cloud.ref = apiRef();
    cloud.status = 'connecting';
    authUi.pendingFresh = !sameOwner;
    if (data.recoveryCode) { authUi.recovery = data.recoveryCode; renderAuth(); return; }
    enterApp();
  }

  function enterApp() {
    authUi.recovery = null;
    hideAuth();
    const first = (auth.user.name || auth.user.email).split(/\s+/)[0];
    toast(`Olá, ${first}! Conta conectada`);
    pullCloud(!!authUi.pendingFresh).catch(() => { if (cloud.ref) cloud.status = 'error'; }).finally(() => { authUi.pendingFresh = false; updateSyncLabel(); });
  }

  async function logout() {
    for (let i = 0; i < 30 && (cloud.writing || cloud.pending); i++) await new Promise((r) => setTimeout(r, 100));
    const token = auth && auth.token;
    if (token) api('logout', { method: 'POST', token }).catch(() => {});
    try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) {}
    setAuth(null);
    cloud.ref = null;
    cloud.status = 'local';
    state = demoState();
    try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(OWNER_KEY); } catch (e) {}
    location.hash = '#inicio';
    showAuth();
    toast('Você saiu da conta');
  }

  function authAction(action, el) {
    switch (action) {
      case 'auth-tab': {
        const input = $('#auth input[name=email]');
        if (input) authUi.email = input.value.trim();
        authUi.tab = el.dataset.tab;
        authUi.error = '';
        renderAuth();
        const first = $('#auth form input');
        if (first) first.focus();
        return true;
      }
      case 'auth-eye': {
        const input = el.parentElement.querySelector('input');
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        el.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
        el.querySelector('.material-symbols-outlined').textContent = show ? 'visibility_off' : 'visibility';
        return true;
      }
      case 'auth-google':
        if (authUi.clientId === null) setAuthError(AUTH_ERRORS.google_nao_configurado);
        else setAuthError('Carregando o Google… tente de novo em instantes.');
        loadGoogle();
        return true;
      case 'auth-skip':
        setAuth({ mode: 'local' });
        hideAuth();
        toast('Usando sem conta: os dados ficam só neste aparelho');
        return true;
      case 'auth-copy-code':
        copyText(authUi.recovery, 'Código copiado');
        return true;
      case 'auth-continue':
        enterApp();
        return true;
      case 'open-login':
        authUi.tab = 'entrar';
        showAuth();
        return true;
      case 'logout':
        if (confirmTap(el, 'Toque de novo para sair')) logout();
        return true;
      default:
        return false;
    }
  }

  function accountCard() {
    if (viewer()) return '';
    if (signedIn()) {
      const u = auth.user;
      const pic = u.picture
        ? `<img src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer" class="w-12 h-12 rounded-full object-cover shrink-0">`
        : `<span class="w-12 h-12 rounded-full shrink-0 flex items-center justify-center bg-light-embarcado-container dark:bg-dark-embarcado-container text-light-on-embarcado-container dark:text-dark-on-embarcado-container font-label text-label-lg">${esc((u.name || u.email)[0].toUpperCase())}</span>`;
      return `<article class="${C.card}">
        ${sectionHeader('Conta', u.provider === 'google' ? 'Entrou com Google' : 'Entrou com e-mail e senha')}
        <div class="flex items-center gap-gutter-md min-w-0">
          ${pic}
          <div class="min-w-0">
            <p class="font-body text-body-md ${C.strong} truncate">${esc(u.name || u.email)}</p>
            <p class="font-body text-body-sm ${C.muted} truncate">${esc(u.email)}</p>
          </div>
        </div>
        <button type="button" data-action="logout" class="${C.btnOutline}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>Sair da conta</button>
      </article>`;
    }
    return `<article class="${C.card}">
      ${sectionHeader('Conta', 'Você está usando sem conta')}
      <p class="font-body text-body-md ${C.muted}">Entre com Google ou e-mail para guardar seus dados na nuvem e usar no celular e no computador.</p>
      <button type="button" data-action="open-login" class="${C.btnPrimary}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">login</span>Entrar ou criar conta</button>
    </article>`;
  }

  const schedOf = (p) => ({ firstEmbark: E.parseISO(p.firstEmbark), work: Number(p.work), off: Number(p.off) });
  const ADJ_TYPES = {
    dobra: { label: 'Dobra', engine: 'DOBRA', icon: 'more_time', desc: 'Fico embarcado além da escala' },
    ferias: { label: 'Férias', engine: 'FERIAS', icon: 'luggage', desc: 'Período de férias' },
    folga: { label: 'Folga extra', engine: 'FOLGA', icon: 'event_available', desc: 'Desembarque antecipado ou folga em dia de embarque' },
    extra: { label: 'Hora extra', engine: null, icon: 'schedule', desc: 'Horas extras no dia (não muda a escala)' },
  };
  const mySched = () => Object.assign(schedOf(state.profile), {
    adjust: state.adjustments
      .filter((a) => ADJ_TYPES[a.type] && ADJ_TYPES[a.type].engine && a.start)
      .map((a) => ({ type: ADJ_TYPES[a.type].engine, start: E.parseISO(a.start), end: E.parseISO(a.end && a.end >= a.start ? a.end : a.start) })),
  });
  const adjustmentsOn = (iso) => state.adjustments.filter((a) => a.start <= iso && (a.end || a.start) >= iso);

  // Estado de navegação das telas
  const ui = {
    escalaMonth: new Date(today().getFullYear(), today().getMonth(), 1),
    financeMonth: new Date(today().getFullYear(), today().getMonth(), 1),
    selectedDay: null, // ISO do dia aberto na tela Escala
    editing: null, // { kind, id } do item em edição
    compareSel: null, // participantes marcados no comparador (null = todos)
    comparePeriod: 'mes',
    compareMin: 5,
    compareDay: null,
  };

  const editingItem = (kind) => (ui.editing && ui.editing.kind === kind ? state[kind].find((x) => x.id === ui.editing.id) || null : null);

  // ---------- Toast ----------

  let toastTimer = null;
  let toastUndo = null;
  function toast(msg, undo) {
    const el = $('#toast');
    toastUndo = undo || null;
    el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button" data-action="undo" class="font-label text-label-lg text-light-inverse-primary dark:text-dark-inverse-primary underline underline-offset-2">Desfazer</button>' : ''}`;
    el.classList.remove('hidden');
    el.classList.add('flex');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.add('hidden'); el.classList.remove('flex'); toastUndo = null; }, undo ? 6000 : 2400);
  }

  // ---------- Dados derivados ----------

  function pendingTasks() {
    return state.tasks
      .filter((t) => !t.done)
      // Prioridade alta primeiro; depois por data (sem data por último); depois prioridade.
      .sort((a, b) => {
        const pr = { alta: 0, media: 1, baixa: 2 };
        const ha = a.priority === 'alta' ? 0 : 1;
        const hb = b.priority === 'alta' ? 0 : 1;
        if (ha !== hb) return ha - hb;
        const da = a.date || '9999-99-99';
        const db = b.date || '9999-99-99';
        if (da !== db) return da.localeCompare(db);
        return (pr[a.priority] ?? 1) - (pr[b.priority] ?? 1);
      });
  }

  // Documentos: vencido (<0), crítico (≤30), atenção (≤90), em dia
  function courseStatus(course) {
    const days = E.diffDays(today(), E.parseISO(course.expires));
    let tone = 'ok';
    if (days < 0) tone = 'expired';
    else if (days <= 30) tone = 'soon';
    else if (days <= 90) tone = 'warn';
    return { days, tone };
  }

  const DOC_TONE = {
    expired: { label: 'Vencido', pill: 'bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error', bar: 'bg-light-error dark:bg-dark-error' },
    soon: { label: 'Crítico', pill: 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container', bar: 'bg-light-error dark:bg-dark-error' },
    warn: { label: 'Atenção', pill: 'bg-light-hotel-container dark:bg-dark-hotel-container text-light-on-hotel-container dark:text-dark-on-hotel-container', bar: 'bg-light-hotel dark:bg-dark-hotel' },
    ok: { label: 'Em dia', pill: 'bg-light-folga-container dark:bg-dark-folga-container text-light-on-folga-container dark:text-dark-on-folga-container', bar: 'bg-light-folga dark:bg-dark-folga' },
  };

  // Modelos rápidos (o nome continua livre)
  const DOC_PRESETS = [
    { name: 'ASO', cat: 'obrigatorio', icon: 'medical_services' },
    { name: 'CBSP', cat: 'obrigatorio', icon: 'sailing' },
    { name: 'HUET', cat: 'obrigatorio', icon: 'scuba_diving' },
    { name: 'NR-35', cat: 'obrigatorio', icon: 'height' },
    { name: 'NR-34', cat: 'obrigatorio', icon: 'local_fire_department' },
    { name: 'NR-33', cat: 'obrigatorio', icon: 'sensor_door' },
    { name: 'NR-10', cat: 'obrigatorio', icon: 'bolt' },
    { name: 'NR-37', cat: 'obrigatorio', icon: 'oil_barrel' },
    { name: 'STCW', cat: 'obrigatorio', icon: 'anchor' },
    { name: 'CIR', cat: 'obrigatorio', icon: 'badge' },
    { name: 'Passaporte', cat: 'pessoal', icon: 'travel_explore' },
    { name: 'CNH', cat: 'pessoal', icon: 'directions_car' },
    { name: 'Vacina febre amarela', cat: 'pessoal', icon: 'vaccines' },
  ];
  const docIcon = (name) => {
    const n = String(name || '').toLowerCase();
    const hit = DOC_PRESETS.find((d) => n.startsWith(d.name.toLowerCase()) || n.includes(d.name.toLowerCase()));
    return hit ? hit.icon : 'description';
  };

  function docSummary() {
    const list = state.courses.map((c) => Object.assign({ c }, courseStatus(c)));
    const total = list.length;
    const okCount = list.filter((d) => d.tone === 'ok' || d.tone === 'warn').length;
    const attention = list.filter((d) => d.tone !== 'ok').length;
    const critical = list.filter((d) => d.tone === 'expired' || d.tone === 'soon').length;
    return { list, total, okCount, attention, critical };
  }

  function linkCard(href, icon, title, subtitle, iconCls) {
    return `<a href="${href}" class="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border ${C.divider} p-gutter-lg flex items-center justify-between gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-state-change">
      <span class="flex items-center gap-gutter-md min-w-0">
        <span class="material-symbols-outlined ${iconCls} text-[24px]" aria-hidden="true">${icon}</span>
        <span class="min-w-0">
          <span class="block font-label text-label-lg ${C.strong}">${title}</span>
          <span class="block font-body text-body-sm ${C.muted} truncate">${subtitle}</span>
        </span>
      </span>
      <span class="material-symbols-outlined ${C.muted}" aria-hidden="true">chevron_right</span>
    </a>`;
  }

  const TONE_TEXT = {
    warn: 'text-light-hotel dark:text-dark-hotel',
    ok: 'text-light-folga dark:text-dark-folga',
    soon: 'text-light-hotel dark:text-dark-hotel',
    expired: 'text-light-error dark:text-dark-error',
  };

  function alerts() {
    const list = [];
    const t = today();
    // Documentos: sempre quando vencido ou a ≤30 dias; lembretes na semana em que faltam 90, 60 e 45 dias.
    state.courses.forEach((c) => {
      const { days, tone } = courseStatus(c);
      if (tone === 'expired') list.push({ icon: 'error', tone: 'expired', text: `${c.name} vencido há ${plural(-days, 'dia', 'dias')}` });
      else if (tone === 'soon') list.push({ icon: 'verified_user', tone: 'soon', text: `${c.name} vence em ${plural(days, 'dia', 'dias')} (${E.formatBR(E.parseISO(c.expires))})` });
      else if ([90, 60, 45].some((m) => days <= m && days > m - 7)) list.push({ icon: 'event_upcoming', tone: 'soon', text: `${c.name}: faltam ${days} dias para vencer — já dá para agendar a renovação` });
    });
    state.tasks.filter((x) => !x.done).forEach((x) => {
      if (x.date && E.parseISO(x.date) < t) list.push({ icon: 'assignment_late', tone: 'expired', text: `Tarefa atrasada: ${x.title}` });
      else if (x.priority === 'alta') list.push({ icon: 'priority_high', tone: 'expired', text: `Prioridade alta: ${x.title}` });
    });
    const nf = nextFlight();
    if (nf) {
      const d = E.diffDays(t, E.parseISO(nf.date));
      if (d >= 0 && d <= 1) list.push({ icon: nf.direction === 'volta' ? 'flight_land' : 'flight_takeoff', tone: 'soon', text: `Voo ${d === 0 ? 'hoje' : 'amanhã'}${nf.time ? ' às ' + nf.time : ''}: ${flightRoute(nf)}` });
    }
    const ck = checklistState();
    if (!ck.target.onboard && ck.target.days <= 3 && ck.left > 0) list.push({ icon: 'checklist', tone: 'soon', text: `Embarque ${ck.target.days === 0 ? 'hoje' : ck.target.days === 1 ? 'amanhã' : `em ${ck.target.days} dias`}: faltam ${plural(ck.left, 'item', 'itens')} no checklist` });
    const s = E.cycleSummary(t, mySched());
    if (s.info.type === 'HOTEL') list.push({ icon: 'hotel', tone: 'soon', text: 'Hoje é dia de hotel — embarque amanhã' });
    else if (s.daysToHotel > 0 && s.daysToHotel <= 2) list.push({ icon: 'hotel', tone: 'soon', text: `Hotel em ${plural(s.daysToHotel, 'dia', 'dias')} (${E.formatBR(s.hotelDate)})` });
    return list;
  }

  function monthEntries(monthDate) {
    const y = monthDate.getFullYear();
    const m = monthDate.getMonth();
    return state.finances
      .filter((f) => { const d = E.parseISO(f.date); return d.getFullYear() === y && d.getMonth() === m; })
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  function totals(entries) {
    const income = entries.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0);
    const expense = entries.filter((e) => e.amount < 0).reduce((s, e) => s - e.amount, 0);
    return { income, expense, balance: income - expense };
  }

  // ---------- Cabeçalho ----------

  function renderHeader() {
    const h = new Date().getHours();
    const name = state.profile.name || 'Offshore';
    if (currentRoute() === 'folgas') {
      $('#greeting').textContent = 'Escalas compartilhadas';
      $('#user-name').textContent = 'Comparador de Folgas';
    } else if (currentRoute() === 'documentos') {
      $('#greeting').textContent = 'Vencimentos e alertas';
      $('#user-name').textContent = 'Documentos';
    } else if (currentRoute() === 'voos') {
      $('#greeting').textContent = 'Troca de turma';
      $('#user-name').textContent = 'Meus voos';
    } else if (currentRoute() === 'embarque') {
      $('#greeting').textContent = 'Checklist e diário';
      $('#user-name').textContent = 'Meu embarque';
    } else if (currentRoute() === 'controle') {
      $('#greeting').textContent = 'Resumo do ano';
      $('#user-name').textContent = 'Dobras e férias';
    } else if (currentRoute() === 'lembretes') {
      $('#greeting').textContent = 'Avisos no celular';
      $('#user-name').textContent = 'Lembretes';
    } else if (currentRoute() === 'widget') {
      $('#greeting').textContent = 'PWA & Atalhos';
      $('#user-name').textContent = 'Widget de Contagem';
    } else {
      $('#greeting').textContent = h < 12 ? 'Bom dia,' : h < 18 ? 'Boa tarde,' : 'Boa noite,';
      $('#user-name').textContent = name;
    }
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
    const pic = !viewer() && signedIn() && auth.user.picture;
    if (pic) $('#avatar').innerHTML = `<img src="${esc(pic)}" alt="" referrerpolicy="no-referrer" class="w-full h-full rounded-full object-cover">`;
    else $('#avatar').textContent = initials || '?';

    const n = alerts().length;
    const badge = $('#notif-badge');
    badge.textContent = n > 9 ? '9+' : String(n);
    badge.classList.toggle('hidden', n === 0);
    badge.classList.toggle('inline-flex', n > 0);
    $('#btn-notifications').setAttribute('aria-label', n ? `Notificações: ${plural(n, 'alerta pendente', 'alertas pendentes')}` : 'Notificações: nenhum alerta');
    $('#icon-theme').textContent = document.documentElement.classList.contains('dark') ? 'light_mode' : 'dark_mode';
  }

  function renderNotifications() {
    const list = alerts();
    $('#notif-panel').innerHTML = `
      <div class="flex items-center justify-between">
        <h2 class="font-body text-title-md ${C.strong}">Alertas</h2>
        <span class="font-label text-label-sm ${C.muted}">${list.length}</span>
      </div>
      ${list.length ? `<ul class="grid grid-cols-1 gap-gutter-xs">${list.map((a) => `
        <li class="flex items-start gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container">
          <span class="material-symbols-outlined text-[18px] ${TONE_TEXT[a.tone]}" aria-hidden="true">${a.icon}</span>
          <span class="font-body text-body-md ${C.strong}">${esc(a.text)}</span>
        </li>`).join('')}</ul>`
        : `<p class="font-body text-body-md ${C.muted}">Tudo em dia. Nenhum alerta pendente.</p>`}
    `;
  }

  // ---------- Componentes ----------

  const STATUS_NAME = { EMBARCADO: 'Embarcado', FOLGA: 'Folga', HOTEL: 'Hotel', FERIAS: 'Férias' };

  function dayCell(date, sched, { isToday = false, showWeekday = true, selected = false } = {}) {
    const st = E.getDayStatus(date, sched);
    const hol = E.holidayOn(date);
    const iso = E.toISO(date);
    const hasTask = state.tasks.some((x) => !x.done && x.date === iso);
    const ring = selected
      ? 'ring-2 ring-offset-2 ring-light-on-surface dark:ring-dark-on-surface ring-offset-light-surface-container-lowest dark:ring-offset-dark-surface-container-low'
      : isToday ? 'ring-2 ring-light-primary dark:ring-dark-primary' : '';
    const extra = state.adjustments.some((a) => a.type === 'extra' && a.start === iso);
    const title = `${E.formatBR(date)} — ${STATUS_NAME[st.type]}${st.dobra ? ' (dobra)' : ''}${st.extra ? ' (folga extra)' : ''}${extra ? ' • hora extra' : ''}${hol ? ` • ${hol.name}` : ''}${hasTask ? ' • tarefa' : ''}`;
    return `
      <button type="button" data-action="select-day" data-date="${iso}" title="${esc(title)}" aria-label="${esc(title)}" aria-pressed="${selected}" class="relative rounded p-gutter-xs flex flex-col items-center justify-center gap-gutter-xs min-h-[44px] hover:brightness-95 dark:hover:brightness-125 transition duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${STATUS[st.type].badge} ${ring}">
        ${showWeekday ? `<span class="font-label text-label-sm opacity-80">${E.WEEKDAYS_SHORT[date.getDay()]}</span>` : ''}
        <span class="font-mono text-mono-sm tabular-nums">${String(date.getDate()).padStart(2, '0')}</span>
        ${hol ? '<span class="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-light-error dark:bg-dark-error" aria-hidden="true"></span>' : ''}
        ${st.dobra ? '<span class="absolute top-0.5 left-1 font-label text-[9px] leading-none font-bold" aria-hidden="true">D</span>' : ''}
        ${st.extra ? '<span class="absolute top-0.5 left-1 font-label text-[9px] leading-none font-bold" aria-hidden="true">+</span>' : ''}
        ${extra ? '<span class="absolute bottom-0.5 right-1 font-label text-[9px] leading-none font-bold" aria-hidden="true">HE</span>' : ''}
        ${hasTask ? '<span class="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-current" aria-hidden="true"></span>' : ''}
      </button>`;
  }

  // Campo de data com calendário próprio (substitui o seletor nativo do navegador)
  function dateField(name, value, required) {
    const v = value || '';
    const shown = v ? E.formatBR(E.parseISO(v)) : 'Selecionar data';
    return `
      <span class="relative block">
        <input type="hidden" name="${name}" value="${esc(v)}" ${required ? 'data-required="1"' : ''}>
        <button type="button" data-action="open-date" aria-haspopup="dialog" class="${C.input} h-[42px] px-3 flex items-center justify-between gap-gutter-sm text-left border">
          <span class="${v ? 'font-mono text-mono-md ' + C.strong : C.muted}" data-date-text>${shown}</span>
          <span class="material-symbols-outlined text-[20px] ${C.primaryText}" aria-hidden="true">calendar_month</span>
        </button>
      </span>`;
  }

  // Botões de editar/excluir usados nas listas
  function rowActions(kind, id, label) {
    return `
      <button type="button" data-action="edit" data-kind="${kind}" data-id="${id}" aria-label="Editar ${label}" class="${C.btnIcon}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">edit</span></button>
      <button type="button" data-action="delete" data-kind="${kind}" data-id="${id}" aria-label="Excluir ${label}" class="${C.btnIcon}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span></button>`;
  }

  // Botões do rodapé de um formulário (adicionar ou salvar edição)
  function formButtons(kind, editing, addLabel, addIcon, primary) {
    const cls = primary ? C.btnPrimary : C.btnOutline;
    if (!editing) return `<button type="submit" class="${cls} col-span-2"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">${addIcon}</span>${addLabel}</button>`;
    return `
      <input type="hidden" name="id" value="${editing.id}">
      <button type="button" data-action="cancel-edit" class="${C.btnOutline}">Cancelar</button>
      <button type="submit" class="${C.btnPrimary}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">save</span>Salvar</button>`;
  }

  function legend(withHoliday) {
    const item = (cls, text) => `
      <div class="flex items-center gap-gutter-xs">
        <span class="w-2.5 h-2.5 rounded-full ${cls}"></span>
        <span class="font-label text-label-sm ${C.muted}">${text}</span>
      </div>`;
    return `<div class="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
      ${item(STATUS.EMBARCADO.solid, 'Embarcado')}${item(STATUS.FOLGA.solid, 'Folga')}${item(STATUS.HOTEL.solid, 'Hotel')}
      ${state.adjustments.some((a) => a.type === 'ferias') ? item(STATUS.FERIAS.solid, 'Férias') : ''}
      ${state.adjustments.some((a) => a.type === 'dobra') ? `<span class="font-label text-label-sm ${C.muted}"><b>D</b> dobra</span>` : ''}
      ${withHoliday ? item('bg-light-error dark:bg-dark-error w-1.5 h-1.5', 'Feriado') : ''}
    </div>`;
  }

  function sectionHeader(title, subtitle, right = '') {
    return `<header class="flex items-center justify-between gap-gutter-sm">
      <div class="min-w-0">
        <h2 class="font-body text-title-md ${C.strong}">${title}</h2>
        ${subtitle ? `<p class="font-body text-body-sm ${C.muted}">${subtitle}</p>` : ''}
      </div>${right}
    </header>`;
  }

  function emptyRow(text) {
    return `<p class="font-body text-body-md ${C.muted} p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container">${text}</p>`;
  }

  const PRIORITY = {
    alta: { label: 'Alta', cls: 'text-light-error dark:text-dark-error' },
    media: { label: 'Média', cls: 'text-light-hotel dark:text-dark-hotel' },
    baixa: { label: 'Baixa', cls: C.muted },
  };

  function taskRow(t, { deletable = false } = {}) {
    const right = t.date
      ? `<span class="font-mono text-mono-sm ${C.muted} shrink-0 tabular-nums">${E.formatShort(E.parseISO(t.date))}</span>`
      : `<span class="font-label text-label-sm ${PRIORITY[t.priority]?.cls || C.muted} shrink-0">${PRIORITY[t.priority]?.label || ''}</span>`;
    return `
      <li class="${C.row}">
        <label class="flex items-center gap-gutter-sm cursor-pointer min-w-0">
          <input type="checkbox" data-action="toggle-task" data-id="${t.id}" ${t.done ? 'checked' : ''} class="rounded-sm border-light-outline dark:border-dark-outline text-light-primary focus:ring-light-primary">
          <span class="font-body text-body-md ${C.strong} truncate ${t.done ? 'line-through opacity-60' : ''}">${esc(t.title)}</span>
        </label>
        <div class="flex items-center gap-gutter-xs shrink-0">
          ${right}
          ${deletable ? rowActions('tasks', t.id, 'tarefa') : ''}
        </div>
      </li>`;
  }

  function holidayRow(h, sched) {
    const st = E.getDayStatus(h.date, sched);
    const where = st.type === 'FOLGA' ? 'em folga' : st.type === 'FERIAS' ? 'de férias' : st.type === 'HOTEL' ? 'no hotel' : 'embarcado';
    const badge = STATUS[st.type].badge;
    return `
      <li class="flex items-center justify-between gap-gutter-sm p-gutter-sm rounded ${badge}">
        <div class="flex items-center gap-gutter-sm min-w-0">
          <span class="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">celebration</span>
          <span class="font-body text-body-md truncate">${esc(h.name)} (${h.optional ? 'Ponto facultativo' : 'Feriado Nacional'} — ${where})</span>
        </div>
        <span class="font-mono text-mono-sm shrink-0 tabular-nums">${E.formatShort(h.date)}</span>
      </li>`;
  }

  function regimeTabs() {
    const p = state.profile;
    const current = `${p.work}x${p.off}`;
    const regimes = PRESET_REGIMES.includes(current) ? PRESET_REGIMES : [...PRESET_REGIMES, current];
    return regimes.map((r) => {
      const active = r === current;
      const cls = active
        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface';
      return `<button type="button" role="tab" data-action="set-regime" data-regime="${r}" aria-selected="${active}" class="px-gutter-md py-gutter-xs rounded transition-colors duration-state-change ${cls}">
        <span class="font-label text-label-md tabular-nums">${r}</span>
      </button>`;
    }).join('');
  }

  // ---------- Tela: Início ----------

  function heroFlight(t) {
    const nf = nextFlight();
    if (!nf) return '';
    const d = E.diffDays(t, E.parseISO(nf.date));
    if (d < 0 || d > 7) return '';
    return `<a href="#voos" class="flex items-center justify-between gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container hover:brightness-95">
      <span class="flex items-center gap-gutter-xs min-w-0">
        <span class="material-symbols-outlined text-[18px] ${C.primaryText}" aria-hidden="true">helicopter</span>
        <span class="font-body text-body-sm ${C.strong} truncate">Voo ${d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`}${nf.time ? ' às ' + nf.time : ''} • ${esc(flightRoute(nf))}</span>
      </span>
      <span class="material-symbols-outlined text-[18px] ${C.muted}" aria-hidden="true">chevron_right</span>
    </a>`;
  }

  // "N embarques em 2026 • X dias a bordo • Y de dobra" até hoje
  function yearLine(t, sched) {
    const jan1 = new Date(t.getFullYear(), 0, 1);
    const n = E.diffDays(jan1, t) + 1;
    let embarks = 0, onboard = 0, dobra = 0;
    let prev = false; // quem já estava embarcado em 1º de janeiro conta esse embarque
    for (let i = 0; i < n; i++) {
      const st = E.getDayStatus(E.addDays(jan1, i), sched);
      const emb = st.type === 'EMBARCADO';
      if (emb && !prev) embarks++;
      if (emb) onboard++;
      if (st.dobra) dobra++;
      prev = emb;
    }
    return `<p class="flex items-center gap-gutter-xs font-body text-body-sm ${C.muted}">
      <span class="material-symbols-outlined text-[16px]" aria-hidden="true">directions_boat</span>
      <span>${plural(embarks, 'embarque', 'embarques')} em ${t.getFullYear()} • ${plural(onboard, 'dia', 'dias')} a bordo${dobra ? ` • ${plural(dobra, 'dia', 'dias')} de dobra` : ''}</span>
    </p>`;
  }

  function viewInicio() {
    const p = state.profile;
    const sched = mySched();
    const t = today();
    const s = E.cycleSummary(t, sched);
    const { info } = s;
    const st = STATUS[info.type];

    let dayLabel, caption, countdown, nextDate, progress, left, right;
    if (info.type === 'EMBARCADO') {
      dayLabel = `Dia ${String(info.dayInPhase).padStart(2, '0')} de ${info.phaseTotal}`;
      caption = info.dobra ? 'Em dobra • contagem para o desembarque' : 'Contagem regressiva para o desembarque';
      countdown = plural(s.daysToDisembark, 'dia', 'dias');
      nextDate = s.disembarkDate;
      progress = info.dayInPhase / info.phaseTotal;
      left = `${plural(info.dayInPhase, 'dia cumprido', 'dias cumpridos')} • ${Math.round(progress * 100)}%`;
      right = `${plural(s.daysToDisembark, 'restante', 'restantes')}`;
    } else if (info.type === 'FOLGA' || info.type === 'FERIAS') {
      dayLabel = `Dia ${String(info.dayInPhase).padStart(2, '0')} de ${info.phaseTotal}`;
      caption = info.type === 'FERIAS' ? 'Férias • contagem para o próximo embarque' : 'Contagem regressiva para o próximo embarque';
      countdown = plural(s.daysToEmbark, 'dia', 'dias');
      nextDate = s.embarkDate;
      progress = info.dayInPhase / info.phaseTotal;
      left = `${plural(info.dayInPhase, info.type === 'FERIAS' ? 'dia livre' : 'dia de folga', info.type === 'FERIAS' ? 'dias livres' : 'dias de folga')}`;
      right = `${plural(s.daysToEmbark, 'dia restante', 'dias restantes')}`;
    } else {
      dayLabel = 'Pré-embarque';
      caption = 'Embarque amanhã';
      countdown = '1 dia';
      nextDate = s.embarkDate;
      progress = 1;
      left = 'Hospedagem confirmada';
      right = `${p.work} dias de ciclo`;
    }

    // Projeção de 14 dias
    const cells = [];
    for (let i = 0; i < 14; i++) cells.push(dayCell(E.addDays(t, i), sched, { isToday: i === 0 }));
    const end = E.addDays(t, 13);
    const projMonth = t.getMonth() === end.getMonth()
      ? `${E.MONTHS[t.getMonth()]} ${t.getFullYear()}`
      : `${E.MONTHS_SHORT[t.getMonth()]} – ${E.MONTHS_SHORT[end.getMonth()]} ${end.getFullYear()}`;

    // Finanças do mês
    const fin = totals(monthEntries(new Date(t.getFullYear(), t.getMonth(), 1)));

    // Documentos que precisam de atenção
    const docs = docSummary();
    const worst = [...docs.list].sort((a, b) => a.days - b.days)[0];
    let courseHtml;
    if (!docs.total) {
      courseHtml = `<p class="font-body text-title-md ${C.strong}">Nenhum documento</p>
        <span class="font-body text-body-sm ${C.primaryText}">Cadastrar validades</span>`;
    } else if (!docs.attention) {
      courseHtml = `<p class="font-body text-title-md ${STATUS.FOLGA.text}">Todos em dia</p>
        <p class="font-body text-body-sm ${C.muted}">${plural(docs.total, 'documento', 'documentos')} • próximo: ${esc(worst.c.name)} em ${plural(worst.days, 'dia', 'dias')}</p>`;
    } else {
      courseHtml = `<p class="font-body text-title-md ${TONE_TEXT[worst.tone]} truncate">${plural(docs.attention, 'precisa', 'precisam')} de atenção</p>
        <p class="font-body text-body-sm ${C.muted} truncate">${esc(worst.c.name)} • ${worst.days < 0 ? 'vencido' : `vence em ${plural(worst.days, 'dia', 'dias')}`}</p>`;
    }

    // Tarefas + feriados
    const pend = pendingTasks();
    const hols = E.holidaysBetween(t, 45).slice(0, 2);
    const taskItems = pend.slice(0, 3).map((x) => taskRow(x)).join('');
    const holItems = hols.map((h) => holidayRow(h, sched)).join('');

    const friends = state.friends.length;

    const demoBanner = state.demo ? `
      <article class="rounded-lg p-gutter-lg grid grid-cols-1 gap-gutter-sm ${STATUS.EMBARCADO.badge}">
        <div class="flex items-start gap-gutter-sm">
          <span class="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">info</span>
          <div class="grid grid-cols-1 gap-gutter-xs">
            <p class="font-label text-label-lg">Você está vendo dados de exemplo</p>
            <p class="font-body text-body-sm">Cadastre sua escala para ver suas próprias datas. Os exemplos podem ser apagados com um toque.</p>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-gutter-sm">
          <button type="button" data-action="start-fresh" class="${C.btnPrimary}">Usar meus dados</button>
          <button type="button" data-action="keep-demo" class="${C.btnOutline}">Explorar exemplo</button>
        </div>
      </article>` : '';

    return `
      ${demoBanner}
      <section aria-label="Configuração rápida da escala" class="flex items-center justify-between gap-gutter-sm">
        <div class="inline-flex p-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container border ${C.divider} gap-gutter-xs" role="tablist" aria-label="Regime de escala">
          ${regimeTabs()}
        </div>
        <span class="font-mono text-mono-sm ${C.muted} truncate">${esc([p.unit, p.base].filter(Boolean).join(' • '))}</span>
      </section>

      <article class="${C.card}">
        <header class="flex items-center justify-between gap-gutter-sm">
          <span role="status" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full ${st.badge}">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">${st.icon}</span>
            <span class="font-label text-label-md">${st.label}</span>
          </span>
          <span class="font-mono text-mono-sm ${C.muted} tabular-nums">${dayLabel}</span>
        </header>

        <div class="grid grid-cols-1 gap-gutter-xs">
          <p class="font-body text-body-sm ${C.muted}">${caption}</p>
          <div class="flex items-baseline justify-between gap-gutter-sm">
            <h2 class="font-headline text-display-lg-mobile ${C.strong} tabular-nums">${countdown}</h2>
            <span class="font-mono text-mono-md ${st.text} tabular-nums">${E.formatBR(nextDate)}</span>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-gutter-xs">
          <div class="w-full h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress * 100)}">
            <div class="h-full rounded-full ${st.solid}" style="width: ${Math.round(progress * 100)}%;"></div>
          </div>
          <div class="flex items-center justify-between gap-gutter-sm">
            <span class="font-body text-body-sm ${C.muted} tabular-nums">${left}</span>
            <span class="font-body text-body-sm ${C.muted} tabular-nums">${right}</span>
          </div>
        </div>

        ${docs.critical ? `<a href="#documentos" class="flex items-center gap-gutter-xs p-gutter-sm rounded font-label text-label-md ${DOC_TONE.soon.pill}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">warning</span>Documentação com pendências: ${plural(docs.critical, 'item', 'itens')}</a>` : ''}
        ${heroFlight(t)}
        ${yearLine(t, sched)}
        <div class="grid grid-cols-3 gap-gutter-sm pt-gutter-sm border-t ${C.divider}">
          <div class="grid grid-cols-1 gap-gutter-xs">
            <span class="font-label text-label-sm ${C.muted}">Desembarque</span>
            <span class="font-mono text-mono-sm ${C.strong} tabular-nums">${E.formatBR(s.disembarkDate)}</span>
          </div>
          <div class="grid grid-cols-1 gap-gutter-xs">
            <span class="font-label text-label-sm ${C.muted}">Hotel</span>
            <span class="font-mono text-mono-sm ${STATUS.HOTEL.text} tabular-nums">${E.formatBR(s.hotelDate)}</span>
          </div>
          <div class="grid grid-cols-1 gap-gutter-xs">
            <span class="font-label text-label-sm ${C.muted}">Próx. Embarque</span>
            <span class="font-mono text-mono-sm ${C.strong} tabular-nums">${E.formatBR(s.embarkDate)}</span>
          </div>
        </div>
      </article>

      <article class="${C.card}">
        ${sectionHeader('Projeção da escala', `Próximos 14 dias • ${projMonth}`,
          `<a href="#escala" aria-label="Abrir calendário completo" class="${C.btnIcon}"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">calendar_month</span></a>`)}
        <div class="grid grid-cols-7 gap-gutter-xs">${cells.join('')}</div>
        ${legend(false)}
      </article>

      <section class="grid grid-cols-2 gap-gutter-md items-stretch">
        <a href="#financas" class="h-full rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border ${C.divider} p-gutter-lg flex flex-col justify-between gap-gutter-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-state-change">
          <header class="flex items-center justify-between gap-gutter-xs">
            <span class="font-label text-label-md ${C.muted}">Saldo ${E.MONTHS_SHORT[t.getMonth()]}</span>
            <span class="material-symbols-outlined ${STATUS.FOLGA.text} text-[18px]" aria-hidden="true">account_balance_wallet</span>
          </header>
          <div class="grid grid-cols-1 gap-gutter-xs">
            <p class="font-headline text-headline-md ${fin.balance < 0 ? 'text-light-error dark:text-dark-error' : C.strong} tabular-nums">${brl.format(fin.balance)}</p>
            <p class="font-body text-body-sm ${C.muted} tabular-nums">+${brl.format(fin.income)} / -${brl.format(fin.expense)}</p>
          </div>
        </a>

        <a href="#documentos" class="h-full rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border ${C.divider} p-gutter-lg flex flex-col justify-between gap-gutter-md min-w-0 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-state-change">
          <header class="flex items-center justify-between gap-gutter-xs">
            <span class="font-label text-label-md ${C.muted}">Documentos</span>
            <span class="material-symbols-outlined ${STATUS.HOTEL.text} text-[18px]" aria-hidden="true">verified_user</span>
          </header>
          <div class="grid grid-cols-1 gap-gutter-xs min-w-0">${courseHtml}</div>
        </a>
      </section>

      <article class="${C.card}">
        ${sectionHeader('Próximas tarefas e feriados', '',
          `<span id="pending-count" class="font-label text-label-sm ${C.primaryText} shrink-0">${plural(pend.length, 'pendente', 'pendentes')}</span>`)}
        <ul class="grid grid-cols-1 gap-gutter-sm">
          ${taskItems}${holItems}
          ${!taskItems && !holItems ? emptyRow('Nenhuma tarefa pendente nem feriado próximo.') : ''}
        </ul>
        <a href="#mais" class="font-label text-label-md ${C.primaryText}">Gerenciar tarefas</a>
      </article>

      <section aria-label="Atalhos principais" class="grid grid-cols-2 gap-gutter-md">
        <a href="#folgas" class="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border ${C.divider} p-gutter-md flex items-center justify-between gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-state-change">
          <div class="grid grid-cols-1 gap-gutter-xs">
            <span class="font-label text-label-lg ${C.strong}">Comparar folgas</span>
            <span class="font-body text-body-sm ${C.muted}">${friends ? plural(friends, 'colega ativo', 'colegas ativos') : 'Adicionar colegas'}</span>
          </div>
          <span class="material-symbols-outlined ${C.primaryText} text-[20px]" aria-hidden="true">group</span>
        </a>

        <button type="button" data-action="export-ics" class="text-left rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border ${C.divider} p-gutter-md flex items-center justify-between gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-state-change">
          <div class="grid grid-cols-1 gap-gutter-xs">
            <span class="font-label text-label-lg ${C.strong}">Sincronizar</span>
            <span class="font-body text-body-sm ${C.muted}">Google / ICS</span>
          </div>
          <span class="material-symbols-outlined ${C.primaryText} text-[20px]" aria-hidden="true">sync</span>
        </button>
      </section>
    `;
  }

  // ---------- Tela: Escala ----------

  const WEEKDAYS_LONG = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

  function dayDetail(sched) {
    if (!ui.selectedDay) {
      return `<p class="font-body text-body-sm ${C.muted} text-center">Toque em um dia para ver detalhes, adicionar tarefas ou ajustar a escala.</p>`;
    }
    const date = E.parseISO(ui.selectedDay);
    const st = E.getDayStatus(date, sched);
    const hol = E.holidayOn(date);
    const phase = st.type === 'HOTEL' ? 'Véspera do embarque' : `Dia ${st.dayInPhase} de ${st.phaseTotal}`;
    const ms = E.milestones(date, 1, sched)[0];
    let milestone = ms && ms.type === 'EMBARQUE' ? 'Dia de embarque' : ms && ms.type === 'DESEMBARQUE' ? 'Dia de desembarque (1º dia de folga)' : '';
    if (st.dobra) milestone = [milestone, 'Dia de dobra'].filter(Boolean).join(' • ');
    if (st.extra) milestone = [milestone, 'Folga extra'].filter(Boolean).join(' • ');
    const dayAdj = adjustmentsOn(ui.selectedDay);
    const dayTasks = state.tasks.filter((x) => x.date === ui.selectedDay);
    const isRef = state.profile.firstEmbark === ui.selectedDay;
    return `
      <article class="${C.card}" id="day-detail">
        <header class="flex items-start justify-between gap-gutter-sm">
          <div class="min-w-0">
            <p class="font-body text-body-sm ${C.muted}">${WEEKDAYS_LONG[date.getDay()]}</p>
            <h2 class="font-headline text-headline-md ${C.strong}">${date.getDate()} de ${E.MONTHS[date.getMonth()].toLowerCase()} de ${date.getFullYear()}</h2>
          </div>
          <button type="button" data-action="select-day" data-date="" aria-label="Fechar detalhes do dia" class="${C.btnIcon}"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span></button>
        </header>
        <div class="flex flex-wrap items-center gap-gutter-sm">
          <span class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full ${STATUS[st.type].badge}">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">${STATUS[st.type].icon}</span>
            <span class="font-label text-label-md">${STATUS[st.type].label}</span>
          </span>
          <span class="font-mono text-mono-sm ${C.muted}">${phase}</span>
        </div>
        ${milestone ? `<p class="font-body text-body-md ${C.strong}">${milestone}</p>` : ''}
        ${hol ? `<p class="font-body text-body-md text-light-error dark:text-dark-error">${esc(hol.name)} — ${hol.optional ? 'ponto facultativo' : 'feriado nacional'}</p>` : ''}
        ${dayAdj.length ? `<ul class="grid grid-cols-1 gap-gutter-sm">${dayAdj.map(adjustRow).join('')}</ul>` : ''}
        <ul class="grid grid-cols-1 gap-gutter-sm">${dayTasks.map((x) => taskRow(x, { deletable: true })).join('')}</ul>
        <form data-form="day-task" class="flex gap-gutter-sm">
          <input name="title" required maxlength="80" class="${C.input}" placeholder="Nova tarefa neste dia" aria-label="Nova tarefa neste dia">
          <button type="submit" aria-label="Adicionar tarefa" class="${C.btnPrimary} px-gutter-md shrink-0"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">add</span></button>
        </form>
        <details id="adjust-day" class="pt-gutter-sm border-t ${C.divider} group" ${ui.adjustOpen ? 'open' : ''}>
          <summary class="flex items-center justify-between cursor-pointer list-none font-label text-label-lg ${C.primaryText}">
            <span class="inline-flex items-center gap-gutter-xs"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">edit_calendar</span>Ajustar escala: dobra, férias, folga, hora extra</span>
            <span class="material-symbols-outlined text-[20px] group-open:rotate-180 transition-transform" aria-hidden="true">expand_more</span>
          </summary>
          <div class="pt-gutter-md">${ui.editing && ui.editing.kind === 'adjustments' ? `<p class="font-body text-body-sm ${C.muted}">Editando um ajuste na lista abaixo.</p>` : adjustForm(null, ui.selectedDay)}</div>
        </details>
        <div class="pt-gutter-sm border-t ${C.divider} grid grid-cols-1 gap-gutter-xs">
          ${isRef
            ? `<p class="font-body text-body-sm ${C.muted}">Este é o seu embarque de referência.</p>`
            : `<button type="button" data-action="set-embark" data-date="${ui.selectedDay}" class="${C.btnOutline}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">flight_takeoff</span>Embarque mudou: embarco neste dia</button>
               <p class="font-body text-body-sm ${C.muted}">Use quando a escala atrasar ou adiantar: o ciclo passa a contar a partir desta data.</p>`}
        </div>
      </article>`;
  }

  function adjustRange(a) {
    if (a.type === 'extra' || !a.end || a.end === a.start) return E.formatBR(E.parseISO(a.start));
    const n = E.diffDays(E.parseISO(a.start), E.parseISO(a.end)) + 1;
    return `${E.formatShort(E.parseISO(a.start))} a ${E.formatBR(E.parseISO(a.end))} • ${plural(n, 'dia', 'dias')}`;
  }

  function adjustRow(a) {
    const t = ADJ_TYPES[a.type] || ADJ_TYPES.dobra;
    const tone = a.type === 'ferias' ? STATUS.FERIAS.badge : a.type === 'folga' ? STATUS.FOLGA.badge : a.type === 'dobra' ? STATUS.EMBARCADO.badge : 'bg-light-surface-container-low dark:bg-dark-surface-container ' + C.strong;
    const hours = a.type === 'extra' && a.hours ? ` • ${String(a.hours).replace('.', ',')} h` : '';
    return `<li class="flex items-center justify-between gap-gutter-sm p-gutter-sm rounded ${tone}">
      <div class="flex items-center gap-gutter-sm min-w-0">
        <span class="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">${t.icon}</span>
        <div class="min-w-0">
          <p class="font-label text-label-lg truncate">${t.label}${hours}</p>
          <p class="font-body text-body-sm opacity-90 truncate">${adjustRange(a)}${a.note ? ` • ${esc(a.note)}` : ''}</p>
        </div>
      </div>
      <div class="flex shrink-0">${rowActions('adjustments', a.id, 'ajuste')}</div>
    </li>`;
  }

  function adjustForm(a, defaultDay) {
    const type = a ? a.type : 'dobra';
    return `<form data-form="adjust" class="grid grid-cols-2 gap-gutter-sm">
      <fieldset class="col-span-2 grid grid-cols-2 gap-gutter-xs">
        <legend class="sr-only">Tipo de ajuste</legend>
        ${Object.entries(ADJ_TYPES).map(([k, t]) => `
          <label class="flex items-center gap-gutter-xs p-gutter-sm rounded border ${C.divider} cursor-pointer has-[:checked]:border-light-primary dark:has-[:checked]:border-dark-primary has-[:checked]:bg-light-primary-container dark:has-[:checked]:bg-dark-primary-container">
            <input type="radio" name="type" value="${k}" ${k === type ? 'checked' : ''} class="text-light-primary dark:text-dark-primary">
            <span class="font-label text-label-md ${C.strong}">${t.label}</span>
          </label>`).join('')}
      </fieldset>
      <label class="${C.label}">De${dateField('start', a ? a.start : defaultDay, true)}</label>
      <label class="${C.label}">Até (último dia)${dateField('end', a ? (a.end || a.start) : defaultDay, false)}</label>
      <label class="${C.label}">Horas extras
        <input name="hours" type="number" inputmode="decimal" min="0" max="24" step="0.5" value="${a && a.hours ? a.hours : ''}" placeholder="Só p/ hora extra" class="${C.input}">
      </label>
      <label class="${C.label}">Observação
        <input name="note" maxlength="80" value="${esc(a ? a.note || '' : '')}" placeholder="Opcional" class="${C.input}">
      </label>
      <p class="col-span-2 font-body text-body-sm ${C.muted}">Dobra: fica embarcado em dias de folga. Folga extra: desembarque antecipado. O ciclo normal continua depois do ajuste.</p>
      ${formButtons('adjustments', a, 'Salvar ajuste', 'edit_calendar', true)}
    </form>`;
  }

  function viewEscala() {
    const sched = mySched();
    const m = ui.escalaMonth;
    const y = m.getFullYear();
    const mo = m.getMonth();
    const daysInMonth = new Date(y, mo + 1, 0).getDate();
    const lead = new Date(y, mo, 1).getDay();
    const t = today();

    const cells = [];
    for (let i = 0; i < lead; i++) cells.push('<div aria-hidden="true"></div>');
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(y, mo, d);
      cells.push(dayCell(date, sched, { isToday: E.diffDays(date, t) === 0, showWeekday: false, selected: ui.selectedDay === E.toISO(date) }));
    }

    const stats = E.monthStats(y, mo, sched);
    const monthKey = `${y}-${String(mo + 1).padStart(2, '0')}`;
    const extraHours = state.adjustments.filter((a) => a.type === 'extra' && a.start.startsWith(monthKey)).reduce((sum, a) => sum + (Number(a.hours) || 0), 0);
    const first = new Date(y, mo, 1);
    const events = E.milestones(first, daysInMonth, sched);
    const hols = E.holidaysBetween(first, daysInMonth);
    const items = [
      ...events.map((e) => ({ date: e.date, kind: e.type })),
      ...hols.map((h) => ({ date: h.date, kind: 'FERIADO', name: h.name, optional: h.optional })),
    ].sort((a, b) => a.date - b.date);

    const EV = {
      EMBARQUE: { icon: 'flight_takeoff', label: 'Embarque', cls: STATUS.EMBARCADO.badge },
      DESEMBARQUE: { icon: 'flight_land', label: 'Desembarque (1º dia de folga)', cls: STATUS.FOLGA.badge },
      HOTEL: { icon: 'hotel', label: 'Hotel (pré-embarque)', cls: STATUS.HOTEL.badge },
    };

    const eventRows = items.map((it) => {
      if (it.kind === 'FERIADO') return holidayRow({ date: it.date, name: it.name, optional: it.optional }, sched);
      const ev = EV[it.kind];
      return `<li class="flex items-center justify-between gap-gutter-sm p-gutter-sm rounded ${ev.cls}">
        <div class="flex items-center gap-gutter-sm min-w-0">
          <span class="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">${ev.icon}</span>
          <span class="font-body text-body-md truncate">${ev.label}</span>
        </div>
        <span class="font-mono text-mono-sm shrink-0 tabular-nums">${E.formatShort(it.date)} ${E.WEEKDAYS_SHORT[it.date.getDay()]}</span>
      </li>`;
    }).join('');

    const statBox = (type, label) => `
      <div class="rounded p-gutter-sm grid grid-cols-1 gap-gutter-xs ${STATUS[type].badge}">
        <span class="font-label text-label-sm">${label}</span>
        <span class="font-headline text-headline-md tabular-nums">${stats[type]}</span>
      </div>`;

    return `
      <article class="${C.card}">
        <header class="flex items-center justify-between gap-gutter-sm">
          <button type="button" data-action="month" data-target="escala" data-delta="-1" aria-label="Mês anterior" class="${C.btnIcon}"><span class="material-symbols-outlined" aria-hidden="true">chevron_left</span></button>
          <div class="text-center">
            <h2 class="font-headline text-headline-md ${C.strong}">${E.MONTHS[mo]} ${y}</h2>
            <p class="font-body text-body-sm ${C.muted}">Regime ${state.profile.work}x${state.profile.off}</p>
          </div>
          <button type="button" data-action="month" data-target="escala" data-delta="1" aria-label="Próximo mês" class="${C.btnIcon}"><span class="material-symbols-outlined" aria-hidden="true">chevron_right</span></button>
        </header>
        <div class="grid grid-cols-7 gap-gutter-xs">
          ${E.WEEKDAYS_SHORT.map((w) => `<span class="text-center font-label text-label-sm ${C.muted}">${w}</span>`).join('')}
          ${cells.join('')}
        </div>
        ${legend(true)}
        <button type="button" data-action="month-today" data-target="escala" class="${C.btnOutline}">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">today</span>Voltar para hoje
        </button>
      </article>

      ${dayDetail(sched)}

      <section class="grid grid-cols-3 gap-gutter-sm">
        ${statBox('EMBARCADO', 'Embarcado')}${statBox('FOLGA', 'Folga')}${statBox('HOTEL', 'Hotel')}
        ${stats.FERIAS ? statBox('FERIAS', 'Férias') : ''}
        ${stats.DOBRA ? `<div class="rounded p-gutter-sm grid grid-cols-1 gap-gutter-xs ${STATUS.EMBARCADO.badge}"><span class="font-label text-label-sm">Dobra</span><span class="font-headline text-headline-md tabular-nums">${stats.DOBRA}</span></div>` : ''}
        ${extraHours ? `<div class="rounded p-gutter-sm grid grid-cols-1 gap-gutter-xs bg-light-surface-container dark:bg-dark-surface-container ${C.strong}"><span class="font-label text-label-sm">Horas extras</span><span class="font-headline text-headline-md tabular-nums">${String(extraHours).replace('.', ',')}</span></div>` : ''}
      </section>

      ${adjustmentsCard()}

      <article class="${C.card}">
        ${sectionHeader('Eventos do mês', 'Embarques, desembarques, hotel e feriados')}
        <ul class="grid grid-cols-1 gap-gutter-sm">${eventRows || emptyRow('Nenhum evento neste mês.')}</ul>
      </article>
    `;
  }

  function adjustmentsCard() {
    const list = [...state.adjustments].sort((a, b) => b.start.localeCompare(a.start));
    const editing = editingItem('adjustments');
    return `<article class="${C.card}" id="adjustments-card">
      ${sectionHeader('Ajustes da escala', 'Dobras, férias, folgas extras e horas extras')}
      <ul class="grid grid-cols-1 gap-gutter-sm">${list.map(adjustRow).join('') || emptyRow('Nenhum ajuste. Toque em um dia do calendário para ajustar.')}</ul>
      ${editing ? adjustForm(editing) : ''}
    </article>`;
  }

  // ---------- Tela: Folgas (comparador) ----------

  const PERSON_DOTS = [
    'bg-light-embarcado dark:bg-dark-embarcado',
    'bg-light-folga dark:bg-dark-folga',
    'bg-light-hotel dark:bg-dark-hotel',
    'bg-light-secondary dark:bg-dark-secondary',
    'bg-light-error dark:bg-dark-error',
    'bg-light-on-surface-variant dark:bg-dark-on-surface-variant',
  ];
  const PERIODS = { mes: { label: 'Mês', days: 28 }, trimestre: { label: 'Trimestre', days: 91 }, ano: { label: 'Ano', days: 365 } };
  const COVERAGE = {
    all: { cls: 'bg-light-folga-container dark:bg-dark-folga-container text-light-on-folga-container dark:text-dark-on-folga-container', dot: 'bg-light-folga dark:bg-dark-folga', label: 'Todos de folga' },
    some: { cls: 'bg-light-hotel-container dark:bg-dark-hotel-container text-light-on-hotel-container dark:text-dark-on-hotel-container', dot: 'bg-light-hotel dark:bg-dark-hotel', label: 'Parcial' },
    none: { cls: 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container', dot: 'bg-light-error dark:bg-dark-error', label: 'Ninguém livre' },
  };

  function participants() {
    const first = (state.profile.name || '').split(/\s+/)[0];
    return [
      { id: 'me', name: first && first !== 'Seu' ? `Você (${first})` : 'Você', sched: mySched(), regime: `${state.profile.work}x${state.profile.off}` },
      ...state.friends.map((f) => ({ id: f.id, name: f.name, sched: schedOf(f), regime: `${f.work}x${f.off}`, f })),
    ].map((p, i) => Object.assign(p, { dot: PERSON_DOTS[i % PERSON_DOTS.length] }));
  }

  function selectedParticipants(all) {
    if (!ui.compareSel) ui.compareSel = all.map((p) => p.id); // padrão: todos
    ui.compareSel = ui.compareSel.filter((id) => all.some((p) => p.id === id));
    return all.filter((p) => ui.compareSel.includes(p.id));
  }

  function freeOn(date, people) {
    return people.filter((p) => ['FOLGA', 'FERIAS'].includes(E.getDayStatus(date, p.sched).type));
  }

  function coverageOf(date, people) {
    const free = freeOn(date, people).length;
    return free === people.length ? 'all' : free === 0 ? 'none' : 'some';
  }

  const WD3 = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
  const ddmm = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  // Código de cada célula no estilo da planilha da escala (EMB, E, DSB, DOB, HTL, FER; vazio = folga)
  function codeOf(p, d) {
    const st = E.getDayStatus(d, p.sched);
    if (st.type === 'EMBARCADO') {
      if (st.dobra) return 'DOB';
      if (E.getDayStatus(E.addDays(d, -1), p.sched).type !== 'EMBARCADO') return 'EMB';
      return 'E';
    }
    // O dia do desembarque é o 1º dia de folga (dia em que volta para casa)
    if (st.type === 'FOLGA' && E.getDayStatus(E.addDays(d, -1), p.sched).type === 'EMBARCADO') return 'DSB';
    if (st.type === 'HOTEL') return 'HTL';
    if (st.type === 'FERIAS') return 'FER';
    return '';
  }

  function viewFolgas() {
    const t = today();
    const all = participants();
    const sel = selectedParticipants(all);
    const period = PERIODS[ui.comparePeriod] || PERIODS.mes;
    const minDays = ui.compareMin || 5;
    const enough = sel.length >= 2;
    const fe = editingItem('friends');

    const rows = all.map((p) => {
      const on = ui.compareSel.includes(p.id);
      return `
        <li>
          <label class="${C.row} cursor-pointer">
            <span class="flex items-center gap-gutter-sm min-w-0">
              <input type="checkbox" data-action="toggle-participant" data-id="${p.id}" ${on ? 'checked' : ''} class="rounded-sm border-light-outline dark:border-dark-outline text-light-primary focus:ring-light-primary">
              <span class="w-2.5 h-2.5 rounded-full shrink-0 ${p.dot}" aria-hidden="true"></span>
              <span class="font-body text-body-md ${C.strong} truncate">${esc(p.name)}</span>
            </span>
            <span class="font-mono text-mono-sm ${C.muted} tabular-nums shrink-0">${p.regime}</span>
          </label>
        </li>`;
    }).join('');

    // ---- Linha do tempo: uma linha por pessoa, uma coluna por dia ----
    const days = [];
    for (let i = 0; i < period.days; i++) days.push(E.addDays(t, i));
    const statusOf = (p, d) => E.getDayStatus(d, p.sched);
    const freeCount = days.map((d) => freeOn(d, sel).length);
    const todayISO = E.toISO(t);
    const selISO = ui.compareDay;
    const CODE_CLS = {
      EMB: 'bg-[#2fc84a] text-[#0b2e12] font-bold',
      DSB: 'bg-[#2fc84a] text-[#0b2e12] font-bold',
      E: 'bg-[#71879a] text-white',
      DOB: 'bg-[#4b5f70] text-white font-bold',
      HTL: 'bg-[#f2a65a] text-[#3d2207]',
      FER: 'bg-[#a8d8e8] text-[#0f3a4a]',
      '': '',
    };
    const selCls = (iso) => iso === selISO ? 'outline outline-2 outline-offset-[-2px] outline-[#1f5fbf]' : '';
    const th = 'bg-[#1f5fbf] text-white font-label text-[11px] leading-tight border-r border-white/30';
    const td = 'border-r border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60';
    const nameCell = 'sticky left-0 z-10 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-r-2 border-b border-light-outline-variant dark:border-dark-outline-variant';

    let timeline = '';
    if (enough) {
      const head = days.map((d) => {
        const iso = E.toISO(d);
        const isT = iso === todayISO;
        const hol = E.holidayOn(d);
        return `<th scope="col" class="${th} p-0 ${isT ? '!bg-[#0d3f8a]' : ''}">
          <button type="button" data-action="compare-day" data-date="${iso}" aria-label="${E.formatBR(d)}: ver quem está livre" class="w-full px-[2px] py-1 flex flex-col items-center ${selCls(iso)}">
            <span class="font-bold ${hol ? 'text-[#ffd2d2]' : ''}">${WD3[d.getDay()]}</span>
            <span class="font-mono tabular-nums ${isT ? 'underline' : ''}">${ddmm(d)}</span>
          </button></th>`;
      }).join('');
      const body = sel.map((p) => `<tr>
          <th scope="row" class="${nameCell} px-2 text-left font-body text-[12px] ${C.strong} uppercase whitespace-nowrap max-w-[132px] truncate" title="${esc(p.name)}">
            <span class="inline-block w-2 h-2 rounded-full mr-1 align-middle ${p.dot}" aria-hidden="true"></span>${esc(p.id === 'me' ? 'Você' : p.name)}</th>
          ${days.map((d) => {
            const iso = E.toISO(d);
            const code = codeOf(p, d);
            const st = statusOf(p, d);
            return `<td data-action="compare-day" data-date="${iso}" title="${esc(p.name)} • ${E.formatBR(d)}: ${STATUS_NAME[st.type]}${st.dobra ? ' (dobra)' : ''}" class="${td} ${CODE_CLS[code]} h-7 min-w-[46px] text-center font-label text-[11px] cursor-pointer ${selCls(iso)}">${code}</td>`;
          }).join('')}
        </tr>`).join('');
      const together = `<tr>
          <th scope="row" class="${nameCell} px-2 text-left font-label text-[12px] ${STATUS.FOLGA.text} whitespace-nowrap">TODOS DE FOLGA</th>
          ${days.map((d, i) => {
            const iso = E.toISO(d);
            const n = freeCount[i];
            const all = n === sel.length;
            return `<td data-action="compare-day" data-date="${iso}" title="${E.formatBR(d)}: ${n} de ${sel.length} livres" class="${td} h-8 text-center cursor-pointer ${all ? STATUS.FOLGA.badge + ' font-bold' : C.muted} ${selCls(iso)}">
              ${all ? '<span class="material-symbols-outlined text-[16px] align-middle" aria-hidden="true">check</span>' : `<span class="font-mono text-[10px] tabular-nums">${n}/${sel.length}</span>`}</td>`;
          }).join('')}
        </tr>`;
      timeline = `
        <div class="overflow-x-auto -mx-gutter-lg rounded border-y border-light-outline-variant dark:border-dark-outline-variant" id="timeline-scroll">
          <table class="border-separate border-spacing-0 w-max">
            <thead><tr><th scope="col" class="${th} sticky left-0 z-20 px-2 text-left text-[12px] font-bold">NOME</th>${head}</tr></thead>
            <tbody>${body}${together}</tbody>
          </table>
        </div>
        <div class="rounded p-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container border ${C.divider}">
          <p class="font-label text-label-sm ${C.muted} mb-gutter-xs">Legenda</p>
          <ul class="grid grid-cols-2 min-[460px]:grid-cols-3 gap-x-gutter-md gap-y-gutter-sm">
            ${[['EMB', 'Embarque'], ['E', 'Embarcado'], ['DSB', 'Desembarque'], ['FER', 'Férias'], ['HTL', 'Hotel'], ['DOB', 'Dobra'], ['', 'Folga']].map(([k, l]) => `<li class="flex items-center gap-gutter-sm min-w-0">
              <span class="w-10 h-6 shrink-0 rounded-sm flex items-center justify-center font-label text-[11px] ${k ? CODE_CLS[k] : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border ' + C.divider}" aria-hidden="true">${k}</span>
              <span class="font-body text-body-sm ${C.strong} truncate">${l}${k ? '' : ` <span class="${C.muted}">(em branco)</span>`}</span>
            </li>`).join('')}
            <li class="flex items-center gap-gutter-sm min-w-0">
              <span class="w-10 h-6 shrink-0 rounded-sm flex items-center justify-center ${STATUS.FOLGA.badge}" aria-hidden="true"><span class="material-symbols-outlined text-[16px]">check</span></span>
              <span class="font-body text-body-sm ${C.strong} truncate">Todos livres</span>
            </li>
          </ul>
        </div>
        <p class="font-body text-body-sm ${C.muted} flex items-start gap-gutter-sm">
          <span class="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">swipe</span>
          <span>Arraste a tabela para o lado para ver mais dias. Toque em um dia para ver quem está livre.</span>
        </p>
        <div class="grid grid-cols-2 gap-gutter-sm">
          <button type="button" data-action="export-folgas-xlsx" class="${C.btnOutline}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">table_view</span>Excel</button>
          <button type="button" data-action="export-folgas-png" class="${C.btnOutline}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">image</span>Imagem</button>
        </div>
        <p class="font-body text-body-sm ${C.muted} -mt-gutter-xs">Exporta a tabela do período escolhido para enviar no grupo da equipe.</p>`;
    }

    // ---- Detalhe do dia tocado ----
    let dayInfo = '';
    if (ui.compareDay && enough) {
      const d = E.parseISO(ui.compareDay);
      const free = freeOn(d, sel);
      dayInfo = `<div id="compare-day-info" class="rounded p-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container grid grid-cols-1 gap-gutter-sm">
        <div class="flex items-center justify-between gap-gutter-sm">
          <p class="font-label text-label-lg ${C.strong}">${WEEKDAYS_LONG[d.getDay()]}, ${E.formatBR(d)}</p>
          <button type="button" data-action="compare-day" data-date="" aria-label="Fechar" class="${C.btnIcon}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span></button>
        </div>
        <p class="font-body text-body-md ${free.length === sel.length ? STATUS.FOLGA.text : C.strong}">${free.length === sel.length ? 'Todos estão livres neste dia' : `${free.length} de ${sel.length} livres`}</p>
        <ul class="grid grid-cols-1 gap-gutter-xs">${sel.map((p) => {
          const st = statusOf(p, d);
          return `<li class="flex items-center justify-between gap-gutter-sm">
            <span class="flex items-center gap-gutter-xs min-w-0"><span class="w-2 h-2 rounded-full ${p.dot}"></span><span class="font-body text-body-md ${C.strong} truncate">${esc(p.name)}</span></span>
            <span class="shrink-0 px-gutter-sm py-[2px] rounded-full font-label text-label-sm ${STATUS[st.type].badge}">${STATUS_NAME[st.type]}${st.dobra ? ' (dobra)' : ''}</span>
          </li>`;
        }).join('')}</ul>
      </div>`;
    }

    // ---- Resposta direta: quando todos estão livres juntos ----
    const allRanges = enough ? E.commonOffRanges(t, period.days, sel.map((p) => p.sched)) : [];
    const ranges = allRanges.filter((r) => r.days >= minDays);
    ranges.sort((a, b) => b.days - a.days || a.start - b.start);
    const best = ranges.slice(0, 5).sort((a, b) => a.start - b.start);
    const firstTogether = allRanges[0] || null;

    // Sem nenhum dia com todos livres: melhor período com uma pessoa a menos
    let nearly = null;
    if (enough && !firstTogether && sel.length >= 3) {
      let cur = null;
      const runs = [];
      days.forEach((d, i) => {
        if (freeCount[i] >= sel.length - 1) { if (!cur) cur = { start: d, end: d, days: 0, from: i }; cur.end = d; cur.days++; }
        else if (cur) { runs.push(cur); cur = null; }
      });
      if (cur) runs.push(cur);
      runs.sort((a, b) => b.days - a.days || a.start - b.start);
      if (runs[0]) {
        const r = runs[0];
        const missing = sel.filter((p) => days.slice(r.from, r.from + r.days).some((d) => !['FOLGA', 'FERIAS'].includes(statusOf(p, d).type)));
        nearly = Object.assign(r, { missing });
      }
    }

    let answer;
    if (!enough) {
      answer = `<p class="font-body text-body-md ${C.muted}">Marque pelo menos 2 pessoas acima para comparar.</p>`;
    } else if (firstTogether) {
      const r = firstTogether;
      const startsToday = E.toISO(r.start) === todayISO;
      answer = `<div class="flex items-start gap-gutter-sm">
          <span class="material-symbols-outlined text-[28px] ${STATUS.FOLGA.text}" aria-hidden="true">celebration</span>
          <div class="min-w-0">
            <p class="font-body text-body-sm ${C.muted}">${startsToday ? 'Todos já estão livres' : 'Próxima folga juntos'}</p>
            <p class="font-headline text-headline-md ${C.strong} tabular-nums">${E.formatShort(r.start)} a ${E.formatShort(r.end)}</p>
            <p class="font-body text-body-md ${C.strong}">${plural(r.days, 'dia', 'dias')} com ${sel.length === 2 ? 'os dois' : `todos os ${sel.length}`} de folga${startsToday ? '' : ` • começa em ${plural(E.diffDays(t, r.start), 'dia', 'dias')}`}</p>
          </div>
        </div>
        <button type="button" data-action="range-event" data-start="${E.toISO(r.start)}" data-end="${E.toISO(r.end)}" class="${C.btnPrimary}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">event</span>Salvar na agenda</button>`;
    } else {
      answer = `<div class="flex items-start gap-gutter-sm">
          <span class="material-symbols-outlined text-[28px] ${STATUS.HOTEL.text}" aria-hidden="true">event_busy</span>
          <div class="min-w-0">
            <p class="font-body text-body-md ${C.strong}">Nos próximos ${period.days} dias não há nenhum dia com ${sel.length === 2 ? 'os dois' : `todos os ${sel.length}`} de folga.</p>
            ${nearly ? `<p class="font-body text-body-sm ${C.muted}">Melhor opção: <b class="${C.strong}">${E.formatShort(nearly.start)} a ${E.formatShort(nearly.end)}</b> (${plural(nearly.days, 'dia', 'dias')}) com ${sel.length - 1} de ${sel.length} livres — ${nearly.missing.map((p) => esc(p.name)).join(', ')} ${nearly.missing.length === 1 ? 'fica' : 'ficam'} de fora em parte do período.</p>` : ''}
            <p class="font-body text-body-sm ${C.muted}">${period.days < 365 ? 'Tente um período maior (Trimestre ou Ano) ou ' : ''}desmarque alguém.</p>
          </div>
        </div>`;
    }

    const rangeCards = best.map((r) => `
      <li class="flex items-center justify-between gap-gutter-sm rounded p-gutter-md ${STATUS.FOLGA.badge}">
        <div class="grid grid-cols-1 gap-gutter-xs min-w-0">
          <span class="font-mono text-mono-md tabular-nums">${E.formatShort(r.start)} → ${E.formatShort(r.end)}</span>
          <span class="font-body text-body-sm">${plural(r.days, 'dia livre', 'dias livres')} em comum</span>
        </div>
        <button type="button" data-action="range-event" data-start="${E.toISO(r.start)}" data-end="${E.toISO(r.end)}" class="shrink-0 inline-flex items-center justify-center h-9 px-gutter-md rounded bg-light-folga dark:bg-dark-folga text-light-on-folga dark:text-dark-on-folga font-label text-label-md hover:opacity-90">Criar evento</button>
      </li>`).join('');

    const periodTabs = Object.entries(PERIODS).map(([key, p]) => {
      const active = (ui.comparePeriod || 'mes') === key;
      return `<button type="button" role="tab" aria-selected="${active}" data-action="compare-period" data-period="${key}" class="px-gutter-md py-gutter-xs rounded transition-colors duration-state-change ${active
        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'}">
        <span class="font-label text-label-md">${p.label}</span></button>`;
    }).join('');

    const startLabel = E.formatShort(t);
    const friendList = state.friends.map((f, i) => `
      <li class="${C.row}">
        <span class="flex items-center gap-gutter-sm min-w-0">
          <span class="w-2.5 h-2.5 rounded-full shrink-0 ${PERSON_DOTS[(i + 1) % PERSON_DOTS.length]}" aria-hidden="true"></span>
          <span class="min-w-0">
            <span class="block font-body text-body-md ${C.strong} truncate">${esc(f.name)}</span>
            <span class="block font-mono text-mono-sm ${C.muted}">${f.work}x${f.off} • embarque ${E.formatBR(E.parseISO(f.firstEmbark))}</span>
          </span>
        </span>
        <span class="flex shrink-0">${rowActions('friends', f.id, esc(f.name))}</span>
      </li>`).join('');

    return `
      <article class="${C.card}">
        ${sectionHeader('1. Quem você quer comparar?', 'Marque as pessoas. Cada uma aparece numa linha da escala abaixo.',
          `<span class="font-label text-label-sm ${C.primaryText} shrink-0">${plural(sel.length, 'marcada', 'marcadas')}</span>`)}
        <ul class="grid grid-cols-1 gap-gutter-sm">${rows}</ul>
        ${state.friends.length ? '' : `<p class="font-body text-body-sm ${C.muted}">Você ainda não cadastrou colegas. Use "Adicionar colega" no fim da tela.</p>`}
      </article>

      <article class="${C.card}" aria-live="polite">
        ${sectionHeader('2. Resultado', '')}
        ${answer}
      </article>

      <article class="${C.card}">
        ${sectionHeader('3. Escala lado a lado', `${period.label === 'Mês' ? 'Próximas 4 semanas' : period.label === 'Trimestre' ? 'Próximos 3 meses' : 'Próximos 12 meses'} a partir de hoje`)}
        <div class="inline-flex self-start p-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container border ${C.divider} gap-gutter-xs" role="tablist" aria-label="Período">${periodTabs}</div>
        ${enough ? timeline : emptyRow('Marque pelo menos 2 pessoas.')}
        ${dayInfo}
      </article>

      <article class="${C.card}">
        ${sectionHeader('Períodos para viajar juntos', 'Todos de folga ao mesmo tempo',
          `<label class="flex items-center gap-gutter-xs font-label text-label-md ${C.muted} shrink-0">Mín.
            <select data-action="compare-min" aria-label="Mínimo de dias consecutivos" class="w-[72px] h-9 py-0 pl-gutter-sm pr-gutter-xl rounded border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm">
              ${[1, 2, 3, 4, 5, 7, 10, 14].map((n) => `<option value="${n}" ${n === minDays ? 'selected' : ''}>${n}d</option>`).join('')}
            </select>
          </label>`)}
        <ul class="grid grid-cols-1 gap-gutter-sm">${!enough ? emptyRow('Marque pelo menos 2 pessoas.')
          : rangeCards || emptyRow(`Nenhum período de ${plural(minDays, 'dia', 'dias')} ou mais com todos de folga nos próximos ${period.days} dias.`)}</ul>
      </article>

      <details id="manage-participants" class="${C.card}" ${ui.manageOpen || fe || !state.friends.length ? 'open' : ''}>
        <summary class="flex items-center justify-between gap-gutter-sm cursor-pointer list-none">
          <span class="font-body text-title-md ${C.strong}">Adicionar ou editar colegas</span>
          <span class="material-symbols-outlined ${C.muted} text-[20px]" aria-hidden="true">manage_accounts</span>
        </summary>
        <ul class="grid grid-cols-1 gap-gutter-sm">${friendList || emptyRow('Nenhum colega cadastrado.')}</ul>
        <form data-form="friend" class="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t ${C.divider}">
          <p class="col-span-2 font-label text-label-lg ${C.strong}">${fe ? 'Editar participante' : 'Adicionar participante'}</p>
          <label class="${C.label} col-span-2">Nome<input name="name" required maxlength="60" value="${esc(fe ? fe.name : '')}" class="${C.input}" placeholder="Ex.: João Souza"></label>
          <label class="${C.label}">Dias embarcado<input name="work" type="number" inputmode="numeric" min="1" max="120" value="${fe ? fe.work : 14}" required class="${C.input}"></label>
          <label class="${C.label}">Dias de folga<input name="off" type="number" inputmode="numeric" min="2" max="120" value="${fe ? fe.off : 14}" required class="${C.input}"></label>
          <label class="${C.label} col-span-2">Data de um embarque da pessoa${dateField('firstEmbark', esc(fe ? fe.firstEmbark : ''), true)}</label>
          ${formButtons('friends', fe, 'Adicionar', 'person_add', true)}
        </form>
      </details>
    `;
  }

  // ---------- Tela: Finanças ----------

  // ---------- Exportar a tabela de folgas (Excel e imagem) ----------

  function folgasExportData() {
    const t = today();
    const sel = selectedParticipants(participants());
    const period = PERIODS[ui.comparePeriod] || PERIODS.mes;
    const days = [];
    for (let i = 0; i < period.days; i++) days.push(E.addDays(t, i));
    const names = sel.map((p) => (p.id === 'me' ? (state.profile.name && state.profile.name !== 'Seu nome' ? state.profile.name : 'Você') : p.name));
    const codes = sel.map((p) => days.map((d) => codeOf(p, d)));
    const free = days.map((d) => freeOn(d, sel).length);
    return { t, sel, days, names, codes, free, period };
  }

  const exportName = (ext) => `escala-equipe-${E.toISO(today())}.${ext}`;

  async function shareOrSave(blob, filename, label) {
    const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    try {
      const file = new File([blob], filename, { type: blob.type });
      if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: label });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    saveFile(filename, blob, blob.type, label);
  }

  function exportFolgasXlsx() {
    const x = folgasExportData();
    if (x.sel.length < 1) return toast('Marque pelo menos 1 pessoa');
    const last = x.days[x.days.length - 1];
    const rows = [
      [{ v: `Escala da equipe — ${E.formatBR(x.days[0])} a ${E.formatBR(last)}`, s: 'title' }],
      [{ v: 'EMB = embarque • E = embarcado • DSB = desembarque • DOB = dobra • HTL = hotel • FER = férias • em branco = folga', s: 'note' }],
      [{ v: 'NOME', s: 'head' }].concat(x.days.map((d, i) => ({ v: WD3[d.getDay()], s: i === 0 ? 'headToday' : 'head' }))),
      [{ v: '', s: 'head' }].concat(x.days.map((d, i) => ({ v: ddmm(d), s: i === 0 ? 'headToday' : 'head' }))),
    ];
    x.names.forEach((n, r) => rows.push([{ v: n.toUpperCase(), s: 'name' }].concat(x.codes[r].map((c) => ({ v: c, s: c || 'free' })))));
    rows.push([{ v: 'TODOS DE FOLGA', s: 'name' }].concat(x.free.map((n) => (n === x.sel.length ? { v: '✓', s: 'all' } : { v: `${n}/${x.sel.length}`, s: 'part' }))));
    const bytes = Xlsx.build({
      sheet: 'Escala da equipe',
      rows,
      widths: [Math.min(40, Math.max(16, ...x.names.map((n) => n.length + 2)))].concat(x.days.map(() => 7)),
      freeze: { row: 4, col: 1 },
      heights: [22],
    });
    shareOrSave(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), exportName('xlsx'), 'Planilha Excel');
  }

  const PNG_MAX_DAYS = 62;
  const PNG_COLORS = {
    EMB: ['#2fc84a', '#0b2e12'], DSB: ['#2fc84a', '#0b2e12'], E: ['#71879a', '#ffffff'], DOB: ['#4b5f70', '#ffffff'],
    HTL: ['#f2a65a', '#3d2207'], FER: ['#a8d8e8', '#0f3a4a'],
  };

  function exportFolgasPng() {
    const x = folgasExportData();
    if (x.sel.length < 1) return toast('Marque pelo menos 1 pessoa');
    const days = x.days.slice(0, PNG_MAX_DAYS);
    const S = 2;
    const nameW = 170, colW = 46, rowH = 30, headH = 42, titleH = 56, legendH = 56, pad = 16;
    const W = pad * 2 + nameW + colW * days.length;
    const H = titleH + headH + rowH * (x.sel.length + 1) + legendH + pad;
    const cv = document.createElement('canvas');
    cv.width = W * S; cv.height = H * S;
    const g = cv.getContext('2d');
    g.scale(S, S);
    const font = (w, px) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#111827'; g.font = font(700, 18); g.textBaseline = 'middle';
    g.fillText(`Escala da equipe — ${E.formatBR(days[0])} a ${E.formatBR(days[days.length - 1])}`, pad, 24);
    g.fillStyle = '#6b7280'; g.font = font(400, 12);
    g.fillText('Gerado pelo EscalaOff', pad, 44);
    let y = titleH;
    // Cabeçalho
    g.fillStyle = '#1f5fbf'; g.fillRect(pad, y, nameW + colW * days.length, headH);
    g.fillStyle = '#ffffff'; g.font = font(700, 13); g.textAlign = 'left';
    g.fillText('NOME', pad + 8, y + headH / 2);
    g.textAlign = 'center';
    days.forEach((d, i) => {
      const cx = pad + nameW + colW * i;
      if (i === 0) { g.fillStyle = '#0d3f8a'; g.fillRect(cx, y, colW, headH); }
      g.fillStyle = E.holidayOn(d) ? '#ffd2d2' : '#ffffff';
      g.font = font(700, 11); g.fillText(WD3[d.getDay()], cx + colW / 2, y + 13);
      g.font = font(400, 11); g.fillText(ddmm(d), cx + colW / 2, y + 29);
      g.strokeStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(cx + 0.5, y); g.lineTo(cx + 0.5, y + headH); g.stroke();
    });
    y += headH;
    const drawRow = (label, labelColor, cellFn) => {
      g.textAlign = 'left'; g.fillStyle = labelColor; g.font = font(700, 12);
      let text = label;
      while (g.measureText(text).width > nameW - 14 && text.length > 3) text = text.slice(0, -2);
      if (text !== label) text = text.slice(0, -1) + '…';
      g.fillText(text, pad + 8, y + rowH / 2);
      days.forEach((d, i) => cellFn(i, pad + nameW + colW * i));
      g.strokeStyle = '#d1d5db'; g.beginPath(); g.moveTo(pad, y + rowH + 0.5); g.lineTo(pad + nameW + colW * days.length, y + rowH + 0.5); g.stroke();
      y += rowH;
    };
    x.names.forEach((n, r) => drawRow(n.toUpperCase(), '#111827', (i, cx) => {
      const c = x.codes[r][i];
      g.strokeStyle = '#e5e7eb'; g.strokeRect(cx + 0.5, y + 0.5, colW, rowH);
      if (!c) return;
      const [bg, fg] = PNG_COLORS[c];
      g.fillStyle = bg; g.fillRect(cx + 1, y + 1, colW - 2, rowH - 2);
      g.fillStyle = fg; g.font = font(c === 'E' ? 400 : 700, 11); g.textAlign = 'center';
      g.fillText(c, cx + colW / 2, y + rowH / 2);
    }));
    drawRow('TODOS DE FOLGA', '#15803d', (i, cx) => {
      const n = x.free[i];
      const all = n === x.sel.length;
      if (all) { g.fillStyle = '#d7f5dd'; g.fillRect(cx + 1, y + 1, colW - 2, rowH - 2); }
      g.fillStyle = all ? '#15803d' : '#6b7280'; g.font = font(all ? 700 : 400, all ? 15 : 11); g.textAlign = 'center';
      g.fillText(all ? '✓' : `${n}/${x.sel.length}`, cx + colW / 2, y + rowH / 2);
    });
    g.strokeStyle = '#9ca3af'; g.beginPath(); g.moveTo(pad + nameW + 0.5, titleH); g.lineTo(pad + nameW + 0.5, y); g.stroke();
    // Legenda
    let lx = pad;
    const ly = y + 26;
    g.textAlign = 'left';
    [['EMB', 'Embarque'], ['E', 'Embarcado'], ['DSB', 'Desembarque'], ['DOB', 'Dobra'], ['HTL', 'Hotel'], ['FER', 'Férias'], ['', 'Em branco = folga']].forEach(([c, l]) => {
      const [bg, fg] = c ? PNG_COLORS[c] : ['#ffffff', '#111827'];
      g.fillStyle = bg; g.fillRect(lx, ly - 10, 34, 20);
      g.strokeStyle = '#d1d5db'; g.strokeRect(lx + 0.5, ly - 9.5, 34, 20);
      g.fillStyle = fg; g.font = font(700, 10); g.textAlign = 'center'; g.fillText(c, lx + 17, ly);
      g.textAlign = 'left'; g.fillStyle = '#374151'; g.font = font(400, 12); g.fillText(l, lx + 40, ly);
      lx += 40 + g.measureText(l).width + 18;
    });
    cv.toBlob((blob) => {
      if (!blob) return toast('Não foi possível gerar a imagem');
      shareOrSave(blob, exportName('png'), 'Imagem da escala');
      if (x.days.length > PNG_MAX_DAYS) toast(`A imagem mostra os primeiros ${PNG_MAX_DAYS} dias. Use o Excel para o período todo.`);
    }, 'image/png');
  }

  function viewFinancas() {
    const m = ui.financeMonth;
    const entries = monthEntries(m);
    const tot = totals(entries);
    const stats = E.monthStats(m.getFullYear(), m.getMonth(), mySched());
    const t = today();
    const defaultDate = (t.getFullYear() === m.getFullYear() && t.getMonth() === m.getMonth()) ? t : m;
    const max = Math.max(tot.income, tot.expense, 1);
    const ed = editingItem('finances');
    const isIn = ed ? ed.amount > 0 : false;
    const amountText = ed ? String(Math.abs(ed.amount).toFixed(2)).replace('.', ',') : '';

    const rows = entries.map((f) => `
      <li class="${C.row}">
        <div class="min-w-0">
          <p class="font-body text-body-md ${C.strong} truncate">${esc(f.desc)}</p>
          <p class="font-mono text-mono-sm ${C.muted} tabular-nums">${E.formatBR(E.parseISO(f.date))}</p>
        </div>
        <div class="flex items-center gap-gutter-xs shrink-0">
          <span class="font-mono text-mono-md tabular-nums ${f.amount >= 0 ? STATUS.FOLGA.text : 'text-light-error dark:text-dark-error'}">${f.amount >= 0 ? '+' : '-'}${brlCents.format(Math.abs(f.amount))}</span>
          ${rowActions('finances', f.id, 'lançamento')}
        </div>
      </li>`).join('');

    const bar = (label, value, cls) => `
      <div class="grid grid-cols-1 gap-gutter-xs">
        <div class="flex items-center justify-between">
          <span class="font-label text-label-md ${C.muted}">${label}</span>
          <span class="font-mono text-mono-sm ${C.strong} tabular-nums">${brlCents.format(value)}</span>
        </div>
        <div class="h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
          <div class="h-full rounded-full ${cls}" style="width:${Math.round((value / max) * 100)}%"></div>
        </div>
      </div>`;

    return `
      <article class="${C.card}">
        <header class="flex items-center justify-between gap-gutter-sm">
          <button type="button" data-action="month" data-target="financas" data-delta="-1" aria-label="Mês anterior" class="${C.btnIcon}"><span class="material-symbols-outlined" aria-hidden="true">chevron_left</span></button>
          <div class="text-center">
            <p class="font-body text-body-sm ${C.muted}">Saldo de ${E.MONTHS[m.getMonth()].toLowerCase()} ${m.getFullYear()}</p>
            <h2 class="font-headline text-display-lg-mobile tabular-nums ${tot.balance < 0 ? 'text-light-error dark:text-dark-error' : C.strong}">${brlCents.format(tot.balance)}</h2>
          </div>
          <button type="button" data-action="month" data-target="financas" data-delta="1" aria-label="Próximo mês" class="${C.btnIcon}"><span class="material-symbols-outlined" aria-hidden="true">chevron_right</span></button>
        </header>
        ${bar('Entradas', tot.income, STATUS.FOLGA.solid)}
        ${bar('Saídas', tot.expense, 'bg-light-error dark:bg-dark-error')}
        <p class="font-body text-body-sm ${C.muted} pt-gutter-sm border-t ${C.divider}">
          Neste mês: ${plural(stats.EMBARCADO, 'dia embarcado', 'dias embarcados')}, ${plural(stats.FOLGA, 'dia de folga', 'dias de folga')} e ${plural(stats.HOTEL, 'dia de hotel', 'dias de hotel')}.
        </p>
      </article>

      <article class="${C.card}">
        ${sectionHeader(ed ? 'Editar lançamento' : 'Novo lançamento', '')}
        <form data-form="finance" class="grid grid-cols-2 gap-gutter-sm">
          <div class="col-span-2 inline-flex p-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container border ${C.divider} gap-gutter-xs" role="radiogroup" aria-label="Tipo">
            <label class="flex-1 cursor-pointer"><input type="radio" name="kind" value="in" ${isIn ? 'checked' : ''} class="peer sr-only"><span class="block text-center px-gutter-md py-gutter-xs rounded font-label text-label-md ${C.muted} peer-checked:bg-light-surface-container-lowest dark:peer-checked:bg-dark-surface-container-high peer-checked:text-light-folga dark:peer-checked:text-dark-folga">Entrada</span></label>
            <label class="flex-1 cursor-pointer"><input type="radio" name="kind" value="out" ${isIn ? '' : 'checked'} class="peer sr-only"><span class="block text-center px-gutter-md py-gutter-xs rounded font-label text-label-md ${C.muted} peer-checked:bg-light-surface-container-lowest dark:peer-checked:bg-dark-surface-container-high peer-checked:text-light-error dark:peer-checked:text-dark-error">Saída</span></label>
          </div>
          <label class="${C.label} col-span-2">Descrição<input name="desc" required maxlength="80" value="${esc(ed ? ed.desc : '')}" class="${C.input}" placeholder="Ex.: Passagem aérea"></label>
          <label class="${C.label}">Valor (R$)<input name="amount" type="text" inputmode="decimal" autocomplete="off" required value="${amountText}" class="${C.input}" placeholder="0,00"></label>
          <label class="${C.label}">Data${dateField('date', ed ? ed.date : E.toISO(defaultDate), true)}</label>
          ${formButtons('finances', ed, 'Adicionar', 'add', true)}
        </form>
      </article>

      <article class="${C.card}">
        ${sectionHeader('Lançamentos', plural(entries.length, 'registro', 'registros'))}
        <ul class="grid grid-cols-1 gap-gutter-sm">${rows || emptyRow('Nenhum lançamento neste mês.')}</ul>
      </article>
    `;
  }

  // ---------- Tela: Mais ----------

  function viewMais() {
    const p = state.profile;
    const te = editingItem('tasks');
    const tasks = [...pendingTasks(), ...state.tasks.filter((x) => x.done)].map((x) => taskRow(x, { deletable: true })).join('');

    const docs = docSummary();
    return `
      ${accountCard()}
      ${linkCard('#documentos', 'badge', 'Documentos e certificados', docs.total ? `${docs.okCount} de ${docs.total} em dia${docs.attention ? ` • ${docs.attention} precisam de atenção` : ''}` : 'ASO, CBSP, HUET, NRs, passaporte…', docs.attention ? 'text-light-error dark:text-dark-error' : C.primaryText)}
      ${linkCard('#voos', 'helicopter', 'Meus voos', flightSubtitle(), C.primaryText)}
      ${(() => { const ck = checklistState(); return linkCard('#embarque', 'checklist', 'Meu embarque', `Checklist ${ck.total - ck.left}/${ck.total} • diário de bordo`, C.primaryText); })()}
      ${(() => { const r = controlYear(today().getFullYear()); return linkCard('#controle', 'more_time', 'Dobras e férias', `${r.dobraDays} dias de dobra • ${r.feriasLeft} dias de férias de saldo`, C.primaryText); })()}
      ${linkCard('#lembretes', 'notifications_active', 'Lembretes no celular', state.reminders.on ? 'Ativos' : 'Avisos de embarque, voos e documentos', C.primaryText)}
      <a href="#widget" class="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border ${C.divider} p-gutter-lg flex items-center justify-between gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-state-change">
        <span class="flex items-center gap-gutter-md min-w-0">
          <span class="material-symbols-outlined ${C.primaryText} text-[24px]" aria-hidden="true">widgets</span>
          <span class="min-w-0">
            <span class="block font-label text-label-lg ${C.strong}">Widget, instalação e atalhos</span>
            <span class="block font-body text-body-sm ${C.muted}">Contagem na tela inicial e no ícone</span>
          </span>
        </span>
        <span class="material-symbols-outlined ${C.muted}" aria-hidden="true">chevron_right</span>
      </a>

      <article class="${C.card}">
        ${sectionHeader('Minha escala', 'O dia do desembarque já conta como 1º dia de folga; o último dia de folga é o dia de hotel.')}
        <form data-form="profile" class="grid grid-cols-2 gap-gutter-sm">
          <label class="${C.label} col-span-2">Nome<input name="name" required maxlength="60" value="${esc(p.name)}" class="${C.input}"></label>
          <label class="${C.label}">Unidade<input name="unit" maxlength="30" value="${esc(p.unit)}" class="${C.input}" placeholder="Ex.: P-74"></label>
          <label class="${C.label}">Base<input name="base" maxlength="30" value="${esc(p.base)}" class="${C.input}" placeholder="Ex.: Santos"></label>
          <label class="${C.label}">Dias embarcado<input name="work" type="number" min="1" max="120" required value="${p.work}" class="${C.input}"></label>
          <label class="${C.label}">Dias de folga<input name="off" type="number" min="2" max="120" required value="${p.off}" class="${C.input}"></label>
          <label class="${C.label} col-span-2">Data de um embarque (referência)${dateField('firstEmbark', esc(p.firstEmbark), true)}</label>
          <button type="submit" class="${C.btnPrimary} col-span-2"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">save</span>Salvar</button>
        </form>
      </article>

      <article class="${C.card}">
        ${sectionHeader('Tarefas', plural(pendingTasks().length, 'pendente', 'pendentes'))}
        <ul class="grid grid-cols-1 gap-gutter-sm">${tasks || emptyRow('Nenhuma tarefa.')}</ul>
        <form data-form="task" class="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t ${C.divider}">
          <label class="${C.label} col-span-2">Tarefa<input name="title" required maxlength="80" value="${esc(te ? te.title : '')}" class="${C.input}" placeholder="Ex.: Renovar passaporte"></label>
          <label class="${C.label}">Data (opcional)${dateField('date', esc(te ? te.date : ''), false)}</label>
          <label class="${C.label}">Prioridade
            <select name="priority" class="${C.input}">
              ${['alta', 'media', 'baixa'].map((v) => `<option value="${v}" ${(te ? te.priority : 'media') === v ? 'selected' : ''}>${PRIORITY[v].label}</option>`).join('')}
            </select>
          </label>
          ${formButtons('tasks', te, 'Adicionar tarefa', 'add_task', false)}
        </form>
      </article>

      <article class="${C.card}">
        ${sectionHeader('Dados e sincronização', '')}
        <p id="sync-status" class="flex items-center gap-gutter-xs font-body text-body-sm ${C.muted}">${syncLabel()}</p>
        <div class="grid grid-cols-1 gap-gutter-sm">
          <button type="button" data-action="export-ics" class="${C.btnPrimary}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">event</span>Exportar escala (.ics — 12 meses)</button>
          <button type="button" data-action="export-json" class="${C.btnOutline}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>Fazer backup (.json)</button>
          <label class="${C.btnOutline} cursor-pointer"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">upload</span>Restaurar backup
            <input type="file" accept="application/json,.json" data-action="import-json" class="sr-only">
          </label>
          <button type="button" data-action="load-demo" class="${C.btnOutline}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">auto_awesome</span>Carregar dados de exemplo</button>
          <button type="button" data-action="reset" class="${C.btnOutline} text-light-error dark:text-dark-error"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">delete_forever</span>Apagar todos os dados</button>
        </div>
        <p class="font-body text-body-sm ${C.muted}">No Google Agenda: Configurações → Importar e exportar → selecione o arquivo .ics.</p>
      </article>
    `;
  }

  // ---------- Tela: Documentos e certificados ----------

  const DOC_FILTERS = { todos: 'Todos', obrigatorio: 'Obrigatórios', pessoal: 'Pessoais' };

  function docRow(d) {
    const c = d.c;
    const tone = DOC_TONE[d.tone];
    const when = d.days < 0 ? `Venceu há ${plural(-d.days, 'dia', 'dias')}` : d.days === 0 ? 'Vence hoje' : `Vence em ${plural(d.days, 'dia', 'dias')}`;
    const extra = [c.number ? `Nº ${esc(c.number)}` : '', c.note ? esc(c.note) : ''].filter(Boolean).join(' • ');
    return `<li data-doc-name="${esc(String(c.name).toLowerCase())} ${esc(String(c.number || '').toLowerCase())}" class="relative flex items-center gap-gutter-sm p-gutter-sm pl-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden">
      <span class="absolute left-0 top-0 bottom-0 w-1 ${tone.bar}" aria-hidden="true"></span>
      <span class="w-10 h-10 shrink-0 rounded flex items-center justify-center bg-light-surface-container-lowest dark:bg-dark-surface-container-high ${TONE_TEXT[d.tone]}">
        <span class="material-symbols-outlined text-[20px]" aria-hidden="true">${docIcon(c.name)}</span>
      </span>
      <div class="min-w-0 flex-1">
        <p class="font-label text-label-lg ${C.strong} truncate">${esc(c.name)}</p>
        <p class="font-body text-body-sm ${C.muted}">${when} • ${E.formatBR(E.parseISO(c.expires))}</p>
        ${extra ? `<p class="font-body text-body-sm ${C.muted} truncate">${extra}</p>` : ''}
      </div>
      <span class="shrink-0 px-gutter-sm py-[2px] rounded-full font-label text-label-sm ${tone.pill}">${tone.label}</span>
      <div class="flex shrink-0 -mr-gutter-xs">${rowActions('courses', c.id, 'documento')}</div>
    </li>`;
  }

  function viewDocumentos() {
    const sum = docSummary();
    const filter = ui.docFilter || 'todos';
    const shown = sum.list
      .filter((d) => filter === 'todos' || (d.c.category || 'obrigatorio') === filter)
      .sort((a, b) => a.days - b.days);
    const pct = sum.total ? Math.round((sum.okCount / sum.total) * 100) : 0;
    const ce = editingItem('courses');
    const cat = ce ? ce.category || 'obrigatorio' : (filter === 'pessoal' ? 'pessoal' : 'obrigatorio');

    return `
      <article class="${C.card}">
        <header class="flex items-center justify-between gap-gutter-sm">
          <h2 class="font-body text-title-md ${C.strong}">Documentação</h2>
          <span class="font-mono text-mono-sm ${C.muted}">${sum.okCount}/${sum.total} em dia</span>
        </header>
        <div class="h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Documentos em dia">
          <div class="h-full rounded-full ${sum.critical ? DOC_TONE.soon.bar : DOC_TONE.ok.bar}" style="width:${pct}%"></div>
        </div>
        <p class="font-body text-body-sm ${C.muted}">${sum.total ? (sum.attention ? `${plural(sum.attention, 'documento precisa', 'documentos precisam')} de atenção. Avisamos aos 90, 60, 45 e 30 dias do vencimento.` : 'Tudo em dia. Avisamos aos 90, 60, 45 e 30 dias do vencimento.') : 'Cadastre seus documentos e certificados para receber os avisos de vencimento.'}</p>
      </article>

      <section class="grid grid-cols-1 gap-gutter-sm">
        <label class="relative block">
          <span class="sr-only">Buscar documento</span>
          <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[20px] ${C.muted}" aria-hidden="true">search</span>
          <input type="search" data-action="doc-search" placeholder="Buscar documento…" class="${C.input} pl-10">
        </label>
        <div role="tablist" aria-label="Categoria" class="grid grid-cols-3 gap-1 p-1 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border ${C.divider}">
          ${Object.entries(DOC_FILTERS).map(([k, label]) => `<button type="button" role="tab" aria-selected="${filter === k}" data-action="doc-filter" data-filter="${k}" class="h-9 rounded font-label text-label-lg ${filter === k ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-sm ' + C.strong : C.muted}">${label}</button>`).join('')}
        </div>
      </section>

      <article class="${C.card}">
        <ul id="doc-list" class="grid grid-cols-1 gap-gutter-sm">${shown.map(docRow).join('') || emptyRow(sum.total ? 'Nenhum documento nesta categoria.' : 'Nenhum documento cadastrado.')}</ul>
        <p id="doc-empty-search" class="hidden font-body text-body-sm ${C.muted} text-center">Nenhum documento encontrado.</p>
      </article>

      <article class="${C.card}" id="doc-form-card">
        ${sectionHeader(ce ? 'Editar documento' : 'Adicionar documento', ce ? esc(ce.name) : 'Toque em um modelo ou digite o nome')}
        ${ce ? '' : `<div class="flex flex-wrap gap-gutter-xs">${DOC_PRESETS.map((d) => `<button type="button" data-action="doc-preset" data-name="${esc(d.name)}" data-cat="${d.cat}" class="inline-flex items-center gap-1 px-gutter-sm h-8 rounded-full border ${C.divider} font-label text-label-md ${C.strong} hover:bg-light-surface-container dark:hover:bg-dark-surface-container"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">${d.icon}</span>${esc(d.name)}</button>`).join('')}</div>`}
        <form data-form="course" class="grid grid-cols-2 gap-gutter-sm">
          <label class="${C.label} col-span-2">Nome<input name="name" required maxlength="40" value="${esc(ce ? ce.name : '')}" class="${C.input}" placeholder="Ex.: ASO, NR-35, Passaporte"></label>
          <label class="${C.label}">Categoria
            <select name="category" class="${C.input}">
              <option value="obrigatorio" ${cat === 'obrigatorio' ? 'selected' : ''}>Obrigatório</option>
              <option value="pessoal" ${cat === 'pessoal' ? 'selected' : ''}>Pessoal</option>
            </select>
          </label>
          <label class="${C.label}">Número (opcional)<input name="number" maxlength="30" value="${esc(ce ? ce.number || '' : '')}" class="${C.input}"></label>
          <label class="${C.label}">Validade${dateField('expires', esc(ce ? ce.expires : ''), true)}</label>
          <label class="${C.label}">Emissão (opcional)${dateField('issued', esc(ce ? ce.issued || '' : ''), false)}</label>
          <label class="${C.label} col-span-2">Observação (opcional)<input name="note" maxlength="80" value="${esc(ce ? ce.note || '' : '')}" class="${C.input}" placeholder="Ex.: renovar na clínica X"></label>
          ${formButtons('courses', ce, 'Adicionar documento', 'add', true)}
        </form>
      </article>`;
  }

  // ---------- Tela: Meus voos ----------
  //  Voos de embarque/desembarque cadastrados pela pessoa, ligados à escala.
  //  Ao vivo: radar da OpenSky Network (via /api/radar) e links para o painel público do offvoos.com.br.

  const HUBS = {
    jacarepagua: 'Jacarepaguá (RJ)', 'sao-tome': 'São Tomé (Campos)', marica: 'Maricá', 'cabo-frio': 'Cabo Frio', macae: 'Macaé',
    vitoria: 'Vitória', aracaju: 'Aracaju', salvador: 'Salvador', fortaleza: 'Fortaleza', macapa: 'Macapá', oiapoque: 'Oiapoque', outra: 'Outra base',
  };
  const regKey = (r) => String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const flightDate = (f) => new Date(`${f.date}T${f.time || '00:00'}:00`);
  const unitCode = (u) => String(u || '').trim().toUpperCase().replace(/\s+/g, '');

  // Rota no sentido do voo: ida = base → unidade; volta = unidade → base
  function flightRoute(f) {
    const base = HUBS[f.base] && f.base !== 'outra' ? HUBS[f.base].replace(/ \(.*\)$/, '') : 'Base';
    const unit = f.dest || 'Unidade';
    return f.direction === 'volta' ? `${unit} → ${base}` : `${base} → ${unit}`;
  }

  function sortedFlights() {
    return [...state.flights].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  }

  function nextFlight() {
    const now = Date.now() - 3 * 3600e3; // continua como "próximo" até 3 h depois do horário
    return sortedFlights().find((f) => flightDate(f).getTime() >= now) || null;
  }

  function flightSubtitle() {
    const f = nextFlight();
    if (!f) return 'Cadastre o voo do embarque e acompanhe ao vivo';
    return `${f.direction === 'volta' ? 'Desembarque' : 'Embarque'} ${E.formatShort(E.parseISO(f.date))}${f.time ? ' ' + f.time : ''} • ${esc(flightRoute(f))}`;
  }

  function flightWhen(f) {
    const d = E.diffDays(today(), E.parseISO(f.date));
    const day = d === 0 ? 'Hoje' : d === 1 ? 'Amanhã' : d === -1 ? 'Ontem' : d > 0 ? `Em ${d} dias` : `Há ${-d} dias`;
    return `${day} • ${WEEKDAYS_LONG[E.parseISO(f.date).getDay()]}, ${E.formatBR(E.parseISO(f.date))}${f.time ? ` às ${f.time}` : ''}`;
  }

  function flightRow(f, past) {
    const dir = f.direction === 'volta';
    return `<li class="flex items-center justify-between gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container ${past ? 'opacity-60' : ''}">
      <div class="flex items-center gap-gutter-sm min-w-0">
        <span class="material-symbols-outlined text-[20px] shrink-0 ${dir ? STATUS.FOLGA.text : STATUS.EMBARCADO.text}" aria-hidden="true">${dir ? 'flight_land' : 'flight_takeoff'}</span>
        <div class="min-w-0">
          <p class="font-label text-label-lg ${C.strong} truncate">${esc(flightRoute(f))}</p>
          <p class="font-body text-body-sm ${C.muted} truncate">${flightWhen(f)}${f.number ? ` • voo ${esc(f.number)}` : ''}${f.aircraft ? ` • ${esc(f.aircraft)}` : ''}</p>
        </div>
      </div>
      <div class="flex shrink-0">${rowActions('flights', f.id, 'voo')}</div>
    </li>`;
  }

  const radar = { status: 'idle', data: null, error: '', at: 0, loading: false };

  // Área das bacias de Santos e Campos (igual ao servidor)
  const RADAR_BOX = { lamin: -27, lomin: -48.6, lamax: -18.5, lomax: -37 };
  const BR_REG = /^P[PRSTU][A-Z]{3}$/;

  function parseStates(json, nowSec) {
    const out = [];
    ((json && json.states) || []).forEach((st) => {
      const callsign = String(st[1] || '').trim().toUpperCase();
      const isReg = BR_REG.test(callsign);
      if (!isReg && !(st[17] === 8 && st[2] === 'Brazil')) return;
      if (st[5] == null || st[6] == null) return;
      out.push({
        icao24: String(st[0] || ''), callsign, registration: isReg ? `${callsign.slice(0, 2)}-${callsign.slice(2)}` : '',
        altitudeFt: st[7] != null ? Math.round(st[7] * 3.28084 / 10) * 10 : null,
        speedKt: st[9] != null ? Math.round(st[9] * 1.94384) : null,
        heading: st[10] != null ? Math.round(st[10]) : null,
        onGround: !!st[8], ageSec: Math.max(0, Math.round(nowSec - (st[4] || nowSec))),
      });
    });
    return out.sort((a, b) => (a.onGround - b.onGround) || a.callsign.localeCompare(b.callsign));
  }

  // 1º o próprio aparelho consulta a OpenSky (cota grátis por aparelho); se falhar, tenta o servidor do app.
  async function fetchRadar() {
    const qs = new URLSearchParams(Object.entries(RADAR_BOX).map(([k, v]) => [k, String(v)]).concat([['extended', '1']]));
    try {
      const r = await withTimeout(fetch('https://opensky-network.org/api/states/all?' + qs, { cache: 'no-store' }), 12000);
      if (r.ok) {
        const j = await r.json();
        const time = j.time || Math.round(Date.now() / 1000);
        return { time, aircraft: parseStates(j, time) };
      }
      if (r.status === 429) throw Object.assign(new Error('limite'), { code: 'limite' });
    } catch (e) {
      if (e.code === 'limite') throw e;
    }
    const r2 = await withTimeout(fetch('/api/radar', { cache: 'no-store' }), 15000);
    const j2 = await r2.json().catch(() => ({}));
    if (!r2.ok) throw Object.assign(new Error('indisponivel'), { code: 'indisponivel' });
    return j2;
  }

  function loadRadar(force) {
    if (radar.loading || (!force && radar.at && Date.now() - radar.at < 60000)) return;
    radar.loading = true;
    if (!radar.data) radar.status = 'loading';
    fetchRadar()
      .then((d) => { radar.data = d; radar.status = 'ok'; radar.error = ''; })
      .catch((e) => { radar.status = 'error'; radar.error = e.code || 'indisponivel'; })
      .finally(() => { radar.at = Date.now(); radar.loading = false; if (currentRoute() === 'voos') rerender(); });
  }

  function radarCard(f) {
    const reg = f && regKey(f.aircraft);
    let body;
    if (radar.status === 'idle' || radar.status === 'loading') {
      body = `<p class="font-body text-body-sm ${C.muted}">Buscando aeronaves no ar…</p>`;
    } else if (radar.status === 'error') {
      body = `<p class="font-body text-body-sm ${C.muted}">${radar.error === 'limite' ? 'Limite diário de consultas grátis da OpenSky atingido neste aparelho. Tente mais tarde.' : 'O radar da OpenSky não respondeu agora. Tente de novo em instantes.'}</p>`;
    } else {
      const list = radar.data.aircraft || [];
      const mine = reg ? list.find((a) => regKey(a.callsign) === reg || regKey(a.registration) === reg) : null;
      const row = (a) => `<li class="flex items-center justify-between gap-gutter-sm p-gutter-sm rounded ${mine && a === mine ? STATUS.EMBARCADO.badge : 'bg-light-surface-container-low dark:bg-dark-surface-container'}">
          <div class="flex items-center gap-gutter-sm min-w-0">
            <span class="material-symbols-outlined text-[18px] shrink-0" style="transform: rotate(${Math.round(a.heading || 0)}deg)" aria-hidden="true">navigation</span>
            <div class="min-w-0">
              <p class="font-mono text-mono-sm ${C.strong}">${esc(a.callsign || a.icao24)}</p>
              <p class="font-body text-body-sm ${C.muted} truncate">${a.onGround ? 'No solo' : `${a.altitudeFt != null ? a.altitudeFt.toLocaleString('pt-BR') + ' ft' : '—'} • ${a.speedKt != null ? a.speedKt + ' kt' : '—'}`} • há ${a.ageSec}s</p>
            </div>
          </div>
          <a href="https://map.opensky-network.org/?icao=${encodeURIComponent(a.icao24)}" target="_blank" rel="noopener" class="${C.btnIcon}" aria-label="Ver ${esc(a.callsign || a.icao24)} no mapa"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">map</span></a>
        </li>`;
      const others = list.filter((a) => a !== mine).slice(0, 8);
      body = `${reg ? (mine
          ? `<p class="font-label text-label-lg ${STATUS.FOLGA.text}">Sua aeronave ${esc(f.aircraft)} está ${mine.onGround ? 'no solo' : 'no ar'}</p><ul class="grid gap-gutter-xs">${row(mine)}</ul>`
          : `<p class="font-body text-body-sm ${C.muted}">${esc(f.aircraft)} não aparece no radar agora (pode estar no solo, sem ADS-B ou fora da cobertura).</p>`)
        : `<p class="font-body text-body-sm ${C.muted}">Informe a matrícula da aeronave no voo (ex.: PR-CGF) para destacá-la aqui.</p>`}
        <p class="font-label text-label-md ${C.muted}">${plural(list.length, 'aeronave de matrícula brasileira', 'aeronaves de matrícula brasileira')} no ar sobre as bacias de Campos e Santos</p>
        ${others.length ? `<ul class="grid gap-gutter-xs">${others.map(row).join('')}</ul>` : ''}
        <p class="font-body text-body-sm ${C.muted}">Fonte: OpenSky Network, atualizado ${new Date(radar.data.time * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. A cobertura no mar é limitada.</p>`;
    }
    return `<article class="${C.card}">
      ${sectionHeader('Radar ao vivo', 'Posição por ADS-B',
        `<button type="button" data-action="radar-refresh" aria-label="Atualizar radar" class="${C.btnIcon}"><span class="material-symbols-outlined text-[20px] ${radar.loading ? 'animate-spin' : ''}" aria-hidden="true">refresh</span></button>`)}
      ${body}
    </article>`;
  }

  function viewVoos() {
    const p = state.profile;
    const sched = mySched();
    const t = today();
    const s = E.cycleSummary(t, sched);
    const nf = nextFlight();
    const fe = editingItem('flights');
    const all = sortedFlights();
    const upcoming = all.filter((f) => !nf || flightDate(f) >= flightDate(nf));
    const past = all.filter((f) => !upcoming.includes(f)).reverse().slice(0, 5);
    const embarkISO = E.toISO(s.embarkDate);
    const disISO = E.toISO(s.disembarkDate);
    const has = (iso, dir) => state.flights.some((f) => f.date === iso && f.direction === dir);
    const suggest = [
      !has(embarkISO, 'ida') ? { dir: 'ida', iso: embarkISO, label: `Embarque ${E.formatShort(s.embarkDate)}` } : null,
      s.info.type === 'EMBARCADO' && !has(disISO, 'volta') ? { dir: 'volta', iso: disISO, label: `Desembarque ${E.formatShort(s.disembarkDate)}` } : null,
    ].filter(Boolean);
    const draft = fe || ui.flightDraft || { direction: 'ida', date: embarkISO, base: ui.lastBase || 'macae', dest: p.unit || '' };
    const unit = unitCode((nf && nf.dest) || p.unit);
    const liveBase = (nf && nf.base !== 'outra' && nf.base) || (draft.base !== 'outra' && draft.base) || 'macae';

    if (currentRoute() === 'voos') setTimeout(() => loadRadar(false), 0);

    const next = nf ? `
      <article class="${C.card}">
        <header class="flex items-center justify-between gap-gutter-sm">
          <span class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full ${nf.direction === 'volta' ? STATUS.FOLGA.badge : STATUS.EMBARCADO.badge}">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">${nf.direction === 'volta' ? 'flight_land' : 'flight_takeoff'}</span>
            <span class="font-label text-label-md">${nf.direction === 'volta' ? 'DESEMBARQUE' : 'EMBARQUE'}</span>
          </span>
          <span class="font-mono text-mono-sm ${C.muted}">${nf.number ? 'Voo ' + esc(nf.number) : ''}</span>
        </header>
        <div>
          <p class="font-body text-body-sm ${C.muted}">${flightWhen(nf)}</p>
          <h2 class="font-headline text-headline-md ${C.strong}">${esc(flightRoute(nf))}</h2>
          ${nf.aircraft || nf.note ? `<p class="font-body text-body-sm ${C.muted}">${[nf.aircraft && 'Aeronave ' + esc(nf.aircraft), nf.note && esc(nf.note)].filter(Boolean).join(' • ')}</p>` : ''}
        </div>
      </article>` : `
      <article class="${C.card}">
        <p class="font-body text-body-md ${C.strong}">Nenhum voo cadastrado.</p>
        <p class="font-body text-body-sm ${C.muted}">Cadastre o voo da troca de turma para ver a contagem e acompanhar ao vivo.</p>
      </article>`;

    return `
      ${next}

      <section class="grid grid-cols-2 gap-gutter-sm">
        <a href="https://offvoos.com.br/${liveBase}" target="_blank" rel="noopener" class="${C.btnPrimary} h-auto py-gutter-sm flex-col"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">radar</span><span>Voos ao vivo</span><span class="font-body text-body-sm opacity-90">${esc(HUBS[liveBase] || 'Base')}</span></a>
        <a href="https://offvoos.com.br/telegram${unit ? '?unit=' + encodeURIComponent(unit) : ''}" target="_blank" rel="noopener" class="${C.btnOutline} h-auto py-gutter-sm flex-col"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">notifications_active</span><span>Alerta no Telegram</span><span class="font-body text-body-sm ${C.muted}">${unit ? esc(unit) : 'Escolha a unidade'}</span></a>
      </section>
      <p class="font-body text-body-sm ${C.muted} -mt-gutter-sm">Os links abrem o offvoos.com.br, painel independente com os voos do dia por base. Confirme sempre com a sua logística.</p>

      ${radarCard(nf)}

      <article class="${C.card}">
        ${sectionHeader('Próximos voos', plural(upcoming.length, 'voo', 'voos'))}
        <ul class="grid grid-cols-1 gap-gutter-sm">${upcoming.map((f) => flightRow(f, false)).join('') || emptyRow('Nenhum voo futuro.')}</ul>
        ${past.length ? `<details><summary class="cursor-pointer font-label text-label-md ${C.muted}">Voos anteriores (${past.length})</summary><ul class="grid grid-cols-1 gap-gutter-sm pt-gutter-sm">${past.map((f) => flightRow(f, true)).join('')}</ul></details>` : ''}
      </article>

      <article class="${C.card}" id="flight-form-card">
        ${sectionHeader(fe ? 'Editar voo' : 'Cadastrar voo', fe ? '' : 'Pela sua escala')}
        ${!fe && suggest.length ? `<div class="flex flex-wrap gap-gutter-xs">${suggest.map((g) => `<button type="button" data-action="flight-suggest" data-dir="${g.dir}" data-date="${g.iso}" class="inline-flex items-center gap-1 px-gutter-sm h-8 rounded-full border ${C.divider} font-label text-label-md ${C.strong}"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">${g.dir === 'volta' ? 'flight_land' : 'flight_takeoff'}</span>${g.label}</button>`).join('')}</div>` : ''}
        <form data-form="flight" class="grid grid-cols-2 gap-gutter-sm">
          <div class="col-span-2 flex p-1 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border ${C.divider} gap-1">
            <label class="flex-1 cursor-pointer"><input type="radio" name="direction" value="ida" ${draft.direction !== 'volta' ? 'checked' : ''} class="peer sr-only"><span class="block text-center py-gutter-xs rounded font-label text-label-md ${C.muted} peer-checked:bg-light-surface-container-lowest dark:peer-checked:bg-dark-surface-container-high peer-checked:${C.strong.split(' ')[0]}">Embarque (ida)</span></label>
            <label class="flex-1 cursor-pointer"><input type="radio" name="direction" value="volta" ${draft.direction === 'volta' ? 'checked' : ''} class="peer sr-only"><span class="block text-center py-gutter-xs rounded font-label text-label-md ${C.muted} peer-checked:bg-light-surface-container-lowest dark:peer-checked:bg-dark-surface-container-high">Desembarque (volta)</span></label>
          </div>
          <label class="${C.label}">Data${dateField('date', draft.date || '', true)}</label>
          <label class="${C.label}">Horário<input name="time" type="time" value="${esc(draft.time || '')}" class="${C.input}"></label>
          <label class="${C.label}">Base (aeroporto)
            <select name="base" class="${C.input}">${Object.entries(HUBS).map(([k, v]) => `<option value="${k}" ${draft.base === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
          </label>
          <label class="${C.label}">Unidade (plataforma)<input name="dest" maxlength="30" value="${esc(draft.dest || '')}" class="${C.input}" placeholder="Ex.: P-74"></label>
          <label class="${C.label}">Nº do voo (opcional)<input name="number" maxlength="20" inputmode="numeric" value="${esc(draft.number || '')}" class="${C.input}"></label>
          <label class="${C.label}">Matrícula (opcional)<input name="aircraft" maxlength="10" value="${esc(draft.aircraft || '')}" class="${C.input} uppercase placeholder:normal-case" placeholder="Ex.: PR-CGF"></label>
          <label class="${C.label} col-span-2">Observação (opcional)<input name="note" maxlength="80" value="${esc(draft.note || '')}" class="${C.input}" placeholder="Ex.: apresentação 1h antes"></label>
          ${formButtons('flights', fe, 'Salvar voo', 'flight', true)}
        </form>
      </article>`;
  }

  // ---------- Tela: Widget de contagem (PWA e atalhos) ----------

  const WIDGET_STYLES = {
    minimalista: { label: 'Minimalista', desc: 'Foco no status atual' },
    cards: { label: 'Moderno com cards', desc: 'Métricas lado a lado' },
    contagem: { label: 'Contagem regressiva', desc: 'Número grande e barra' },
    calendario: { label: 'Calendário compacto', desc: 'Próximos 7 dias' },
  };

  // Cores fixas do widget (independentes do tema do app)
  const WT = {
    dark: {
      bg: 'bg-dark-surface-container-lowest', fg: 'text-dark-on-surface', muted: 'text-dark-on-surface-variant', line: 'border-dark-outline-variant', track: 'bg-dark-surface-container-high', tile: 'bg-dark-surface-container',
      EMBARCADO: { chip: 'bg-dark-embarcado-container text-dark-on-embarcado-container', text: 'text-dark-embarcado', solid: 'bg-dark-embarcado' },
      FOLGA: { chip: 'bg-dark-folga-container text-dark-on-folga-container', text: 'text-dark-folga', solid: 'bg-dark-folga' },
      HOTEL: { chip: 'bg-dark-hotel-container text-dark-on-hotel-container', text: 'text-dark-hotel', solid: 'bg-dark-hotel' },
    },
    light: {
      bg: 'bg-light-surface-container-lowest', fg: 'text-light-on-surface', muted: 'text-light-on-surface-variant', line: 'border-light-outline-variant', track: 'bg-light-surface-container', tile: 'bg-light-surface-container-low',
      EMBARCADO: { chip: 'bg-light-embarcado-container text-light-on-embarcado-container', text: 'text-light-embarcado', solid: 'bg-light-embarcado' },
      FOLGA: { chip: 'bg-light-folga-container text-light-on-folga-container', text: 'text-light-folga', solid: 'bg-light-folga' },
      HOTEL: { chip: 'bg-light-hotel-container text-light-on-hotel-container', text: 'text-light-hotel', solid: 'bg-light-hotel' },
    },
  };

  // Dados do widget a partir da escala de hoje
  function widgetData() {
    const p = state.profile;
    const sched = mySched();
    const t = today();
    const s = E.cycleSummary(t, sched);
    const type = s.info.type;
    let days, caption, nextName, nextDate, progress;
    if (type === 'EMBARCADO') {
      days = s.daysToDisembark; caption = 'para desembarcar'; nextName = 'Desembarque'; nextDate = s.disembarkDate; progress = s.info.dayInPhase / s.info.phaseTotal;
    } else if (type === 'FOLGA' || type === 'FERIAS') {
      days = s.daysToEmbark; caption = 'para embarcar'; nextName = s.daysToHotel > 0 && s.daysToHotel < s.daysToEmbark ? 'Hotel' : 'Embarque'; nextDate = nextName === 'Hotel' ? s.hotelDate : s.embarkDate; progress = s.info.dayInPhase / s.info.phaseTotal;
    } else {
      days = 1; caption = 'para embarcar'; nextName = 'Embarque'; nextDate = s.embarkDate; progress = 1;
    }
    const dayText = type === 'HOTEL' ? 'Hotel' : `Dia ${String(s.info.dayInPhase).padStart(2, '0')}/${s.info.phaseTotal}`;
    return { p, sched, t, s, type, days, caption, nextName, nextDate, progress, dayText };
  }

  function widgetPreview(style, dark) {
    const w = widgetData();
    const c = dark ? WT.dark : WT.light;
    const st = c[w.type] || c.FOLGA;
    const chip = `<span class="inline-flex items-center px-gutter-md py-[3px] rounded-full font-label text-label-sm ${st.chip}">${STATUS[w.type].label} • ${w.p.work}x${w.p.off}</span>`;
    const dayInfo = `<span class="font-mono text-mono-sm ${c.muted}">${w.dayText}</span>`;
    const big = (size) => `<span class="font-headline ${size} ${c.fg} tabular-nums">${plural(w.days, 'dia', 'dias')}</span>`;
    const bar = `<div class="h-1.5 rounded-full ${c.track} overflow-hidden"><div class="h-full rounded-full ${st.solid}" style="width:${Math.round(w.progress * 100)}%"></div></div>`;
    const footer = `<div class="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t ${c.line}">
        <span class="font-body text-body-sm ${c.fg}">Próx. evento: ${w.nextName}</span>
        <span class="font-mono text-mono-sm ${c.fg} tabular-nums">${E.formatShort(w.nextDate)}</span>
      </div>`;
    let inner;
    if (style === 'cards') {
      const tile = (label, date, cls) => {
        const n = E.diffDays(w.t, date);
        return `<div class="rounded ${c.tile} p-gutter-sm grid gap-[2px]">
          <span class="font-label text-label-sm ${c.muted}">${label}</span>
          <span class="font-headline text-title-lg ${cls} tabular-nums">${n}d</span>
          <span class="font-mono text-[11px] ${c.muted}">${E.formatShort(date)}</span>
        </div>`;
      };
      inner = `<div class="flex items-center justify-between">${chip}${dayInfo}</div>
        <div class="grid grid-cols-3 gap-gutter-sm">
          ${tile('Desemb.', w.s.disembarkDate, c.fg)}${tile('Hotel', w.s.hotelDate, c.HOTEL.text)}${tile('Embarque', w.s.embarkDate, c.fg)}
        </div>`;
    } else if (style === 'contagem') {
      inner = `<div class="flex items-center justify-between">${chip}${dayInfo}</div>
        <div class="flex items-baseline gap-gutter-sm">
          <span class="font-headline text-[56px] leading-none ${st.text} tabular-nums">${w.days}</span>
          <span class="font-body text-body-md ${c.muted}">${w.days === 1 ? 'dia' : 'dias'} ${w.caption}</span>
        </div>
        ${bar}
        <div class="flex items-center justify-between font-body text-body-sm ${c.muted}"><span>${Math.round(w.progress * 100)}% do período</span><span class="font-mono">${E.formatShort(w.nextDate)}</span></div>`;
    } else if (style === 'calendario') {
      const cells = [];
      for (let i = 0; i < 7; i++) {
        const d = E.addDays(w.t, i);
        const ty = E.getDayStatus(d, w.sched).type;
        cells.push(`<div class="rounded flex flex-col items-center justify-center py-gutter-xs gap-[2px] ${(c[ty] || c.FOLGA).chip} ${i === 0 ? 'ring-2 ring-inset ' + (dark ? 'ring-dark-primary' : 'ring-light-primary') : ''}">
          <span class="font-label text-[10px] opacity-80">${E.WEEKDAYS_SHORT[d.getDay()]}</span>
          <span class="font-mono text-mono-sm tabular-nums">${String(d.getDate()).padStart(2, '0')}</span>
        </div>`);
      }
      inner = `<div class="flex items-center justify-between">${chip}<span class="font-body text-body-sm ${c.fg}"><b class="font-headline">${w.days}</b> ${w.caption}</span></div>
        <div class="grid grid-cols-7 gap-gutter-xs">${cells.join('')}</div>`;
    } else {
      inner = `<div class="flex items-center justify-between">${chip}${dayInfo}</div>
        <div class="flex items-end justify-between gap-gutter-sm">${big('text-[40px] leading-none')}<span class="font-body text-body-sm ${c.fg} pb-gutter-xs">${w.caption}</span></div>
        ${footer}`;
    }
    return `<div class="rounded-xl ${c.bg} p-gutter-lg grid grid-cols-1 gap-gutter-md shadow-lg border ${c.line}" aria-label="Prévia do widget">${inner}</div>`;
  }

  // Script para o app Scriptable (iPhone): widget real na tela inicial
  function scriptableScript() {
    const p = state.profile;
    const adjust = state.adjustments
      .filter((a) => ADJ_TYPES[a.type] && ADJ_TYPES[a.type].engine && a.start && (a.end || a.start) >= E.toISO(E.addDays(today(), -400)))
      .map((a) => ({ type: ADJ_TYPES[a.type].engine, start: a.start, end: a.end && a.end >= a.start ? a.end : a.start }));
    const cfg = { firstEmbark: p.firstEmbark, work: Number(p.work), off: Number(p.off), unit: p.unit || '', dark: !!(state.widget && state.widget.dark), adjust };
    return `// EscalaOff — widget de contagem para o app Scriptable (iPhone)
// Gerado em ${E.formatBR(today())}. Se a sua escala mudar, gere o script de novo no EscalaOff.
const CONFIG = ${JSON.stringify(cfg)};
const APP_URL = "https://escalaoff.netlify.app/#inicio";

const pad = (n) => String(n).padStart(2, "0");
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const diff = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
const add = (d, n) => { const x = day0(d); x.setDate(x.getDate() + n); return x; };
const fmt = (d) => pad(d.getDate()) + "/" + pad(d.getMonth() + 1);

// Mesma regra do app: ciclo normal + ajustes (dobra, férias, folga extra)
const ADJ = (CONFIG.adjust || []).map((a) => ({ type: a.type, s: parse(a.start), e: parse(a.end) }));
function base(d) {
  const W = CONFIG.work, L = CONFIG.work + CONFIG.off;
  const pos = ((diff(parse(CONFIG.firstEmbark), d) % L) + L) % L;
  return pos < W ? "EMBARCADO" : pos === L - 1 ? "HOTEL" : "FOLGA";
}
function over(d) {
  let hit = null;
  for (const a of ADJ) if (d >= a.s && d <= a.e) hit = a;
  if (!hit) return { t: base(d) };
  if (hit.type === "DOBRA") return { t: "EMBARCADO", dobra: true };
  return { t: hit.type === "FERIAS" ? "FERIAS" : "FOLGA" };
}
function raw(d) {
  const o = over(d);
  if (o.t === "HOTEL" && ADJ.length && over(add(d, 1)).t !== "EMBARCADO") return { t: "FOLGA" };
  return o;
}
const isEmb = (d) => raw(d).t === "EMBARCADO";
function find(today, from, fn) { for (let i = from; i < 1200; i++) if (fn(add(today, i), i)) return i; return 1200; }

function summary(today) {
  const st = raw(today);
  if (st.t === "HOTEL") {
    const n = find(today, 1, (d) => isEmb(d));
    return { type: "HOTEL", label: "HOTEL", day: "Pré-embarque", days: n, caption: "para embarcar", next: "Embarque", date: add(today, n), progress: 1 };
  }
  const emb = st.t === "EMBARCADO";
  const same = (d) => (emb ? isEmb(d) : !isEmb(d));
  let back = 0; while (back < 400 && same(add(today, -(back + 1)))) back++;
  let fwd = 0; while (fwd < 400 && same(add(today, fwd + 1))) fwd++;
  const total = back + fwd + 1, dayIn = back + 1;
  const day = "Dia " + pad(dayIn) + "/" + total;
  if (emb) {
    const n = find(today, 1, (d) => !isEmb(d));
    return { type: "EMBARCADO", label: st.dobra ? "EMBARCADO • DOBRA" : "EMBARCADO", day, days: n, caption: "para desembarcar", next: "Desembarque", date: add(today, n), progress: dayIn / total };
  }
  const toEmb = find(today, 1, (d) => isEmb(d));
  const toHotel = find(today, 0, (d) => raw(d).t === "HOTEL");
  const hotelFirst = toHotel > 0 && toHotel < toEmb;
  const ferias = st.t === "FERIAS";
  return { type: ferias ? "FERIAS" : "FOLGA", label: ferias ? "FÉRIAS" : "DE FOLGA", day, days: toEmb, caption: "para embarcar", next: hotelFirst ? "Hotel" : "Embarque", date: add(today, hotelFirst ? toHotel : toEmb), progress: dayIn / total };
}

const s = summary(day0(new Date()));
const C = CONFIG.dark
  ? { bg: "#0A0C10", fg: "#E2E1ED", muted: "#C4C5D7", track: "#252836", EMBARCADO: "#60A5FA", FOLGA: "#4ADE80", HOTEL: "#FB923C", FERIAS: "#F472B6" }
  : { bg: "#FFFFFF", fg: "#1A1B23", muted: "#434655", track: "#E8ECF5", EMBARCADO: "#1D4ED8", FOLGA: "#15803D", HOTEL: "#C2410C", FERIAS: "#BE185D" };
const accent = new Color(C[s.type]);
const family = config.widgetFamily || "medium";

const w = new ListWidget();
w.backgroundColor = new Color(C.bg);
w.setPadding(14, 16, 14, 16);
w.url = APP_URL;
w.refreshAfterDate = add(new Date(), 1);

const top = w.addStack();
top.centerAlignContent();
const chip = top.addText(s.label + (s.label.includes("•") ? "" : " • " + CONFIG.work + "x" + CONFIG.off));
chip.font = Font.boldSystemFont(10);
chip.textColor = accent;
top.addSpacer();
if (family !== "small") {
  const d = top.addText(s.day);
  d.font = Font.mediumMonospacedSystemFont(10);
  d.textColor = new Color(C.muted);
}

w.addSpacer();
const big = w.addText(s.days + (s.days === 1 ? " dia" : " dias"));
big.font = Font.boldRoundedSystemFont(family === "small" ? 30 : 36);
big.textColor = new Color(C.fg);
big.minimumScaleFactor = 0.6;
const cap = w.addText(s.caption);
cap.font = Font.systemFont(11);
cap.textColor = new Color(C.muted);

w.addSpacer(6);
const barW = family === "small" ? 120 : 290;
const dc = new DrawContext();
dc.size = new Size(barW, 6);
dc.opaque = false;
dc.respectScreenScale = true;
const track = new Path();
track.addRoundedRect(new Rect(0, 0, barW, 6), 3, 3);
dc.addPath(track);
dc.setFillColor(new Color(C.track));
dc.fillPath();
const fill = new Path();
fill.addRoundedRect(new Rect(0, 0, Math.max(6, barW * s.progress), 6), 3, 3);
dc.addPath(fill);
dc.setFillColor(accent);
dc.fillPath();
const bar = w.addImage(dc.getImage());
bar.imageSize = new Size(barW, 6);

w.addSpacer(6);
const foot = w.addStack();
const nx = foot.addText("Próx.: " + s.next);
nx.font = Font.systemFont(10);
nx.textColor = new Color(C.fg);
foot.addSpacer();
const dt = foot.addText(fmt(s.date));
dt.font = Font.mediumMonospacedSystemFont(10);
dt.textColor = new Color(C.fg);

if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
`;
  }

  // Instalação (PWA)
  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (currentRoute() === 'widget') rerender(); });
  window.addEventListener('appinstalled', () => { installPrompt = null; toast('App instalado'); if (currentRoute() === 'widget') rerender(); });
  const isStandalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const PUBLIC_URL = 'https://escalaoff.netlify.app/';

  // Contador no ícone do app (Badging API)
  function updateAppBadge() {
    try {
      if (!('setAppBadge' in navigator)) return;
      if (state.widget && state.widget.badge) navigator.setAppBadge(widgetData().days).catch(() => {});
      else navigator.clearAppBadge().catch(() => {});
    } catch (e) {}
  }

  function viewWidget() {
    const wcfg = Object.assign({ style: 'minimalista', dark: true, badge: false }, state.widget || {});
    const styleBtns = Object.entries(WIDGET_STYLES).map(([key, s]) => {
      const on = wcfg.style === key;
      return `<button type="button" data-action="widget-style" data-style="${key}" aria-pressed="${on}" class="text-left rounded-md p-gutter-md grid gap-gutter-xs border transition-colors duration-state-change ${on
        ? 'border-light-primary dark:border-dark-primary bg-light-embarcado-container dark:bg-dark-embarcado-container text-light-on-embarcado-container dark:text-dark-on-embarcado-container ring-1 ring-light-primary dark:ring-dark-primary'
        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'}">
        <span class="font-label text-label-lg ${on ? '' : C.strong}">${s.label}</span>
        <span class="font-body text-body-sm ${on ? 'opacity-80' : C.muted}">${s.desc}</span>
      </button>`;
    }).join('');

    let installBtn;
    if (isStandalone()) {
      installBtn = `<div class="${C.row} justify-center"><span class="material-symbols-outlined ${STATUS.FOLGA.text}" aria-hidden="true">check_circle</span><span class="font-label text-label-lg ${C.strong}">App já instalado neste aparelho</span></div>`;
    } else if (viewer()) {
      installBtn = `<a href="${PUBLIC_URL}" target="_blank" rel="noopener" class="${C.btnPrimary} h-12"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">open_in_new</span>Abrir escalaoff.netlify.app para instalar</a>`;
    } else {
      installBtn = `<button type="button" data-action="install-pwa" class="${C.btnPrimary} h-12"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>Instalar aplicativo (PWA)</button>`;
    }

    const badgeSupported = 'setAppBadge' in navigator;
    return `
      <article class="rounded-lg bg-light-surface-container dark:bg-dark-surface-container-low border ${C.divider} p-gutter-lg grid grid-cols-1 gap-gutter-md">
        <header class="flex items-center justify-between gap-gutter-sm">
          <span class="font-label text-label-md ${C.muted}">Prévia na tela inicial</span>
          <button type="button" data-action="widget-dark" class="inline-flex items-center gap-gutter-xs h-8 px-gutter-md rounded-full border ${C.divider} bg-light-surface-container-lowest dark:bg-dark-surface-container-high ${C.strong} font-label text-label-md">
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">contrast</span>${wcfg.dark ? 'Widget Escuro' : 'Widget Claro'}
          </button>
        </header>
        ${widgetPreview(wcfg.style, wcfg.dark)}
      </article>

      <article class="${C.card}">
        ${sectionHeader('Estilo do widget', '')}
        <div class="grid grid-cols-2 gap-gutter-sm">${styleBtns}</div>
      </article>

      <article class="${C.card}">
        ${sectionHeader('Instalação PWA e widgets', 'Atalhos rápidos e contador no ícone',
          `<span class="material-symbols-outlined ${C.primaryText} text-[22px]" aria-hidden="true">install_mobile</span>`)}
        <p class="font-body text-body-md ${C.muted}">Instale o EscalaOff como app para abrir direto da tela inicial, em tela cheia e mesmo sem internet. No Android, segure o ícone para ver os atalhos (Escala, Folgas, Finanças e Widget).</p>
        ${installBtn}
        <label class="${C.row} cursor-pointer">
          <span class="min-w-0">
            <span class="block font-label text-label-lg ${C.strong}">Contador no ícone do app</span>
            <span class="block font-body text-body-sm ${C.muted}">${badgeSupported ? `Mostra ${plural(widgetData().days, 'dia', 'dias')} na bolinha do ícone (atualiza ao abrir o app)` : 'Disponível no app instalado (Android, ou iPhone com iOS 16.4+)'}</span>
          </span>
          <input type="checkbox" data-action="widget-badge" ${wcfg.badge ? 'checked' : ''} class="w-5 h-5 rounded-sm border-light-outline dark:border-dark-outline text-light-primary focus:ring-light-primary shrink-0">
        </label>
      </article>

      <article class="${C.card}">
        ${sectionHeader('Widget na tela inicial do iPhone', 'Widget real, usando o app gratuito Scriptable',
          `<span class="material-symbols-outlined ${C.primaryText} text-[22px]" aria-hidden="true">widgets</span>`)}
        <ol class="grid grid-cols-1 gap-gutter-sm font-body text-body-md ${C.strong} list-decimal pl-gutter-xl">
          <li>Instale o app <b>Scriptable</b> pela App Store (gratuito).</li>
          <li>Toque em <b>Copiar script</b> abaixo.</li>
          <li>No Scriptable, toque em <b>+</b>, cole o script e dê o nome <b>EscalaOff</b>.</li>
          <li>Na tela inicial, segure num espaço vazio → <b>+</b> → <b>Scriptable</b> → escolha o tamanho pequeno ou médio.</li>
          <li>Segure o widget → <b>Editar widget</b> → em <b>Script</b>, escolha <b>EscalaOff</b>.</li>
        </ol>
        <button type="button" data-action="copy-scriptable" class="${C.btnPrimary}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">content_copy</span>Copiar script</button>
        <p class="font-body text-body-sm ${C.muted}">O widget se atualiza sozinho todo dia e abre o EscalaOff ao ser tocado. Usa a cor ${wcfg.dark ? 'escura' : 'clara'} escolhida acima. Se mudar sua escala ou regime, copie o script de novo.</p>
        <p class="font-body text-body-sm ${C.muted} pt-gutter-sm border-t ${C.divider}"><b class="${C.strong}">Android:</b> widgets na tela inicial ainda exigem um app nativo. Por enquanto, use os atalhos do ícone e o contador.</p>
      </article>
    `;
  }

  function copyText(text, okMsg) {
    const fallback = () => openTextDialog('Script do widget', 'Selecione todo o texto, copie e cole no Scriptable.', text);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => toast(okMsg)).catch(fallback);
      } else fallback();
    } catch (e) { fallback(); }
  }

  function widgetAction(action, el) {
    state.widget = Object.assign({ style: 'minimalista', dark: true, badge: false }, state.widget || {});
    switch (action) {
      case 'widget-style': state.widget.style = el.dataset.style; save(); rerender(); return true;
      case 'widget-dark': state.widget.dark = !state.widget.dark; save(); rerender(); return true;
      case 'copy-scriptable': copyText(scriptableScript(), 'Script copiado. Cole no Scriptable'); return true;
      case 'install-pwa':
        if (installPrompt) {
          installPrompt.prompt();
          installPrompt.userChoice.then(() => { installPrompt = null; rerender(); }).catch(() => {});
        } else if (isIOS()) {
          openTextDialog('Instalar no iPhone', 'No Safari: toque em Compartilhar (quadrado com seta) → "Adicionar à Tela de Início" → Adicionar.', PUBLIC_URL);
        } else {
          openTextDialog('Instalar o app', 'No Chrome: menu ⋮ → "Instalar app" ou "Adicionar à tela inicial". No computador, use o ícone de instalar na barra de endereço.', PUBLIC_URL);
        }
        return true;
      default: return false;
    }
  }

  // ---------- Rotas ----------

  // ---------- Meu embarque: checklist e diário ----------


  // Primeiro dia da sequência embarcada que contém a data (ou null se não estiver embarcado)
  function embarkStartFor(date, sched = mySched()) {
    if (E.getDayStatus(date, sched).type !== 'EMBARCADO') return null;
    let d = date;
    for (let i = 0; i < 240 && E.getDayStatus(E.addDays(d, -1), sched).type === 'EMBARCADO'; i++) d = E.addDays(d, -1);
    return d;
  }

  function embarkEndFor(start, sched = mySched()) {
    let d = start;
    for (let i = 0; i < 240 && E.getDayStatus(E.addDays(d, 1), sched).type === 'EMBARCADO'; i++) d = E.addDays(d, 1);
    return d;
  }

  // Embarque que o checklist está preparando: o atual (se embarcado) ou o próximo
  function checklistTarget() {
    const t = today();
    const sched = mySched();
    const cur = embarkStartFor(t, sched);
    if (cur) {
      // Embarcado: o checklist já prepara o próximo embarque
      let d = E.addDays(embarkEndFor(cur, sched), 1);
      for (let i = 0; i < 400 && E.getDayStatus(d, sched).type !== 'EMBARCADO'; i++) d = E.addDays(d, 1);
      return { date: d, onboard: true, since: cur, days: E.diffDays(t, d) };
    }
    const s = E.cycleSummary(t, sched);
    return { date: s.embarkDate, onboard: false, days: E.diffDays(t, s.embarkDate) };
  }

  function checklistState() {
    const target = checklistTarget();
    const key = E.toISO(target.date);
    const done = state.checkDone && state.checkDone.key === key ? state.checkDone.ids.filter((id) => state.checklist.some((c) => c.id === id)) : [];
    return { target, key, done, total: state.checklist.length, left: state.checklist.length - done.length };
  }

  function checklistItem(c, done) {
    const on = done.includes(c.id);
    return `<li class="flex items-center gap-gutter-sm min-h-[44px] px-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container">
      <label class="flex items-center gap-gutter-sm flex-1 min-w-0 cursor-pointer py-gutter-xs">
        <input type="checkbox" data-action="toggle-check" data-id="${c.id}" ${on ? 'checked' : ''} class="w-5 h-5 rounded-sm border-light-outline dark:border-dark-outline text-light-primary focus:ring-light-primary">
        <span class="font-body text-body-md ${C.strong} ${on ? 'line-through opacity-60' : ''}">${esc(c.text)}</span>
      </label>
      <button type="button" data-action="delete" data-kind="checklist" data-id="${c.id}" aria-label="Remover ${esc(c.text)}" class="${C.btnIcon}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span></button>
    </li>`;
  }

  function diaryGroups() {
    const sched = mySched();
    const groups = new Map();
    [...state.diary].sort((a, b) => b.date.localeCompare(a.date)).forEach((d) => {
      const start = embarkStartFor(E.parseISO(d.date), sched);
      const key = start ? E.toISO(start) : 'terra-' + d.date.slice(0, 7);
      if (!groups.has(key)) {
        const title = start
          ? `Embarque de ${ddmm(start)} a ${E.formatBR(embarkEndFor(start, sched))}`
          : `Em terra • ${E.MONTHS[Number(d.date.slice(5, 7)) - 1]} ${d.date.slice(0, 4)}`;
        groups.set(key, { title, onboard: !!start, items: [] });
      }
      groups.get(key).items.push(d);
    });
    return [...groups.values()];
  }

  function viewEmbarque() {
    const ck = checklistState();
    const tg = ck.target;
    const pct = ck.total ? Math.round(((ck.total - ck.left) / ck.total) * 100) : 0;
    const de = editingItem('diary');
    const groups = Object.keys(CHECK_GROUPS).map((g) => {
      const items = state.checklist.filter((c) => (CHECK_GROUPS[c.group] ? c.group : 'antes') === g);
      if (!items.length) return '';
      return `<div class="grid grid-cols-1 gap-gutter-xs">
        <p class="font-label text-label-md ${C.muted} uppercase tracking-wide">${CHECK_GROUPS[g]}</p>
        <ul class="grid grid-cols-1 gap-gutter-xs">${items.map((c) => checklistItem(c, ck.done)).join('')}</ul>
      </div>`;
    }).join('');
    const diary = diaryGroups().map((g) => `
      <section class="grid grid-cols-1 gap-gutter-xs">
        <p class="flex items-center gap-gutter-xs font-label text-label-md ${C.muted}"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">${g.onboard ? 'directions_boat' : 'home'}</span>${esc(g.title)}</p>
        <ul class="grid grid-cols-1 gap-gutter-xs">${g.items.map((d) => `
          <li class="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container grid grid-cols-1 gap-1">
            <div class="flex items-center justify-between gap-gutter-sm">
              <p class="font-label text-label-md ${C.strong}">${WEEKDAYS_LONG[E.parseISO(d.date).getDay()]}, ${E.formatBR(E.parseISO(d.date))}${d.unit ? ` • ${esc(d.unit)}` : ''}</p>
              <div class="flex shrink-0 -mr-gutter-xs">${rowActions('diary', d.id, 'anotação')}</div>
            </div>
            <p class="font-body text-body-md ${C.strong} whitespace-pre-line break-words">${esc(d.text)}</p>
          </li>`).join('')}</ul>
      </section>`).join('');

    return `
      <article class="${C.card}">
        <header class="flex items-center justify-between gap-gutter-sm">
          <div class="min-w-0">
            <h2 class="font-body text-title-md ${C.strong}">Próximo embarque</h2>
            <p class="font-body text-body-sm ${C.muted}">${E.formatBR(tg.date)} • ${tg.days === 0 ? 'hoje' : tg.days === 1 ? 'amanhã' : `em ${tg.days} dias`}${state.profile.unit ? ` • ${esc(state.profile.unit)}` : ''}</p>
            ${tg.onboard ? `<p class="font-body text-body-sm ${STATUS.EMBARCADO.text}">Você está embarcado desde ${E.formatBR(tg.since)}</p>` : ''}
          </div>
          <span class="font-mono text-mono-sm ${ck.left ? C.muted : STATUS.FOLGA.text} shrink-0">${ck.total - ck.left}/${ck.total}</span>
        </header>
        <div class="h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Checklist pronto">
          <div class="h-full rounded-full bg-light-folga dark:bg-dark-folga" style="width:${pct}%"></div>
        </div>
        <p class="font-body text-body-sm ${C.muted}">${ck.total ? (ck.left ? `Faltam ${plural(ck.left, 'item', 'itens')}. O checklist recomeça sozinho a cada embarque.` : 'Tudo pronto para o embarque!') : 'Adicione os itens que você sempre leva.'}</p>
      </article>

      <article class="${C.card}">
        ${sectionHeader('Checklist de embarque', 'Marque o que já está pronto', ck.done.length ? `<button type="button" data-action="check-reset" class="font-label text-label-md ${C.primaryText} shrink-0">Desmarcar tudo</button>` : '')}
        ${groups || emptyRow('Nenhum item no checklist.')}
        <form data-form="check-item" class="grid grid-cols-[1fr_auto] gap-gutter-sm pt-gutter-sm border-t ${C.divider}">
          <label class="${C.label} col-span-2">Novo item<input name="text" required maxlength="60" class="${C.input}" placeholder="Ex.: Protetor solar"></label>
          <select name="group" aria-label="Grupo" class="${C.input}">${Object.entries(CHECK_GROUPS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
          <button type="submit" class="${C.btnPrimary}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>Adicionar</button>
        </form>
        ${state.checklist.length < DEFAULT_CHECKLIST.length ? `<button type="button" data-action="check-defaults" class="${C.btnOutline}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">restart_alt</span>Repor itens sugeridos</button>` : ''}
      </article>

      <article class="${C.card}" id="diary-card">
        ${sectionHeader('Diário de embarque', 'Anotações separadas por embarque')}
        <form data-form="diary" class="grid grid-cols-2 gap-gutter-sm">
          <label class="${C.label}">Data${dateField('date', esc(de ? de.date : E.toISO(today())), true)}</label>
          <label class="${C.label}">Unidade<input name="unit" maxlength="30" value="${esc(de ? de.unit || '' : state.profile.unit || '')}" class="${C.input}" placeholder="Ex.: P-74"></label>
          <label class="${C.label} col-span-2">Anotação<textarea name="text" required maxlength="1000" rows="3" class="${C.input} h-auto py-gutter-sm" placeholder="Ex.: Troca de turma tranquila. Parada na sonda dia 15.">${esc(de ? de.text : '')}</textarea></label>
          ${formButtons('diary', de, 'Salvar anotação', 'edit_note', true)}
        </form>
        ${diary || emptyRow('Nenhuma anotação ainda.')}
      </article>`;
  }

  // ---------- Dobras e férias ----------

  function overlapDays(startISO, endISO, from, to) {
    const s = E.parseISO(startISO);
    const e = E.parseISO(endISO && endISO >= startISO ? endISO : startISO);
    const a = s > from ? s : from;
    const b = e < to ? e : to;
    return b < a ? 0 : E.diffDays(a, b) + 1;
  }

  function controlYear(year) {
    const from = new Date(year, 0, 1);
    const to = new Date(year, 11, 31);
    const inYear = state.adjustments.filter((a) => a.start && overlapDays(a.start, a.end, from, to) > 0);
    const sum = (type) => inYear.filter((a) => a.type === type).reduce((s, a) => s + overlapDays(a.start, a.end, from, to), 0);
    const ctl = state.control;
    const dobraDays = sum('dobra');
    const feriasDays = sum('ferias');
    const hours = inYear.filter((a) => a.type === 'extra').reduce((s, a) => s + (Number(a.hours) || 0), 0);
    const t = today();
    const feriasUsed = state.adjustments.filter((a) => a.type === 'ferias' && a.start).reduce((s, a) => s + overlapDays(a.start, a.end, from, t < to ? t : to), 0);
    return {
      list: inYear.sort((a, b) => a.start.localeCompare(b.start)),
      dobraDays, dobraCount: inYear.filter((a) => a.type === 'dobra').length,
      feriasDays, feriasUsed, feriasLeft: Math.max(0, (Number(ctl.ferias) || 0) - feriasDays),
      folgaExtra: sum('folga'), hours,
      value: dobraDays * (Number(ctl.dobraValue) || 0) + hours * (Number(ctl.hourValue) || 0),
    };
  }

  const money = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const moneyInput = (v) => (Number(v) ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');

  function statTile(icon, label, value, sub, tone) {
    return `<div class="rounded p-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container grid grid-cols-1 gap-1 min-w-0">
      <span class="flex items-center gap-gutter-xs font-label text-label-md ${C.muted}"><span class="material-symbols-outlined text-[18px] ${tone || C.primaryText}" aria-hidden="true">${icon}</span>${label}</span>
      <span class="font-mono text-[22px] leading-tight ${C.strong} tabular-nums">${value}</span>
      ${sub ? `<span class="font-body text-body-sm ${C.muted}">${sub}</span>` : ''}
    </div>`;
  }

  function viewControle() {
    const year = ui.ctlYear || today().getFullYear();
    const r = controlYear(year);
    const ctl = state.control;
    const ae = editingItem('adjustments');
    const quota = Number(ctl.ferias) || 0;
    const fpct = quota ? Math.min(100, Math.round((r.feriasDays / quota) * 100)) : 0;
    return `
      <article class="${C.card}">
        <header class="flex items-center justify-between gap-gutter-sm">
          <button type="button" data-action="ctl-year" data-delta="-1" aria-label="Ano anterior" class="${C.btnIcon}"><span class="material-symbols-outlined" aria-hidden="true">chevron_left</span></button>
          <h2 class="font-body text-title-md ${C.strong} tabular-nums">${year}</h2>
          <button type="button" data-action="ctl-year" data-delta="1" aria-label="Próximo ano" class="${C.btnIcon}"><span class="material-symbols-outlined" aria-hidden="true">chevron_right</span></button>
        </header>
        <div class="grid grid-cols-2 gap-gutter-sm">
          ${statTile('more_time', 'Dobras', `${r.dobraDays} d`, r.dobraCount ? plural(r.dobraCount, 'dobra', 'dobras') : 'Nenhuma no ano', STATUS.EMBARCADO.text)}
          ${statTile('luggage', 'Férias', `${r.feriasDays} d`, quota ? `${r.feriasLeft} de ${quota} dias de saldo` : 'Defina o direito anual', STATUS.FERIAS.text)}
          ${statTile('schedule', 'Horas extras', `${String(Math.round(r.hours * 10) / 10).replace('.', ',')} h`, '', C.primaryText)}
          ${statTile('event_available', 'Folgas extras', `${r.folgaExtra} d`, '', STATUS.FOLGA.text)}
        </div>
        ${quota ? `<div class="grid grid-cols-1 gap-1">
          <div class="flex justify-between font-label text-label-sm ${C.muted}"><span>Férias marcadas no ano</span><span>${r.feriasDays}/${quota} dias</span></div>
          <div class="h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${fpct}" aria-label="Férias marcadas"><div class="h-full rounded-full ${STATUS.FERIAS.solid}" style="width:${fpct}%"></div></div>
        </div>` : ''}
        <div class="flex items-center justify-between gap-gutter-sm p-gutter-md rounded ${STATUS.FOLGA.badge}">
          <span class="font-label text-label-lg">Valor estimado a receber</span>
          <span class="font-mono text-[20px] tabular-nums">${money(r.value)}</span>
        </div>
        <p class="font-body text-body-sm ${C.muted}">${Number(ctl.dobraValue) || Number(ctl.hourValue) ? 'Dias de dobra × valor da diária + horas extras × valor da hora. É uma estimativa: confira no contracheque.' : 'Informe abaixo o valor da diária de dobra e da hora extra para ver a estimativa.'}</p>
      </article>

      <article class="${C.card}">
        ${sectionHeader(`Lançamentos de ${year}`, 'Dobras, férias, folgas extras e horas extras', `<button type="button" data-action="ctl-add" class="font-label text-label-md ${C.primaryText} shrink-0 inline-flex items-center gap-1"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>Lançar</button>`)}
        ${ui.ctlAdd || ae ? adjustForm(ae, E.toISO(today())) : ''}
        <ul class="grid grid-cols-1 gap-gutter-sm">${r.list.map(adjustRow).join('') || emptyRow('Nada lançado neste ano. Toque em "Lançar" ou ajuste um dia na tela Escala.')}</ul>
      </article>

      <article class="${C.card}">
        ${sectionHeader('Valores e direito a férias', 'Usados só para os cálculos acima')}
        <form data-form="control" class="grid grid-cols-2 gap-gutter-sm">
          <label class="${C.label}">Diária de dobra (R$)<input name="dobraValue" inputmode="decimal" value="${moneyInput(ctl.dobraValue)}" class="${C.input}" placeholder="Ex.: 850,00"></label>
          <label class="${C.label}">Hora extra (R$)<input name="hourValue" inputmode="decimal" value="${moneyInput(ctl.hourValue)}" class="${C.input}" placeholder="Ex.: 75,00"></label>
          <label class="${C.label} col-span-2">Dias de férias por ano<input name="ferias" type="number" min="0" max="90" value="${Number(ctl.ferias) || 0}" class="${C.input}"></label>
          <button type="submit" class="${C.btnPrimary} col-span-2"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">save</span>Salvar valores</button>
        </form>
      </article>`;
  }

  // ---------- Lembretes no celular ----------

  const REM_SHOWN = 'escalaoff_reminders_shown_v1';
  const REM_CACHE = 'escalaoff-data';

  // Lista dos lembretes dos próximos 12 meses: quando avisar (fire) e a data do evento
  function reminderEvents() {
    const r = Object.assign({}, REM_DEFAULT, state.reminders);
    const t = today();
    const sched = mySched();
    const list = [];
    const add = (key, eventDate, before, title, body, route) => {
      const fire = E.addDays(eventDate, -before);
      list.push({ key, fire: E.toISO(fire < t ? t : fire), event: E.toISO(eventDate), title, body, route });
    };
    const unit = state.profile.unit ? ` • ${state.profile.unit}` : '';
    let prev = E.getDayStatus(E.addDays(t, -1), sched).type;
    for (let i = 0; i < 366; i++) {
      const d = E.addDays(t, i);
      const cur = E.getDayStatus(d, sched).type;
      if (r.embark !== null && r.embark >= 0 && cur === 'EMBARCADO' && prev !== 'EMBARCADO') {
        const n = r.embark;
        add('emb:' + E.toISO(d), d, n, n ? `Embarque em ${plural(n, 'dia', 'dias')}` : 'Embarque hoje', `${E.formatBR(d)}${unit}. Confira o checklist do embarque.`, 'embarque');
      }
      if (r.disembark !== null && r.disembark >= 0 && cur !== 'EMBARCADO' && prev === 'EMBARCADO') {
        const n = r.disembark;
        add('dsb:' + E.toISO(d), d, n, n ? `Desembarque em ${plural(n, 'dia', 'dias')}` : 'Desembarque hoje', `${E.formatBR(d)}. Bom retorno para casa!`, 'inicio');
      }
      prev = cur;
    }
    if (r.docs !== null && r.docs > 0) state.courses.forEach((c) => {
      if (!c.expires) return;
      const d = E.parseISO(c.expires);
      if (E.diffDays(t, d) < -1) return;
      add('doc:' + c.id + ':' + c.expires, d, r.docs, `${c.name} vence em breve`, `Validade: ${E.formatBR(d)}. Agende a renovação.`, 'documentos');
    });
    if (r.flights) state.flights.forEach((f) => {
      const d = E.parseISO(f.date);
      if (d < t) return;
      add('voo:' + f.id + ':' + f.date, d, 1, `Voo ${f.direction === 'volta' ? 'de volta' : 'de embarque'}: ${E.formatBR(d)}`, `${flightRoute(f)}${f.time ? ' às ' + f.time : ''}${f.number ? ' • ' + f.number : ''}`, 'voos');
    });
    if (r.tasks) state.tasks.forEach((x) => {
      if (x.done || !x.date) return;
      const d = E.parseISO(x.date);
      if (d < t) return;
      add('task:' + x.id + ':' + x.date, d, 0, 'Tarefa para hoje', x.title, 'mais');
    });
    return list.sort((a, b) => a.fire.localeCompare(b.fire) || a.event.localeCompare(b.event));
  }

  const notifySupported = () => typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;

  async function readShown() {
    try {
      if (window.caches) { const res = await (await caches.open(REM_CACHE)).match('./__reminders-shown.json'); if (res) return await res.json(); }
    } catch (e) {}
    try { return JSON.parse(localStorage.getItem(REM_SHOWN) || '{}'); } catch (e) { return {}; }
  }

  async function writeShown(shown) {
    // guarda só os últimos 60 dias
    const limit = E.toISO(E.addDays(today(), -60));
    Object.keys(shown).forEach((k) => { if (shown[k] < limit) delete shown[k]; });
    try { localStorage.setItem(REM_SHOWN, JSON.stringify(shown)); } catch (e) {}
    try { if (window.caches) await (await caches.open(REM_CACHE)).put('./__reminders-shown.json', new Response(JSON.stringify(shown), { headers: { 'Content-Type': 'application/json' } })); } catch (e) {}
  }

  async function showNotification(title, body, tag, route) {
    const opts = { body, tag, icon: './icons/icon-192.png', badge: './icons/icon-192.png', data: { url: './#' + (route || 'inicio') } };
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) { await reg.showNotification(title, opts); return true; }
    } catch (e) {}
    try { new Notification(title, opts); return true; } catch (e) { return false; }
  }

  // Salva a lista para o service worker avisar mesmo com o app fechado (Android/Chrome)
  async function syncReminderCache() {
    const r = Object.assign({}, REM_DEFAULT, state.reminders);
    try {
      if (!window.caches) return;
      const events = r.on ? reminderEvents().slice(0, 200) : [];
      await (await caches.open(REM_CACHE)).put('./__reminders.json', new Response(JSON.stringify({ updated: Date.now(), events }), { headers: { 'Content-Type': 'application/json' } }));
      const reg = await navigator.serviceWorker.getRegistration();
      if (r.on && reg && 'periodicSync' in reg) {
        const st = navigator.permissions ? await navigator.permissions.query({ name: 'periodic-background-sync' }).catch(() => null) : null;
        if (!st || st.state === 'granted') await reg.periodicSync.register('escalaoff-reminders', { minInterval: 6 * 60 * 60 * 1000 }).catch(() => {});
      }
    } catch (e) {}
  }

  let remChecking = false;
  async function checkReminders() {
    const r = Object.assign({}, REM_DEFAULT, state.reminders);
    syncReminderCache();
    if (remChecking || !r.on || !notifySupported() || Notification.permission !== 'granted') return;
    remChecking = true;
    try {
      const iso = E.toISO(today());
      const shown = await readShown();
      const due = reminderEvents().filter((ev) => ev.fire <= iso && iso <= ev.event && !shown[ev.key]);
      for (const ev of due.slice(0, 5)) {
        if (await showNotification(ev.title, ev.body, ev.key, ev.route)) shown[ev.key] = iso;
      }
      if (due.length) await writeShown(shown);
    } finally { remChecking = false; }
  }

  // .ics com alarmes: o calendário do celular avisa mesmo sem o app aberto
  function remindersICS() {
    const pad = (n) => String(n).padStart(2, '0');
    const ymd = (iso) => iso.replace(/-/g, '');
    const now = new Date();
    const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}00Z`;
    const escI = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EscalaOff//Lembretes//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:EscalaOff – lembretes'];
    reminderEvents().forEach((ev) => {
      const before = E.diffDays(E.parseISO(ev.fire), E.parseISO(ev.event));
      const trigger = before > 0 ? `-P${before - 1}DT15H` : 'PT9H'; // 9h da manhã do dia do aviso
      const end = E.toISO(E.addDays(E.parseISO(ev.event), 1));
      lines.push('BEGIN:VEVENT', `UID:${ev.key.replace(/[^\w:-]/g, '')}@escalaoff`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${ymd(ev.event)}`, `DTEND;VALUE=DATE:${ymd(end)}`,
        `SUMMARY:${escI(ev.title.replace(/ em \d+ dias?$/, '').replace(/ hoje$/, ''))}`, `DESCRIPTION:${escI(ev.body)}`, 'TRANSP:TRANSPARENT',
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escI(ev.title)}`, `TRIGGER:${trigger}`, 'END:VALARM', 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map((l) => (l.length > 74 ? l.match(/.{1,74}/g).join('\r\n ') : l)).join('\r\n') + '\r\n';
  }

  function remSelect(name, value, options, label) {
    return `<select name="${name}" aria-label="${label}" class="${C.input} !w-[148px] shrink-0 h-10 py-0 pl-gutter-sm pr-gutter-xl">${options.map(([v, l]) => `<option value="${v}" ${String(value) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  }

  function viewLembretes() {
    const r = Object.assign({}, REM_DEFAULT, state.reminders);
    const sup = notifySupported();
    const perm = sup ? Notification.permission : 'unsupported';
    const iosNeedsInstall = isIOS() && !isStandalone();
    let status;
    if (iosNeedsInstall) status = { icon: 'install_mobile', tone: STATUS.HOTEL.badge, text: 'No iPhone, as notificações só funcionam com o app instalado: toque em Compartilhar → "Adicionar à Tela de Início" e abra o EscalaOff por lá. Enquanto isso, use a agenda abaixo.' };
    else if (!sup) status = { icon: 'notifications_off', tone: STATUS.HOTEL.badge, text: 'Este navegador não mostra notificações. Use a opção da agenda abaixo, que funciona em qualquer celular.' };
    else if (perm === 'denied') status = { icon: 'notifications_off', tone: 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container', text: 'As notificações estão bloqueadas para este site. Libere em Configurações do navegador → Notificações e volte aqui.' };
    else if (perm === 'granted' && r.on) status = { icon: 'notifications_active', tone: STATUS.FOLGA.badge, text: 'Lembretes ativos neste aparelho. Você recebe o aviso ao abrir o app e, no Android com o app instalado, também com ele fechado.' };
    else status = { icon: 'notifications', tone: 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container', text: 'Ative para receber avisos de embarque, desembarque, voos e documentos.' };
    const next = r.on ? reminderEvents().slice(0, 6) : [];
    const days = (n, zero) => [[0, zero], [1, '1 dia antes'], [2, '2 dias antes'], [3, '3 dias antes'], [5, '5 dias antes'], [7, '7 dias antes']].filter(([v]) => n || v > 0);
    const row = (icon, label, control) => `<li class="flex items-center justify-between gap-gutter-sm min-h-[48px]">
      <span class="flex items-center gap-gutter-sm min-w-0 flex-1"><span class="material-symbols-outlined text-[20px] shrink-0 ${C.primaryText}" aria-hidden="true">${icon}</span><span class="font-body text-body-md ${C.strong} leading-tight">${label}</span></span>${control}</li>`;
    const toggle = (name, on) => `<input type="checkbox" name="${name}" ${on ? 'checked' : ''} class="w-5 h-5 rounded-sm border-light-outline dark:border-dark-outline text-light-primary focus:ring-light-primary">`;
    return `
      <article class="${C.card}">
        <div class="flex items-start gap-gutter-sm p-gutter-md rounded ${status.tone}">
          <span class="material-symbols-outlined text-[22px] shrink-0" aria-hidden="true">${status.icon}</span>
          <p class="font-body text-body-md">${status.text}</p>
        </div>
        ${sup && !iosNeedsInstall && perm !== 'denied' ? (r.on && perm === 'granted'
          ? `<div class="grid grid-cols-2 gap-gutter-sm">
              <button type="button" data-action="rem-test" class="${C.btnOutline}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">notification_add</span>Testar</button>
              <button type="button" data-action="rem-off" class="${C.btnOutline}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">notifications_paused</span>Desativar</button>
            </div>`
          : `<button type="button" data-action="rem-on" class="${C.btnPrimary}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">notifications_active</span>Ativar lembretes no celular</button>`) : ''}
      </article>

      <article class="${C.card}">
        ${sectionHeader('O que avisar', 'Vale para as notificações e para a agenda')}
        <form data-form="reminders" class="grid grid-cols-1 gap-gutter-sm">
          <ul class="grid grid-cols-1 divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            ${row('directions_boat', 'Embarque', remSelect('embark', r.embark === null ? 'off' : r.embark, [['off', 'Não avisar'], ...days(true, 'No dia')], 'Aviso de embarque'))}
            ${row('home', 'Desembarque', remSelect('disembark', r.disembark === null ? 'off' : r.disembark, [['off', 'Não avisar'], ...days(true, 'No dia').slice(0, 4)], 'Aviso de desembarque'))}
            ${row('badge', 'Documentos vencendo', remSelect('docs', r.docs === null ? 'off' : r.docs, [['off', 'Não avisar'], [7, '7 dias antes'], [15, '15 dias antes'], [30, '30 dias antes'], [45, '45 dias antes'], [60, '60 dias antes'], [90, '90 dias antes']], 'Aviso de documentos'))}
            ${row('helicopter', 'Voos (1 dia antes)', toggle('flights', r.flights))}
            ${row('task_alt', 'Tarefas com data (no dia)', toggle('tasks', r.tasks))}
          </ul>
          <button type="submit" class="${C.btnPrimary}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">save</span>Salvar</button>
        </form>
      </article>

      ${r.on ? `<article class="${C.card}">
        ${sectionHeader('Próximos avisos', '')}
        <ul class="grid grid-cols-1 gap-gutter-xs">${next.map((ev) => `<li class="flex items-center justify-between gap-gutter-sm p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container">
          <span class="min-w-0"><span class="block font-label text-label-lg ${C.strong} truncate">${esc(ev.title)}</span><span class="block font-body text-body-sm ${C.muted} truncate">${esc(ev.body)}</span></span>
          <span class="shrink-0 font-mono text-mono-sm ${C.muted}">${E.formatBR(E.parseISO(ev.fire)).slice(0, 5)}</span>
        </li>`).join('') || emptyRow('Nenhum aviso nos próximos meses.')}</ul>
      </article>` : ''}

      <article class="${C.card}">
        ${sectionHeader('Lembretes na agenda do celular', 'Funciona sempre, até com o app fechado')}
        <p class="font-body text-body-md ${C.strong}">Baixe o arquivo e abra no celular: os embarques, desembarques, voos e vencimentos entram na agenda com alarme às 9h do dia do aviso.</p>
        <button type="button" data-action="rem-ics" class="${C.btnPrimary}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">calendar_add_on</span>Adicionar lembretes à agenda (.ics)</button>
        <p class="font-body text-body-sm ${C.muted}">iPhone: abra o arquivo e toque em "Adicionar tudo". Google Agenda: importe pelo computador (Configurações → Importar); ele usa o alerta padrão da sua agenda. Se mudar a escala, baixe de novo.</p>
      </article>`;
  }

  const ROUTES = { inicio: viewInicio, escala: viewEscala, folgas: viewFolgas, financas: viewFinancas, mais: viewMais, widget: viewWidget, documentos: viewDocumentos, voos: viewVoos, embarque: viewEmbarque, controle: viewControle, lembretes: viewLembretes };
  const ALIASES = { dashboard: 'inicio', comparador: 'folgas', '': 'inicio' };
  const TITLES = { inicio: 'Início', escala: 'Escala', folgas: 'Folgas', financas: 'Finanças', mais: 'Mais', widget: 'Widget', documentos: 'Documentos', voos: 'Voos', embarque: 'Meu embarque', controle: 'Dobras e férias', lembretes: 'Lembretes' };

  function currentRoute() {
    const h = location.hash.replace(/^#/, '');
    const r = ALIASES[h] ?? h;
    return ROUTES[r] ? r : 'inicio';
  }

  function render({ keepScroll = false } = {}) {
    const route = currentRoute();
    const y = window.scrollY;
    $('#view').innerHTML = ROUTES[route]();
    document.title = `${TITLES[route]} — EscalaOff`;
    document.querySelectorAll('.nav-link').forEach((a) => {
      const active = a.dataset.route === (['widget', 'documentos', 'voos', 'embarque', 'controle', 'lembretes'].includes(route) ? 'mais' : route);
      a.className = `nav-link flex flex-col items-center justify-center gap-gutter-xs ${active
        ? 'text-light-primary dark:text-dark-primary'
        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'}`;
      if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      a.querySelector('.material-symbols-outlined').style.fontVariationSettings = active ? "'FILL' 1" : '';
    });
    renderHeader();
    updateAppBadge();
    if (!$('#notif-panel').classList.contains('hidden')) renderNotifications();
    window.scrollTo(0, keepScroll ? y : 0);
  }

  const rerender = () => render({ keepScroll: true });

  // ---------- Arquivos (exportar .ics e backup) ----------
  //  1) dentro do claude.ai: recurso "downloads" da página (pede confirmação);
  //  2) navegador comum: download direto;
  //  3) se nada disso estiver disponível: janela com o conteúdo para copiar.

  let downloadsCap = null;

  function openTextDialog(title, hint, text) {
    $('#dialog-title').textContent = title;
    $('#dialog-hint').textContent = hint;
    $('#dialog-text').value = text;
    const d = $('#dialog');
    d.classList.remove('hidden');
    d.classList.add('flex');
    $('#dialog-copy').focus();
  }

  function closeDialog() {
    const d = $('#dialog');
    d.classList.add('hidden');
    d.classList.remove('flex');
  }

  async function saveFile(filename, content, mime, label) {
    if (viewer()) {
      try {
        const dl = downloadsCap || await window.claude.use('downloads');
        if (dl) {
          await dl.save({ filename, data: content });
          toast(`${label} salvo`);
          return;
        }
      } catch (err) {
        const code = err && err.code;
        if (code === 'declined') { toast('Download cancelado'); return; }
        if (code === 'rate_limited') { toast('Aguarde um instante e tente de novo'); return; }
      }
      if (content instanceof Blob) { toast('Para baixar este arquivo, abra o app em escalaoff.netlify.app'); return; }
      openTextDialog(label, `Não foi possível baixar aqui. Copie o conteúdo abaixo e salve como "${filename}".`, content);
      return;
    }
    try {
      const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(`${label} gerado`);
    } catch (err) {
      openTextDialog(label, `Copie o conteúdo abaixo e salve como "${filename}".`, content);
    }
  }

  function exportICS() {
    const p = state.profile;
    const ics = E.buildICS(mySched(), { from: today(), days: 365, label: p.unit });
    saveFile(`escala-offshore-${p.work}x${p.off}.ics`, ics, 'text/calendar;charset=utf-8', 'Calendário .ics');
  }

  // ---------- Formulários ----------

  function validRegime(work, off) {
    return Number.isInteger(work) && Number.isInteger(off) && work >= 1 && off >= 2 && work <= 120 && off <= 120;
  }

  // Aceita "1.234,56", "1234,56", "1234.56" e "R$ 1.234"
  function parseMoney(text) {
    let t = String(text || '').replace(/[^\d.,-]/g, '');
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if ((t.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(t)) t = t.replace(/\./g, '');
    const v = Math.round(parseFloat(t) * 100) / 100;
    return Number.isFinite(v) ? Math.abs(v) : NaN;
  }

  // Adiciona ou atualiza um item (quando o formulário traz um id em edição)
  function upsert(kind, fd, data) {
    const id = fd.get('id');
    const item = id ? state[kind].find((x) => x.id === id) : null;
    if (item) Object.assign(item, data);
    else state[kind].push(Object.assign({ id: uid() }, data));
    ui.editing = null;
    save();
    rerender();
    return item ? 'atualizado' : 'adicionado';
  }

  const FORMS = {
    profile(fd) {
      const work = parseInt(fd.get('work'), 10);
      const off = parseInt(fd.get('off'), 10);
      if (!validRegime(work, off)) return toast('Regime inválido: 1 a 120 dias embarcado e 2 a 120 de folga');
      if (!fd.get('firstEmbark')) return toast('Informe a data de um embarque');
      state.profile = {
        name: String(fd.get('name')).trim() || 'Offshore',
        unit: String(fd.get('unit')).trim(),
        base: String(fd.get('base')).trim(),
        firstEmbark: String(fd.get('firstEmbark')),
        work,
        off,
      };
      state.demo = false;
      save(); rerender(); toast('Escala salva');
    },
    friend(fd) {
      const work = parseInt(fd.get('work'), 10);
      const off = parseInt(fd.get('off'), 10);
      if (!validRegime(work, off)) return toast('Regime inválido: 1 a 120 dias embarcado e 2 a 120 de folga');
      const r = upsert('friends', fd, { name: String(fd.get('name')).trim(), firstEmbark: String(fd.get('firstEmbark')), work, off });
      if (r === 'adicionado' && ui.compareSel) { ui.compareSel.push(state.friends[state.friends.length - 1].id); rerender(); }
      toast(`Participante ${r}`);
    },
    finance(fd) {
      const value = parseMoney(fd.get('amount'));
      if (!(value > 0)) return toast('Informe um valor válido, ex.: 1.250,90');
      const date = String(fd.get('date'));
      const d = E.parseISO(date);
      ui.financeMonth = new Date(d.getFullYear(), d.getMonth(), 1);
      const r = upsert('finances', fd, { date, desc: String(fd.get('desc')).trim(), amount: fd.get('kind') === 'in' ? value : -value });
      toast(`Lançamento ${r}`);
    },
    course(fd) {
      const name = String(fd.get('name') || '').trim();
      if (!name) return toast('Informe o nome do documento');
      const issued = String(fd.get('issued') || '');
      const expires = String(fd.get('expires'));
      if (issued && issued > expires) return toast('A emissão precisa ser antes da validade');
      const r = upsert('courses', fd, {
        name, expires, issued,
        category: fd.get('category') === 'pessoal' ? 'pessoal' : 'obrigatorio',
        number: String(fd.get('number') || '').trim().slice(0, 30),
        note: String(fd.get('note') || '').trim().slice(0, 80),
      });
      toast(`Documento ${r}`);
    },
    task(fd) {
      const data = { title: String(fd.get('title')).trim(), date: String(fd.get('date') || ''), priority: String(fd.get('priority') || 'media') };
      if (!fd.get('id')) data.done = false;
      const r = upsert('tasks', fd, data);
      toast(`Tarefa ${r === 'adicionado' ? 'adicionada' : 'atualizada'}`);
    },
    adjust(fd) {
      const type = String(fd.get('type') || 'dobra');
      const start = String(fd.get('start') || '');
      let end = String(fd.get('end') || '') || start;
      const hours = Number(String(fd.get('hours') || '').replace(',', '.')) || 0;
      if (!ADJ_TYPES[type] || !start) return toast('Escolha o tipo e a data');
      if (type === 'extra') {
        if (!(hours > 0 && hours <= 24)) return toast('Informe as horas extras (ex.: 2 ou 1,5)');
        end = start;
      }
      if (end < start) return toast('O último dia precisa ser depois do primeiro');
      if (E.diffDays(E.parseISO(start), E.parseISO(end)) > 365) return toast('Use períodos de até 1 ano');
      const r = upsert('adjustments', fd, { type, start, end, hours: type === 'extra' ? hours : 0, note: String(fd.get('note') || '').trim().slice(0, 80) });
      ui.adjustOpen = false;
      ui.ctlAdd = false;
      rerender();
      toast(`${ADJ_TYPES[type].label} ${r === 'adicionado' ? 'adicionada' : 'atualizada'}: escala recalculada`);
    },
    flight(fd) {
      const date = String(fd.get('date') || '');
      if (!date) return toast('Escolha a data do voo');
      const base = HUBS[fd.get('base')] ? String(fd.get('base')) : 'outra';
      const data = {
        direction: fd.get('direction') === 'volta' ? 'volta' : 'ida', date,
        time: /^\d{2}:\d{2}$/.test(String(fd.get('time') || '')) ? String(fd.get('time')) : '',
        base, dest: String(fd.get('dest') || '').trim().slice(0, 30),
        number: String(fd.get('number') || '').trim().slice(0, 20),
        aircraft: String(fd.get('aircraft') || '').trim().toUpperCase().slice(0, 10),
        note: String(fd.get('note') || '').trim().slice(0, 80),
      };
      ui.lastBase = base;
      ui.flightDraft = null;
      const r = upsert('flights', fd, data);
      toast(`Voo ${r === 'adicionado' ? 'cadastrado' : 'atualizado'}`);
    },
    'check-item'(fd) {
      const text = String(fd.get('text') || '').trim().slice(0, 60);
      if (!text) return toast('Escreva o item');
      state.checklist.push({ id: uid(), group: CHECK_GROUPS[fd.get('group')] ? String(fd.get('group')) : 'antes', text });
      save(); rerender(); toast('Item adicionado');
      const i = document.querySelector('form[data-form="check-item"] input[name=text]');
      if (i) i.focus({ preventScroll: true });
    },
    diary(fd) {
      const text = String(fd.get('text') || '').trim().slice(0, 1000);
      if (!text) return toast('Escreva a anotação');
      const r = upsert('diary', fd, { date: String(fd.get('date')), unit: String(fd.get('unit') || '').trim().slice(0, 30), text });
      toast(`Anotação ${r === 'adicionado' ? 'salva' : 'atualizada'}`);
    },
    control(fd) {
      const dv = String(fd.get('dobraValue') || '').trim();
      const hv = String(fd.get('hourValue') || '').trim();
      const dobraValue = dv ? parseMoney(dv) : 0;
      const hourValue = hv ? parseMoney(hv) : 0;
      if (!Number.isFinite(dobraValue) || !Number.isFinite(hourValue)) return toast('Valor inválido, ex.: 850,00');
      const ferias = Math.max(0, Math.min(90, parseInt(fd.get('ferias'), 10) || 0));
      state.control = { ferias, dobraValue, hourValue };
      save(); rerender(); toast('Valores salvos');
    },
    reminders(fd) {
      const num = (k) => (fd.get(k) === 'off' || fd.get(k) == null ? null : Number(fd.get(k)));
      state.reminders = Object.assign({}, REM_DEFAULT, state.reminders, {
        embark: num('embark'), disembark: num('disembark'), docs: num('docs'),
        flights: fd.get('flights') === 'on', tasks: fd.get('tasks') === 'on',
      });
      save(); rerender(); checkReminders(); toast('Lembretes salvos');
    },
    'day-task'(fd) {
      state.tasks.push({ id: uid(), title: String(fd.get('title')).trim(), date: ui.selectedDay, priority: 'media', done: false });
      save(); rerender(); toast('Tarefa adicionada');
    },
  };

  // Confirmação em dois toques (confirm() é bloqueado em alguns navegadores embutidos).
  function confirmTap(el, msg) {
    if (el.dataset.armed === '1') return true;
    const original = el.innerHTML;
    el.dataset.armed = '1';
    el.textContent = msg;
    setTimeout(() => { if (el.isConnected) { el.dataset.armed = ''; el.innerHTML = original; } }, 3000);
    return false;
  }

  // Leva o formulário em edição para a vista
  function focusEditingForm() {
    const form = document.querySelector('form[data-form] input[name="id"]');
    if (!form) return;
    const f = form.closest('form');
    f.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const first = f.querySelector('input:not([type=hidden]):not([type=radio])');
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 300);
  }

  // ---------- Calendário (seletor de data) ----------

  const dp = { input: null, button: null, view: null, mode: 'days', required: false };

  function openDatePicker(button) {
    const input = button.parentElement.querySelector('input[type=hidden]');
    dp.input = input;
    dp.button = button;
    dp.required = input.hasAttribute('data-required');
    const base = input.value ? E.parseISO(input.value) : today();
    dp.view = new Date(base.getFullYear(), base.getMonth(), 1);
    dp.mode = 'days';
    const label = button.closest('label');
    $('#dp-label').textContent = label ? label.childNodes[0].textContent.trim() : 'Escolher data';
    renderDatePicker();
    const el = $('#datepicker');
    el.classList.remove('hidden');
    el.classList.add('flex');
    setTimeout(() => { const f = el.querySelector('[data-dp-focus]') || el.querySelector('button'); if (f) f.focus(); }, 30);
  }

  function closeDatePicker(restoreFocus = true) {
    const el = $('#datepicker');
    el.classList.add('hidden');
    el.classList.remove('flex');
    if (restoreFocus && dp.button && dp.button.isConnected) dp.button.focus();
  }

  function setPickedDate(iso) {
    dp.input.value = iso;
    const txt = dp.button.querySelector('[data-date-text]');
    txt.textContent = iso ? E.formatBR(E.parseISO(iso)) : 'Selecionar data';
    txt.className = iso ? `font-mono text-mono-md ${C.strong}` : C.muted;
    dp.input.dispatchEvent(new Event('change', { bubbles: true }));
    closeDatePicker();
  }

  function renderDatePicker() {
    const v = dp.view;
    const y = v.getFullYear();
    const mo = v.getMonth();
    const sel = dp.input.value;
    const t = today();
    const btn = 'inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change';
    let body;
    if (dp.mode === 'days') {
      const sched = mySched();
      const cells = [];
      for (let i = 0; i < new Date(y, mo, 1).getDay(); i++) cells.push('<span></span>');
      const last = new Date(y, mo + 1, 0).getDate();
      for (let d = 1; d <= last; d++) {
        const date = new Date(y, mo, d);
        const iso = E.toISO(date);
        const st = E.getDayStatus(date, sched).type;
        const isSel = iso === sel;
        const isToday = iso === E.toISO(t);
        const hol = E.holidayOn(date);
        const cls = isSel
          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-semibold'
          : `${hol ? 'text-light-error dark:text-dark-error' : C.strong} hover:bg-light-surface-container dark:hover:bg-dark-surface-container-highest ${isToday ? 'ring-1 ring-inset ring-light-primary dark:ring-dark-primary ' + C.primaryText + ' font-semibold' : ''}`;
        cells.push(`<button type="button" data-action="dp-pick" data-date="${iso}" ${isSel || (!sel && isToday) ? 'data-dp-focus' : ''}
          aria-label="${d} de ${E.MONTHS[mo].toLowerCase()} de ${y}, ${STATUS_NAME[st].toLowerCase()}${hol ? ', ' + esc(hol.name) : ''}" aria-pressed="${isSel}"
          class="relative mx-auto w-10 h-10 rounded-full flex items-center justify-center font-mono text-mono-md tabular-nums transition-colors duration-state-change ${cls}">
          ${d}
          <span class="absolute bottom-[3px] left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${isSel ? 'bg-current' : STATUS[st].solid}" aria-hidden="true"></span>
        </button>`);
      }
      body = `
        <div class="grid grid-cols-7 gap-y-gutter-xs">
          ${E.WEEKDAYS_SHORT.map((w) => `<span class="text-center font-label text-label-sm ${C.muted} py-gutter-xs">${w}</span>`).join('')}
          ${cells.join('')}
        </div>
        <div class="flex flex-wrap items-center justify-center gap-gutter-md">
          ${['EMBARCADO', 'FOLGA', 'HOTEL', ...(state.adjustments.some((a) => a.type === 'ferias') ? ['FERIAS'] : [])].map((k) => `<span class="flex items-center gap-gutter-xs"><span class="w-1.5 h-1.5 rounded-full ${STATUS[k].solid}"></span><span class="font-label text-label-sm ${C.muted}">${STATUS_NAME[k]}</span></span>`).join('')}
          <span class="flex items-center gap-gutter-xs"><span class="font-mono text-mono-sm text-light-error dark:text-dark-error">25</span><span class="font-label text-label-sm ${C.muted}">Feriado</span></span>
        </div>`;
    } else {
      const selD = sel ? E.parseISO(sel) : null;
      body = `<div class="grid grid-cols-3 gap-gutter-sm">${E.MONTHS_SHORT.map((m, i) => {
        const active = selD && selD.getFullYear() === y && selD.getMonth() === i;
        const cur = t.getFullYear() === y && t.getMonth() === i;
        return `<button type="button" data-action="dp-month" data-month="${i}" ${active ? 'data-dp-focus' : ''} class="h-12 rounded-md font-label text-label-lg transition-colors duration-state-change ${active
          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
          : `bg-light-surface-container-low dark:bg-dark-surface-container ${cur ? C.primaryText : C.strong} hover:bg-light-surface-container dark:hover:bg-dark-surface-container-highest`}">${m}</button>`;
      }).join('')}</div>`;
    }
    const title = dp.mode === 'days' ? `${E.MONTHS[mo]} ${y}` : String(y);
    $('#dp-body').innerHTML = `
      <div class="flex items-center justify-between gap-gutter-sm">
        <button type="button" data-action="dp-nav" data-delta="-1" aria-label="${dp.mode === 'days' ? 'Mês anterior' : 'Ano anterior'}" class="${btn}"><span class="material-symbols-outlined" aria-hidden="true">chevron_left</span></button>
        <button type="button" data-action="dp-mode" aria-label="${dp.mode === 'days' ? 'Escolher mês e ano' : 'Voltar aos dias'}" class="inline-flex items-center gap-gutter-xs px-gutter-md h-10 rounded-full font-headline text-title-lg ${C.strong} hover:bg-light-surface-container dark:hover:bg-dark-surface-container-highest">
          ${title}<span class="material-symbols-outlined text-[20px] ${C.muted}" aria-hidden="true">${dp.mode === 'days' ? 'expand_more' : 'expand_less'}</span>
        </button>
        <button type="button" data-action="dp-nav" data-delta="1" aria-label="${dp.mode === 'days' ? 'Próximo mês' : 'Próximo ano'}" class="${btn}"><span class="material-symbols-outlined" aria-hidden="true">chevron_right</span></button>
      </div>
      ${body}
      <div class="grid ${dp.required ? 'grid-cols-2' : 'grid-cols-3'} gap-gutter-sm pt-gutter-sm border-t ${C.divider}">
        ${dp.required ? '' : `<button type="button" data-action="dp-clear" class="${C.btnOutline} px-gutter-sm">Limpar</button>`}
        <button type="button" data-action="dp-close" class="${C.btnOutline} px-gutter-sm">Cancelar</button>
        <button type="button" data-action="dp-pick" data-date="${E.toISO(t)}" class="${C.btnPrimary} px-gutter-sm">Hoje</button>
      </div>`;
  }

  function datePickerAction(action, el) {
    switch (action) {
      case 'dp-pick': setPickedDate(el.dataset.date); return true;
      case 'dp-clear': setPickedDate(''); return true;
      case 'dp-close': closeDatePicker(); return true;
      case 'dp-mode': dp.mode = dp.mode === 'days' ? 'months' : 'days'; renderDatePicker(); return true;
      case 'dp-month': dp.view = new Date(dp.view.getFullYear(), Number(el.dataset.month), 1); dp.mode = 'days'; renderDatePicker(); return true;
      case 'dp-nav': {
        const d = Number(el.dataset.delta);
        dp.view = dp.mode === 'days'
          ? new Date(dp.view.getFullYear(), dp.view.getMonth() + d, 1)
          : new Date(dp.view.getFullYear() + d, dp.view.getMonth(), 1);
        renderDatePicker();
        return true;
      }
      default: return false;
    }
  }

  // Setas do teclado movem o foco entre os dias
  document.addEventListener('keydown', (e) => {
    if ($('#datepicker').classList.contains('hidden') || dp.mode !== 'days') return;
    const cur = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.date;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step || !cur || !document.activeElement.closest('#dp-body')) return;
    e.preventDefault();
    const next = E.addDays(E.parseISO(cur), step);
    if (next.getMonth() !== dp.view.getMonth() || next.getFullYear() !== dp.view.getFullYear()) {
      dp.view = new Date(next.getFullYear(), next.getMonth(), 1);
      renderDatePicker();
    }
    const b = $(`#dp-body [data-action="dp-pick"][data-date="${E.toISO(next)}"]`);
    if (b) b.focus();
  });

  // ---------- Eventos ----------

  // Ações de Documentos e Voos
  function moreAction(action, el) {
    switch (action) {
      case 'doc-filter':
        ui.docFilter = el.dataset.filter;
        rerender();
        return true;
      case 'doc-preset': {
        const form = document.querySelector('form[data-form="course"]');
        if (!form) return true;
        form.name.value = el.dataset.name;
        form.category.value = el.dataset.cat;
        const btn = form.querySelector('[data-action=open-date]');
        if (btn && !form.expires.value) openDatePicker(btn);
        return true;
      }
      case 'check-reset':
        state.checkDone = { key: checklistState().key, ids: [] };
        save(); rerender(); toast('Checklist desmarcado');
        return true;
      case 'check-defaults': {
        const have = new Set(state.checklist.map((c) => c.text.toLowerCase()));
        DEFAULT_CHECKLIST.forEach((c) => { if (!have.has(c.text.toLowerCase())) state.checklist.push({ id: uid(), group: c.group, text: c.text }); });
        save(); rerender(); toast('Itens sugeridos repostos');
        return true;
      }
      case 'ctl-year':
        ui.ctlYear = (ui.ctlYear || today().getFullYear()) + Number(el.dataset.delta);
        rerender();
        return true;
      case 'ctl-add':
        ui.ctlAdd = !ui.ctlAdd;
        ui.editing = null;
        rerender();
        if (ui.ctlAdd) { const f = document.querySelector('form[data-form="adjust"]'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        return true;
      case 'rem-on':
        if (!notifySupported()) { toast('Este navegador não mostra notificações'); return true; }
        Notification.requestPermission().then((perm) => {
          if (perm !== 'granted') { rerender(); toast('Permissão negada. Use a opção da agenda.'); return; }
          state.reminders = Object.assign({}, REM_DEFAULT, state.reminders, { on: true });
          save(); rerender();
          showNotification('Lembretes ativados', 'Você será avisado dos embarques, voos e documentos.', 'escalaoff-on', 'lembretes');
          checkReminders();
        });
        return true;
      case 'rem-off':
        state.reminders = Object.assign({}, REM_DEFAULT, state.reminders, { on: false });
        save(); rerender(); syncReminderCache(); toast('Lembretes desativados');
        return true;
      case 'rem-test': {
        const ev = reminderEvents()[0];
        showNotification(ev ? ev.title : 'EscalaOff', ev ? ev.body : 'As notificações estão funcionando.', 'escalaoff-teste', 'lembretes')
          .then((ok) => toast(ok ? 'Notificação enviada' : 'Não foi possível notificar'));
        return true;
      }
      case 'rem-ics':
        saveFile('escalaoff-lembretes.ics', remindersICS(), 'text/calendar;charset=utf-8', 'Lembretes .ics');
        return true;
      case 'export-folgas-xlsx':
        exportFolgasXlsx();
        return true;
      case 'export-folgas-png':
        exportFolgasPng();
        return true;
      case 'radar-refresh':
        loadRadar(true);
        rerender();
        return true;
      case 'flight-suggest':
        ui.flightDraft = { direction: el.dataset.dir, date: el.dataset.date, base: ui.lastBase || 'macae', dest: state.profile.unit || '' };
        rerender();
        document.getElementById('flight-form-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return true;
      default:
        return false;
    }
  }

  // Busca de documentos sem redesenhar a tela (mantém o teclado aberto)
  document.addEventListener('input', (e) => {
    if (e.target.dataset.action !== 'doc-search') return;
    const q = e.target.value.trim().toLowerCase();
    let shown = 0;
    document.querySelectorAll('#doc-list [data-doc-name]').forEach((li) => {
      const ok = !q || li.dataset.docName.includes(q);
      li.classList.toggle('hidden', !ok);
      if (ok) shown++;
    });
    const empty = $('#doc-empty-search');
    if (empty) empty.classList.toggle('hidden', !!shown || !q);
  });

  document.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    if (form.dataset.form.startsWith('auth-')) { submitAuthForm(form); return; }
    const missing = form.querySelector('input[type=hidden][data-required]:not([value]), input[type=hidden][data-required][value=""]');
    const empty = [...form.querySelectorAll('input[type=hidden][data-required]')].find((i) => !i.value) || missing;
    if (empty) {
      toast('Escolha a data');
      openDatePicker(empty.parentElement.querySelector('[data-action=open-date]'));
      return;
    }
    const handler = FORMS[form.dataset.form];
    if (handler) handler(new FormData(form));
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.action === 'toggle-task') {
      const task = state.tasks.find((x) => x.id === el.dataset.id);
      if (!task) return;
      task.done = el.checked;
      save();
      el.nextElementSibling.classList.toggle('line-through', el.checked);
      el.nextElementSibling.classList.toggle('opacity-60', el.checked);
      const count = $('#pending-count');
      if (count) count.textContent = plural(pendingTasks().length, 'pendente', 'pendentes');
      renderHeader();
    } else if (el.dataset.action === 'toggle-check') {
      const ck = checklistState();
      const ids = el.checked ? [...new Set([...ck.done, el.dataset.id])] : ck.done.filter((x) => x !== el.dataset.id);
      state.checkDone = { key: ck.key, ids };
      save(); rerender();
      if (el.checked && ids.length === ck.total) toast('Tudo pronto para o embarque!');
    } else if (el.dataset.action === 'toggle-participant') {
      const all = participants();
      selectedParticipants(all);
      const id = el.dataset.id;
      ui.compareSel = el.checked ? [...new Set([...ui.compareSel, id])] : ui.compareSel.filter((x) => x !== id);
      rerender();
    } else if (el.dataset.action === 'widget-badge') {
      state.widget = Object.assign({ style: 'minimalista', dark: true }, state.widget || {}, { badge: el.checked });
      save();
      updateAppBadge();
      toast(el.checked ? ('setAppBadge' in navigator ? 'Contador ativado no ícone' : 'Ativado: aparece quando o app estiver instalado') : 'Contador desativado');
    } else if (el.dataset.action === 'compare-min') {
      ui.compareMin = Number(el.value) || 5;
      rerender();
    } else if (el.dataset.action === 'import-json') {
      const file = el.files && el.files[0];
      if (!file) return;
      file.text().then((txt) => {
        const data = JSON.parse(txt);
        if (!data || typeof data !== 'object' || !data.profile) throw new Error('formato');
        state = normalize(data);
        state.demo = false;
        save(); rerender(); toast('Backup restaurado');
      }).catch(() => toast('Arquivo de backup inválido'));
      el.value = '';
    }
  });

  document.addEventListener('click', (e) => {
    const panel = $('#notif-panel');
    const el = e.target.closest('[data-action]');

    if (!panel.classList.contains('hidden') && !e.target.closest('#notif-panel') && !e.target.closest('#btn-notifications')) {
      panel.classList.add('hidden');
      $('#btn-notifications').setAttribute('aria-expanded', 'false');
    }
    if (e.target.id === 'dialog') closeDialog();
    if (e.target.id === 'datepicker') { closeDatePicker(); return; }
    if (el && datePickerAction(el.dataset.action, el)) return;
    if (el && el.dataset.action === 'open-date') { openDatePicker(el); return; }
    if (el && el.tagName !== 'INPUT' && widgetAction(el.dataset.action, el)) return;
    if (el && el.tagName !== 'INPUT' && authAction(el.dataset.action, el)) return;
    if (el && el.tagName !== 'INPUT' && moreAction(el.dataset.action, el)) return;
    if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;

    switch (el.dataset.action) {
      case 'toggle-theme': {
        const isDark = document.documentElement.classList.toggle('dark');
        try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch (err) {}
        renderHeader();
        if (authVisible()) { const i = $('#auth input[name=email]'); if (i) authUi.email = i.value.trim(); renderAuth(); }
        break;
      }
      case 'toggle-notifications': {
        const open = panel.classList.toggle('hidden') === false;
        el.setAttribute('aria-expanded', String(open));
        if (open) renderNotifications();
        break;
      }
      case 'set-regime': {
        const [work, off] = el.dataset.regime.split('x').map(Number);
        state.profile.work = work;
        state.profile.off = off;
        save(); rerender();
        toast(`Regime ${work}x${off}`);
        break;
      }
      case 'month': {
        const key = el.dataset.target === 'escala' ? 'escalaMonth' : 'financeMonth';
        const d = ui[key];
        ui[key] = new Date(d.getFullYear(), d.getMonth() + Number(el.dataset.delta), 1);
        if (key === 'escalaMonth') ui.selectedDay = null;
        rerender();
        break;
      }
      case 'month-today':
        ui.escalaMonth = new Date(today().getFullYear(), today().getMonth(), 1);
        ui.selectedDay = E.toISO(today());
        rerender();
        break;
      case 'select-day': {
        const iso = el.dataset.date;
        if (!iso) { ui.selectedDay = null; rerender(); break; }
        const d = E.parseISO(iso);
        ui.selectedDay = iso;
        ui.escalaMonth = new Date(d.getFullYear(), d.getMonth(), 1);
        if (currentRoute() !== 'escala') { location.hash = '#escala'; break; }
        rerender();
        const card = $('#day-detail');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        break;
      }
      case 'compare-period':
        ui.comparePeriod = el.dataset.period;
        rerender();
        break;
      case 'compare-day': {
        const sc = $('#timeline-scroll');
        const left = sc ? sc.scrollLeft : 0;
        ui.compareDay = !el.dataset.date || ui.compareDay === el.dataset.date ? null : el.dataset.date;
        rerender();
        const sc2 = $('#timeline-scroll');
        if (sc2) sc2.scrollLeft = left;
        const info = $('#compare-day-info');
        if (info && el.closest('#timeline-scroll')) info.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        break;
      }
      case 'range-event': {
        const start = E.parseISO(el.dataset.start);
        const end = E.parseISO(el.dataset.end);
        const names = selectedParticipants(participants()).map((p) => p.id === 'me' ? 'eu' : p.name.split(' ')[0]);
        const ics = E.buildEventICS(start, end, `Folga em comum: ${names.join(', ')}`);
        saveFile(`folga-em-comum-${el.dataset.start}.ics`, ics, 'text/calendar;charset=utf-8', 'Evento .ics');
        break;
      }
      case 'set-embark':
        if (confirmTap(el, 'Toque de novo para recalcular a escala')) {
          state.profile.firstEmbark = el.dataset.date;
          state.demo = false;
          save(); rerender(); toast('Escala recalculada a partir deste embarque');
        }
        break;
      case 'edit':
        ui.editing = { kind: el.dataset.kind, id: el.dataset.id };
        rerender();
        focusEditingForm();
        break;
      case 'cancel-edit':
        ui.editing = null;
        rerender();
        break;
      case 'delete': {
        const kind = el.dataset.kind;
        const list = state[kind];
        const idx = list.findIndex((x) => x.id === el.dataset.id);
        if (idx < 0) break;
        const [removed] = list.splice(idx, 1);
        if (ui.editing && ui.editing.id === removed.id) ui.editing = null;
        save(); rerender();
        toast('Removido', () => { state[kind].splice(Math.min(idx, state[kind].length), 0, removed); save(); rerender(); toast('Restaurado'); });
        break;
      }
      case 'undo':
        if (toastUndo) { const fn = toastUndo; toastUndo = null; fn(); }
        break;
      case 'export-ics':
        exportICS();
        break;
      case 'export-json':
        saveFile(`escalaoff-backup-${E.toISO(today())}.json`, JSON.stringify(state, null, 2), 'application/json', 'Backup');
        break;
      case 'copy-dialog': {
        const ta = $('#dialog-text');
        const done = () => toast('Copiado');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(ta.value).then(done).catch(() => { ta.select(); toast('Selecione e copie o texto'); });
        } else { ta.select(); toast('Selecione e copie o texto'); }
        break;
      }
      case 'close-dialog':
        closeDialog();
        break;
      case 'start-fresh': {
        const prev = state;
        state = emptyState();
        save();
        location.hash = '#mais';
        render();
        toast('Exemplos apagados. Preencha sua escala', () => { state = prev; save(); rerender(); });
        const name = document.querySelector('form[data-form="profile"] input[name="name"]');
        if (name) { name.select(); name.focus(); }
        break;
      }
      case 'keep-demo':
        state.demo = false;
        save(); rerender();
        break;
      case 'load-demo':
        if (confirmTap(el, 'Toque de novo para substituir seus dados')) { state = demoState(); save(); rerender(); toast('Dados de exemplo carregados'); }
        break;
      case 'reset':
        if (confirmTap(el, 'Toque de novo para apagar tudo')) {
          const prev = state;
          state = emptyState();
          save(); location.hash = '#mais'; rerender();
          toast('Dados apagados', () => { state = prev; save(); rerender(); });
        }
        break;
      default:
        break;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#datepicker').classList.contains('hidden')) { closeDatePicker(); return; }
    if (!$('#dialog').classList.contains('hidden')) { closeDialog(); return; }
    if (ui.editing) { ui.editing = null; rerender(); return; }
    if (!$('#notif-panel').classList.contains('hidden')) {
      $('#notif-panel').classList.add('hidden');
      $('#btn-notifications').setAttribute('aria-expanded', 'false');
      $('#btn-notifications').focus();
    }
  });

  // Lembra se a área "Gerenciar participantes" está aberta
  document.addEventListener('toggle', (e) => {
    if (e.target.id === 'manage-participants') ui.manageOpen = e.target.open;
    if (e.target.id === 'adjust-day') ui.adjustOpen = e.target.open;
  }, true);

  window.addEventListener('hashchange', () => { ui.editing = null; render(); });

  // Ao voltar para o app: atualiza a data de "hoje" e busca alterações de outros aparelhos.
  let lastDay = E.toISO(today());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (E.toISO(today()) !== lastDay) { lastDay = E.toISO(today()); rerender(); }
    checkReminders();
    if (cloud.ref && !cloud.writing) pullCloud().catch(() => {});
  });

  // ---------- Tema ----------
  // Preferência salva > tema do claude.ai (data-theme) > tema do sistema.
  (function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    const root = document.documentElement;
    const host = root.getAttribute('data-theme');
    const dark = saved ? saved === 'dark'
      : host ? host === 'dark'
      : !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', dark);
    new MutationObserver(() => {
      let s = null;
      try { s = localStorage.getItem(THEME_KEY); } catch (e) {}
      const h = root.getAttribute('data-theme');
      if (!s && h) { root.classList.toggle('dark', h === 'dark'); renderHeader(); }
    }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  })();

  render();
  setTimeout(checkReminders, 2000);

  // Recursos do claude.ai carregam depois da primeira tela.
  if (viewer()) {
    window.claude.use('downloads').then((d) => { downloadsCap = d; }).catch(() => {});
    connectCloud();
  } else if (signedIn()) {
    connectCloud();
  } else if (hosted() && !auth) {
    showAuth();
  }
})();
