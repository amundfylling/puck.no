(function () {
  'use strict';

  // Both the query and the texts are folded, so a search finds a move however
  // it is spelled: «lillstovel» = «Lillstøvel», «pasning» = the «passning» used
  // in many descriptions, and British «centre» = «center».
  const normalize = (value) =>
    value
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLocaleLowerCase()
      .replaceAll('ø', 'o')
      .replaceAll('æ', 'ae')
      .replaceAll('centre', 'center')
      .replace(/(\p{L})\1+/gu, '$1')
      .trim();

  function initCatalogue(root) {
    const search = root.querySelector('[data-trick-search]');
    const illustrated = root.querySelector('[data-illustrated]');
    const items = Array.from(root.querySelectorAll('[data-trick-item]'));
    const count = root.querySelector('[data-result-count]');
    const label = root.querySelector('[data-result-label]');
    const empty = root.querySelector('[data-empty-state]');
    const clearButtons = Array.from(root.querySelectorAll('[data-clear-filters]'));
    const playerButtons = Array.from(root.querySelectorAll('[data-player]'));
    const difficultyButtons = Array.from(root.querySelectorAll('button[data-difficulty]'));
    if (!search || !count || !label || !empty || items.length === 0) return;

    const params = new URLSearchParams(window.location.search);
    const state = {
      player: playerButtons.some((button) => button.dataset.player === params.get('player'))
        ? params.get('player')
        : 'all',
      difficulty: difficultyButtons.some((button) => button.dataset.difficulty === params.get('difficulty'))
        ? params.get('difficulty')
        : 'all',
    };
    illustrated.checked = params.get('illustrated') === '1';
    search.value = params.get('q') || '';

    function syncPressed(buttons, key) {
      buttons.forEach((button) => {
        button.setAttribute('aria-pressed', button.dataset[key] === state[key] ? 'true' : 'false');
      });
    }

    function syncUrl() {
      const next = new URLSearchParams();
      const query = search.value.trim();
      if (query) next.set('q', query);
      if (state.player !== 'all') next.set('player', state.player);
      if (state.difficulty !== 'all') next.set('difficulty', state.difficulty);
      if (illustrated.checked) next.set('illustrated', '1');
      const queryString = next.toString();
      for (const item of items) {
        if (!item.hidden) item.querySelector('a').search = queryString || 'from=catalogue';
      }
      history.replaceState(history.state, '', `${window.location.pathname}${queryString ? `?${queryString}` : ''}${window.location.hash}`);
    }

    function filter() {
      const query = normalize(search.value);
      let visible = 0;

      items.forEach((item) => {
        const matchesSearch = !query || normalize(item.dataset.search || '').includes(query);
        const matchesPlayer = state.player === 'all' || (item.dataset.players || '').split(' ').includes(state.player);
        const matchesDifficulty = state.difficulty === 'all' || item.dataset.difficulty === state.difficulty;
        const matchesIllustration = !illustrated.checked || item.hasAttribute('data-has-illustration');
        item.hidden = !(matchesSearch && matchesPlayer && matchesDifficulty && matchesIllustration);
        if (!item.hidden) visible += 1;
      });

      count.textContent = String(visible);
      label.textContent = visible === 1 ? label.dataset.one : label.dataset.many;
      empty.classList.toggle('hidden', visible !== 0);
      const filtered = Boolean(query) || illustrated.checked || state.player !== 'all' || state.difficulty !== 'all';
      clearButtons[0].classList.toggle('hidden', !filtered);
      clearButtons[0].classList.toggle('inline-flex', filtered);
      syncUrl();
    }

    illustrated.addEventListener('change', filter);
    let searchTimer;
    search.addEventListener('input', () => {
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(filter, 120);
    });

    playerButtons.forEach((button) => {
      button.addEventListener('click', () => {
        state.player = button.dataset.player;
        syncPressed(playerButtons, 'player');
        filter();
      });
    });

    difficultyButtons.forEach((button) => {
      button.addEventListener('click', () => {
        state.difficulty = button.dataset.difficulty;
        syncPressed(difficultyButtons, 'difficulty');
        filter();
      });
    });

    clearButtons.forEach((button) => {
      button.addEventListener('click', () => {
        search.value = '';
        illustrated.checked = false;
        state.player = 'all';
        state.difficulty = 'all';
        syncPressed(playerButtons, 'player');
        syncPressed(difficultyButtons, 'difficulty');
        filter();
        search.focus();
      });
    });

    syncPressed(playerButtons, 'player');
    syncPressed(difficultyButtons, 'difficulty');
    filter();

    // Preserve the clicked move for browser Back, including a bfcache restore.
    root.addEventListener('click', (event) => {
      const item = event.target.closest('[data-trick-item]');
      if (item) history.replaceState({ ...history.state, move: item.id }, '');
    });
    window.addEventListener('pageshow', () => {
      const item = items.find((candidate) => !candidate.hidden && (
        history.state?.move ? candidate.id === history.state.move : candidate.matches(':target')
      ));
      if (item) item.querySelector('a').focus({ preventScroll: true });
    });
  }

  function init() {
    document.querySelectorAll('[data-trick-catalogue]').forEach(initCatalogue);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
