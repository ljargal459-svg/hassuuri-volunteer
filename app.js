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
  let editingGalleryUrls = [];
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

  function getProjectImages(item) {
    let gallery = item?.gallery_urls;
    if (typeof gallery === 'string') {
      try { gallery = JSON.parse(gallery); } catch (_) { gallery = []; }
    }
    if (!Array.isArray(gallery)) gallery = [];
    const urls = gallery.filter((url) => typeof url === 'string' && url.trim());
    if (item?.cover_url && !urls.includes(item.cover_url)) urls.unshift(item.cover_url);
    return [...new Set(urls)];
  }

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
      const images = getProjectImages(item);
      const image = images.length
        ? `<img src="${escapeHTML(images[0])}" alt="${escapeHTML(item.title)}" loading="lazy">`
        : '<div class="photo-placeholder"><img src="assets/logo.webp" alt="Хассуурь сан" loading="lazy"></div>';
      const albumBadge = images.length > 1
        ? `<span class="work-album-count"><span aria-hidden="true">▧</span> ${images.length} зураг</span>`
        : images.length === 1 ? '<span class="work-album-count"><span aria-hidden="true">▧</span> 1 зураг</span>' : '';
      return `<article class="work-card" role="button" tabindex="0" data-project="${escapeHTML(item.id)}" aria-label="${escapeHTML(item.title)} цомгийг үзэх">
        <div class="work-photo">${image}<span class="work-tag">САЙН ДУРЫН АЖИЛ</span>${albumBadge}<span class="work-gallery-open">Цомог үзэх ↗</span></div>
        <div class="work-body"><div class="work-date">${escapeHTML(date)}</div><h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.description)}</p></div>
        <div class="work-more"><span>ЗУРАГТ ЦОМОГ ҮЗЭХ</span><span>↗</span></div>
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
    const images = getProjectImages(item);
    let activeIndex = 0;

    const renderAlbum = () => {
      if (!images.length) {
        return `<div class="project-album-empty"><img src="assets/logo.webp" alt="Хассуурь сан"><span>Энэ ажилд зураг оруулаагүй байна.</span></div>`;
      }
      return `<div class="project-album" data-album-count="${images.length}">
        <div class="project-album-main">
          <img id="projectAlbumMain" src="${escapeHTML(images[0])}" alt="${escapeHTML(item.title)} — 1-р зураг">
          ${images.length > 1 ? `<button class="album-arrow album-prev" type="button" aria-label="Өмнөх зураг">‹</button><button class="album-arrow album-next" type="button" aria-label="Дараагийн зураг">›</button>` : ''}
          <span class="album-counter" id="projectAlbumCounter">1 / ${images.length}</span>
        </div>
        ${images.length > 1 ? `<div class="project-album-thumbs" aria-label="Зургийн жагсаалт">${images.map((url, index) => `<button type="button" class="album-thumb ${index === 0 ? 'active' : ''}" data-album-index="${index}" aria-label="${index + 1}-р зураг үзэх"><img src="${escapeHTML(url)}" alt=""></button>`).join('')}</div>` : ''}
      </div>`;
    };

    $('detailContent').innerHTML = `<div class="detail-content project-detail-content">
      ${renderAlbum()}
      <div class="detail-meta">${escapeHTML(item.happened_on ? formatDate(item.happened_on) : 'САЙН ДУРЫН КЛУБ')} ${item.location ? ` · ${escapeHTML(item.location)}` : ''}</div>
      <h2>${escapeHTML(item.title)}</h2><p>${escapeHTML(item.description)}</p>
      ${images.length ? `<div class="album-summary">${images.length} зурагтай цомог</div>` : ''}
      </div>`;

    const setImage = (index) => {
      if (!images.length) return;
      activeIndex = (index + images.length) % images.length;
      const main = $('projectAlbumMain');
      if (main) {
        main.src = images[activeIndex];
        main.alt = `${item.title} — ${activeIndex + 1}-р зураг`;
      }
      const counter = $('projectAlbumCounter');
      if (counter) counter.textContent = `${activeIndex + 1} / ${images.length}`;
      document.querySelectorAll('.album-thumb').forEach((thumb, i) => thumb.classList.toggle('active', i === activeIndex));
    };

    $('detailContent').querySelector('.album-prev')?.addEventListener('click', () => setImage(activeIndex - 1));
    $('detailContent').querySelector('.album-next')?.addEventListener('click', () => setImage(activeIndex + 1));
    $('detailContent').querySelectorAll('[data-album-index]').forEach((thumb) => {
      thumb.addEventListener('click', () => setImage(Number(thumb.dataset.albumIndex)));
    });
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

  const editLabels = {
    announcementText: 'Дээд тууз — эхний мэдээлэл',
    tickerText2: 'Дээд тууз — хоёр дахь мэдээлэл',
    tickerText3: 'Дээд тууз — гурав дахь мэдээлэл',
    tickerText4: 'Дээд тууз — дөрөв дэх мэдээлэл',
    brandTitle: 'Логоны хажуугийн нэр',
    brandSubtitle: 'Логоны доод тайлбар',
    heroKicker: 'Нүүрний жижиг гарчиг',
    heroTitle: 'Нүүр хуудасны том гарчиг',
    heroIntro: 'Нүүр хуудасны тайлбар',
    heroPrimaryButton: 'Эхний товчны текст',
    heroSecondaryButton: 'Хоёр дахь товчны текст',
    heroNote: 'Нүүрний доод онцлох өгүүлбэр',
    heroVisualTitle: 'Логоны доорх тайлбар',
    heroFloatingTitle: 'Хөвөгч картын гарчиг',
    heroFloatingText: 'Хөвөгч картын тайлбар',
    stat1Title: 'Үнэт зүйл 1 — гарчиг', stat1Text: 'Үнэт зүйл 1 — тайлбар',
    stat2Title: 'Үнэт зүйл 2 — гарчиг', stat2Text: 'Үнэт зүйл 2 — тайлбар',
    stat3Title: 'Үнэт зүйл 3 — гарчиг', stat3Text: 'Үнэт зүйл 3 — тайлбар',
    stat4Title: 'Үнэт зүйл 4 — гарчиг', stat4Text: 'Үнэт зүйл 4 — тайлбар',
    aboutTitle: 'Бидний тухай — гарчиг', aboutIntro: 'Бидний тухай — тайлбар',
    value1Title: 'Үнэт зүйл 1 — нэр', value1Text: 'Үнэт зүйл 1 — дэлгэрэнгүй',
    value2Title: 'Үнэт зүйл 2 — нэр', value2Text: 'Үнэт зүйл 2 — дэлгэрэнгүй',
    value3Title: 'Үнэт зүйл 3 — нэр', value3Text: 'Үнэт зүйл 3 — дэлгэрэнгүй',
    worksTitle: 'Хийсэн ажлууд — гарчиг', worksIntro: 'Хийсэн ажлууд — тайлбар',
    eventsTitle: 'Арга хэмжээ — гарчиг', eventsIntro: 'Арга хэмжээ — тайлбар',
    joinTitle: 'Гишүүнчлэл — гарчиг', joinIntro: 'Гишүүнчлэл — тайлбар',
    joinBenefit1: 'Гишүүнчлэлийн давуу тал 1', joinBenefit2: 'Гишүүнчлэлийн давуу тал 2', joinBenefit3: 'Гишүүнчлэлийн давуу тал 3',
    formTitle: 'Бүртгэлийн гарчиг', formIntro: 'Бүртгэлийн тайлбар',
    contactTitle: 'Холбоо барих — гарчиг', contactIntro: 'Холбоо барих — тайлбар',
    address: 'Байршлын хаяг', contactPhone: 'Холбоо барих утас', contactSocial: 'Сошиал нэр / тайлбар',
    brandLogo: 'Толгой хэсгийн лого', heroPhoto: 'Нүүрний том лого / зураг', contactLogo: 'Доод холбоо барих хэсгийн лого'
  };
  const editNodes = [...document.querySelectorAll('[data-edit]')];
  const logoKeys = ['brandLogo', 'heroPhoto', 'contactLogo'];

  // Keep the logo area intentional even if the asset is missing from a deployment.
  function bindLogoFallback(img) {
    const parent = img.parentElement;
    const showFallback = () => {
      img.classList.add('image-failed');
      let fallback = parent.querySelector('.logo-fallback');
      if (!fallback) {
        fallback = document.createElement('span');
        fallback.className = 'logo-fallback';
        fallback.textContent = 'ХАССУУРЬ САН';
        parent.appendChild(fallback);
      }
    };
    const clearFallback = () => {
      img.classList.remove('image-failed');
      parent.querySelector('.logo-fallback')?.remove();
    };
    img.addEventListener('error', showFallback);
    img.addEventListener('load', clearFallback);
    if (img.complete && img.naturalWidth === 0) showFallback();
  }
  document.querySelectorAll('img[data-edit="brandLogo"], img[data-edit="heroPhoto"], img[data-edit="contactLogo"]').forEach(bindLogoFallback);
  const textGroups = [
    ['Нүүр хуудас', ['announcementText', 'tickerText2', 'tickerText3', 'tickerText4', 'brandTitle', 'brandSubtitle', 'heroKicker', 'heroTitle', 'heroIntro', 'heroPrimaryButton', 'heroSecondaryButton', 'heroNote', 'heroVisualTitle', 'heroFloatingTitle', 'heroFloatingText']],
    ['Бидний тухай ба үнэт зүйл', ['aboutTitle', 'aboutIntro', 'stat1Title', 'stat1Text', 'stat2Title', 'stat2Text', 'stat3Title', 'stat3Text', 'stat4Title', 'stat4Text', 'value1Title', 'value1Text', 'value2Title', 'value2Text', 'value3Title', 'value3Text']],
    ['Хийсэн ажил ба арга хэмжээ', ['worksTitle', 'worksIntro', 'eventsTitle', 'eventsIntro']],
    ['Гишүүнчлэл', ['joinTitle', 'joinIntro', 'joinBenefit1', 'joinBenefit2', 'joinBenefit3', 'formTitle', 'formIntro']],
    ['Холбоо барих', ['contactTitle', 'contactIntro', 'address', 'contactPhone', 'contactSocial']]
  ];

  function applyAppearance(settings) {
    for (const node of editNodes) {
      const key = node.dataset.edit;
      const value = settings[key];
      if (value == null || value === '') continue;
      if (logoKeys.includes(key)) {
        if (/^https:\/\//i.test(value)) node.src = value;
        continue;
      }
      node.textContent = value;
      node.style.whiteSpace = 'pre-line';
      if (key === 'contactPhone' && node.tagName === 'A') {
        const phone = String(value).replace(/[^\d+]/g, '');
        node.href = phone ? `tel:${phone}` : '#contact';
      }
    }
    if (/^#[0-9a-f]{6}$/i.test(settings.color || '')) {
      document.documentElement.style.setProperty('--accent', settings.color);
    }
    if (/^#[0-9a-f]{6}$/i.test(settings.dark || '')) {
      document.documentElement.style.setProperty('--forest', settings.dark);
      document.documentElement.style.setProperty('--forest-deep', settings.dark);
    }
  }

  async function loadAppearance() {
    if (!db) return;
    const { data, error } = await db.from('site_settings').select('settings').eq('id', 1).maybeSingle();
    if (!error && data) applyAppearance(data.settings || {});
  }

  async function renderAppearance() {
    const area = $('adminTabContent');
    area.innerHTML = '<p>Сайтын мэдээллийг уншиж байна...</p>';
    const { data, error } = await db.from('site_settings').select('settings').eq('id', 1).maybeSingle();
    if (error) {
      area.innerHTML = `<div class="admin-hint">Сайтын тохиргоог уншиж чадсангүй. ${escapeHTML(error.message)}</div>`;
      return;
    }
    const settings = data?.settings || {};
    const fieldsFor = (key) => {
      const node = editNodes.find((item) => item.dataset.edit === key);
      if (!node) return '';
      const rawValue = settings[key] ?? node.innerText ?? node.textContent ?? '';
      const longText = /Intro|Text|Note|Title|address|announcementText/i.test(key) || String(rawValue).length > 65;
      return `<label for="field-${key}">${escapeHTML(editLabels[key] || key)}</label>${longText
        ? `<textarea id="field-${key}" data-field="${key}" rows="${String(rawValue).length > 100 ? 3 : 2}" maxlength="1500">${escapeHTML(rawValue)}</textarea>`
        : `<input id="field-${key}" data-field="${key}" type="text" maxlength="180" value="${escapeHTML(rawValue)}">`}`;
    };

    area.innerHTML = `
      <form id="appearanceForm" class="editor-form">
        <div class="admin-topbar"><div><h3>Сайтын мэдээлэл, загвар засах</h3><p>Доорх талбаруудыг өөрчлөөд хадгалахад сайтад шууд нийтлэгдэнэ.</p></div><span class="admin-hint">Код бичих шаардлагагүй</span></div>
        ${textGroups.map(([title, keys], index) => `
          <details class="appearance-group" ${index === 0 ? 'open' : ''}>
            <summary>${escapeHTML(title)}</summary>
            ${keys.map(fieldsFor).join('')}
          </details>`).join('')}
        <details class="appearance-group" open>
          <summary>Лого, зураг болон өнгө</summary>
          <p class="appearance-help">Логоны файлыг JPG, PNG эсвэл WEBP хэлбэрээр оруулна. Нэг бүр нь 5 MB-аас бага байна.</p>
          ${logoKeys.map((key) => {
            const node = editNodes.find((item) => item.dataset.edit === key);
            const src = settings[key] || node?.getAttribute('src') || '';
            return `<label for="upload-${key}">${escapeHTML(editLabels[key])}</label>
              <div class="logo-upload-row">${src ? `<img class="logo-preview" src="${escapeHTML(src)}" alt="Одоогийн лого">` : ''}
              <input id="upload-${key}" type="file" data-upload="${key}" accept="image/png,image/jpeg,image/webp"></div>`;
          }).join('')}
          <div class="appearance-color-grid">
            <div><label for="accentColor">Онцлох өнгө</label><input type="color" id="accentColor" value="${escapeHTML(settings.color || '#d9ef70')}"></div>
            <div><label for="darkColor">Үндсэн ногоон өнгө</label><input type="color" id="darkColor" value="${escapeHTML(settings.dark || '#103f35')}"></div>
          </div>
        </details>
        <div class="appearance-actions"><button class="admin-action" type="submit" id="saveAppearance">Өөрчлөлтийг хадгалах ↗</button><span>Хадгалсны дараа бүх хүнд харагдана.</span></div>
        <div id="appearanceMessage" class="form-message" role="status" aria-live="polite"></div>
      </form>`;

    $('appearanceForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = $('saveAppearance');
      const message = $('appearanceMessage');
      button.disabled = true;
      button.textContent = 'Хадгалж байна...';
      message.textContent = '';
      try {
        const next = { ...settings };
        area.querySelectorAll('[data-field]').forEach((node) => {
          const value = node.value.trim();
          if (value) next[node.dataset.field] = value;
          else delete next[node.dataset.field];
        });
        next.color = $('accentColor').value;
        next.dark = $('darkColor').value;
        for (const input of area.querySelectorAll('[data-upload]')) {
          if (input.files?.[0]) next[input.dataset.upload] = await uploadImage(input.files[0]);
        }
        const { error: saveError } = await db.from('site_settings').upsert({ id: 1, settings: next });
        if (saveError) throw saveError;
        applyAppearance(next);
        message.textContent = 'Амжилттай хадгаллаа. Сайтын мэдээлэл шинэчлэгдлээ.';
        message.className = 'form-message success';
        toast('Өөрчлөлтүүд хадгалагдлаа.');
      } catch (saveFailure) {
        console.error('Appearance save failed:', saveFailure);
        message.textContent = saveFailure.message || 'Хадгалахад алдаа гарлаа. Дахин оролдоно уу.';
        message.className = 'form-message error';
      } finally {
        button.disabled = false;
        button.textContent = 'Өөрчлөлтийг хадгалах ↗';
      }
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
    $('adminTabContent').innerHTML = `<div class="admin-topbar"><span class="admin-hint">Нэг ажилд олон зураг оруулж, зургийн цомог үүсгэнэ.</span><button class="admin-action" id="addProject">＋ Ажил нэмэх</button></div>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>НЭР</th><th>ОГНОО</th><th>ҮЙЛДЭЛ</th></tr></thead><tbody>${items.map((x) => `<tr><td><b>${escapeHTML(x.title)}</b><br>${escapeHTML((x.description || '').slice(0, 110))}${(x.description || '').length > 110 ? '…' : ''}<br><small>${getProjectImages(x).length} зурагтай цомог</small></td><td>${escapeHTML(x.happened_on || '—')}</td><td><div class="row-actions"><button class="admin-action secondary" data-edit-project="${escapeHTML(x.id)}">Засах</button><button class="admin-action danger" data-delete-project="${escapeHTML(x.id)}">Устгах</button></div></td></tr>`).join('') || '<tr><td colspan="3">Одоогоор ажил нэмээгүй.</td></tr>'}</tbody></table></div>`;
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
    editingGalleryUrls = isProject && item ? getProjectImages(item) : [];

    const renderExistingGallery = () => {
      if (!editingGalleryUrls.length) return '<div class="gallery-empty-note">Одоогоор зураг нэмээгүй байна.</div>';
      return `<div class="admin-gallery-grid">${editingGalleryUrls.map((url, index) => `<div class="admin-gallery-item"><img src="${escapeHTML(url)}" alt="${index + 1}-р зураг"><span>${index + 1}</span><button type="button" data-remove-gallery="${index}" aria-label="${index + 1}-р зургийг хасах">×</button></div>`).join('')}</div>`;
    };

    $('adminTabContent').innerHTML = `<div class="editor-form"><div class="admin-topbar"><h3 style="margin:0;color:#073b34">${item ? 'Мэдээлэл засах' : `${heading} нэмэх`}</h3><button class="admin-action secondary" id="cancelEditor">Буцах</button></div>
      <form id="recordForm">
        <label for="recordTitle">${heading}ний нэр *</label><input id="recordTitle" required maxlength="140" value="${escapeHTML(item?.title || '')}">
        <label for="recordDescription">Тайлбар *</label><textarea id="recordDescription" required maxlength="${isProject ? 5000 : 3000}" rows="4">${escapeHTML(item?.description || '')}</textarea>
        <div class="editor-grid"><div><label for="recordDate">${isProject ? 'Хийгдсэн огноо' : 'Арга хэмжээний огноо *'}</label><input id="recordDate" type="date" ${isProject ? '' : 'required'} value="${escapeHTML(isProject ? (item?.happened_on || '') : (item?.event_date || ''))}"></div>
        <div><label for="recordLocation">Байршил</label><input id="recordLocation" maxlength="180" value="${escapeHTML(item?.location || '')}" placeholder="Байршил"></div></div>
        ${isProject ? `<section class="project-gallery-editor"><div class="gallery-editor-heading"><div><h4>Зургийн цомог</h4><p>Нэг ажилд олон зураг зэрэг оруулж болно. Эхний зураг нүүр хуудсан дээр харагдана.</p></div><span class="gallery-total" id="galleryTotal">${editingGalleryUrls.length} зураг</span></div>
          <label for="recordGalleryPhotos" class="gallery-upload-label">＋ Олон зураг сонгох</label><input id="recordGalleryPhotos" class="gallery-file-input" type="file" accept="image/jpeg,image/png,image/webp" multiple>
          <div id="existingGalleryWrap">${renderExistingGallery()}</div><div id="newGalleryPreview" class="admin-gallery-grid new-gallery-preview"></div>
          <small class="gallery-upload-help">JPG, PNG, WEBP · Нэг зураг 5 MB хүртэл · Нэг удаад 20 зураг хүртэл</small>
        </section>` : `<label for="recordPhoto">Зураг</label><input id="recordPhoto" type="file" accept="image/jpeg,image/png,image/webp">${item?.cover_url ? `<p><a href="${escapeHTML(item.cover_url)}" target="_blank" rel="noopener" style="font-size:12px;color:#078568">Одоогийн зургийг үзэх ↗</a></p>` : ''}`}
        <button type="submit" class="admin-action" id="saveRecord" style="margin-top:18px">Хадгалах →</button><div class="form-message" id="editorMessage"></div>
      </form></div>`;

    $('cancelEditor').addEventListener('click', renderAdminDashboard);
    if (isProject) {
      const galleryInput = $('recordGalleryPhotos');
      galleryInput.addEventListener('change', () => {
        const preview = $('newGalleryPreview');
        preview.innerHTML = '';
        const files = [...(galleryInput.files || [])];
        if (files.length > 20) {
          toast('Нэг удаад 20 хүртэл зураг сонгоно уу.');
          galleryInput.value = '';
          return;
        }
        for (const file of files) {
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
            toast('Зураг бүр JPG, PNG, WEBP төрөлтэй, 5 MB-аас бага байх ёстой.');
            galleryInput.value = '';
            preview.innerHTML = '';
            return;
          }
          const url = URL.createObjectURL(file);
          const thumb = document.createElement('div');
          thumb.className = 'admin-gallery-item new';
          thumb.innerHTML = `<img src="${url}" alt="Шинэ зураг"><span>ШИНЭ</span>`;
          preview.appendChild(thumb);
        }
        const count = $('galleryTotal');
        if (count) count.textContent = `${editingGalleryUrls.length + files.length} зураг`;
      });
      $('existingGalleryWrap').addEventListener('click', (event) => {
        const button = event.target.closest('[data-remove-gallery]');
        if (!button) return;
        const index = Number(button.dataset.removeGallery);
        editingGalleryUrls.splice(index, 1);
        $('existingGalleryWrap').innerHTML = renderExistingGallery();
        $('galleryTotal').textContent = `${editingGalleryUrls.length + (galleryInput.files?.length || 0)} зураг`;
      });
    }
    $('recordForm').addEventListener('submit', saveRecord);
  }

  async function saveRecord(event) {
    event.preventDefault();
    const button = $('saveRecord');
    const message = $('editorMessage');
    button.disabled = true; button.textContent = 'Зургуудыг хадгалж байна...';
    try {
      const isProject = editingType === 'project';
      const payload = {
        title: $('recordTitle').value.trim(),
        description: $('recordDescription').value.trim(),
        location: $('recordLocation').value.trim() || null
      };
      if (isProject) {
        payload.happened_on = $('recordDate').value || null;
        const files = [...($('recordGalleryPhotos')?.files || [])];
        if (files.length > 20) throw new Error('Нэг ажилд 20 хүртэл зураг оруулна уу.');
        for (const file of files) {
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Зөвхөн JPG, PNG, WEBP зураг оруулна уу.');
          if (file.size > 5 * 1024 * 1024) throw new Error('Зургийн хэмжээ 5 MB-аас бага байна.');
        }
        const uploadedUrls = await Promise.all(files.map(uploadImage));
        payload.gallery_urls = [...editingGalleryUrls, ...uploadedUrls];
        payload.cover_url = payload.gallery_urls[0] || null;
      } else {
        payload.event_date = $('recordDate').value;
        payload.event_time = $('recordTime').value.trim() || null;
        const file = $('recordPhoto').files[0];
        if (file) payload.cover_url = await uploadImage(file);
      }
      const table = isProject ? 'projects' : 'events';
      const request = editing
        ? db.from(table).update(payload).eq('id', editing.id)
        : db.from(table).insert(payload);
      const { error } = await request;
      if (error) throw error;
      toast(isProject ? 'Зургийн цомог амжилттай хадгалагдлаа.' : 'Мэдээлэл амжилттай хадгалагдлаа.');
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
