(() => {
  'use strict';

  const cfg = window.HASSUURI_CONFIG || {};
  const configured = Boolean(window.supabase && cfg.supabaseUrl && cfg.supabasePublishableKey);
  const db = configured ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey) : null;
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const safeUrl = (value) => {
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
  };
  const levelList = [
    { hours: 0, label: 'Шинэ волонтер', mark: '01' },
    { hours: 5, label: 'Суралцагч волонтер', mark: '02' },
    { hours: 20, label: 'Туршлагатай волонтер', mark: '03' },
    { hours: 50, label: 'Идэвхтэй волонтер', mark: '04' },
    { hours: 100, label: 'Манлайлагч', mark: '05' }
  ];
  const getLevel = (hours) => [...levelList].reverse().find((item) => hours >= item.hours) || levelList[0];
  const nextLevel = (hours) => levelList.find((item) => item.hours > hours) || null;
  const totalPoints = (hours, adjustment) => Math.max(0, Math.round(hours * 10) + Number(adjustment || 0));
  const fmtDate = (value) => {
    if (!value) return 'Огноо тодорхойгүй';
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime()) ? esc(value) : new Intl.DateTimeFormat('mn-MN', { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
  };
  const initials = (name) => String(name || 'Г').trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase();
  const number = (value, digits = 1) => Number(value || 0).toLocaleString('mn-MN', { maximumFractionDigits: digits, minimumFractionDigits: digits });

  const dialog = document.createElement('dialog');
  dialog.className = 'mp-dialog';
  dialog.setAttribute('aria-labelledby', 'mpDialogTitle');
  dialog.innerHTML = `
    <header class="mp-head">
      <div class="mp-brand-lockup">
        <span class="mp-brand-mark"><img src="/assets/logo.webp" alt=""></span>
        <span><strong id="mpDialogTitle">Хассуурь сан</strong><small>САЙН ДУРЫН КЛУБ · ГИШҮҮНИЙ БУЛАН</small></span>
      </div>
      <button type="button" class="mp-close" aria-label="Хаах">×</button>
    </header>
    <main class="mp-body"></main>`;
  document.body.append(dialog);
  const body = dialog.querySelector('.mp-body');
  dialog.querySelector('.mp-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });

  const showMessage = (message, tone = 'info') => {
    const box = body.querySelector('[data-flash]');
    if (!box) return;
    box.textContent = message;
    box.dataset.tone = tone;
    box.hidden = !message;
  };
  const flash = (message, tone = 'info') => {
    let box = body.querySelector('[data-flash]');
    if (!box) {
      box = document.createElement('div');
      box.className = 'mp-flash';
      box.dataset.flash = '';
      body.prepend(box);
    }
    showMessage(message, tone);
    if (message) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const loading = (label = 'Мэдээлэл ачаалж байна…') => {
    body.innerHTML = `<div class="mp-loading"><span class="mp-spinner"></span><p>${esc(label)}</p></div>`;
  };
  const bindSignOut = () => {
    body.querySelector('[data-out]')?.addEventListener('click', async () => {
      await db.auth.signOut();
      auth();
    });
  };

  function auth(signup = false) {
    if (!db) {
      body.innerHTML = '<section class="mp-auth"><h2>Холболт тохируулаагүй байна</h2><p>Сайтын Supabase тохиргоог шалгана уу.</p></section>';
      return;
    }
    body.innerHTML = `
      <section class="mp-auth">
        <span class="mp-eyebrow">ГИШҮҮНИЙ ХУВИЙН ОРЧИН</span>
        <h2>${signup ? 'Гишүүний эрх үүсгэх' : 'Тавтай морилно уу'}</h2>
        <p>${signup ? 'Админаар зөвшөөрөгдсөн бүртгэлд ашигласан и-мэйлээр бүртгүүлнэ үү.' : 'Өөрийн бүртгэлээр нэвтэрч сайн дурын ажлын түүхээ хараарай.'}</p>
        <form class="mp-form" data-auth-form>
          <label>И-мэйл хаяг<input name="email" type="email" required autocomplete="email" placeholder="name@example.com"></label>
          <label>Нууц үг<input name="password" type="password" required minlength="6" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="6-аас дээш тэмдэгт"></label>
          <button class="mp-button mp-button-primary" type="submit">${signup ? 'Бүртгэл үүсгэх' : 'Нэвтрэх'} <span>→</span></button>
        </form>
        <p class="mp-auth-message" data-auth-message role="status"></p>
        <div class="mp-auth-links">
          <button type="button" class="mp-link-button" data-switch>${signup ? 'Нэвтрэх хэсэг рүү буцах' : 'Шинэ бүртгэл үүсгэх'}</button>
          ${signup ? '' : '<button type="button" class="mp-link-button" data-reset>Нууц үг мартсан?</button>'}
        </div>
      </section>`;
    body.querySelector('[data-switch]').addEventListener('click', () => auth(!signup));
    body.querySelector('[data-reset]')?.addEventListener('click', async () => {
      const email = body.querySelector('[name=email]').value.trim();
      const message = body.querySelector('[data-auth-message]');
      if (!email) { message.textContent = 'Эхлээд и-мэйл хаягаа оруулна уу.'; return; }
      const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/?member-recovery=1` });
      message.textContent = error ? error.message : 'Нууц үг сэргээх холбоосыг и-мэйлээр илгээлээ.';
    });
    body.querySelector('[data-auth-form]').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector('button[type=submit]');
      const message = body.querySelector('[data-auth-message]');
      const values = new FormData(form);
      button.disabled = true;
      message.textContent = 'Шалгаж байна…';
      try {
        const credentials = { email: String(values.get('email')).trim().toLowerCase(), password: values.get('password') };
        const { data, error } = signup
          ? await db.auth.signUp(credentials)
          : await db.auth.signInWithPassword(credentials);
        if (error) throw error;
        // Supabase returns an empty identities array for an already registered email
        // when email enumeration protection is enabled. Guide the member to sign in.
        if (signup && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          message.textContent = 'Энэ и-мэйлээр бүртгэл өмнө үүссэн байна. Нэвтрэх хэсэгт орно уу. Нууц үгээ санахгүй бол “Нууц үг мартсан?” хэсгийг ашиглаарай.';
          return;
        }
        if (!data.session) {
          message.textContent = 'Баталгаажуулах холбоосыг и-мэйлээр илгээлээ. И-мэйлээ баталгаажуулсны дараа “Нэвтрэх” хэсэгт ижил хаягаар нэвтэрнэ үү.';
          return;
        }
        await profile();
      } catch (error) {
        const raw = String(error.message || '').toLowerCase();
        if (raw.includes('invalid login credentials')) {
          message.textContent = 'И-мэйл эсвэл нууц үг буруу байна. Мэдээллээ шалгах эсвэл “Нууц үг мартсан?” хэсгийг ашиглана уу.';
        } else if (raw.includes('email not confirmed')) {
          message.textContent = 'И-мэйл хаягаа баталгаажуулаад дахин нэвтэрнэ үү.';
        } else if (raw.includes('user already registered')) {
          message.textContent = 'Энэ и-мэйлээр бүртгэл өмнө үүссэн байна. Нэвтрэх хэсэгт орж, шаардлагатай бол нууц үгээ сэргээнэ үү.';
        } else {
          message.textContent = error.message || 'Нэвтрэхэд алдаа гарлаа. Дахин оролдоно уу.';
        }
      } finally {
        button.disabled = false;
      }
    });
  }

  async function getSession() {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    return data.session;
  }

  async function profile() {
    loading('Таны мэдээллийг бэлдэж байна…');
    const session = await getSession();
    if (!session) { auth(); return; }
    const [{ data: admin }, { data: rows, error }] = await Promise.all([
      db.rpc('is_site_admin'),
      db.rpc('portal_my_profile_v2')
    ]);
    const member = rows?.[0];
    if (error || !member) {
      if (admin) {
        body.innerHTML = `
          <section class="mp-not-linked">
            <span class="mp-icon-bubble">◎</span><h2>Админ эрхээр нэвтэрлээ</h2>
            <p>Энэ и-мэйл гишүүний баталгаажсан хүсэлттэй холбогдоогүй байна. Гишүүдийн бүртгэл, ажилласан цагийг удирдахын тулд удирдлагын хэсэгт орно уу.</p>
            <div class="mp-actions"><button class="mp-button mp-button-quiet" data-out>Гарах</button><button class="mp-button mp-button-primary" data-manage>Гишүүдийн удирдлага</button></div>
          </section>`;
        bindSignOut();
        body.querySelector('[data-manage]')?.addEventListener('click', manage);
      } else {
        renderMemberLinkForm(error?.message || '', session.user.email || '');
      }
      return;
    }
    const { data: activities, error: activityError } = await db.from('member_portal_activities')
      .select('id,activity_title,activity_date,hours,achievement,certificate_url,created_at')
      .eq('application_id', member.application_id)
      .order('activity_date', { ascending: false });
    renderProfile(member, activities || [], activityError, Boolean(admin));
  }

  function renderMemberLinkForm(previousMessage = '', email = '') {
    body.innerHTML = `
      <section class="mp-not-linked mp-link-account">
        <span class="mp-icon-bubble">◎</span>
        <span class="mp-eyebrow">ГИШҮҮНИЙ ЭРХЭЭ ХОЛБОХ</span>
        <h2>Гишүүний бүртгэлээ баталгаажуулъя</h2>
        <p>Нэвтэрсэн и-мэйлээр таны зөвшөөрөгдсөн гишүүний хүсэлтийг хайна. Нэг и-мэйлээр хэд хэдэн хүсэлт бүртгэгдсэн бол доорх нэр, утасны мэдээллээр зөв профайлыг тань холбоно.</p>
        <div class="mp-link-email"><small>НЭВТЭРСЭН И-МЭЙЛ</small><strong>${esc(email || 'И-мэйл хаяг')}</strong></div>
        <form class="mp-form" data-link-member-form>
          <label>Бүртгэлд оруулсан овог, нэр<input name="full_name" type="text" required minlength="2" maxlength="100" autocomplete="name" placeholder="Жишээ: Батцэцэг Ундрамсайхан"></label>
          <label>Бүртгэлд оруулсан утасны дугаар<input name="phone" type="tel" required minlength="6" maxlength="30" autocomplete="tel" placeholder="Жишээ: 9911 2233"></label>
          <button class="mp-button mp-button-primary" type="submit">Гишүүний эрхээ холбох <span>→</span></button>
        </form>
        <p class="mp-auth-message" data-link-message role="status" aria-live="polite">${esc(previousMessage || 'Гишүүнээр элсэх хүсэлт тань админаар зөвшөөрөгдсөн, и-мэйл хаяг тань зөв эсэхийг шалгана уу.')}</p>
        <div class="mp-actions"><button class="mp-button mp-button-quiet" data-out>Гарах</button></div>
      </section>`;
    bindSignOut();
    body.querySelector('[data-link-member-form]').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector('button[type="submit"]');
      const message = body.querySelector('[data-link-message]');
      const values = new FormData(form);
      const fullName = String(values.get('full_name') || '').trim().replace(/\s+/g, ' ');
      const phone = String(values.get('phone') || '').trim();
      if (fullName.length < 2) { message.textContent = 'Овог, нэрээ бүтэн оруулна уу.'; return; }
      if (phone.replace(/\D/g, '').length < 6) { message.textContent = 'Утасны дугаараа зөв оруулна уу.'; return; }
      button.disabled = true;
      message.textContent = 'Гишүүний бүртгэлийг шалгаж байна…';
      try {
        const { error } = await db.rpc('portal_link_my_member', { p_full_name: fullName, p_phone: phone });
        if (error) throw error;
        await profile();
        flash('Гишүүний профайлыг амжилттай холболоо.', 'success');
      } catch (error) {
        message.textContent = error.message || 'Бүртгэл холбох үед алдаа гарлаа. Мэдээллээ шалгана уу.';
      } finally {
        const current = body.querySelector('[data-link-member-form] button[type="submit"]');
        if (current) current.disabled = false;
      }
    });
  }

  function renderProfile(member, activities, activityError, admin) {
    const hours = activities.reduce((sum, item) => sum + Number(item.hours || 0), 0);
    const adjustment = Number(member.points_adjustment || 0);
    const points = totalPoints(hours, adjustment);
    const computed = getLevel(hours);
    const shownLevel = member.level_override || computed.label;
    const next = nextLevel(hours);
    const percent = next ? Math.min(100, (hours / next.hours) * 100) : 100;
    const certificates = activities.filter((item) => safeUrl(item.certificate_url));
    const photo = safeUrl(member.avatar_url);

    body.innerHTML = `
      <div class="mp-dashboard-top">
        <div><span class="mp-eyebrow">ХУВИЙН САМБАР</span><h1>Таны сайн үйлсийн мөр</h1><p>Оролцоо бүр тань бусдад эерэг өөрчлөлт авчирна.</p></div>
        <button class="mp-button mp-button-quiet" data-out>Гарах <span>↗</span></button>
      </div>
      <section class="mp-profile-hero">
        <div class="mp-avatar-wrap">
          ${photo ? `<img class="mp-avatar" src="${esc(photo)}" alt="${esc(member.full_name)} профайл зураг">` : `<div class="mp-avatar mp-avatar-placeholder">${esc(initials(member.full_name))}</div>`}
          <button class="mp-avatar-edit" type="button" data-avatar-pick aria-label="Профайл зураг солих" title="Профайл зураг солих">＋</button>
          <input type="file" id="mpAvatarFile" accept="image/png,image/jpeg,image/webp" hidden>
        </div>
        <div class="mp-profile-copy">
          <span class="mp-member-tag"><span></span> БАТАЛГААЖСАН ГИШҮҮН</span>
          <h2>${esc(member.full_name || 'Гишүүн')}</h2>
          <p>${esc(member.email || '')}</p>
          <div class="mp-profile-meta"><span class="mp-level-pill">${esc(shownLevel)}</span><span>Хассуурь сан · Volunteer Club</span></div>
        </div>
        <div class="mp-profile-emblem"><img src="/assets/logo.webp" alt="Хассуурь сангийн лого"><small>САЙН ҮЙЛСИЙН<br>НЭГ ХЭСЭГ</small></div>
      </section>
      <div class="mp-stat-grid">
        <article class="mp-stat-card mp-stat-highlight"><span class="mp-stat-icon">◷</span><small>НИЙТ АЖИЛЛАСАН ЦАГ</small><strong>${number(hours)}</strong><em>цаг</em></article>
        <article class="mp-stat-card"><span class="mp-stat-icon">✦</span><small>ЦУГЛУУЛСАН ОНОО</small><strong>${points.toLocaleString('mn-MN')}</strong><em>оноо</em></article>
        <article class="mp-stat-card"><span class="mp-stat-icon">▤</span><small>ОРОЛЦСОН АЖИЛ</small><strong>${activities.length}</strong><em>арга хэмжээ</em></article>
        <article class="mp-stat-card"><span class="mp-stat-icon">♧</span><small>СЕРТИФИКАТ</small><strong>${certificates.length}</strong><em>баримт</em></article>
      </div>
      <section class="mp-progress-card">
        <div class="mp-progress-heading"><div><span class="mp-eyebrow">ТАНЫ ӨСӨЛТ</span><h3>Дараагийн түвшин</h3></div><strong>${esc(shownLevel)}</strong></div>
        <div class="mp-progress-track"><span style="width:${percent}%"></span></div>
        <div class="mp-progress-foot"><span>${next ? `${number(hours)} / ${next.hours} цаг` : 'Хамгийн дээд түвшинд хүрсэн байна'}</span><span>${next ? `Дараагийн шат: ${esc(next.label)}` : 'Манлайлагч'}</span></div>
        ${adjustment ? `<p class="mp-points-note">Админы онооны засвар: ${adjustment > 0 ? '+' : ''}${adjustment} оноо</p>` : ''}
      </section>
      <section class="mp-history-section">
        <div class="mp-section-heading"><div><span class="mp-eyebrow">ТАНЫ ОРОЛЦОО</span><h3>Ажлын түүх, амжилт</h3><p>Бүртгэгдсэн ажил болон авсан сертификатууд.</p></div><span class="mp-count-badge">${activities.length} бүртгэл</span></div>
        ${activityError ? `<div class="mp-empty">${esc(activityError.message)}</div>` : activities.length ? `<div class="mp-activity-list">${activities.map(activityCard).join('')}</div>` : `<div class="mp-empty"><span>✦</span><strong>Одоогоор сайн дурын ажил бүртгэгдээгүй байна</strong><p>Таны оролцсон ажил болон сайн дурын цагийг удирдлагын баг бүртгэсний дараа энд харагдана.</p></div>`}
      </section>
      <footer class="mp-dashboard-footer"><span>Хассуурь сан · Сайн дурын клуб</span>${admin ? '<button class="mp-button mp-button-primary" data-manage>Гишүүдийн удирдлага <span>→</span></button>' : '<span>Сайн үйлсийг хамтдаа бүтээе.</span>'}</footer>
      <div class="mp-flash" data-flash role="status" hidden></div>`;
    bindSignOut();
    body.querySelector('[data-manage]')?.addEventListener('click', manage);
    body.querySelector('[data-avatar-pick]')?.addEventListener('click', () => body.querySelector('#mpAvatarFile').click());
    body.querySelector('#mpAvatarFile')?.addEventListener('change', uploadAvatar);
    body.querySelectorAll('.mp-avatar').forEach((image) => image.addEventListener('error', () => {
      if (image.tagName === 'IMG') {
        const fallback = document.createElement('div');
        fallback.className = 'mp-avatar mp-avatar-placeholder';
        fallback.textContent = initials(member.full_name);
        image.replaceWith(fallback);
      }
    }));
  }

  function activityCard(item) {
    const certificate = safeUrl(item.certificate_url);
    return `
      <article class="mp-activity-card">
        <div class="mp-activity-date"><strong>${esc(new Date(`${item.activity_date}T00:00:00`).getDate())}</strong><small>${esc(new Intl.DateTimeFormat('mn-MN', { month: 'short' }).format(new Date(`${item.activity_date}T00:00:00`)))}</small></div>
        <div class="mp-activity-content"><div class="mp-activity-title-row"><h4>${esc(item.activity_title)}</h4><span class="mp-hours-pill">${number(item.hours)} цаг</span></div>
          ${item.achievement ? `<p>${esc(item.achievement)}</p>` : ''}
          <div class="mp-activity-meta"><span>${fmtDate(item.activity_date)}</span>${certificate ? `<a href="${esc(certificate)}" target="_blank" rel="noopener noreferrer">Сертификат үзэх ↗</a>` : ''}</div>
        </div>
      </article>`;
  }

  async function uploadAvatar(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      flash('JPG, PNG эсвэл WEBP зураг сонгоно уу.', 'error');
      input.value = '';
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      flash('Зургийн хэмжээ 3 MB-аас бага байх ёстой.', 'error');
      input.value = '';
      return;
    }
    const button = body.querySelector('[data-avatar-pick]');
    button.disabled = true;
    button.textContent = '…';
    try {
      const session = await getSession();
      if (!session?.user?.id) throw new Error('Нэвтрэх хугацаа дууссан байна. Дахин нэвтэрнэ үү.');
      const path = `profiles/${session.user.id}/avatar`;
      const { error: uploadError } = await db.storage.from('volunteer-media').upload(path, file, {
        cacheControl: '3600', upsert: true, contentType: file.type
      });
      if (uploadError) throw uploadError;
      const url = `${db.storage.from('volunteer-media').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
      const { data: profileRows, error: profileError } = await db.rpc('portal_my_profile_v2');
      if (profileError || !profileRows?.[0]) throw profileError || new Error('Гишүүний мэдээлэл олдсонгүй.');
      const { error: saveError } = await db.from('member_portal_links')
        .update({ avatar_url: url }).eq('application_id', profileRows[0].application_id);
      if (saveError) throw saveError;
      await profile();
      flash('Профайл зургийг амжилттай шинэчиллээ.', 'success');
    } catch (error) {
      flash(error.message || 'Зураг хадгалахад алдаа гарлаа.', 'error');
    } finally {
      const current = body.querySelector('[data-avatar-pick]');
      if (current) { current.disabled = false; current.textContent = '＋'; }
      input.value = '';
    }
  }

  async function manage() {
    loading('Гишүүдийн мэдээллийг нэгтгэж байна…');
    const { data: admin, error: adminError } = await db.rpc('is_site_admin');
    if (adminError || !admin) {
      body.innerHTML = `<section class="mp-not-linked"><h2>Удирдлагын эрх шаардлагатай</h2><p>${esc(adminError?.message || 'Энэ хэсгийг зөвхөн эрх бүхий ажилтан ашиглана.')}</p><button class="mp-button mp-button-quiet" data-back>Буцах</button></section>`;
      body.querySelector('[data-back]').addEventListener('click', profile);
      return;
    }
    const { data: members, error } = await db.rpc('portal_admin_members_v2');
    if (error) {
      body.innerHTML = `<section class="mp-not-linked"><h2>Мэдээлэл уншихад алдаа гарлаа</h2><p>${esc(error.message)}</p><button class="mp-button mp-button-quiet" data-back>Буцах</button></section>`;
      body.querySelector('[data-back]').addEventListener('click', profile);
      return;
    }
    renderAdmin(members || []);
  }

  function renderAdmin(members) {
    const totalHours = members.reduce((sum, member) => sum + Number(member.total_hours || 0), 0);
    const totalActivities = members.reduce((sum, member) => sum + Number(member.activity_count || 0), 0);
    body.innerHTML = `
      <div class="mp-dashboard-top mp-admin-top"><div><span class="mp-eyebrow">ЗӨВХӨН ЭРХ БҮХИЙ АЖИЛТАНД</span><h1>Гишүүдийн удирдлага</h1><p>Гишүүн бүрийн ажилласан цаг, оноо, түвшин болон амжилтыг нэг дороос удирдана.</p></div><button class="mp-button mp-button-quiet" data-back>← Хувийн хэсэг</button></div>
      <div class="mp-admin-summary">
        <article><small>ЗӨВШӨӨРӨГДСӨН ГИШҮҮД</small><strong>${members.length}</strong></article>
        <article><small>НИЙТ БҮРТГЭСЭН ЦАГ</small><strong>${number(totalHours)}</strong></article>
        <article><small>БҮРТГЭСЭН АЖИЛ</small><strong>${totalActivities}</strong></article>
      </div>
      <section class="mp-admin-list-section">
        <div class="mp-section-heading"><div><span class="mp-eyebrow">ГИШҮҮДИЙН ЖАГСААЛТ</span><h3>Гишүүдийн жагсаалт</h3><p>Нэр эсвэл и-мэйлээр хайж мэдээллийг удирдана. Устгах үйлдэлтэй холбоотой цаг, амжилтын түүх хамт арилна.</p></div><span class="mp-count-badge">${members.length} гишүүн</span></div>
        <label class="mp-search"><span>⌕</span><input type="search" placeholder="Гишүүний нэр, и-мэйл хайх…" data-member-search></label>
        <div class="mp-member-list" data-member-list>${members.map(memberRow).join('') || '<div class="mp-empty">Одоогоор зөвшөөрөгдсөн гишүүн алга байна.</div>'}</div>
      </section>
      <div class="mp-flash" data-flash role="status" hidden></div>`;
    body.querySelector('[data-back]').addEventListener('click', profile);
    body.querySelector('[data-member-search]').addEventListener('input', (event) => {
      const query = event.target.value.trim().toLocaleLowerCase('mn-MN');
      body.querySelectorAll('[data-member-row]').forEach((row) => {
        row.hidden = !row.dataset.search.includes(query);
      });
    });
    body.querySelectorAll('[data-open-member]').forEach((button) => {
      button.addEventListener('click', () => adminMemberDetail(button.dataset.openMember));
    });
    body.querySelectorAll('[data-delete-member]').forEach((button) => {
      button.addEventListener('click', () => deleteMemberApplication(button.dataset.deleteMember, button.dataset.memberName));
    });
  }

  function memberRow(member) {
    const photo = safeUrl(member.avatar_url);
    const hours = Number(member.total_hours || 0);
    const memberLevel = member.level_override || getLevel(hours).label;
    return `
      <article class="mp-member-row" data-member-row data-search="${esc(`${member.full_name || ''} ${member.email || ''}`.toLocaleLowerCase('mn-MN'))}">
        ${photo ? `<img class="mp-member-avatar" src="${esc(photo)}" alt="">` : `<span class="mp-member-avatar mp-avatar-placeholder">${esc(initials(member.full_name))}</span>`}
        <div class="mp-member-main"><strong>${esc(member.full_name || 'Нэргүй гишүүн')}</strong><small>${esc(member.email || 'И-мэйл бүртгэлгүй')}</small><span class="mp-member-sub"><span>${esc(memberLevel)}</span><span>${number(hours)} цаг</span><span>${Number(member.activity_count || 0)} ажил</span></span></div>
        <span class="mp-account-status ${member.has_account ? 'is-active' : ''}">${member.has_account ? 'Эрх нээсэн' : 'Нэвтрээгүй'}</span>
        <div class="mp-record-actions"><button class="mp-button mp-button-outline" type="button" data-open-member="${esc(member.application_id)}">Удирдах <span>→</span></button><button class="mp-button mp-button-danger" type="button" data-delete-member="${esc(member.application_id)}" data-member-name="${esc(member.full_name || 'Энэ гишүүн')}">Устгах</button></div>
      </article>`;
  }

  async function adminMemberDetail(applicationId) {
    loading('Сонгосон гишүүний мэдээллийг нээж байна…');
    const { data: members, error: memberError } = await db.rpc('portal_admin_members_v2');
    const member = members?.find((item) => item.application_id === applicationId);
    if (memberError || !member) {
      body.innerHTML = `<div class="mp-empty">${esc(memberError?.message || 'Гишүүний мэдээлэл олдсонгүй.')}</div><button class="mp-button mp-button-quiet" data-back>Буцах</button>`;
      body.querySelector('[data-back]').addEventListener('click', manage);
      return;
    }
    const { data: activities, error } = await db.from('member_portal_activities')
      .select('id,activity_title,activity_date,hours,achievement,certificate_url,created_at')
      .eq('application_id', applicationId).order('activity_date', { ascending: false });
    renderAdminMember(member, activities || [], error);
  }

  function renderAdminMember(member, activities, activityError) {
    const hours = activities.reduce((sum, item) => sum + Number(item.hours || 0), 0);
    const photo = safeUrl(member.avatar_url);
    const baseLevel = getLevel(hours).label;
    const points = totalPoints(hours, member.points_adjustment);
    const options = [
      ['','Автоматаар тооцох'],
      ['Шинэ волонтер','Шинэ волонтер'],
      ['Суралцагч волонтер','Суралцагч волонтер'],
      ['Туршлагатай волонтер','Туршлагатай волонтер'],
      ['Идэвхтэй волонтер','Идэвхтэй волонтер'],
      ['Манлайлагч','Манлайлагч']
    ];
    body.innerHTML = `
      <div class="mp-dashboard-top"><div><span class="mp-eyebrow">ГИШҮҮНИЙ УДИРДЛАГА</span><h1>Гишүүний мэдээлэл</h1><p>Ажилласан цаг, оноо, түвшинг шинэчилнэ.</p></div><div class="mp-record-actions"><button class="mp-button mp-button-quiet" data-back>← Жагсаалт</button><button class="mp-button mp-button-danger" type="button" data-delete-member="${esc(member.application_id)}" data-member-name="${esc(member.full_name || 'Энэ гишүүн')}">Бүртгэл устгах</button></div></div>
      <section class="mp-admin-member-hero">
        ${photo ? `<img class="mp-admin-avatar" src="${esc(photo)}" alt="">` : `<span class="mp-admin-avatar mp-avatar-placeholder">${esc(initials(member.full_name))}</span>`}
        <div><h2>${esc(member.full_name || 'Нэргүй гишүүн')}</h2><p>${esc(member.email || 'И-мэйл бүртгэлгүй')}</p><span class="mp-level-pill">${esc(member.level_override || baseLevel)}</span></div>
      </section>
      <div class="mp-stat-grid mp-stat-grid-admin">
        <article class="mp-stat-card mp-stat-highlight"><small>НИЙТ ЦАГ</small><strong>${number(hours)}</strong><em>цаг</em></article>
        <article class="mp-stat-card"><small>НИЙТ ОНОО</small><strong>${points.toLocaleString('mn-MN')}</strong><em>оноо</em></article>
        <article class="mp-stat-card"><small>ОРОЛЦСОН АЖИЛ</small><strong>${activities.length}</strong><em>бүртгэл</em></article>
      </div>
      <section class="mp-admin-card">
        <div class="mp-section-heading"><div><span class="mp-eyebrow">ХУВИЙН ҮЗҮҮЛЭЛТ</span><h3>Оноо, түвшин тохируулах</h3><p>Үндсэн оноо нь 1 цаг тутамд 10 оноогоор автоматаар бодогдоно.</p></div></div>
        <form class="mp-form mp-settings-form" data-points-form>
          <label>Нэмэх / хасах оноо<input name="points_adjustment" type="number" min="-1000000" max="1000000" step="1" value="${Number(member.points_adjustment || 0)}"><small>Одоогийн суурь оноо: ${Math.round(hours * 10)}. Засварын дараах нийт: ${points}.</small></label>
          <label>Гишүүний түвшин<select name="level_override">${options.map(([value,label]) => `<option value="${esc(value)}" ${String(member.level_override || '') === value ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select><small>Автоматаар тооцох сонголт нь ажилласан цагаар түвшинг тогтооно.</small></label>
          <button class="mp-button mp-button-primary" type="submit">Өөрчлөлт хадгалах <span>→</span></button>
        </form>
      </section>
      <section class="mp-admin-card">
        <div class="mp-section-heading"><div><span class="mp-eyebrow">САЙН ДУРЫН АЖИЛ</span><h3 data-activity-heading>Ажил, цаг бүртгэх</h3><p>Оролцсон арга хэмжээ бүрээр цаг болон сертификат бүртгэнэ.</p></div></div>
        <form class="mp-form mp-activity-form" data-activity-form>
          <input type="hidden" name="id">
          <div class="mp-form-grid"><label>Ажлын нэр<input name="title" required minlength="2" maxlength="200" placeholder="Жишээ: Номтой автобус"></label><label>Огноо<input name="date" type="date" required value="${new Date().toISOString().slice(0,10)}"></label><label>Ажилласан цаг<input name="hours" type="number" min="0.01" max="1000" step="0.01" required placeholder="2.5"></label><label>Сертификатын холбоос<input name="url" type="url" placeholder="https:// (заавал биш)"></label></div>
          <label>Амжилт / тайлбар<textarea name="achievement" rows="3" maxlength="1000" placeholder="Гүйцэтгэсэн ажил, оролцооны тухай товч мэдээлэл"></textarea></label>
          <div class="mp-form-actions"><button class="mp-button mp-button-primary" type="submit" data-save-activity>Ажил хадгалах <span>→</span></button><button class="mp-button mp-button-quiet" type="button" data-cancel-edit hidden>Болих</button></div>
        </form>
      </section>
      <section class="mp-admin-card">
        <div class="mp-section-heading"><div><span class="mp-eyebrow">БҮРТГЭЛИЙН ТҮҮХ</span><h3>Бүртгэгдсэн ажлууд</h3><p>Өмнө бүртгэсэн ажлын цаг, тайлбар болон сертификатын холбоосыг эндээс шинэчилнэ.</p></div><span class="mp-count-badge">${activities.length} бүртгэл</span></div>
        ${activityError ? `<div class="mp-empty">${esc(activityError.message)}</div>` : activities.length ? `<div class="mp-admin-activities">${activities.map((activity) => adminActivityCard(activity)).join('')}</div>` : '<div class="mp-empty">Одоогоор бүртгэгдсэн ажил алга байна.</div>'}
      </section>
      <div class="mp-flash" data-flash role="status" hidden></div>`;
    body.querySelector('[data-back]').addEventListener('click', manage);
    body.querySelector('[data-delete-member]').addEventListener('click', (event) => deleteMemberApplication(member.application_id, member.full_name));
    body.querySelector('[data-points-form]').addEventListener('submit', (event) => saveMemberSettings(event, member.application_id));
    body.querySelector('[data-activity-form]').addEventListener('submit', (event) => saveActivity(event, member.application_id));
    body.querySelector('[data-cancel-edit]').addEventListener('click', resetActivityForm);
    body.querySelectorAll('[data-edit-activity]').forEach((button) => button.addEventListener('click', () => editActivity(button.dataset.editActivity, activities)));
    body.querySelectorAll('[data-delete-activity]').forEach((button) => button.addEventListener('click', () => deleteActivity(button.dataset.deleteActivity, member.application_id)));
  }

  async function deleteMemberApplication(applicationId, memberName) {
    const name = memberName || 'Энэ гишүүн';
    const confirmed = window.confirm(`${name}-ийн гишүүний бүртгэлийг бүрмөсөн устгах уу? Үүнтэй холбоотой профайл, ажилласан цаг, амжилт болон сертификатын бүртгэл хамт устна. Нэвтрэх хэрэглэгчийн данс өөрөө устахгүй. Энэ үйлдлийг буцаах боломжгүй.`);
    if (!confirmed) return;

    try {
      const { data: admin, error: adminError } = await db.rpc('is_site_admin');
      if (adminError || !admin) throw new Error('Гишүүний бүртгэл устгах админ эрх шаардлагатай.');
      const { data, error } = await db.from('member_applications')
        .delete().eq('id', applicationId).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Гишүүний бүртгэл олдсонгүй эсвэл устгах эрх хүрэхгүй байна.');
      await manage();
      flash('Гишүүний бүртгэл болон түүнтэй холбоотой мэдээллийг устгалаа.', 'success');
    } catch (error) {
      flash(error.message || 'Гишүүний бүртгэлийг устгаж чадсангүй.', 'error');
    }
  }

  function adminActivityCard(item) {
    const certificate = safeUrl(item.certificate_url);
    return `
      <article class="mp-admin-activity">
        <div class="mp-admin-activity-main"><div><strong>${esc(item.activity_title)}</strong><small>${fmtDate(item.activity_date)} · ${number(item.hours)} цаг</small></div>${certificate ? `<a href="${esc(certificate)}" target="_blank" rel="noopener noreferrer">Сертификат ↗</a>` : ''}${item.achievement ? `<p>${esc(item.achievement)}</p>` : ''}</div>
        <div class="mp-record-actions"><button class="mp-button mp-button-outline" type="button" data-edit-activity="${esc(item.id)}">Засах</button><button class="mp-button mp-button-danger" type="button" data-delete-activity="${esc(item.id)}">Устгах</button></div>
      </article>`;
  }

  async function saveMemberSettings(event, applicationId) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type=submit]');
    const values = new FormData(form);
    button.disabled = true;
    try {
      const rawLevel = String(values.get('level_override') || '').trim();
      const { error } = await db.from('member_applications').update({
        points_adjustment: Number(values.get('points_adjustment') || 0),
        level_override: rawLevel || null
      }).eq('id', applicationId);
      if (error) throw error;
      await adminMemberDetail(applicationId);
      flash('Оноо болон түвшний тохиргоог хадгаллаа.', 'success');
    } catch (error) {
      flash(error.message || 'Мэдээлэл хадгалахад алдаа гарлаа.', 'error');
    } finally {
      const current = body.querySelector('[data-points-form] button[type=submit]');
      if (current) current.disabled = false;
    }
  }

  async function saveActivity(event, applicationId) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const button = form.querySelector('[data-save-activity]');
    const url = String(values.get('url') || '').trim();
    if (url && !safeUrl(url)) { flash('Сертификатын холбоос http:// эсвэл https:// байх ёстой.', 'error'); return; }
    const payload = {
      application_id: applicationId,
      activity_title: String(values.get('title')).trim(),
      activity_date: values.get('date'),
      hours: Number(values.get('hours')),
      achievement: String(values.get('achievement') || '').trim() || null,
      certificate_url: url || null
    };
    const id = String(values.get('id') || '');
    button.disabled = true;
    try {
      const result = id
        ? await db.from('member_portal_activities').update(payload).eq('id', id)
        : await db.from('member_portal_activities').insert(payload);
      if (result.error) throw result.error;
      await adminMemberDetail(applicationId);
      flash(id ? 'Ажлын бүртгэлийг шинэчиллээ.' : 'Шинэ ажил, цаг амжилттай бүртгэлээ.', 'success');
    } catch (error) {
      flash(error.message || 'Ажил хадгалахад алдаа гарлаа.', 'error');
    } finally {
      const current = body.querySelector('[data-save-activity]');
      if (current) current.disabled = false;
    }
  }

  function editActivity(id, activities) {
    const activity = activities.find((item) => item.id === id);
    if (!activity) return;
    const form = body.querySelector('[data-activity-form]');
    form.elements.id.value = activity.id;
    form.elements.title.value = activity.activity_title || '';
    form.elements.date.value = activity.activity_date || '';
    form.elements.hours.value = activity.hours || '';
    form.elements.achievement.value = activity.achievement || '';
    form.elements.url.value = activity.certificate_url || '';
    body.querySelector('[data-activity-heading]').textContent = 'Ажлын бүртгэл засах';
    body.querySelector('[data-save-activity]').innerHTML = 'Өөрчлөлт хадгалах <span>→</span>';
    body.querySelector('[data-cancel-edit]').hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function resetActivityForm() {
    const form = body.querySelector('[data-activity-form]');
    if (!form) return;
    form.reset();
    form.elements.id.value = '';
    form.elements.date.value = new Date().toISOString().slice(0,10);
    body.querySelector('[data-activity-heading]').textContent = 'Ажил, цаг бүртгэх';
    body.querySelector('[data-save-activity]').innerHTML = 'Ажил хадгалах <span>→</span>';
    body.querySelector('[data-cancel-edit]').hidden = true;
  }

  async function deleteActivity(id, applicationId) {
    if (!window.confirm('Энэ ажлын бүртгэлийг устгах уу?')) return;
    try {
      const { error } = await db.from('member_portal_activities').delete().eq('id', id);
      if (error) throw error;
      await adminMemberDetail(applicationId);
      flash('Ажлын бүртгэлийг устгалаа.', 'success');
    } catch (error) {
      flash(error.message || 'Устгахад алдаа гарлаа.', 'error');
    }
  }

  if (db) {
    db.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setTimeout(() => {
          if (!dialog.open) dialog.showModal();
          body.innerHTML = `
            <section class="mp-auth"><span class="mp-eyebrow">НУУЦ ҮГ ШИНЭЧЛЭХ</span><h2>Шинэ нууц үг тохируулах</h2>
            <form class="mp-form" data-recovery-form><label>Шинэ нууц үг<input name="password" type="password" minlength="6" required autocomplete="new-password"></label><button class="mp-button mp-button-primary" type="submit">Хадгалах <span>→</span></button></form><p class="mp-auth-message" data-auth-message role="status"></p></section>`;
          body.querySelector('[data-recovery-form]').addEventListener('submit', async (event) => {
            event.preventDefault();
            const password = new FormData(event.currentTarget).get('password');
            const { error } = await db.auth.updateUser({ password });
            if (error) body.querySelector('[data-auth-message]').textContent = error.message;
            else await profile();
          });
        }, 0);
      }
    });
  }

  document.getElementById('portalOpen')?.addEventListener('click', async () => {
    document.getElementById('mainNav')?.classList.remove('open');
    document.getElementById('menuToggle')?.setAttribute('aria-expanded', 'false');
    if (!dialog.open) dialog.showModal();
    if (!db) { auth(); return; }
    try { await profile(); } catch (error) {
      body.innerHTML = `<section class="mp-not-linked"><h2>Алдаа гарлаа</h2><p>${esc(error.message)}</p><button class="mp-button mp-button-quiet" data-retry>Дахин оролдох</button></section>`;
      body.querySelector('[data-retry]').addEventListener('click', profile);
    }
  });
})();
