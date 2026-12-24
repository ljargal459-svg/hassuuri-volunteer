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
  let siteSettings = {};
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

  const toDateTimeLocal = (value) => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  };

  const fromDateTimeLocal = (value) => value ? new Date(value).toISOString() : null;

  function getRegistrationState(item) {
    if (!item.registration_enabled) return { open: false, label: 'Бүртгэл хаалттай' };
    const now = Date.now();
    if (item.registration_start_at && now < new Date(item.registration_start_at).getTime()) {
      return { open: false, label: 'Бүртгэл удахгүй нээгдэнэ' };
    }
    if (item.registration_end_at && now > new Date(item.registration_end_at).getTime()) {
      return { open: false, label: 'Бүртгэлийн хугацаа дууссан' };
    }
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    if (item.event_date && item.event_date < today) return { open: false, label: 'Арга хэмжээ дууссан' };
    const count = Number(item.registered_count || 0);
    const capacity = item.capacity == null ? null : Number(item.capacity);
    if (capacity !== null && count >= capacity) return { open: false, label: 'Суудал дүүрсэн' };
    return { open: true, label: 'Бүртгүүлэх' };
  }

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
      $('eventList').innerHTML = '<div class="event-empty">Одоогоор нийтэд зарласан арга хэмжээ алга байна. Шинэ мэдээлэл нэмэгдэхэд энд харагдана.</div>';
      return;
    }
    $('eventList').innerHTML = sorted.map((item) => {
      const dt = item.event_date ? new Date(`${item.event_date}T00:00:00`) : null;
      const day = dt && !Number.isNaN(dt.getTime()) ? dt.getDate() : '—';
      const month = dt && !Number.isNaN(dt.getTime()) ? new Intl.DateTimeFormat('mn-MN', { month: 'short' }).format(dt) : '';
      const registration = getRegistrationState(item);
      const count = Number(item.registered_count || 0);
      const places = item.capacity ? `${count} / ${Number(item.capacity)} хүн` : `${count} хүн бүртгүүлсэн`;
      return `<article class="event-row">
        <div class="event-datebox"><strong>${escapeHTML(day)}</strong><span>${escapeHTML(month)}<br>${escapeHTML(dt ? dt.getFullYear() : '')}</span></div>
        <div class="event-info"><h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.description)}</p><div class="event-meta-line">${item.event_time ? `<span>◷ ${escapeHTML(item.event_time)}</span>` : ''}${item.location ? `<span>⌖ ${escapeHTML(item.location)}</span>` : ''}</div></div>
        <div class="event-register-area"><span class="event-registration-count">${escapeHTML(places)}</span><button type="button" class="event-register-button ${registration.open ? '' : 'is-closed'}" data-register-event="${escapeHTML(item.id)}" ${registration.open ? '' : 'disabled'}>${escapeHTML(registration.label)} ${registration.open ? '<span aria-hidden="true">↗</span>' : ''}</button></div>
      </article>`;
    }).join('');
    $('eventList').querySelectorAll('[data-register-event]').forEach((button) => {
      if (!button.disabled) button.addEventListener('click', () => openEventRegistration(button.dataset.registerEvent));
    });
  }

  function openEventRegistration(eventId) {
    const item = events.find((event) => String(event.id) === String(eventId));
    if (!item) return;
    const state = getRegistrationState(item);
    if (!state.open) { toast(state.label); return; }
    $('registrationContent').innerHTML = `
      <div class="registration-content">
        <span class="section-eyebrow">ХАССУУРЬ САН · САЙН ДУРЫН КЛУБ</span>
        <h2>Арга хэмжээнд <em>бүртгүүлэх</em></h2>
        <p class="registration-intro">${escapeHTML(item.title)}</p>
        <div class="registration-event-meta">${escapeHTML(formatDate(item.event_date))}${item.event_time ? ` · ${escapeHTML(item.event_time)}` : ''}${item.location ? ` · ${escapeHTML(item.location)}` : ''}</div>
        <form id="eventRegistrationForm" class="event-registration-form">
          <label for="registrationFullName">Овог, нэр <span>*</span></label><input id="registrationFullName" name="full_name" required minlength="2" maxlength="100" autocomplete="name" placeholder="Овог, нэрээ оруулна уу">
          <label for="registrationPhone">Холбоо барих утас <span>*</span></label><input id="registrationPhone" name="phone" required minlength="6" maxlength="30" type="tel" autocomplete="tel" placeholder="Жишээ: 9911 2233">
          <label for="registrationEmail">И-мэйл хаяг <small>(заавал биш)</small></label><input id="registrationEmail" name="email" type="email" maxlength="120" autocomplete="email" placeholder="name@example.com">
          <label for="registrationNote">Нэмэлт мэдээлэл <small>(заавал биш)</small></label><textarea id="registrationNote" name="note" rows="3" maxlength="500" placeholder="Тэмдэглэх зүйл байвал энд бичнэ үү."></textarea>
          <p class="registration-privacy">Таны өгсөн мэдээллийг зөвхөн тухайн арга хэмжээний бүртгэл, холбоо барих зорилгоор ашиглана.</p>
          <button class="admin-action" type="submit" id="submitEventRegistration">Бүртгэл илгээх <span>↗</span></button>
          <div class="form-message" id="eventRegistrationMessage" role="status" aria-live="polite"></div>
        </form>
      </div>`;
    $('eventRegistrationForm').addEventListener('submit', submitEventRegistration.bind(null, eventId));
    showDialog('registrationDialog');
  }

  async function submitEventRegistration(eventId, event) {
    event.preventDefault();
    const button = $('submitEventRegistration');
    const message = $('eventRegistrationMessage');
    const form = event.currentTarget;
    const values = new FormData(form);
    const payload = {
      event_id: eventId,
      full_name: String(values.get('full_name') || '').trim(),
      phone: String(values.get('phone') || '').trim(),
      email: String(values.get('email') || '').trim() || null,
      note: String(values.get('note') || '').trim() || null,
      status: 'registered'
    };
    if (!db) { message.textContent = 'Онлайн бүртгэл түр ажиллахгүй байна. Та дараа дахин оролдоно уу.'; message.className = 'form-message error'; return; }
    button.disabled = true;
    button.textContent = 'Бүртгэлийг илгээж байна…';
    message.textContent = '';
    try {
      const { error } = await db.from('event_registrations').insert(payload);
      if (error) throw error;
      $('registrationContent').innerHTML = `<div class="registration-success"><span class="registration-success-icon">✓</span><h2>Бүртгэл амжилттай илгээгдлээ.</h2><p><strong>${escapeHTML(payload.full_name)}</strong>, <em>${escapeHTML(events.find((item) => String(item.id) === String(eventId))?.title || 'арга хэмжээ')}</em>-д бүртгүүлсэнд баярлалаа.</p><p>Шаардлагатай тохиолдолд манай баг таны утсаар холбогдоно.</p><button type="button" class="admin-action" data-registration-done>Хаах</button></div>`;
      $('registrationContent').querySelector('[data-registration-done]').addEventListener('click', () => closeDialog('registrationDialog'));
      await loadPublicData();
    } catch (error) {
      console.error('Event registration failed:', error);
      const friendly = String(error.message || '').includes('дүүрсэн') ? 'Оролцогчдын тоо дээд хязгаарт хүрсэн байна.'
        : String(error.message || '').includes('нээгдээгүй') ? 'Энэ арга хэмжээний бүртгэл нээгдээгүй байна.'
        : String(error.message || '').includes('хугацаа') ? 'Бүртгэлийн хугацаа дууссан байна.'
        : error.message || 'Бүртгэл илгээхэд алдаа гарлаа. Дахин оролдоно уу.';
      message.textContent = friendly;
      message.className = 'form-message error';
    } finally {
      if ($('submitEventRegistration')) { $('submitEventRegistration').disabled = false; $('submitEventRegistration').textContent = 'Бүртгэл илгээх ↗'; }
    }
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
      showNotice('Онлайн бүртгэл идэвхжээгүй байна. Supabase холболтоо шалгана уу.', 'error');
      return;
    }
    const button = $('memberSubmit');
    const membershipForm = getMembershipFormConfig(siteSettings);
    const formData = {};
    const rawValues = {};
    $('memberForm').querySelectorAll('[data-member-field]').forEach((node) => {
      const id = node.dataset.memberField;
      const value = node.type === 'checkbox' ? node.checked : node.value.trim();
      rawValues[id] = value;
      const field = membershipForm.fields.find((item) => item.id === id);
      if (field) formData[id] = { label: field.label, value };
    });

    const visibleFields = membershipForm.fields.filter((field) => field.visible !== false);
    const missingRequired = visibleFields.find((field) => (field.required || ['full_name','phone','email'].includes(field.key)) && !(rawValues[field.id] === true || String(rawValues[field.id] ?? '').trim()));
    if (missingRequired) {
      showNotice(`“${missingRequired.label}” талбарыг бөглөнө үү.`, 'error');
      return;
    }
    const nameValue = rawValues.full_name ? String(rawValues.full_name).trim() : null;
    const phoneValue = rawValues.phone ? String(rawValues.phone).trim() : null;
    const emailValue = rawValues.email ? String(rawValues.email).trim().toLowerCase() : '';
    if (!emailValue || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
      showNotice('Гишүүний хувийн эрх үүсгэхэд и-мэйл шаардлагатай. Зөв и-мэйл хаягаа оруулна уу.', 'error');
      return;
    }
    if (nameValue && (nameValue.length < 2 || nameValue.length > 100)) {
      showNotice('Нэр 2–100 тэмдэгт байх ёстой.', 'error');
      return;
    }
    if (phoneValue && (phoneValue.replace(/\D/g, '').length < 6 || phoneValue.length > 30)) {
      showNotice('Утасны дугаараа зөв оруулна уу.', 'error');
      return;
    }

    const data = {
      full_name: nameValue,
      phone: phoneValue,
      email: rawValues.email ? String(rawValues.email).trim().toLowerCase() : null,
      school: rawValues.school ? String(rawValues.school).trim() : null,
      interest: rawValues.interest ? String(rawValues.interest).trim() : null,
      message: rawValues.message ? String(rawValues.message).trim() : null,
      form_data: formData,
      status: 'pending'
    };
    button.disabled = true;
    button.innerHTML = 'Илгээж байна...';
    try {
      const { error } = await db.from('member_applications').insert(data);
      if (error) throw error;
      $('memberForm').reset();
      showNotice(membershipForm.successMessage, 'success');
      toast('Гишүүнчлэлийн хүсэлт илгээгдлээ. Баярлалаа!');
    } catch (error) {
      console.error('Application submit failed:', error);
      showNotice(error.message || 'Хүсэлт илгээж чадсангүй. Интернэт холболтоо шалгаад дахин оролдоно уу.', 'error');
    } finally {
      button.disabled = false;
      button.innerHTML = `${escapeHTML(membershipForm.submitLabel)} <span class="btn-arrow">↗</span>`;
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
    $('adminContent').innerHTML = `<div class="admin-content"><div class="section-kicker">УДИРДЛАГЫН НЭВТРЭЛТ</div><h2>Удирдлагын хэсэгт нэвтрэх</h2><p>Энэ хэсэгт зөвхөн эрх бүхий ажилтан нэвтэрч, сайт болон бүртгэлүүдийг удирдана.</p>
      <form class="admin-form" id="loginForm"><label for="adminEmail">И-мэйл</label><input id="adminEmail" type="email" autocomplete="username" required placeholder="admin@email.com"><label for="adminPassword">Нууц үг</label><input id="adminPassword" type="password" autocomplete="current-password" required placeholder="Нууц үг"><button class="admin-action" type="submit" style="width:100%;margin-top:19px">Нэвтрэх →</button><div class="form-message" id="loginMessage" role="status"></div></form>
      <div class="admin-hint">Удирдлагын эрхийг зөвхөн системийн хариуцсан ажилтан олгоно. Нийтийн хэрэглэгч өөрөө энэ эрхийг үүсгэх боломжгүй.</div></div>`;
    $('loginForm').addEventListener('submit', loginAdmin);
  }

  async function loginAdmin(event) {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const message = $('loginMessage');
    button.disabled = true; message.textContent = 'Нэвтрэлтийг шалгаж байна…';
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
        throw new Error('Энэ бүртгэлд удирдлагын эрх олгогдоогүй байна.');
      }
      toast('Та амжилттай нэвтэрлээ.');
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
      $('adminContent').innerHTML = `<div class="admin-content"><div class="section-kicker">САЙТЫН УДИРДЛАГА</div><h2>Удирдлагын хэсэг</h2><p>Онлайн удирдлагын холболт одоогоор тохируулагдаагүй байна.</p><div class="admin-hint">Эхлээд Supabase төслийн тохиргоог холбож, өгөгдлийн сангийн SQL зааврыг ажиллуулна. Дараа нь эрх бүхий ажилтны бүртгэлд удирдлагын эрх олгоно.</div></div>`;
      return;
    }
    if (currentUser && isAdmin) renderAdminDashboard();
    else renderLogin();
  }

  $('adminOpen').addEventListener('click', openAdmin);

  async function refreshAdminData() {
    const [appResult, projectResult, eventResult, registrationResult] = await Promise.all([
      db.from('member_applications').select('*').order('created_at', { ascending: false }),
      db.from('projects').select('*').order('created_at', { ascending: false }),
      db.from('events').select('*').order('event_date', { ascending: true }),
      db.from('event_registrations').select('id,event_id,full_name,phone,email,note,status,created_at').order('created_at', { ascending: false })
    ]);
    if (appResult.error) throw appResult.error;
    if (projectResult.error) throw projectResult.error;
    if (eventResult.error) throw eventResult.error;
    if (registrationResult.error) throw registrationResult.error;
    return { applications: appResult.data || [], projects: projectResult.data || [], events: eventResult.data || [], registrations: registrationResult.data || [] };
  }

  async function renderAdminDashboard() {
    $('adminContent').innerHTML = '<div class="admin-content">Удирдлагын мэдээллийг ачаалж байна…</div>';
    try {
      const data = await refreshAdminData();
      const pendingCount = data.applications.filter((x) => x.status === 'pending').length;
      $('adminContent').innerHTML = `<div class="admin-content">
        <div class="admin-topbar"><div><div class="section-kicker">УДИРДЛАГЫН САМБАР</div><h2>Удирдлагын самбар</h2><p style="margin:4px 0 0">${escapeHTML(currentUser.email || '')}</p></div><button class="admin-action secondary" id="adminLogout">Гарах ↗</button></div>
        <div class="admin-tabs"><button data-tab="appearance" class="${adminTab === 'appearance' ? 'active' : ''}">Сайтын мэдээлэл</button><button data-tab="membershipForm" class="${adminTab === 'membershipForm' ? 'active' : ''}">Гишүүний маягт</button><button data-tab="applications" class="${adminTab === 'applications' ? 'active' : ''}">Элсэх хүсэлт (${pendingCount})</button><button data-tab="projects" class="${adminTab === 'projects' ? 'active' : ''}">Хийсэн ажил (${data.projects.length})</button><button data-tab="events" class="${adminTab === 'events' ? 'active' : ''}">Арга хэмжээ (${data.events.length})</button><button data-tab="eventRegistrations" class="${adminTab === 'eventRegistrations' ? 'active' : ''}">Оролцогчдын бүртгэл (${data.registrations.filter((x) => x.status === 'registered').length})</button></div>
        <div id="adminTabContent"></div></div>`;
      $('adminLogout').addEventListener('click', async () => {
        await db.auth.signOut(); currentUser = null; isAdmin = false; renderLogin(); toast('Системээс гарлаа.');
      });
      document.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', () => {
        adminTab = button.dataset.tab; renderAdminDashboard();
      }));
      if (adminTab === 'appearance') renderAppearance();
      if (adminTab === 'membershipForm') renderMembershipFormEditor();
      if (adminTab === 'applications') renderApplicationsTab(data.applications);
      if (adminTab === 'projects') renderProjectsTab(data.projects);
      if (adminTab === 'events') renderEventsTab(data.events);
      if (adminTab === 'eventRegistrations') renderEventRegistrationsTab(data.registrations, data.events);
    } catch (error) {
      console.error('Admin dashboard failed:', error);
      $('adminContent').innerHTML = `<div class="admin-content"><h2>Мэдээллийг ачаалж чадсангүй</h2><p>${escapeHTML(error.message || 'Алдаа гарлаа')}</p><button class="admin-action" id="adminRetry">Дахин оролдох</button></div>`;
      $('adminRetry').addEventListener('click', renderAdminDashboard);
    }
  }

  const defaultMembershipFields = [
    { id: 'full_name', key: 'full_name', label: 'Овог, нэр', type: 'text', placeholder: 'Овог, нэрээ оруулна уу', required: true, visible: true, maxLength: 100 },
    { id: 'phone', key: 'phone', label: 'Утасны дугаар', type: 'tel', placeholder: '9900 0000', required: true, visible: true, maxLength: 30 },
    { id: 'email', key: 'email', label: 'И-мэйл хаяг', type: 'email', placeholder: 'name@email.com', required: true, visible: true, maxLength: 120 },
    { id: 'school', key: 'school', label: 'Сургууль / байгууллага', type: 'text', placeholder: 'Сургууль эсвэл байгууллагынхаа нэрийг бичнэ үү', required: false, visible: true, maxLength: 120 },
    { id: 'interest', key: 'interest', label: 'Оролцох сонирхол', type: 'select', placeholder: 'Сонголтоо хийнэ үү', required: false, visible: true, options: ['Ерөнхий сайн дурын ажил', 'Хүүхэд, залуусын үйл ажиллагаа', 'Ном, боловсролын төсөл', 'Байгаль орчин, тохижилт', 'Арга хэмжээ зохион байгуулах', 'Бусад'] },
    { id: 'message', key: 'message', label: 'Нэмэлт мэдээлэл', type: 'textarea', placeholder: 'Ямар ажилд оролцох хүсэлтэй байгаагаа бичнэ үү.', required: false, visible: true, maxLength: 600 }
  ];
  const memberFieldTypes = ['text', 'tel', 'email', 'number', 'date', 'select', 'textarea'];

  function getMembershipFormConfig(settings = {}) {
    const saved = settings.memberForm && typeof settings.memberForm === 'object' ? settings.memberForm : {};
    const inputFields = Array.isArray(saved.fields) && saved.fields.length ? saved.fields : defaultMembershipFields;
    const fields = inputFields.slice(0, 20).map((field, index) => {
      const id = String(field.id || `custom_${index + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || `custom_${index + 1}`;
      const requiredCore = ['full_name', 'phone', 'email'].includes(field.key);
      const type = field.key === 'email' ? 'email' : field.key === 'phone' ? 'tel' : (memberFieldTypes.includes(field.type) ? field.type : 'text');
      return {
        id,
        key: ['full_name', 'phone', 'email', 'school', 'interest', 'message'].includes(field.key) ? field.key : null,
        label: String(field.label || `Шинэ талбар ${index + 1}`).slice(0, 100),
        type,
        placeholder: String(field.placeholder || '').slice(0, 180),
        required: requiredCore ? true : Boolean(field.required),
        visible: requiredCore ? true : field.visible !== false,
        maxLength: Math.max(10, Math.min(Number(field.maxLength) || 500, 2000)),
        options: Array.isArray(field.options) ? field.options.map((option) => String(option).slice(0, 120)).filter(Boolean).slice(0, 40) : []
      };
    });
    // Нэр, утас, и-мэйл нь гишүүний хүсэлт болон профайл холболтын үндсэн мэдээлэл.
    // Өмнө нь админ маягтаас нуусан/устгасан байсан ч эдгээрийг буцаан нэмнэ.
    ['full_name', 'phone', 'email'].forEach((key, position) => {
      if (fields.some((field) => field.key === key)) return;
      const requiredField = { ...defaultMembershipFields.find((field) => field.key === key) };
      if (fields.length >= 20) fields.pop();
      fields.splice(Math.min(position, fields.length), 0, requiredField);
    });
    return {
      fields,
      consentText: String(saved.consentText || 'Миний оруулсан мэдээллийг гишүүнээр элсэх хүсэлтийг хянах, надтай холбогдоход ашиглахыг зөвшөөрч байна.').slice(0, 500),
      successMessage: String(saved.successMessage || 'Таны хүсэлтийг амжилттай хүлээн авлаа. Манай баг бүртгэлийг хянаад тантай холбогдоно.').slice(0, 500),
      submitLabel: String(saved.submitLabel || 'Хүсэлт илгээх').slice(0, 60)
    };
  }

  function renderMembershipForm(settings = siteSettings) {
    const form = $('memberForm');
    if (!form) return;
    const config = getMembershipFormConfig(settings);
    const fields = config.fields.filter((field) => field.visible !== false);
    const fieldMarkup = fields.map((field) => {
      const id = `member-${field.id}`;
      const required = field.required ? 'required' : '';
      const requiredMark = field.required ? ' <i>*</i>' : '';
      const common = `id="${escapeHTML(id)}" data-member-field="${escapeHTML(field.id)}" ${required} maxlength="${field.maxLength}" placeholder="${escapeHTML(field.placeholder)}"`;
      let control = '';
      if (field.type === 'textarea') {
        control = `<textarea ${common} rows="3"></textarea>`;
      } else if (field.type === 'select') {
        const options = field.options.length ? field.options : ['Бусад'];
        control = `<select id="${escapeHTML(id)}" data-member-field="${escapeHTML(field.id)}" ${required}><option value="">${escapeHTML(field.placeholder || 'Сонголтоо хийнэ үү')}</option>${options.map((option) => `<option value="${escapeHTML(option)}">${escapeHTML(option)}</option>`).join('')}</select>`;
      } else {
        const autocomplete = field.key === 'full_name' ? ' autocomplete="name"' : field.key === 'phone' ? ' autocomplete="tel"' : field.key === 'email' ? ' autocomplete="email"' : '';
        control = `<input type="${escapeHTML(field.type)}" ${common}${autocomplete}>`;
      }
      return `<div class="member-dynamic-field"><label for="${escapeHTML(id)}">${escapeHTML(field.label)}${requiredMark}</label>${control}</div>`;
    }).join('');
    form.innerHTML = `${fieldMarkup}
      <label class="consent"><input id="memberConsent" type="checkbox" required><span>${escapeHTML(config.consentText)} <i>*</i></span></label>
      <button class="btn btn-form" id="memberSubmit" type="submit"><span>${escapeHTML(config.submitLabel)}</span><span class="btn-arrow">↗</span></button>
      <div class="form-message" id="memberMessageStatus" role="status" aria-live="polite"></div>`;
  }

  function renderMembershipFormEditor() {
    const area = $('adminTabContent');
    const settings = { ...siteSettings };
    const config = getMembershipFormConfig(settings);
    let fields = config.fields.map((field) => ({ ...field, options: [...field.options] }));
    const typeOptions = memberFieldTypes.map((type) => `<option value="${type}">${({text:'Богино текст',tel:'Утас',email:'И-мэйл',number:'Тоо',date:'Огноо',select:'Сонголтын жагсаалт',textarea:'Урт текст'})[type]}</option>`).join('');

    const drawFields = () => {
      area.querySelector('#membershipFields').innerHTML = fields.map((field, index) => `
        <section class="member-field-editor" data-member-field-card data-field-id="${escapeHTML(field.id)}" data-field-key="${escapeHTML(field.key || '')}">
          <div class="member-field-editor-head"><div><b>${index + 1}. ${escapeHTML(field.label)}</b><small>${field.key ? 'Үндсэн талбар' : 'Нэмэлт талбар'}</small></div>
            <div class="member-field-order"><button type="button" class="admin-action secondary" data-field-move="-1" aria-label="Дээш зөөх" ${index === 0 ? 'disabled' : ''}>↑</button><button type="button" class="admin-action secondary" data-field-move="1" aria-label="Доош зөөх" ${index === fields.length - 1 ? 'disabled' : ''}>↓</button><button type="button" class="admin-action danger" data-field-remove ${['full_name','phone','email'].includes(field.key) ? 'disabled title="Гишүүний профайлд энэ мэдээлэл шаардлагатай"' : ''}>Устгах</button></div>
          </div>
          <div class="member-field-grid">
            <div><label>Асуултын нэр</label><input data-field-prop="label" maxlength="100" value="${escapeHTML(field.label)}" required></div>
            <div><label>Талбарын төрөл</label><select data-field-prop="type" ${['full_name','phone','email'].includes(field.key) ? 'disabled' : ''}>${typeOptions.replace(`value="${field.type}"`, `value="${field.type}" selected`)}</select></div>
            <div class="member-field-wide"><label>Жишээ / сануулах текст</label><input data-field-prop="placeholder" maxlength="180" value="${escapeHTML(field.placeholder)}"></div>
            <label class="member-check"><input type="checkbox" data-field-prop="required" ${field.required ? 'checked' : ''} ${['full_name','phone','email'].includes(field.key) ? 'disabled' : ''}> ${['full_name','phone','email'].includes(field.key) ? 'Профайлд заавал шаардлагатай' : 'Заавал бөглөх'}</label>
            <label class="member-check"><input type="checkbox" data-field-prop="visible" ${field.visible !== false ? 'checked' : ''} ${['full_name','phone','email'].includes(field.key) ? 'disabled' : ''}> Сайт дээр харуулах</label>
            ${field.type === 'select' ? `<div class="member-field-wide"><label>Сонголтууд (мөр бүрт нэг)</label><textarea data-field-prop="options" rows="4">${escapeHTML(field.options.join('\n'))}</textarea></div>` : ''}
          </div>
        </section>`).join('');
    };

    const collectFields = () => [...area.querySelectorAll('[data-member-field-card]')].map((card) => {
      const prop = (name) => card.querySelector(`[data-field-prop="${name}"]`);
      const type = prop('type').value;
      const optionsNode = prop('options');
      return {
        id: card.dataset.fieldId,
        key: card.dataset.fieldKey || null,
        label: prop('label').value.trim(),
        type: card.dataset.fieldKey === 'email' ? 'email' : card.dataset.fieldKey === 'phone' ? 'tel' : type,
        placeholder: prop('placeholder').value.trim(),
        required: ['full_name','phone','email'].includes(card.dataset.fieldKey) ? true : prop('required').checked,
        visible: ['full_name','phone','email'].includes(card.dataset.fieldKey) ? true : prop('visible').checked,
        maxLength: ({ full_name: 100, phone: 30, email: 120, school: 120, message: 600 })[card.dataset.fieldKey] || 500,
        options: type === 'select' ? (optionsNode?.value || '').split('\n').map((item) => item.trim()).filter(Boolean).slice(0, 40) : []
      };
    });

    area.innerHTML = `<form id="membershipBuilderForm" class="editor-form membership-builder-form">
      <div class="admin-topbar"><div><h3>Гишүүнээр элсэх маягт</h3><p>Энэ хэсгийг өөрчлөхөд бусад хуудас, цэс, зураг, цомогт нөлөөлөхгүй.</p></div><span class="admin-hint">Код өөрчлөхгүйгээр засах</span></div>
      <div class="membership-builder-intro"><b>Бүртгэлийн маягтаа өөрийн хэрэгцээнд тохируулаарай.</b><span>Асуултын нэр, хэлбэр, заавал бөглөх эсэх, дараалал болон сонголтуудыг өөрчилж болно. Шинэ асуултын хариулт гишүүний хүсэлттэй хамт хадгалагдана.</span></div>
      <div class="member-builder-topfields">
        <div><label for="builderFormTitle">Бүртгэлийн гарчиг</label><input id="builderFormTitle" maxlength="180" value="${escapeHTML(settings.formTitle || 'Гишүүнээр элсэх бүртгэл')}"></div>
        <div><label for="builderFormIntro">Тайлбар</label><textarea id="builderFormIntro" rows="2" maxlength="1000">${escapeHTML(settings.formIntro || 'Мэдээллээ оруулаад хүсэлтээ илгээнэ үү.')}</textarea></div>
      </div>
      <div class="admin-topbar member-builder-title"><div><h3>Бүртгэлийн асуултууд</h3><p>Асуултуудын дарааллыг дээш, доош зөөж өөрчилнө.</p></div><button class="admin-action" type="button" id="addMemberField">＋ Талбар нэмэх</button></div>
      <div id="membershipFields" class="membership-fields-list"></div>
      <div class="member-builder-bottomfields">
        <div><label for="builderConsent">Мэдээлэл ашиглах зөвшөөрлийн текст</label><textarea id="builderConsent" rows="3" maxlength="500">${escapeHTML(config.consentText)}</textarea><small>Зөвшөөрөл заавал тэмдэглэгдэхээр хэвээр байна.</small></div>
        <div><label for="builderSuccess">Амжилттай илгээсний дараах мессеж</label><textarea id="builderSuccess" rows="3" maxlength="500">${escapeHTML(config.successMessage)}</textarea></div>
        <div><label for="builderSubmitLabel">Илгээх товчны текст</label><input id="builderSubmitLabel" maxlength="60" value="${escapeHTML(config.submitLabel)}"></div>
      </div>
      <div class="appearance-actions"><button class="admin-action" type="submit" id="saveMembershipBuilder">Маягтыг хадгалах ↗</button><span>Хадгалсны дараа бүртгэлийн хэсэг шинэчлэгдэнэ.</span></div>
      <div id="membershipBuilderMessage" class="form-message" role="status" aria-live="polite"></div>
    </form>`;

    drawFields();
    $('addMemberField').addEventListener('click', () => {
      fields = collectFields();
      if (fields.length >= 20) { toast('Нэг маягтад 20 хүртэл асуулт нэмэх боломжтой.'); return; }
      fields.push({ id: `custom_${Date.now()}`, key: null, label: 'Шинэ асуулт', type: 'text', placeholder: '', required: false, visible: true, maxLength: 500, options: [] });
      drawFields();
    });
    $('membershipFields').addEventListener('change', (event) => {
      if (!event.target.matches('[data-field-prop="type"]')) return;
      fields = collectFields();
      drawFields();
    });
    $('membershipFields').addEventListener('click', (event) => {
      const card = event.target.closest('[data-member-field-card]');
      if (!card) return;
      fields = collectFields();
      const index = fields.findIndex((field) => field.id === card.dataset.fieldId);
      if (event.target.closest('[data-field-remove]')) fields.splice(index, 1);
      else if (event.target.closest('[data-field-move]')) {
        const direction = Number(event.target.closest('[data-field-move]').dataset.fieldMove);
        const nextIndex = index + direction;
        if (nextIndex >= 0 && nextIndex < fields.length) [fields[index], fields[nextIndex]] = [fields[nextIndex], fields[index]];
      } else return;
      drawFields();
    });
    $('membershipBuilderForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = $('saveMembershipBuilder');
      const message = $('membershipBuilderMessage');
      button.disabled = true; button.textContent = 'Хадгалж байна...';
      try {
        const nextFields = collectFields();
        if (!nextFields.length || !nextFields.some((field) => field.visible)) throw new Error('Сайт дээр харагдах дор хаяж нэг талбар үлдээнэ үү.');
        if (nextFields.some((field) => !field.label)) throw new Error('Асуултын нэр хоосон байж болохгүй.');
        if (nextFields.some((field) => field.type === 'select' && field.visible && !field.options.length)) throw new Error('Сонголтын талбарт дор хаяж нэг сонголт нэмнэ үү.');
        const updated = {
          ...siteSettings,
          formTitle: $('builderFormTitle').value.trim() || 'Гишүүнээр элсэх бүртгэл',
          formIntro: $('builderFormIntro').value.trim(),
          memberForm: {
            fields: nextFields,
            consentText: $('builderConsent').value.trim() || config.consentText,
            successMessage: $('builderSuccess').value.trim() || config.successMessage,
            submitLabel: $('builderSubmitLabel').value.trim() || 'Хүсэлт илгээх'
          }
        };
        const { error: saveError } = await db.from('site_settings').upsert({ id: 1, settings: updated });
        if (saveError) throw saveError;
        siteSettings = updated;
        applyAppearance(updated);
        message.textContent = 'Гишүүний бүртгэлийн маягт амжилттай хадгалагдлаа.';
        message.className = 'form-message success';
        toast('Бүртгэлийн маягт шинэчлэгдлээ.');
      } catch (saveError) {
        console.error('Membership form settings save failed:', saveError);
        message.textContent = saveError.message || 'Хадгалахад алдаа гарлаа.';
        message.className = 'form-message error';
      } finally {
        button.disabled = false; button.textContent = 'Маягтыг хадгалах ↗';
      }
    });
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
    siteSettings = settings && typeof settings === 'object' ? { ...settings } : {};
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
    renderMembershipForm(siteSettings);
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
        <div class="admin-topbar"><div><h3>Сайтын мэдээлэл, загварыг засах</h3><p>Өөрчилсөн мэдээллээ хадгалмагц сайтын нүүр хуудсанд шинэчлэгдэнэ.</p></div><span class="admin-hint">Код бичих шаардлагагүй</span></div>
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
        <div class="appearance-actions"><button class="admin-action" type="submit" id="saveAppearance">Өөрчлөлтийг хадгалах ↗</button><span>Хадгалсны дараа шинэ мэдээлэл сайтад нийтлэгдэнэ.</span></div>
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
      $('adminTabContent').innerHTML = '<div class="empty-state">Одоогоор гишүүнээр элсэх хүсэлт ирээгүй байна.</div>';
      return;
    }
    $('adminTabContent').innerHTML = `<div class="admin-topbar"><span class="admin-hint">"Устгах" үйлдэл нь гишүүний хүсэлт болон түүнтэй холбоотой цаг, амжилтын бүртгэлийг бүрмөсөн арилгана.</span></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>ОГНОО</th><th>ГИШҮҮН</th><th>СОНИРХОЛ</th><th>ТӨЛӨВ</th><th>ҮЙЛДЭЛ</th></tr></thead><tbody>${items.map((x) => {
      const stateName = x.status === 'approved' ? 'Зөвшөөрсөн' : x.status === 'rejected' ? 'Татгалзсан' : 'Шинэ хүсэлт';
      const submitted = x.form_data && typeof x.form_data === 'object' ? Object.values(x.form_data).filter((entry) => entry && typeof entry === 'object' && String(entry.value ?? '').trim()) : [];
      const customAnswers = submitted.map((entry) => `<div class="application-answer"><b>${escapeHTML(entry.label || 'Хариулт')}:</b> ${escapeHTML(entry.value)}</div>`).join('');
      const applicantName = x.full_name || submitted.find((entry) => /нэр|name/i.test(entry.label || ''))?.value || 'Нэр оруулаагүй';
      const applicantPhone = x.phone || submitted.find((entry) => /утас|phone/i.test(entry.label || ''))?.value || '';
      return `<tr><td>${escapeHTML(new Date(x.created_at).toLocaleDateString('mn-MN'))}</td><td><b>${escapeHTML(applicantName)}</b>${applicantPhone ? `<br>${escapeHTML(applicantPhone)}` : ''}${x.email ? `<br>${escapeHTML(x.email)}` : ''}${x.school ? `<br>${escapeHTML(x.school)}` : ''}${x.message ? `<br><span style="color:#7b8e83">${escapeHTML(x.message)}</span>` : ''}${customAnswers ? `<details class="application-answers"><summary>Бөглөсөн бүх мэдээлэл (${submitted.length})</summary>${customAnswers}</details>` : ''}</td><td>${escapeHTML(x.interest || '—')}</td><td><span class="status ${escapeHTML(x.status)}">${stateName}</span></td><td><div class="row-actions">${x.status !== 'approved' ? `<button class="admin-action" data-app-status="approved" data-id="${escapeHTML(x.id)}">Зөвшөөрөх</button>` : ''}${x.status !== 'rejected' ? `<button class="admin-action danger" data-app-status="rejected" data-id="${escapeHTML(x.id)}">Татгалзах</button>` : ''}<button class="admin-action danger" type="button" data-delete-application="${escapeHTML(x.id)}" aria-label="${escapeHTML(applicantName)} гишүүний бүртгэлийг устгах">Устгах</button></div></td></tr>`;
    }).join('')}</tbody></table></div>`;
    document.querySelectorAll('[data-app-status]').forEach((button) => button.addEventListener('click', async () => {
      button.disabled = true;
      const { error } = await db.from('member_applications').update({ status: button.dataset.appStatus }).eq('id', button.dataset.id);
      if (error) { toast(error.message || 'Төлөв шинэчилж чадсангүй.'); button.disabled = false; return; }
      toast('Хүсэлтийн төлөв шинэчлэгдлээ.'); renderAdminDashboard();
    }));
    document.querySelectorAll('[data-delete-application]').forEach((button) => button.addEventListener('click', async () => {
      const item = items.find((entry) => String(entry.id) === button.dataset.deleteApplication);
      if (!item) return;
      const name = item.full_name || 'Энэ гишүүн';
      const confirmed = window.confirm(`${name}-ийн гишүүнээр элсэх бүртгэлийг бүрмөсөн устгах уу? Үүнтэй холбоотой профайл холбоос, сайн дурын ажилласан цаг, амжилт болон сертификатын бүртгэл хамт устна. Нэвтрэх хэрэглэгчийн данс өөрөө устахгүй.`);
      if (!confirmed) return;
      button.disabled = true;
      const { data, error } = await db.from('member_applications').delete().eq('id', item.id).select('id');
      if (error) { toast(error.message || 'Бүртгэл устгаж чадсангүй.'); button.disabled = false; return; }
      if (!data?.length) { toast('Бүртгэл олдсонгүй эсвэл устгах эрх хүрэхгүй байна.'); button.disabled = false; return; }
      toast('Гишүүний бүртгэл болон түүнтэй холбоотой мэдээллийг устгалаа.');
      await loadPublicData();
      renderAdminDashboard();
    }));
  }

  function renderProjectsTab(items) {
    $('adminTabContent').innerHTML = `<div class="admin-topbar"><span class="admin-hint">Нэг ажлын хүрээнд олон зураг оруулж, цомог үүсгэх боломжтой.</span><button class="admin-action" id="addProject">＋ Ажил нэмэх</button></div>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>НЭР</th><th>ОГНОО</th><th>ҮЙЛДЭЛ</th></tr></thead><tbody>${items.map((x) => `<tr><td><b>${escapeHTML(x.title)}</b><br>${escapeHTML((x.description || '').slice(0, 110))}${(x.description || '').length > 110 ? '…' : ''}<br><small>${getProjectImages(x).length} зурагтай цомог</small></td><td>${escapeHTML(x.happened_on || '—')}</td><td><div class="row-actions"><button class="admin-action secondary" data-edit-project="${escapeHTML(x.id)}">Засах</button><button class="admin-action danger" data-delete-project="${escapeHTML(x.id)}">Устгах</button></div></td></tr>`).join('') || '<tr><td colspan="3">Одоогоор хийсэн ажил нэмээгүй байна.</td></tr>'}</tbody></table></div>`;
    $('addProject').addEventListener('click', () => openEditor('project'));
    document.querySelectorAll('[data-edit-project]').forEach((b) => b.addEventListener('click', () => openEditor('project', items.find((x) => String(x.id) === b.dataset.editProject))));
    document.querySelectorAll('[data-delete-project]').forEach((b) => b.addEventListener('click', () => deleteRecord('projects', b.dataset.deleteProject, 'Ажлыг устгах уу?')));
  }

  function renderEventsTab(items) {
    $('adminTabContent').innerHTML = `<div class="admin-topbar"><div><h3>Арга хэмжээний жагсаалт</h3><p>Шинэ арга хэмжээ нэмэх, мэдээлэл засах, онлайн бүртгэлийг нээх эсвэл хаах боломжтой.</p></div><button class="admin-action" id="addEvent">＋ Арга хэмжээ нэмэх</button></div>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>АРГА ХЭМЖЭЭ</th><th>ОГНОО, БАЙРШИЛ</th><th>БҮРТГЭЛ</th><th>ҮЙЛДЭЛ</th></tr></thead><tbody>${items.map((x) => {
        const count = Number(x.registered_count || 0);
        const capacity = x.capacity ? `${count} / ${Number(x.capacity)}` : `${count} хүн`;
        const active = getRegistrationState(x).open;
        return `<tr><td><b>${escapeHTML(x.title)}</b><br>${escapeHTML((x.description || '').slice(0, 100))}</td><td>${escapeHTML(formatDate(x.event_date))}<br>${escapeHTML(x.event_time || '')}${x.location ? ` · ${escapeHTML(x.location)}` : ''}</td><td><span class="status ${x.registration_enabled ? 'approved' : ''}">${x.registration_enabled ? (active ? 'Нээлттэй' : escapeHTML(getRegistrationState(x).label)) : 'Хаалттай'}</span><br><small>${escapeHTML(capacity)}${x.capacity ? ' суудал' : ' бүртгэл'}</small></td><td><div class="row-actions"><button class="admin-action secondary" data-edit-event="${escapeHTML(x.id)}">Засах</button><button class="admin-action danger" data-delete-event="${escapeHTML(x.id)}">Устгах</button></div></td></tr>`;
      }).join('') || '<tr><td colspan="4">Одоогоор арга хэмжээ нэмээгүй байна.</td></tr>'}</tbody></table></div>`;
    $('addEvent').addEventListener('click', () => openEditor('event'));
    document.querySelectorAll('[data-edit-event]').forEach((b) => b.addEventListener('click', () => openEditor('event', items.find((x) => String(x.id) === b.dataset.editEvent))));
    document.querySelectorAll('[data-delete-event]').forEach((b) => b.addEventListener('click', () => deleteRecord('events', b.dataset.deleteEvent, 'Энэ арга хэмжээг устгах уу? Холбогдсон бүртгэлүүдэд нөлөөлж болзошгүй.')));
  }

  function renderEventRegistrationsTab(registrations, eventItems) {
    const activeCount = registrations.filter((item) => item.status === 'registered').length;
    const cancelledCount = registrations.length - activeCount;
    const options = ['<option value="all">Бүх арга хэмжээ</option>', ...eventItems.map((item) => `<option value="${escapeHTML(item.id)}">${escapeHTML(item.title)}</option>`) ].join('');
    $('adminTabContent').innerHTML = `
      <div class="admin-topbar event-reg-heading"><div><h3>Арга хэмжээний оролцогчид</h3><p>Бүртгүүлсэн хүмүүсийн мэдээллийг шалгаж, бүртгэлийн төлөвийг удирдана.</p></div><button type="button" class="admin-action secondary" id="exportEventRegistrations">↓ CSV татах</button></div>
      <div class="event-reg-stats"><article><small>ИДЭВХТЭЙ БҮРТГЭЛ</small><strong>${activeCount}</strong><span>оролцогч</span></article><article><small>ЦУЦАЛСАН БҮРТГЭЛ</small><strong>${cancelledCount}</strong><span>бүртгэл</span></article><article><small>НИЙТ БҮРТГЭЛ</small><strong>${registrations.length}</strong><span>мэдээлэл</span></article></div>
      <div class="event-reg-filters"><label for="registrationEventFilter">Арга хэмжээгээр шүүх</label><select id="registrationEventFilter">${options}</select><label for="registrationSearch">Оролцогч хайх</label><input type="search" id="registrationSearch" placeholder="Нэр, утас, и-мэйлээр хайх…"></div>
      <div class="admin-table-wrap"><table class="admin-table event-registrations-table"><thead><tr><th>АРГА ХЭМЖЭЭ</th><th>ОРОЛЦОГЧ</th><th>ХОЛБОО БАРИХ</th><th>БҮРТГҮҮЛСЭН</th><th>ТӨЛӨВ</th><th>ҮЙЛДЭЛ</th></tr></thead><tbody id="eventRegistrationRows"></tbody></table></div>
      <p class="event-reg-footnote">Оролцогчдын хувийн мэдээллийг зөвхөн бүртгэл зохион байгуулах зорилгоор ашиглана. "Цуцлах" нь бүртгэлийг хадгална, "Устгах" нь бүрмөсөн арилгана.</p>`;
    const renderRows = () => {
      const eventFilter = $('registrationEventFilter').value;
      const query = $('registrationSearch').value.trim().toLocaleLowerCase('mn-MN');
      const filtered = registrations.filter((item) => {
        const event = eventItems.find((entry) => String(entry.id) === String(item.event_id));
        const matchesEvent = eventFilter === 'all' || String(item.event_id) === eventFilter;
        const haystack = `${event?.title || ''} ${item.full_name || ''} ${item.phone || ''} ${item.email || ''}`.toLocaleLowerCase('mn-MN');
        return matchesEvent && haystack.includes(query);
      });
      $('eventRegistrationRows').innerHTML = filtered.map((item) => {
        const event = eventItems.find((entry) => String(entry.id) === String(item.event_id));
        const active = item.status === 'registered';
        return `<tr><td><b>${escapeHTML(event?.title || 'Устгасан арга хэмжээ')}</b><br><small>${escapeHTML(event?.event_date ? formatDate(event.event_date) : '')}</small></td><td><b>${escapeHTML(item.full_name)}</b>${item.note ? `<br><small>${escapeHTML(item.note)}</small>` : ''}</td><td>${escapeHTML(item.phone)}${item.email ? `<br>${escapeHTML(item.email)}` : ''}</td><td>${escapeHTML(new Date(item.created_at).toLocaleString('mn-MN'))}</td><td><span class="status ${active ? 'approved' : 'rejected'}">${active ? 'Бүртгэлтэй' : 'Цуцалсан'}</span></td><td><div class="row-actions"><button type="button" class="admin-action ${active ? 'danger' : 'secondary'}" data-registration-status="${escapeHTML(item.id)}" data-next-status="${active ? 'cancelled' : 'registered'}">${active ? 'Цуцлах' : 'Сэргээх'}</button><button type="button" class="admin-action danger" data-delete-registration="${escapeHTML(item.id)}">Устгах</button></div></td></tr>`;
      }).join('') || '<tr><td colspan="6">Тохирох бүртгэл олдсонгүй.</td></tr>';
      $('eventRegistrationRows').querySelectorAll('[data-registration-status]').forEach((button) => button.addEventListener('click', async () => {
        const target = registrations.find((entry) => String(entry.id) === button.dataset.registrationStatus);
        if (!target) return;
        const next = button.dataset.nextStatus;
        if (!window.confirm(next === 'cancelled' ? `${target.full_name}-ийн бүртгэлийг цуцлах уу?` : `${target.full_name}-ийн бүртгэлийг сэргээх үү?`)) return;
        button.disabled = true;
        const { error } = await db.from('event_registrations').update({ status: next }).eq('id', target.id);
        if (error) { toast(error.message || 'Бүртгэлийн төлөв өөрчилж чадсангүй.'); button.disabled = false; return; }
        toast(next === 'cancelled' ? 'Бүртгэлийг цуцаллаа.' : 'Бүртгэлийг сэргээлээ.');
        renderAdminDashboard();
      }));
      $('eventRegistrationRows').querySelectorAll('[data-delete-registration]').forEach((button) => button.addEventListener('click', async () => {
        const target = registrations.find((entry) => String(entry.id) === button.dataset.deleteRegistration);
        if (!target) return;
        if (!window.confirm(`${target.full_name}-ийн арга хэмжээний бүртгэлийг бүрмөсөн устгах уу? Энэ үйлдлийг буцаах боломжгүй.`)) return;
        button.disabled = true;
        const { data, error } = await db.from('event_registrations').delete().eq('id', target.id).select('id');
        if (error) { toast(error.message || 'Арга хэмжээний бүртгэл устгаж чадсангүй.'); button.disabled = false; return; }
        if (!data?.length) { toast('Бүртгэл олдсонгүй эсвэл устгах эрх хүрэхгүй байна.'); button.disabled = false; return; }
        toast('Арга хэмжээний бүртгэлийг бүрмөсөн устгалаа.');
        renderAdminDashboard();
      }));
    };
    $('registrationEventFilter').addEventListener('change', renderRows);
    $('registrationSearch').addEventListener('input', renderRows);
    $('exportEventRegistrations').addEventListener('click', () => {
      const eventFilter = $('registrationEventFilter').value;
      const query = $('registrationSearch').value.trim().toLocaleLowerCase('mn-MN');
      const rows = registrations.filter((item) => {
        const event = eventItems.find((entry) => String(entry.id) === String(item.event_id));
        return (eventFilter === 'all' || String(item.event_id) === eventFilter) && `${event?.title || ''} ${item.full_name || ''} ${item.phone || ''} ${item.email || ''}`.toLocaleLowerCase('mn-MN').includes(query);
      });
      const csvCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
      const csv = [['Арга хэмжээ','Огноо','Овог, нэр','Утас','И-мэйл','Нэмэлт мэдээлэл','Төлөв','Бүртгүүлсэн огноо'], ...rows.map((item) => {
        const event = eventItems.find((entry) => String(entry.id) === String(item.event_id));
        return [event?.title || '', event?.event_date || '', item.full_name, item.phone, item.email || '', item.note || '', item.status === 'registered' ? 'Бүртгэлтэй' : 'Цуцалсан', new Date(item.created_at).toLocaleString('mn-MN')];
      })].map((line) => line.map(csvCell).join(',')).join('\r\n');
      const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = `hassuuri-event-registrations-${new Date().toISOString().slice(0,10)}.csv`;
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    });
    renderRows();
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
        <label for="recordTitle">${isProject ? 'Ажлын нэр' : 'Арга хэмжээний нэр'} *</label><input id="recordTitle" required maxlength="140" value="${escapeHTML(item?.title || '')}">
        <label for="recordDescription">Дэлгэрэнгүй мэдээлэл *</label><textarea id="recordDescription" required maxlength="${isProject ? 5000 : 3000}" rows="4">${escapeHTML(item?.description || '')}</textarea>
        <div class="editor-grid"><div><label for="recordDate">${isProject ? 'Хийгдсэн огноо' : 'Арга хэмжээний огноо *'}</label><input id="recordDate" type="date" ${isProject ? '' : 'required'} value="${escapeHTML(isProject ? (item?.happened_on || '') : (item?.event_date || ''))}"></div>
        ${isProject ? '' : `<div><label for="recordTime">Эхлэх цаг</label><input id="recordTime" type="time" value="${escapeHTML(item?.event_time || '')}"></div>`}
        <div><label for="recordLocation">Байршил</label><input id="recordLocation" maxlength="180" value="${escapeHTML(item?.location || '')}" placeholder="Арга хэмжээ болох газрын нэр, хаяг"></div></div>
        ${isProject ? `<section class="project-gallery-editor"><div class="gallery-editor-heading"><div><h4>Зургийн цомог</h4><p>Нэг ажилд олон зураг зэрэг оруулж болно. Эхний зураг нүүр хуудсан дээр харагдана.</p></div><span class="gallery-total" id="galleryTotal">${editingGalleryUrls.length} зураг</span></div>
          <label for="recordGalleryPhotos" class="gallery-upload-label">＋ Олон зураг сонгох</label><input id="recordGalleryPhotos" class="gallery-file-input" type="file" accept="image/jpeg,image/png,image/webp" multiple>
          <div id="existingGalleryWrap">${renderExistingGallery()}</div><div id="newGalleryPreview" class="admin-gallery-grid new-gallery-preview"></div>
          <small class="gallery-upload-help">JPG, PNG, WEBP · Нэг зураг 5 MB хүртэл · Нэг удаад 20 зураг хүртэл</small>
        </section>` : `<label for="recordPhoto">Арга хэмжээний зураг</label><input id="recordPhoto" type="file" accept="image/jpeg,image/png,image/webp">${item?.cover_url ? `<p><a href="${escapeHTML(item.cover_url)}" target="_blank" rel="noopener" style="font-size:12px;color:#078568">Одоогийн зургийг харах ↗</a></p>` : ''}
          <section class="event-registration-settings"><div class="event-registration-settings-heading"><div><h4>Онлайн бүртгэлийн тохиргоо</h4><p>Энэ сонголтыг идэвхжүүлснээр хүмүүс сайтаас арга хэмжээнд бүртгүүлэх боломжтой болно.</p></div><label class="event-switch"><input id="registrationEnabled" type="checkbox" ${item?.registration_enabled ? 'checked' : ''}><span></span><b>Нээх</b></label></div>
            <div class="editor-grid"><div><label for="registrationStart">Бүртгэл эхлэх огноо, цаг</label><input id="registrationStart" type="datetime-local" value="${escapeHTML(toDateTimeLocal(item?.registration_start_at))}"></div><div><label for="registrationEnd">Бүртгэл хаагдах огноо, цаг</label><input id="registrationEnd" type="datetime-local" value="${escapeHTML(toDateTimeLocal(item?.registration_end_at))}"></div><div><label for="registrationCapacity">Оролцогчдын дээд тоо</label><input id="registrationCapacity" type="number" min="1" max="100000" step="1" value="${escapeHTML(item?.capacity ?? '')}" placeholder="Хязгааргүй бол хоосон"></div><div class="registration-capacity-note">Одоогийн бүртгэл: <strong>${Number(item?.registered_count || 0)} хүн</strong><small>Дээд хязгаарыг одоогийн бүртгэлээс бага болгож болохгүй.</small></div></div>
          </section>`}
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
    button.disabled = true; button.textContent = 'Мэдээллийг хадгалж байна…';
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
        payload.registration_enabled = $('registrationEnabled').checked;
        payload.registration_start_at = fromDateTimeLocal($('registrationStart').value);
        payload.registration_end_at = fromDateTimeLocal($('registrationEnd').value);
        const capacityValue = $('registrationCapacity').value.trim();
        payload.capacity = capacityValue ? Number(capacityValue) : null;
        const currentCount = Number(editing?.registered_count || 0);
        if (payload.capacity !== null && (!Number.isInteger(payload.capacity) || payload.capacity < 1)) throw new Error('Оролцогчдын дээд тоог 1-ээс дээш бүхэл тоогоор оруулна уу.');
        if (payload.capacity !== null && payload.capacity < currentCount) throw new Error(`Одоогоор ${currentCount} хүн бүртгүүлсэн байна. Дээд хязгаарыг үүнээс бага болгож болохгүй.`);
        if (payload.registration_start_at && payload.registration_end_at && new Date(payload.registration_end_at) <= new Date(payload.registration_start_at)) throw new Error('Бүртгэл хаагдах хугацаа эхлэх хугацаанаас хойш байх ёстой.');
        const file = $('recordPhoto').files[0];
        if (file) payload.cover_url = await uploadImage(file);
      }
      const table = isProject ? 'projects' : 'events';
      const request = editing
        ? db.from(table).update(payload).eq('id', editing.id)
        : db.from(table).insert(payload);
      const { error } = await request;
      if (error) throw error;
      toast(isProject ? 'Хийсэн ажлын мэдээлэл амжилттай хадгалагдлаа.' : 'Арга хэмжээний мэдээлэл амжилттай хадгалагдлаа.');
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
