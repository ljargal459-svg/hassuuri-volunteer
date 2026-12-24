(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const config = window.HASSUURI_CONFIG || {};
  const isConfigured = Boolean(
    window.supabase &&
    config.supabaseUrl && config.supabasePublishableKey &&
    /^https:\/\/.+\.supabase\.co\/?$/.test(config.supabaseUrl) &&
    !config.supabaseUrl.includes('PASTE_') &&
    !config.supabasePublishableKey.includes('PASTE_')
  );
  const db = isConfigured
    ? window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey)
    : null;

  const demoProjects = [
    {
      id: 'sample-verbist',
      title: 'VERBIST асрамжийн газарт зочилсон нь',
      description: 'Хассуурь сангийн дэргэдэх сайн дурын сурагчдын клубын гишүүд хүүхдүүдтэй хамт тоглож, гадна орчныг тохижуулан, хамтдаа пицца хийж цагийг өнгөрүүлсэн.',
      happened_on: null,
      location: 'Баянгол дүүрэг',
      cover_url: null
    },
    {
      id: 'sample-bookbus',
      title: 'Номтой автобус',
      description: 'Сайн дурын клубын санаачилгаар номтой автобус Ч:73 чиглэлд үйлчилж, зорчигчдод замдаа ном унших боломжийг бүрдүүлсэн.',
      happened_on: null,
      location: 'Ч:73 чиглэл',
      cover_url: null
    },
    {
      id: 'sample-school',
      title: '141-р сургуулийн 12А ангийн уулзалт',
      description: 'Баянгол дүүргийн 141-р сургуулийн 12А ангийн сурагчдад клубын үйл ажиллагааг танилцуулж, хөгжилтэй тоглоом, мэргэжил сонголт болон сэтгэл зүйн сэдвээр уулзалт зохион байгуулсан.',
      happened_on: null,
      location: 'Хассуурь сан',
      cover_url: null
    }
  ];

  let projects = [...demoProjects];
  let events = [];
  let currentUser = null;
  let isAdmin = false;
  let adminTab = 'appearance';
  let editing = null;
  let editingType = null;
  let toastTimer = null;

  const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const formatDate = (value, options = {}) => {
    if (!value) return 'Огноо оруулаагүй';
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return escapeHTML(value);
    return new Intl.DateTimeFormat('mn-MN', {
      year: 'numeric', month: 'long', day: 'numeric', ...options
    }).format(date);
  };

  const toast = (message) => {
    const node = $('toast');
    node.textContent = message;
    node.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('show'), 3200);
  };

  const showDialog = (id) => {
    const dialog = $(id);
    if (!dialog.open) dialog.showModal();
  };

  const closeDialog = (id) => {
    const dialog = $(id);
    if (dialog.open) dialog.close();
  };

  const showNotice = (message, type = 'error') => {
    const node = $('memberMessageStatus');
    node.textContent = message;
    node.className = `form-message ${type}`;
  };

  function renderWorks() {
    const query = $('workSearch').value.trim().toLocaleLowerCase('mn-MN');
    const year = $('workYear').value;
    const filtered = projects.filter((item) => {
      const searchMatch = `${item.title} ${item.description} ${item.location || ''}`.toLocaleLowerCase('mn-MN').includes(query);
      const itemYear = item.happened_on ? String(item.happened_on).slice(0, 4) : '';
      const yearMatch = year === 'all' || itemYear === year;
      return searchMatch && yearMatch;
    });

    $('workCount').textContent = `${projects.length} ажил`;
    const yearValues = [...new Set(projects.map((x) => x.happened_on ? String(x.happened_on).slice(0, 4) : '').filter(Boolean))].sort().reverse();
    const select = $('workYear');
    const current = select.value;
    select.innerHTML = '<option value="all">Бүх огноо</option>' + yearValues.map((y) => `<option value="${escapeHTML(y)}">${escapeHTML(y)} он</option>`).join('');
    select.value = yearValues.includes(current) ? current : 'all';

    if (!filtered.length) {
      $('workGrid').innerHTML = '<div class="empty-state">Хайлтад тохирох ажил олдсонгүй.</div>';
      return;
    }

    $('workGrid').innerHTML = filtered.map((item) => {
      const date = item.happened_on ? formatDate(item.happened_on) : 'Сайн дурын үйл ажиллагаа';
      const image = item.cover_url
        ? `<img src="${escapeHTML(item.cover_url)}" alt="${escapeHTML(item.title)}" loading="lazy">`
        : '<div class="photo-placeholder">✳</div>';
      return `<article class="work-card" role="button" tabindex="0" data-project="${escapeHTML(item.id)}" aria-label="${escapeHTML(item.title)} дэлгэрэнгүй үзэх">
        <div class="work-photo">${image}<span class="work-tag">VOLUNTEER ACTION</span></div>
        <div class="work-body"><div class="work-date">${escapeHTML(date)}</div><h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.description)}</p></div>
        <div class="work-more"><span>ДЭЛГЭРЭНГҮЙ ҮЗЭХ</span><span>↗</span></div>
      </article>`;
    }).join('');

    document.querySelectorAll('[data-project]').forEach((card) => {
      const open = () => openProject(card.dataset.project);
      card.addEventListener('click', open);
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); }
      });
    });
  }

  function openProject(id) {
    const item = projects.find((x) => String(x.id) === String(id));
    if (!item) return;
    const image = item.cover_url
      ? `<div class="detail-cover"><img src="${escapeHTML(item.cover_url)}" alt="${escapeHTML(item.title)}"></div>`
      : '<div class="detail-cover"><div class="photo-placeholder">✳</div></div>';
    $('detailContent').innerHTML = `<div class="detail-content">${image}
      <div class="detail-meta">${escapeHTML(item.happened_on ? formatDate(item.happened_on) : 'VOLUNTEER CLUB')} ${item.location ? ` · ${escapeHTML(item.location)}` : ''}</div>
      <h2>${escapeHTML(item.title)}</h2><p>${escapeHTML(item.description)}</p></div>`;
    showDialog('detailDialog');
  }

  function renderEvents() {
    const sorted = [...events].sort((a, b) => String(a.event_date).localeCompare(String(b.event_date)));
    $('eventCount').textContent = `${sorted.length} арга хэмжээ`;
    if (!sorted.length) {
      $('eventList').innerHTML = '<div class="event-empty">Ойрын хугацаанд товлогдсон арга хэмжээ алга байна.</div>';
      return;
    }
    $('eventList').innerHTML = sorted.map((item) => {
      const dt = item.event_date ? new Date(`${item.event_date}T00:00:00`) : null;
      const day = dt && !Number.isNaN(dt.getTime()) ? dt.getDate() : '—';
      const month = dt && !Number.isNaN(dt.getTime()) ? new Intl.DateTimeFormat('mn-MN', { month: 'short' }).format(dt) : '';
      return `<article class="event-row"><div class="event-datebox"><strong>${escapeHTML(day)}</strong><span>${escapeHTML(month)}<br>${escapeHTML(dt ? dt.getFullYear() : '')}</span></div>
        <div class="event-info"><h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.description)}</p></div>
        <div class="event-location">${escapeHTML(item.event_time || '')}${item.event_time && item.location ? ' · ' : ''}${escapeHTML(item.location || '')}</div></article>`;
    }).join('');
  }

  async function loadPublicData() {
    if (!db) {
      $('demoBanner').classList.remove('hidden');
      renderWorks(); renderEvents();
      return;
    }
    $('demoBanner').classList.add('hidden');
    try {
      const [projectResult, eventResult] = await Promise.all([
        db.from('projects').select('*').order('happened_on', { ascending: false, nullsFirst: false }),
        db.from('events').select('*').gte('event_date', new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)).order('event_date', { ascending: true })
      ]);
      if (projectResult.error) throw projectResult.error;
      if (eventResult.error) throw eventResult.error;
      projects = projectResult.data || [];
      events = eventResult.data || [];
    } catch (error) {
      console.error('Public data load failed:', error);
      toast('Мэдээлэл уншихад алдаа гарлаа. Supabase тохиргоо, SQL эрхийг шалгана уу.');
      projects = [...demoProjects];
      events = [];
    }
    renderWorks(); renderEvents();
  }

  $('workSearch').addEventListener('input', renderWorks);
  $('workYear').addEventListener('change', renderWorks);

  $('memberForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!db) {
      showNotice('Онлайн бүртгэлийг идэвхжүүлэхийн тулд Supabase холболт болон SQL тохиргоо шаардлагатай. Энэ нь одоогоор туршилтын горимд байна.', 'error');
      return;
    }
    const button = $('memberSubmit');
    const data = {
      full_name: $('memberName').value.trim(),
      phone: $('memberPhone').value.trim(),
      email: $('memberEmail').value.trim() || null,
      school: $('memberSchool').value.trim() || null,
      interest: $('memberInterest').value,
      message: $('memberMessage').value.trim() || null,
      status: 'pending'
    };
    if (data.full_name.length < 2 || data.phone.replace(/\D/g, '').length < 6) {
      showNotice('Овог нэр болон утасны дугаараа зөв оруулна уу.', 'error');
      return;
    }
    button.disabled = true;
    button.innerHTML = 'Илгээж байна...';
    try {
      const { error } = await db.from('member_applications').insert(data);
      if (error) throw error;
      $('memberForm').reset();
      showNotice('Таны хүсэлт амжилттай бүртгэгдлээ. Манай баг тантай холбогдоно.', 'success');
      toast('Гишүүнчлэлийн хүсэлт илгээгдлээ. Баярлалаа!');
    } catch (error) {
      console.error('Application submit failed:', error);
      showNotice('Хүсэлт илгээж чадсангүй. Интернэт холболтоо шалгаад дахин оролдоно уу.', 'error');
    } finally {
      button.disabled = false;
      button.innerHTML = 'Хүсэлт илгээх <span>↗</span>';
    }
  });

  async function checkAdmin() {
    if (!db || !currentUser) return false;
    const { data, error } = await db.rpc('is_site_admin');
    if (error) {
      console.error('Admin permission check failed:', error);
      return false;
    }
    return data === true;
  }

  function renderLogin() {
    $('adminContent').innerHTML = `<div class="admin-content"><div class="section-kicker">SECURE AREA / ADMIN</div><h2>Админ нэвтрэх</h2><p>Сайтын мэдээлэл, гишүүнчлэлийн хүсэлтийг удирдах эрхтэй ажилтан нэвтэрнэ.</p>
      <form class="admin-form" id="loginForm"><label for="adminEmail">И-мэйл</label><input id="adminEmail" type="email" autocomplete="username" required placeholder="admin@email.com"><label for="adminPassword">Нууц үг</label><input id="adminPassword" type="password" autocomplete="current-password" required placeholder="Нууц үг"><button class="admin-action" type="submit" style="width:100%;margin-top:19px">Нэвтрэх →</button><div class="form-message" id="loginMessage" role="status"></div></form>
      <div class="admin-hint">Админ бүртгэлийг Supabase Authentication хэсэгт зөвшөөрөгдсөн хүн үүсгээд, schema.sql зааврын дагуу admin_users хүснэгтэд нэмнэ. Нийтийн хэрэглэгч өөрөө админ эрх авах боломжгүй.</div></div>`;
    $('loginForm').addEventListener('submit', loginAdmin);
  }

  async function loginAdmin(event) {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const message = $('loginMessage');
    button.disabled = true; message.textContent = 'Шалгаж байна...';
    try {
      const { data, error } = await db.auth.signInWithPassword({
        email: $('adminEmail').value.trim(),
        password: $('adminPassword').value
      });
      if (error) throw error;
      currentUser = data.user;
      isAdmin = await checkAdmin();
      if (!isAdmin) {
        await db.auth.signOut(); currentUser = null;
        throw new Error('Энэ хэрэглэгчид админ эрх олгогдоогүй байна.');
      }
      toast('Амжилттай нэвтэрлээ.');
      renderAdminDashboard();
    } catch (error) {
      message.textContent = error.message || 'Нэвтрэхэд алдаа гарлаа.';
      message.className = 'form-message error';
    } finally {
      button.disabled = false;
    }
  }

  async function openAdmin() {
    showDialog('adminDialog');
    if (!db) {
      $('adminContent').innerHTML = `<div class="admin-content"><div class="section-kicker">ADMIN SETUP</div><h2>Админ хэсэг</h2><p>Админ нэвтрэлт болон онлайн удирдлага идэвхжээгүй байна.</p><div class="admin-hint">Эхлээд Supabase төсөл үүсгэж, config.js файлд Project URL болон publishable key оруулан schema.sql файлыг SQL Editor дээр ажиллуулна. Дараа нь эхний админ хэрэглэгчийг үүсгэж UUID-г admin_users хүснэгтэд нэмнэ.</div></div>`;
      return;
    }
    if (currentUser && isAdmin) renderAdminDashboard();
    else renderLogin();
  }

  $('adminOpen').addEventListener('click', openAdmin);

  async function refreshAdminData() {
    const [appResult, projectResult, eventResult] = await Promise.all([
      db.from('member_applications').select('*').order('created_at', { ascending: false }),
      db.from('projects').select('*').order('created_at', { ascending: false }),
      db.from('events').select('*').order('event_date', { ascending: true })
    ]);
    if (appResult.error) throw appResult.error;
    if (projectResult.error) throw projectResult.error;
    if (eventResult.error) throw eventResult.error;
    return { applications: appResult.data || [], projects: projectResult.data || [], events: eventResult.data || [] };
  }

  async function renderAdminDashboard() {
    $('adminContent').innerHTML = '<div class="admin-content">Удирдлагын мэдээлэл уншиж байна...</div>';
    try {
      const data = await refreshAdminData();
      const pendingCount = data.applications.filter((x) => x.status === 'pending').length;
      $('adminContent').innerHTML = `<div class="admin-content">
        <div class="admin-topbar"><div><div class="section-kicker">ADMIN DASHBOARD</div><h2>Сайтын удирдлага</h2><p style="margin:4px 0 0">${escapeHTML(currentUser.email || '')}</p></div><button class="admin-action secondary" id="adminLogout">Гарах ↗</button></div>
        <div class="admin-tabs"><button data-tab="appearance" class="${adminTab === 'appearance' ? 'active' : ''}">Сайтын загвар</button><button data-tab="applications" class="${adminTab === 'applications' ? 'active' : ''}">Гишүүний хүсэлт (${pendingCount})</button><button data-tab="projects" class="${adminTab === 'projects' ? 'active' : ''}">Хийсэн ажил (${data.projects.length})</button><button data-tab="events" class="${adminTab === 'events' ? 'active' : ''}">Арга хэмжээ (${data.events.length})</button></div>
        <div id="adminTabContent"></div></div>`;
      $('adminLogout').addEventListener('click', async () => {
        await db.auth.signOut(); currentUser = null; isAdmin = false; renderLogin(); toast('Системээс гарлаа.');
      });
      document.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', () => {
        adminTab = button.dataset.tab; renderAdminDashboard();
      }));
      if (adminTab === 'appearance') renderAppearance();
      if (adminTab === 'applications') renderApplicationsTab(data.applications);
      if (adminTab === 'projects') renderProjectsTab(data.projects);
      if (adminTab === 'events') renderEventsTab(data.events);
    } catch (error) {
      console.error('Admin dashboard failed:', error);
      $('adminContent').innerHTML = `<div class="admin-content"><h2>Мэдээлэл уншиж чадсангүй</h2><p>${escapeHTML(error.message || 'Алдаа гарлаа')}</p><button class="admin-action" id="adminRetry">Дахин оролдох</button></div>`;
      $('adminRetry').addEventListener('click', renderAdminDashboard);
    }
  }

  const editLabels = {heroTitle:'Нүүр хуудасны гарчиг',heroIntro:'Нүүр хуудасны тайлбар',aboutTitle:'Бидний тухай гарчиг',aboutIntro:'Бидний тухай тайлбар',worksTitle:'Хийсэн ажлын гарчиг',eventsTitle:'Арга хэмжээний гарчиг',joinTitle:'Элсэх хэсгийн гарчиг',joinIntro:'Элсэх хэсгийн тайлбар',contactTitle:'Холбоо барих гарчиг',address:'Хаяг',heroLogo:'Нүүр хуудасны зураг / лого',brandLogo:'Цэсний лого',contactLogo:'Холбоо барих лого'};
  const editNodes = [...document.querySelectorAll('[data-edit]')];
  const defaults = Object.fromEntries(editNodes.map(n => [n.dataset.edit, n.innerHTML]));
  Object.assign(editLabels, {heroKicker:'Нүүрний жижиг гарчиг',heroNote:'Нүүрний онцлох өгүүлбэр',value1Title:'Үнэт зүйл 1 — гарчиг',value1Text:'Үнэт зүйл 1 — тайлбар',value2Title:'Үнэт зүйл 2 — гарчиг',value2Text:'Үнэт зүйл 2 — тайлбар',value3Title:'Үнэт зүйл 3 — гарчиг',value3Text:'Үнэт зүйл 3 — тайлбар',worksIntro:'Хийсэн ажлын тайлбар',eventsIntro:'Арга хэмжээний тайлбар',contactIntro:'Холбоо барих тайлбар',formTitle:'Бүртгэлийн гарчиг',formIntro:'Бүртгэлийн тайлбар'});
  const logoKeys = ['heroLogo','brandLogo','contactLogo'];
  function applyAppearance(settings) {
    for (const n of editNodes) {
      const k = n.dataset.edit, v = settings[k];
      if (!v) continue;
      if (logoKeys.includes(k)) { if (/^https:\/\//i.test(v)) n.src = v; }
      else { n.textContent = v; n.style.whiteSpace = 'pre-line'; }
    }
    if (/^#[0-9a-f]{6}$/i.test(settings.color || '')) document.documentElement.style.setProperty('--custom-accent', settings.color);
    if (/^#[0-9a-f]{6}$/i.test(settings.dark || '')) document.documentElement.style.setProperty('--custom-dark', settings.dark);
    if (/^#[0-9a-f]{6}$/i.test(settings.color || '')) document.body.classList.add('custom-accent');
    if (/^#[0-9a-f]{6}$/i.test(settings.dark || '')) document.body.classList.add('custom-dark');
  }
  async function loadAppearance() {
    if (!db) return;
    const {data,error} = await db.from('site_settings').select('settings').eq('id',1).maybeSingle();
    if (!error && data) applyAppearance(data.settings || {});
  }
  async function renderAppearance() {
    const area = $('adminTabContent');
    area.innerHTML = '<p>Загвар уншиж байна...</p>';
    const {data,error} = await db.from('site_settings').select('settings').eq('id',1).maybeSingle();
    if (error) { area.textContent = 'Загварын хүснэгт үүсээгүй байна. Шинэ migration SQL-ийг ажиллуулна уу. ' + error.message; return; }
    const settings = data?.settings || {};
    area.innerHTML = `<form id="appearanceForm" class="editor-form"><h3>Сайтын загвар засах</h3><p>Өөрчлөлт хадгалахад нийтэд харагдана. Гарчигт шинэ мөр ашиглаж болно.</p>
      ${[['Нүүр хуудас',['heroKicker','heroTitle','heroIntro','heroNote']],['Бидний тухай',['aboutTitle','aboutIntro','value1Title','value1Text','value2Title','value2Text','value3Title','value3Text']],['Ажил ба арга хэмжээ',['worksTitle','worksIntro','eventsTitle','eventsIntro']],['Гишүүнчлэл ба холбоо',['joinTitle','joinIntro','formTitle','formIntro','contactTitle','contactIntro','address']]].map(([name,keys],i)=>`<details class="appearance-group" ${i===0?'open':''}><summary>${name}</summary>${keys.map(k=>{const n=editNodes.find(x=>x.dataset.edit===k);return n?`<label>${escapeHTML(editLabels[k])}</label><textarea data-field="${k}" rows="2" maxlength="1500">${escapeHTML(settings[k] ?? n.innerText)}</textarea>`:''}).join('')}</details>`).join('')}
      <details class="appearance-group" open><summary>Өнгө ба зураг</summary><label>Үндсэн тод өнгө</label><input type="color" id="accentColor" value="${escapeHTML(settings.color || '#d7f448')}"><label>Нүүрний бараан өнгө</label><input type="color" id="darkColor" value="${escapeHTML(settings.dark || '#073b34')}">
      ${logoKeys.map(k=>`<label>${editLabels[k]} — зургийн холбоос</label><input data-field="${k}" type="url" value="${escapeHTML(settings[k] || '')}" placeholder="https://..."><label>Эсвэл зураг оруулах</label><input type="file" data-upload="${k}" accept="image/png,image/jpeg,image/webp">`).join('')}
      </details><div class="appearance-actions"><button class="admin-action" type="submit" id="saveAppearance">Нийтлэх →</button><span>Нийтлэхэд бүх хүнд харагдана.</span></div><div id="appearanceMessage" role="status"></div></form>`;
    $('appearanceForm').addEventListener('submit',async e=>{
      e.preventDefault(); const btn=$('saveAppearance'), msg=$('appearanceMessage'); btn.disabled=true;
      try {
        const next={...settings};
        area.querySelectorAll('[data-field]').forEach(n=>{const v=n.value.trim(); if(v) next[n.dataset.field]=v; else delete next[n.dataset.field];});
        next.color=$('accentColor').value; next.dark=$('darkColor').value;
        for(const n of area.querySelectorAll('[data-upload]')) if(n.files[0]) next[n.dataset.upload]=await uploadImage(n.files[0]);
        const {error}=await db.from('site_settings').upsert({id:1,settings:next}); if(error) throw error;
        applyAppearance(next); msg.textContent='Нийтлэгдлээ. Сайтын загвар шинэчлэгдлээ.'; toast('Загвар хадгалагдлаа');
      } catch(err){msg.textContent=err.message || 'Хадгалахад алдаа гарлаа.';} finally {btn.disabled=false;}
    });
  }

  function renderApplicationsTab(items) {
    if (!items.length) {
      $('adminTabContent').innerHTML = '<div class="empty-state">Одоогоор гишүүнчлэлийн хүсэлт ирээгүй байна.</div>';
      return;
    }
    $('adminTabContent').innerHTML = `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>ОГНОО</th><th>ГИШҮҮН</th><th>СОНИРХОЛ</th><th>ТӨЛӨВ</th><th>ҮЙЛДЭЛ</th></tr></thead><tbody>${items.map((x) => {
      const stateName = x.status === 'approved' ? 'Зөвшөөрсөн' : x.status === 'rejected' ? 'Татгалзсан' : 'Шинэ хүсэлт';
      return `<tr><td>${escapeHTML(new Date(x.created_at).toLocaleDateString('mn-MN'))}</td><td><b>${escapeHTML(x.full_name)}</b><br>${escapeHTML(x.phone)}${x.email ? `<br>${escapeHTML(x.email)}` : ''}${x.school ? `<br>${escapeHTML(x.school)}` : ''}${x.message ? `<br><span style="color:#7b8e83">${escapeHTML(x.message)}</span>` : ''}</td><td>${escapeHTML(x.interest || '—')}</td><td><span class="status ${escapeHTML(x.status)}">${stateName}</span></td><td><div class="row-actions">${x.status !== 'approved' ? `<button class="admin-action" data-app-status="approved" data-id="${escapeHTML(x.id)}">Зөвшөөрөх</button>` : ''}${x.status !== 'rejected' ? `<button class="admin-action danger" data-app-status="rejected" data-id="${escapeHTML(x.id)}">Татгалзах</button>` : ''}</div></td></tr>`;
    }).join('')}</tbody></table></div>`;
    document.querySelectorAll('[data-app-status]').forEach((button) => button.addEventListener('click', async () => {
      const { error } = await db.from('member_applications').update({ status: button.dataset.appStatus }).eq('id', button.dataset.id);
      if (error) { toast('Төлөв шинэчилж чадсангүй.'); return; }
      toast('Хүсэлтийн төлөв шинэчлэгдлээ.'); renderAdminDashboard();
    }));
  }

  function renderProjectsTab(items) {
    $('adminTabContent').innerHTML = `<div class="admin-topbar"><span class="admin-hint">Нүүр хуудсанд нийтэд харагдах ажлуудыг энд нэмнэ.</span><button class="admin-action" id="addProject">＋ Ажил нэмэх</button></div>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>НЭР</th><th>ОГНОО</th><th>ҮЙЛДЭЛ</th></tr></thead><tbody>${items.map((x) => `<tr><td><b>${escapeHTML(x.title)}</b><br>${escapeHTML((x.description || '').slice(0, 110))}${(x.description || '').length > 110 ? '…' : ''}</td><td>${escapeHTML(x.happened_on || '—')}</td><td><div class="row-actions"><button class="admin-action secondary" data-edit-project="${escapeHTML(x.id)}">Засах</button><button class="admin-action danger" data-delete-project="${escapeHTML(x.id)}">Устгах</button></div></td></tr>`).join('') || '<tr><td colspan="3">Одоогоор ажил нэмээгүй.</td></tr>'}</tbody></table></div>`;
    $('addProject').addEventListener('click', () => openEditor('project'));
    document.querySelectorAll('[data-edit-project]').forEach((b) => b.addEventListener('click', () => openEditor('project', items.find((x) => String(x.id) === b.dataset.editProject))));
    document.querySelectorAll('[data-delete-project]').forEach((b) => b.addEventListener('click', () => deleteRecord('projects', b.dataset.deleteProject, 'Ажлыг устгах уу?')));
  }

  function renderEventsTab(items) {
    $('adminTabContent').innerHTML = `<div class="admin-topbar"><span class="admin-hint">Нүүр хуудсанд харагдах ирэх арга хэмжээ.</span><button class="admin-action" id="addEvent">＋ Арга хэмжээ нэмэх</button></div>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>НЭР</th><th>ОГНОО</th><th>ҮЙЛДЭЛ</th></tr></thead><tbody>${items.map((x) => `<tr><td><b>${escapeHTML(x.title)}</b><br>${escapeHTML((x.description || '').slice(0, 100))}</td><td>${escapeHTML(x.event_date || '—')} ${escapeHTML(x.event_time || '')}</td><td><div class="row-actions"><button class="admin-action secondary" data-edit-event="${escapeHTML(x.id)}">Засах</button><button class="admin-action danger" data-delete-event="${escapeHTML(x.id)}">Устгах</button></div></td></tr>`).join('') || '<tr><td colspan="3">Одоогоор арга хэмжээ нэмээгүй.</td></tr>'}</tbody></table></div>`;
    $('addEvent').addEventListener('click', () => openEditor('event'));
    document.querySelectorAll('[data-edit-event]').forEach((b) => b.addEventListener('click', () => openEditor('event', items.find((x) => String(x.id) === b.dataset.editEvent))));
    document.querySelectorAll('[data-delete-event]').forEach((b) => b.addEventListener('click', () => deleteRecord('events', b.dataset.deleteEvent, 'Арга хэмжээг устгах уу?')));
  }

  async function uploadImage(file) {
    if (!file) return null;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Зөвхөн JPG, PNG, WEBP зураг оруулна уу.');
    if (file.size > 5 * 1024 * 1024) throw new Error('Зургийн хэмжээ 5 MB-аас бага байна.');
    const ext = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`;
    const { error } = await db.storage.from('volunteer-media').upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type });
    if (error) throw error;
    return db.storage.from('volunteer-media').getPublicUrl(path).data.publicUrl;
  }

  function openEditor(type, item = null) {
    editingType = type;
    editing = item || null;
    const isProject = type === 'project';
    const heading = isProject ? 'Ажил' : 'Арга хэмжээ';
    $('adminTabContent').innerHTML = `<div class="editor-form"><div class="admin-topbar"><h3 style="margin:0;color:#073b34">${item ? 'Мэдээлэл засах' : `${heading} нэмэх`}</h3><button class="admin-action secondary" id="cancelEditor">Буцах</button></div>
      <form id="recordForm">
        <label for="recordTitle">${heading}ний нэр *</label><input id="recordTitle" required maxlength="140" value="${escapeHTML(item?.title || '')}">
        <label for="recordDescription">Тайлбар *</label><textarea id="recordDescription" required maxlength="${isProject ? 5000 : 3000}" rows="4">${escapeHTML(item?.description || '')}</textarea>
        <div class="editor-grid"><div><label for="recordDate">${isProject ? 'Хийгдсэн огноо' : 'Арга хэмжээний огноо *'}</label><input id="recordDate" type="date" ${isProject ? '' : 'required'} value="${escapeHTML(isProject ? (item?.happened_on || '') : (item?.event_date || ''))}"></div>
        <div><label for="recordLocation">Байршил</label><input id="recordLocation" maxlength="180" value="${escapeHTML(item?.location || '')}" placeholder="Байршил"></div></div>
        ${isProject ? '' : `<label for="recordTime">Цаг</label><input id="recordTime" maxlength="50" value="${escapeHTML(item?.event_time || '')}" placeholder="Жишээ: 15:00">`}
        <label for="recordPhoto">Зураг ${item?.cover_url ? '(шинэ зураг сонговол солигдоно)' : ''}</label><input id="recordPhoto" type="file" accept="image/jpeg,image/png,image/webp">
        ${item?.cover_url ? `<p><a href="${escapeHTML(item.cover_url)}" target="_blank" rel="noopener" style="font-size:10px;color:#078568">Одоогийн зургийг үзэх ↗</a></p>` : ''}
        <button type="submit" class="admin-action" id="saveRecord" style="margin-top:18px">Хадгалах →</button><div class="form-message" id="editorMessage"></div>
      </form></div>`;
    $('cancelEditor').addEventListener('click', renderAdminDashboard);
    $('recordForm').addEventListener('submit', saveRecord);
  }

  async function saveRecord(event) {
    event.preventDefault();
    const button = $('saveRecord');
    const message = $('editorMessage');
    button.disabled = true; button.textContent = 'Хадгалж байна...';
    try {
      const isProject = editingType === 'project';
      const payload = {
        title: $('recordTitle').value.trim(),
        description: $('recordDescription').value.trim(),
        location: $('recordLocation').value.trim() || null
      };
      if (isProject) payload.happened_on = $('recordDate').value || null;
      else {
        payload.event_date = $('recordDate').value;
        payload.event_time = $('recordTime').value.trim() || null;
      }
      const file = $('recordPhoto').files[0];
      if (file) payload.cover_url = await uploadImage(file);
      const table = isProject ? 'projects' : 'events';
      const request = editing
        ? db.from(table).update(payload).eq('id', editing.id)
        : db.from(table).insert(payload);
      const { error } = await request;
      if (error) throw error;
      toast('Мэдээлэл амжилттай хадгалагдлаа.');
      await loadPublicData();
      renderAdminDashboard();
    } catch (error) {
      console.error('Record save failed:', error);
      message.textContent = error.message || 'Хадгалахад алдаа гарлаа.';
      message.className = 'form-message error';
    } finally {
      button.disabled = false; button.textContent = 'Хадгалах →';
    }
  }

  async function deleteRecord(table, id, promptText) {
    if (!window.confirm(promptText)) return;
    const { error } = await db.from(table).delete().eq('id', id);
    if (error) { toast('Устгахад алдаа гарлаа.'); return; }
    toast('Мэдээлэл устгагдлаа.');
    await loadPublicData();
    renderAdminDashboard();
  }

  document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => closeDialog(button.dataset.close)));
  [$('detailDialog'), $('adminDialog')].forEach((dialog) => dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  }));

  $('menuToggle').addEventListener('click', () => {
    const nav = $('mainNav');
    const open = nav.classList.toggle('open');
    $('menuToggle').setAttribute('aria-expanded', String(open));
  });
  document.querySelectorAll('#mainNav a').forEach((link) => link.addEventListener('click', () => {
    $('mainNav').classList.remove('open'); $('menuToggle').setAttribute('aria-expanded', 'false');
  }));
  $('yearNow').textContent = new Date().getFullYear();

  async function init() {
    await loadAppearance();
    await loadPublicData();
    if (db) {
      const { data } = await db.auth.getSession();
      currentUser = data?.session?.user || null;
      if (currentUser) isAdmin = await checkAdmin();
      db.auth.onAuthStateChange((_event, session) => {
        currentUser = session?.user || null;
        if (!currentUser) isAdmin = false;
      });
    }
  }

  init();
})();
