(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Prompt bank — sentences are shuffled and joined into a continuous passage.
  // ---------------------------------------------------------------------------
  const PROMPTS = [
    'The quick brown fox jumps over the lazy dog while the sun sets behind the hills.',
    'Practice does not make perfect; perfect practice makes perfect.',
    'A journey of a thousand miles begins with a single step.',
    'Coffee in one hand and confidence in the other, she opened the terminal.',
    'Good code is its own best documentation, but comments still help.',
    'The library was quiet except for the soft rustle of turning pages.',
    'Every great developer you know got there by solving problems they were unqualified to solve.',
    'Rain tapped gently against the window as the city lights flickered on.',
    'Simplicity is the soul of efficiency, and clarity is its heartbeat.',
    'Mountains do not rise without earthquakes, and growth rarely comes without discomfort.',
    'She packed her bags, checked the map twice, and caught the early train north.',
    'The best time to plant a tree was twenty years ago; the second best time is now.',
    'Debugging is twice as hard as writing the code in the first place.',
    'A warm cup of tea and a good book can fix almost any rainy afternoon.',
    'Small daily improvements over time lead to stunning results.',
    'The orchestra tuned their instruments as the audience slowly found their seats.',
    'Typing fast is useful, but typing accurately is what really saves time.',
    'Stars are only visible in darkness, so keep looking up.',
    'He wrote the first line of the novel on a napkin at a busy roadside cafe.',
    'Measure twice and cut once, because mistakes are expensive to undo.',
    'The market opened early, filled with the smell of fresh bread and spices.',
    'Curiosity is the engine of achievement and the spark of every invention.',
    'Clear goals, steady effort, and honest feedback will take you surprisingly far.',
    'Waves crashed against the rocks as seagulls circled overhead.',
  ];

  // ---------------------------------------------------------------------------
  // DOM
  // ---------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);
  const el = {
    text: $('text'), textWrap: $('textWrap'), input: $('hiddenInput'), box: $('typingBox'),
    focusHint: $('focusHint'), time: $('statTime'), wpm: $('statWpm'), acc: $('statAcc'),
    restart: $('restartBtn'), modal: $('resultModal'), resWpm: $('resWpm'), resAcc: $('resAcc'),
    resCorrect: $('resCorrect'), resKeys: $('resKeys'), resErrors: $('resErrors'),
    form: $('saveForm'), name: $('playerName'), saveBtn: $('saveBtn'), saveMsg: $('saveMsg'),
    tryAgain: $('tryAgainBtn'), lbBody: $('lbBody'), lbModeLabel: $('lbModeLabel'),
  };

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  const state = {
    mode: Number(safeGet('tsc_mode')) || 30,
    period: 'all',
    target: '',        // the passage to type
    typed: '',         // what the user has typed so far
    spans: [],         // one <span> per character
    totalKeys: 0,      // every character keystroke (not backspace)
    errors: 0,         // keystrokes that didn't match the target
    startTime: null,
    timerId: null,
    running: false,
    finished: false,
    lastSavedId: null,
  };

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------
  function safeGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } }

  function shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  let promptQueue = [];
  function nextPrompt() {
    if (!promptQueue.length) promptQueue = shuffled(PROMPTS);
    return promptQueue.pop();
  }

  function buildPassage(minChars) {
    let s = '';
    while (s.length < minChars) s += (s ? ' ' : '') + nextPrompt();
    return s;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function correctCount() {
    let n = 0;
    for (let i = 0; i < state.typed.length; i++) if (state.typed[i] === state.target[i]) n++;
    return n;
  }

  // WPM = (correct characters / 5) / minutes elapsed
  function calcWpm(elapsedSec) {
    if (elapsedSec <= 0) return 0;
    return (correctCount() / 5) / (elapsedSec / 60);
  }

  function calcAccuracy() {
    if (!state.totalKeys) return 100;
    return ((state.totalKeys - state.errors) / state.totalKeys) * 100;
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function appendChars(str) {
    const frag = document.createDocumentFragment();
    for (const ch of str) {
      const span = document.createElement('span');
      span.className = 'ch' + (ch === ' ' ? ' space' : '');
      span.textContent = ch;
      frag.appendChild(span);
      state.spans.push(span);
    }
    el.text.appendChild(frag);
  }

  function renderFrom(start, end) {
    for (let i = Math.max(0, start); i < Math.min(end, state.spans.length); i++) {
      const span = state.spans[i];
      span.classList.remove('ok', 'bad', 'cur');
      if (i < state.typed.length) span.classList.add(state.typed[i] === state.target[i] ? 'ok' : 'bad');
      else if (i === state.typed.length) span.classList.add('cur');
    }
    scrollToCaret();
  }

  function scrollToCaret() {
    const cur = state.spans[state.typed.length];
    if (!cur) return;
    const lineHeight = parseFloat(getComputedStyle(el.textWrap).lineHeight);
    // keep the active line as the 2nd visible line
    const offset = Math.max(0, cur.offsetTop - lineHeight);
    el.text.style.transform = `translateY(-${offset}px)`;
  }

  function updateLiveStats() {
    const elapsed = state.startTime ? (performance.now() - state.startTime) / 1000 : 0;
    const remaining = Math.max(0, state.mode - elapsed);
    el.time.textContent = Math.ceil(remaining);
    el.wpm.textContent = Math.round(calcWpm(elapsed));
    el.acc.textContent = Math.round(calcAccuracy()) + '%';
  }

  function highlightButtons() {
    document.querySelectorAll('.mode-btn').forEach((b) => {
      const on = Number(b.dataset.mode) === state.mode;
      b.className = 'mode-btn px-3 py-1.5 rounded-md text-sm font-semibold transition ' +
        (on ? 'bg-accent text-ink' : 'text-gray-400 hover:text-white');
    });
    document.querySelectorAll('.period-btn').forEach((b) => {
      const on = b.dataset.period === state.period;
      b.className = 'period-btn px-3 py-1.5 rounded-md text-sm font-semibold transition ' +
        (on ? 'bg-line text-white' : 'text-gray-400 hover:text-white');
    });
    el.lbModeLabel.textContent = state.mode + 's';
  }

  // ---------------------------------------------------------------------------
  // Game lifecycle
  // ---------------------------------------------------------------------------
  function resetGame() {
    clearInterval(state.timerId);
    Object.assign(state, {
      target: '', typed: '', spans: [], totalKeys: 0, errors: 0,
      startTime: null, timerId: null, running: false, finished: false,
    });
    el.text.innerHTML = '';
    el.text.style.transform = 'translateY(0)';
    el.box.classList.remove('typing');
    el.input.value = '';

    // ~ enough text for a 150 WPM typist; more is appended on demand
    const initial = buildPassage(Math.max(250, state.mode * 13));
    state.target = initial;
    appendChars(initial);
    renderFrom(0, 1);
    updateLiveStats();
    el.time.textContent = state.mode;
    focusInput();
  }

  function startGame() {
    state.running = true;
    state.startTime = performance.now();
    el.box.classList.add('typing');
    state.timerId = setInterval(() => {
      updateLiveStats();
      if ((performance.now() - state.startTime) / 1000 >= state.mode) endGame();
    }, 100);
  }

  function endGame() {
    clearInterval(state.timerId);
    state.running = false;
    state.finished = true;
    el.input.blur();

    const wpm = calcWpm(state.mode);
    const acc = calcAccuracy();
    el.time.textContent = '0';
    el.wpm.textContent = Math.round(wpm);
    el.resWpm.textContent = wpm.toFixed(1);
    el.resAcc.textContent = acc.toFixed(1) + '%';
    el.resCorrect.textContent = correctCount();
    el.resKeys.textContent = state.totalKeys;
    el.resErrors.textContent = state.errors;

    el.saveMsg.textContent = '';
    el.saveBtn.disabled = state.totalKeys === 0;
    el.name.value = safeGet('tsc_name') || '';
    el.modal.classList.replace('hidden', 'flex');
    setTimeout(() => (el.name.value ? el.saveBtn : el.name).focus(), 50);
  }

  function closeModal() {
    el.modal.classList.replace('flex', 'hidden');
  }

  // ---------------------------------------------------------------------------
  // Input handling
  // ---------------------------------------------------------------------------
  function focusInput() {
    if (state.finished) return;
    el.input.focus({ preventScroll: true });
  }

  el.input.addEventListener('input', () => {
    if (state.finished) { el.input.value = state.typed; return; }

    let value = el.input.value;
    const prevLen = state.typed.length;

    if (!state.running && value.length > 0) startGame();

    // Count new keystrokes & errors (only for characters added at the end)
    if (value.length > prevLen) {
      for (let i = prevLen; i < value.length; i++) {
        state.totalKeys++;
        if (value[i] !== state.target[i]) state.errors++;
      }
    }

    // Grow the passage before the user reaches the end
    if (value.length > state.target.length - 60) {
      const more = ' ' + buildPassage(200);
      state.target += more;
      appendChars(more);
    }

    state.typed = value;
    const from = Math.min(prevLen, value.length) - 1;
    const to = Math.max(prevLen, value.length) + 2;
    renderFrom(from, to);
    updateLiveStats();
  });

  // Block cursor movement / paste so the input always mirrors the passage
  el.input.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) e.preventDefault();
  });
  el.input.addEventListener('paste', (e) => e.preventDefault());
  el.input.addEventListener('drop', (e) => e.preventDefault());

  el.input.addEventListener('blur', () => {
    if (!state.finished) el.focusHint.classList.replace('hidden', 'flex');
  });
  el.input.addEventListener('focus', () => el.focusHint.classList.replace('flex', 'hidden'));
  el.box.addEventListener('click', focusInput);

  document.addEventListener('keydown', (e) => {
    const modalOpen = el.modal.classList.contains('flex');
    if (e.key === 'Tab' || e.key === 'Escape') {
      if (modalOpen && e.key === 'Tab') return; // allow tabbing inside the modal
      e.preventDefault();
      closeModal();
      resetGame();
      return;
    }
    if (!modalOpen && document.activeElement !== el.input && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      focusInput();
    }
  });

  // ---------------------------------------------------------------------------
  // Mode / period buttons
  // ---------------------------------------------------------------------------
  document.querySelectorAll('.mode-btn').forEach((b) => b.addEventListener('click', () => {
    state.mode = Number(b.dataset.mode);
    safeSet('tsc_mode', state.mode);
    highlightButtons();
    resetGame();
    loadLeaderboard();
  }));

  document.querySelectorAll('.period-btn').forEach((b) => b.addEventListener('click', () => {
    state.period = b.dataset.period;
    highlightButtons();
    loadLeaderboard();
  }));

  el.restart.addEventListener('click', resetGame);
  el.tryAgain.addEventListener('click', () => { closeModal(); resetGame(); });

  // ---------------------------------------------------------------------------
  // AJAX: save score
  // ---------------------------------------------------------------------------
  el.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = el.name.value.trim();
    if (!name) return;

    el.saveBtn.disabled = true;
    el.saveMsg.className = 'text-sm min-h-[1.25rem] text-gray-400';
    el.saveMsg.textContent = 'Saving…';

    try {
      const res = await fetch('api/save_score.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          mode: state.mode,
          correctChars: correctCount(),
          totalKeys: state.totalKeys,
          errors: state.errors,
        }),
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'Unexpected server response' }));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not save score');

      safeSet('tsc_name', name);
      state.lastSavedId = data.id;
      el.saveMsg.className = 'text-sm min-h-[1.25rem] text-emerald-400';
      el.saveMsg.textContent = `Saved! ${data.wpm} WPM — rank #${data.rank} among all ${state.mode}s runs.`;
      loadLeaderboard();
    } catch (err) {
      el.saveMsg.className = 'text-sm min-h-[1.25rem] text-red-400';
      el.saveMsg.textContent = err.message;
      el.saveBtn.disabled = false;
    }
  });

  // ---------------------------------------------------------------------------
  // AJAX: leaderboard
  // ---------------------------------------------------------------------------
  async function loadLeaderboard() {
    el.lbBody.innerHTML = rowMessage('Loading…');
    try {
      const params = new URLSearchParams({ mode: state.mode, period: state.period, limit: 20 });
      const res = await fetch('api/leaderboard.php?' + params);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);

      if (!data.scores.length) {
        el.lbBody.innerHTML = rowMessage('No scores yet — be the first!');
        return;
      }

      const myName = (safeGet('tsc_name') || '').toLowerCase();
      el.lbBody.innerHTML = data.scores.map((s) => {
        const medal = ['🥇', '🥈', '🥉'][s.rank - 1] || s.rank;
        const mine = s.id === state.lastSavedId || s.player_name.toLowerCase() === myName;
        const date = new Date(s.created_at.replace(' ', 'T')).toLocaleDateString();
        return `
          <tr class="border-b border-line/60 last:border-0 ${mine ? 'bg-accent/10' : 'hover:bg-white/[.02]'}">
            <td class="px-5 py-3 text-gray-400">${medal}</td>
            <td class="px-5 py-3 font-sans font-semibold ${mine ? 'text-accent' : 'text-gray-100'}">${escapeHtml(s.player_name)}</td>
            <td class="px-5 py-3 text-right text-white">${s.wpm.toFixed(1)}</td>
            <td class="px-5 py-3 text-right text-gray-400">${s.accuracy.toFixed(1)}%</td>
            <td class="px-5 py-3 text-right text-gray-500 hidden sm:table-cell">${date}</td>
          </tr>`;
      }).join('');
    } catch (err) {
      el.lbBody.innerHTML = rowMessage('Could not load leaderboard. Is the PHP server and database running?', true);
    }
  }

  function rowMessage(msg, isError = false) {
    return `<tr><td colspan="5" class="px-5 py-8 text-center font-sans ${isError ? 'text-red-400' : 'text-gray-500'}">${escapeHtml(msg)}</td></tr>`;
  }

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  highlightButtons();
  resetGame();
  loadLeaderboard();
})();
