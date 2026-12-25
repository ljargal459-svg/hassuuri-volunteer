(() => {
  'use strict';

  const cfg = window.HASSUURI_CONFIG || {};
  const db = window.supabase && cfg.supabaseUrl && cfg.supabasePublishableKey
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey)
    : null;
  const root = document.getElementById('quiz');
  if (!root) return;

  const $ = (selector, scope = root) => scope.querySelector(selector);
  const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const number = (value) => Number(value || 0).toLocaleString('mn-MN');
  const initials = (name) => String(name || 'Г').trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase();
  const shuffle = (items) => [...items].sort(() => Math.random() - .5);
  const categoryInfo = {
    history: { name: 'Монголын түүх', label: 'МОНГОЛЫН ТҮҮХ', icon: '📜', color: 'history', intro: 'Түүхэн аялал' },
    general: { name: 'Ерөнхий мэдлэг', label: 'ЕРӨНХИЙ МЭДЛЭГ', icon: '🌍', color: 'knowledge', intro: 'Мэдлэгийн аялал' },
    iq: { name: 'Логик сорил', label: 'ЛОГИК СЭТГЭЛГЭЭ', icon: '🧩', color: 'iq', intro: 'Тархины дасгал' }
  };
  const letters = ['A', 'B', 'C', 'D'];
  let session = null;
  let member = null;
  let attempts = [];
  let leaderboard = [];
  let game = null;
  let timerId = null;
  let authSubscription = null;

  const categoriesEl = $('#quizCategories');
  const panel = $('#quizGamePanel');
  const leaderboardEl = $('#quizLeaderboard');
  const quizModal = $('#quizModal');

  function showPanel(html, shouldScroll = true) {
    if (!panel) return;
    panel.hidden = false;
    panel.innerHTML = html;
    if (shouldScroll) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function hidePanel() {
    if (panel) { panel.hidden = true; panel.innerHTML = ''; }
    stopTimer();
    game = null;
  }

  function renderCategoryCards() {
    const bestByCategory = {};
    attempts.forEach((attempt) => {
      bestByCategory[attempt.category] = Math.max(bestByCategory[attempt.category] || 0, Number(attempt.score || 0));
    });
    categoriesEl.innerHTML = Object.entries(categoryInfo).map(([key, cat], i) => {
      const best = bestByCategory[key] || 0;
      const description = key === 'history'
        ? 'Монголын хаад, эзэнт гүрэн, түүхэн үйл явдлын мэдлэгээ сорь.'
        : key === 'general'
          ? 'Шинжлэх ухаан, байгаль, газарзүйн сонирхолтой асуултад хариулаарай.'
          : 'Тоон дараалал, зүй тогтол, сэтгэхүйн бодлого бодоорой.';
      return `<article class="quiz-category-card quiz-cat-${cat.color}" data-quiz-category="${key}" role="button" tabindex="0" aria-label="${cat.name} тоглоом эхлүүлэх">
        <div class="quiz-cat-top"><span class="quiz-cat-icon">${cat.icon}</span><span class="quiz-cat-number">0${i + 1} / ${cat.label}</span></div>
        <h4>${cat.name}</h4><p>${description}</p>
        ${member && best ? `<span class="quiz-best">Таны шилдэг оноо: ${best} / 100</span>` : ''}
        <div class="quiz-cat-bottom"><span>10 асуулт · 25 секунд</span><b>Сорих <i>↗</i></b></div>
      </article>`;
    }).join('');
    categoriesEl.querySelectorAll('[data-quiz-category]').forEach((card) => {
      card.addEventListener('click', () => startQuiz(card.dataset.quizCategory));
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); startQuiz(card.dataset.quizCategory); }
      });
    });
  }

  function renderOverview() {
    const bestByCategory = {};
    attempts.forEach((attempt) => {
      bestByCategory[attempt.category] = Math.max(bestByCategory[attempt.category] || 0, Number(attempt.score || 0));
    });
    const bestTotal = Object.values(bestByCategory).reduce((sum, value) => sum + value, 0);
    $('#quizMyBest').textContent = member ? `${number(bestTotal)} / 300` : '—';
    $('#quizMyAttempts').textContent = member ? number(attempts.length) : '—';
    $('#quizTopName').textContent = leaderboard[0]?.full_name ? leaderboard[0].full_name.split(/\s+/).slice(0, 1).join('') : '—';
    $('#quizTopScore').textContent = leaderboard[0] ? `${number(leaderboard[0].total_best)} оноо` : 'Онооны самбар';
    const miniLeaderName = $('#quizMiniLeaderName');
    const miniLeaderScore = $('#quizMiniLeaderScore');
    if (miniLeaderName) miniLeaderName.textContent = leaderboard[0]?.full_name || 'Эхний тоглогч болоорой';
    if (miniLeaderScore) miniLeaderScore.textContent = leaderboard[0] ? `${number(leaderboard[0].total_best)} оноо` : '—';
  }

  function renderLeaderboard() {
    if (!leaderboard.length) {
      leaderboardEl.innerHTML = '<div class="quiz-rank-empty">Одоогоор онооны жагсаалтад бичигдсэн гишүүн алга. Эхний сорилоо та эхлүүлээрэй!</div>';
      return;
    }
    leaderboardEl.innerHTML = leaderboard.slice(0, 10).map((row, index) => {
      const rank = Number(row.rank || index + 1);
      const photo = row.avatar_url && /^https?:\/\//i.test(row.avatar_url) ? `<img src="${escapeHTML(row.avatar_url)}" alt="">` : escapeHTML(initials(row.full_name));
      const isMe = session?.user?.id && row.user_id === session.user.id;
      const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : String(rank).padStart(2, '0');
      return `<div class="quiz-rank-item ${index === 0 ? 'is-first' : ''} ${index === 1 ? 'is-second' : ''} ${index === 2 ? 'is-third' : ''} ${isMe ? 'is-me' : ''}">
        <span class="quiz-rank-number">${medal}</span>
        <span class="quiz-rank-avatar">${photo}</span>
        <span class="quiz-rank-name" title="${escapeHTML(row.full_name)}">${escapeHTML(row.full_name || 'Гишүүн')}${isMe ? ' · Та' : ''}</span>
        <strong class="quiz-rank-score">${number(row.total_best)}</strong>
      </div>`;
    }).join('');
  }

  async function loadLeaderboard() {
    if (!db || !session) { leaderboard = []; renderLeaderboard(); renderOverview(); return; }
    const { data, error } = await db.rpc('quiz_game_leaderboard');
    if (error) {
      console.warn('Quiz leaderboard:', error.message);
      leaderboardEl.innerHTML = '<div class="quiz-rank-empty">Онооны жагсаалтыг ачаалж чадсангүй. Дахин оролдоно уу.</div>';
      return;
    }
    leaderboard = data || [];
    renderLeaderboard();
    renderOverview();
  }

  function renderSignedOut() {
    showPanel(`<div class="quiz-auth-box"><p><strong>Оноогоо хадгалж, шилдэг гишүүдийн жагсаалтад орохын тулд</strong><br>Гишүүний эрхээрээ нэвтэрнэ үү. Гишүүн бүрийн ангилал тус бүрийн шилдэг оноо хадгалагдана.</p><button type="button" data-open-member>Гишүүнээр нэвтрэх ↗</button></div><div class="quiz-panel-message"><h4>Сорилоо эхлүүлэхэд бэлэн үү?</h4><p>Гишүүний буланд нэвтэрч, Монголын түүх, ерөнхий мэдлэг, логик сорилоос сонгоорой.</p></div>`, false);
    $('[data-open-member]', panel)?.addEventListener('click', () => document.getElementById('portalOpen')?.click());
  }

  function renderNotLinked() {
    showPanel(`<div class="quiz-panel-message"><h4>Гишүүний профайлаа холбоно уу</h4><p>Оюуны тоглоомд оролцож, онооны самбарт харагдахын тулд баталгаажсан гишүүний профайлтай байх шаардлагатай.</p><button class="quiz-action-button" type="button" data-open-member>Гишүүний булан руу очих ↗</button></div>`, false);
    $('[data-open-member]', panel)?.addEventListener('click', () => document.getElementById('portalOpen')?.click());
  }

  async function refreshMemberState({ keepPanel = false } = {}) {
    if (!db) {
      member = null; session = null;
      renderCategoryCards(); renderOverview(); renderLeaderboard();
      if (!keepPanel) renderSignedOut();
      return;
    }
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    session = sessionData.session;
    if (!session) {
      member = null; attempts = []; leaderboard = [];
      renderCategoryCards(); renderOverview(); renderLeaderboard();
      if (!keepPanel) renderSignedOut();
      return;
    }
    const { data: profileRows, error: profileError } = await db.rpc('portal_my_profile_v2');
    if (profileError) throw profileError;
    member = profileRows?.[0] || null;
    if (!member) {
      attempts = []; leaderboard = [];
      renderCategoryCards(); renderOverview(); renderLeaderboard();
      if (!keepPanel) renderNotLinked();
      return;
    }
    const { data: rows, error: attemptsError } = await db.from('quiz_attempts')
      .select('id,category,score,correct_answers,total_questions,duration_seconds,created_at')
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false });
    if (attemptsError) throw attemptsError;
    attempts = rows || [];
    renderCategoryCards();
    await loadLeaderboard();
    if (!keepPanel && panel && !panel.hidden && !game) hidePanel();
  }

  function stopTimer() {
    if (timerId) window.clearInterval(timerId);
    timerId = null;
  }

  function renderQuestion() {
    if (!game) return;
    stopTimer();
    const q = game.questions[game.index];
    const cat = categoryInfo[game.category];
    const remaining = 25;
    game.remaining = remaining;
    game.locked = false;
    panel.innerHTML = `
      <div class="quiz-game-top"><div class="quiz-game-category"><span>${cat.icon}</span>${cat.label}</div><div class="quiz-game-timer" data-timer>25 сек</div></div>
      <div class="quiz-progress-meta"><span>АСУУЛТ ${game.index + 1} / ${game.questions.length}</span><span>${game.answers.filter((answer) => answer !== null).length} хариулсан</span></div>
      <div class="quiz-progress-track"><span style="width:${(game.index / game.questions.length) * 100}%"></span></div>
      <div class="quiz-question-kicker">${game.index < 3 ? 'СОРИЛОО ЭХЛҮҮЛЛЭЭ' : 'АНХААРЛАА ТӨВЛӨРҮҮЛЭЭРЭЙ'} · ${escapeHTML(q.difficulty || 'Дунд')}</div>
      <h4 class="quiz-question-text">${escapeHTML(q.prompt)}</h4>
      <div class="quiz-answer-grid">${(q.options || []).map((option, index) => `<button type="button" class="quiz-answer-button" data-answer="${escapeHTML(option.id)}"><span class="quiz-answer-letter">${letters[index] || '•'}</span><span>${escapeHTML(option.text)}</span></button>`).join('')}</div>
      <div class="quiz-game-actions"><span class="quiz-live-score">ХАРИУЛСАН <b>0</b> / 10</span><button type="button" class="quiz-action-button" data-next disabled>Хариултаа сонгоно уу</button></div>`;
    panel.querySelectorAll('[data-answer]').forEach((button) => button.addEventListener('click', () => chooseAnswer(button.dataset.answer)));
    panel.querySelector('[data-next]').addEventListener('click', advanceQuestion);
    timerId = window.setInterval(() => {
      if (!game || game.locked) return;
      game.remaining -= 1;
      const timer = panel.querySelector('[data-timer]');
      if (timer) {
        timer.textContent = `${game.remaining} сек`;
        timer.classList.toggle('is-low', game.remaining <= 5);
      }
      if (game.remaining <= 0) chooseAnswer('');
    }, 1000);
  }

  async function chooseAnswer(answerId) {
    if (!game || game.locked || game.checking) return;
    game.locked = true;
    game.checking = true;
    stopTimer();
    const q = game.questions[game.index];
    const buttons = [...panel.querySelectorAll('[data-answer]')];
    buttons.forEach((button) => {
      button.disabled = true;
      if (button.dataset.answer === answerId) button.classList.add('is-selected');
    });
    const next = panel.querySelector('[data-next]');
    next.disabled = true;
    next.textContent = 'Хариултыг шалгаж байна…';
    const actions = panel.querySelector('.quiz-game-actions');
    let note = panel.querySelector('.quiz-feedback');
    if (!note) {
      note = document.createElement('div');
      note.className = 'quiz-feedback is-pending';
      actions.before(note);
    }
    note.innerHTML = '<span>⏳</span><div><strong>Хариултыг шалгаж байна…</strong> Зөв эсэхийг шууд харуулна.</div>';

    try {
      const { data, error } = await db.rpc('quiz_game_check_answer', {
        p_question_id: q.id,
        p_answer: answerId || ''
      });
      if (error) throw error;
      const feedback = Array.isArray(data) ? data[0] : data;
      if (!feedback || typeof feedback.is_correct !== 'boolean') throw new Error('Хариултын дүн буруу ирлээ.');

      game.answers[game.index] = answerId || '';
      game.checking = false;
      buttons.forEach((button) => {
        button.disabled = true;
        if (button.dataset.answer === feedback.correct_answer) button.classList.add('is-correct');
        if (answerId && button.dataset.answer === answerId && !feedback.is_correct) button.classList.add('is-wrong');
      });

      const correctTitle = feedback.is_correct
        ? '✅ Зөв хариуллаа! +10 оноо'
        : answerId ? '❌ Буруу хариулт байна.' : '⏰ Хугацаа дууслаа.';
      const correctLine = feedback.is_correct
        ? 'Маш сайн! Дараагийн асуултад үргэлжлүүлээрэй.'
        : `Зөв хариулт: <strong>${escapeHTML(feedback.correct_text || '—')}</strong>`;
      note.className = `quiz-feedback ${feedback.is_correct ? 'is-correct' : 'is-wrong'}`;
      note.innerHTML = `<span>${feedback.is_correct ? '🎉' : '💡'}</span><div><strong>${correctTitle}</strong><span>${correctLine}</span><p>${escapeHTML(feedback.explanation || '')}</p></div>`;

      next.disabled = false;
      next.textContent = game.index === game.questions.length - 1 ? 'Оноогоо харах →' : 'Дараагийн асуулт →';
      const liveScore = panel.querySelector('.quiz-live-score b');
      const answeredCount = game.answers.filter((answer) => answer !== null).length;
      if (liveScore) liveScore.textContent = String(answeredCount);
      const progress = panel.querySelector('.quiz-progress-meta span:last-child');
      if (progress) progress.textContent = `${answeredCount} хариулсан`;
    } catch (error) {
      console.warn('Quiz answer feedback:', error);
      game.checking = false;
      game.locked = false;
      buttons.forEach((button) => { button.disabled = false; button.classList.remove('is-selected'); });
      next.disabled = true;
      next.textContent = 'Хариултаа сонгоно уу';
      note.className = 'quiz-feedback is-wrong';
      note.innerHTML = `<span>⚠️</span><div><strong>Хариултыг шалгаж чадсангүй.</strong>${escapeHTML(error.message || 'Интернэт холболтоо шалгаад дахин сонгоно уу.')}</div>`;
    }
  }

  function advanceQuestion() {
    if (!game || !game.locked) return;
    game.index += 1;
    if (game.index >= game.questions.length) { submitGame(); return; }
    renderQuestion();
  }

  async function startQuiz(category) {
    if (!categoryInfo[category]) return;
    if (!session || !member) {
      if (!session) renderSignedOut(); else renderNotLinked();
      return;
    }
    const card = categoriesEl.querySelector(`[data-quiz-category="${category}"]`);
    if (card) card.setAttribute('aria-busy', 'true');
    showPanel('<div class="quiz-panel-message"><h4>Сорилын асуултуудыг бэлдэж байна…</h4><p>Мэдлэгээ төвлөрүүлээрэй.</p></div>');
    try {
      const { data, error } = await db.from('quiz_questions')
        .select('id,category,prompt,options,explanation,difficulty,sort_order')
        .eq('category', category).eq('active', true).order('sort_order');
      if (error) throw error;
      if (!data || data.length < 10) throw new Error('Энэ ангиллын асуултууд бүрэн ачаалагдсангүй. Админтай холбогдоно уу.');
      const questions = shuffle(data).slice(0, 10);
      game = { category, questions, answers: Array(10).fill(null), index: 0, score: 0, startedAt: Date.now(), locked: false };
      renderQuestion();
    } catch (error) {
      showPanel(`<div class="quiz-panel-message"><h4>Сорил нээж чадсангүй</h4><p>${escapeHTML(error.message || 'Алдаа гарлаа.')}</p><button class="quiz-action-button" data-retry>Дахин оролдох</button></div>`);
      $('[data-retry]', panel)?.addEventListener('click', () => startQuiz(category));
    } finally {
      card?.removeAttribute('aria-busy');
    }
  }

  async function submitGame() {
    if (!game || game.submitting) return;
    game.submitting = true;
    stopTimer();
    const submittedGame = game;
    const duration = Math.min(1800, Math.max(1, Math.round((Date.now() - submittedGame.startedAt) / 1000)));
    showPanel('<div class="quiz-panel-message"><h4>Оноог тань тооцоолж байна…</h4><p>Таны хариултыг шалгаж, оноог бүртгэж байна.</p></div>');
    try {
      const { data, error } = await db.rpc('quiz_game_submit', {
        p_category: submittedGame.category,
        p_question_ids: submittedGame.questions.map((question) => question.id),
        p_answers: submittedGame.answers.map((answer) => answer || ''),
        p_duration_seconds: duration
      });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      try { await refreshMemberState({ keepPanel: true }); } catch (refreshError) { console.warn('Quiz score saved; refresh failed:', refreshError); }
      renderResult(result, submittedGame.category);
    } catch (error) {
      game = submittedGame;
      game.submitting = false;
      showPanel(`<div class="quiz-panel-message"><h4>Оноог хадгалж чадсангүй</h4><p>${escapeHTML(error.message || 'Холболтоо шалгаад дахин оролдоно уу. Оноо хараахан хадгалагдаагүй.')}</p><button class="quiz-action-button" data-save-retry>Дахин хадгалах</button> <button class="quiz-secondary-button" data-quit>Сорилоос гарах</button></div>`);
      $('[data-save-retry]', panel)?.addEventListener('click', () => submitGame());
      $('[data-quit]', panel)?.addEventListener('click', hidePanel);
    }
  }

  function renderResult(result, category) {
    const cat = categoryInfo[category];
    if (!result) {
      showPanel('<div class="quiz-panel-message"><h4>Дүн ирсэнгүй</h4><p>Онооны самбарыг шинэчлээд дахин шалгана уу.</p></div>');
      return;
    }
    const score = Number(result.score || 0);
    const correct = Number(result.correct_answers || 0);
    const review = Array.isArray(result.answer_review) ? result.answer_review : [];
    const reviewMarkup = review.map((item, index) => `<div class="quiz-review-item ${item.is_correct ? 'is-right' : 'is-missed'}"><span class="quiz-review-no">${String(index + 1).padStart(2, '0')}</span><div><strong>${escapeHTML(item.prompt)}</strong><small>Таны сонгосон хариулт: ${escapeHTML(item.selected_text || 'Хариулаагүй')}</small><small>Зөв хариулт: ${escapeHTML(item.correct_text)}</small><p>${escapeHTML(item.explanation || '')}</p></div><b>${item.is_correct ? '+10' : '0'}</b></div>`).join('');
    game = null;
    showPanel(`<div class="quiz-result-view"><div class="quiz-result-medal">${score >= 80 ? '✦' : score >= 50 ? '✧' : '◎'}</div><h4>${score === 100 ? 'Ямар мундаг вэ! 🎉' : score >= 70 ? 'Маш сайн тоглолоо! 🔥' : score >= 40 ? 'Сайн эхлэл байна! 💪' : 'Дахиад тоглоод оноогоо ахиулаарай!'}</h4><p>${cat.name} сорилын дүн</p><div class="quiz-result-score">${score}<small>НИЙТ ОНОО · 100</small></div><p>${correct} / 10 асуултад зөв хариуллаа · ${number(result.duration_seconds)} секунд</p><div class="quiz-result-actions"><button class="quiz-action-button" data-replay>Дахин сорих ↗</button><button class="quiz-secondary-button" data-close-panel>Бусад сорил үзэх</button></div></div><div class="quiz-review-list"><div class="quiz-review-heading"><span class="quiz-overline">ХАРИУЛТЫН ТАЙЛБАР</span><strong>Зөв хариултаа тайлбартай нь хараарай</strong></div>${reviewMarkup}</div>`);
    $('[data-replay]', panel)?.addEventListener('click', () => startQuiz(category));
    $('[data-close-panel]', panel)?.addEventListener('click', hidePanel);
  }

  async function init() {
    if (!db) {
      renderCategoryCards(); renderOverview(); renderLeaderboard(); renderSignedOut();
      return;
    }
    try { await refreshMemberState(); }
    catch (error) {
      console.warn('Quiz initial load:', error);
      renderCategoryCards(); renderOverview();
      showPanel(`<div class="quiz-panel-message"><h4>Оюуны тоглоомын мэдээлэл ачаалж чадсангүй</h4><p>${escapeHTML(error.message || 'Дахин ачаална уу.')}</p><button class="quiz-action-button" data-quiz-refresh>Дахин ачаалах</button></div>`);
      $('[data-quiz-refresh]', panel)?.addEventListener('click', () => refreshMemberState().catch((e) => showPanel(`<div class="quiz-panel-message"><h4>Алдаа гарлаа</h4><p>${escapeHTML(e.message)}</p></div>`)));
    }
    const { data } = db.auth.onAuthStateChange(() => {
      window.setTimeout(() => refreshMemberState().catch((error) => console.warn('Quiz auth refresh:', error)), 0);
    });
    authSubscription = data?.subscription;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopTimer();
    else if (game && !game.locked && !game.submitting) {
      // Timer restarts from the preserved remaining value when the tab becomes visible.
      const timer = panel.querySelector('[data-timer]');
      if (timer && !timerId) {
        timerId = window.setInterval(() => {
          if (!game || game.locked) return;
          game.remaining -= 1;
          const current = panel.querySelector('[data-timer]');
          if (current) { current.textContent = `${game.remaining} сек`; current.classList.toggle('is-low', game.remaining <= 5); }
          if (game.remaining <= 0) chooseAnswer('');
        }, 1000);
      }
    }
  });

  const launchButton = $('#quizLaunch');
  const closeButton = $('#quizModalClose');
  launchButton?.addEventListener('click', () => {
    if (quizModal && !quizModal.open) quizModal.showModal();
  });
  closeButton?.addEventListener('click', () => quizModal?.close());
  quizModal?.addEventListener('click', (event) => {
    if (event.target === quizModal) quizModal.close();
  });
  quizModal?.addEventListener('close', () => {
    stopTimer();
    if (!game?.submitting) {
      game = null;
      if (panel) { panel.hidden = true; panel.innerHTML = ''; }
    }
  });

  window.addEventListener('beforeunload', () => { stopTimer(); authSubscription?.unsubscribe?.(); });
  renderCategoryCards();
  init();
})();
