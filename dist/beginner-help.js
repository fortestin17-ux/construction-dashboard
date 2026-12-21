(function () {
  const catalogue = window.BEGINNER_GLOSSARY;
  if (!catalogue) return;

  const language = () => {
    const value = (document.documentElement.lang || 'en').toLowerCase();
    return value.startsWith('ko') ? 'ko' : value.startsWith('vi') ? 'vi' : 'en';
  };
  const pick = value => value[language()] || value.en;
  const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);

  function openGlossary(term) {
    const terms = term ? [term] : catalogue.terms;
    const backdrop = document.createElement('div');
    backdrop.className = `beginner-glossary-backdrop${term ? ' is-detail' : ' is-index'}`;
    backdrop.innerHTML = `
      <section class="beginner-glossary-panel" role="dialog" aria-modal="true">
        <div class="beginner-glossary-head">
          <div>
            <h2>${escapeHtml(term ? pick(term.name) : pick(catalogue.title))}</h2>
            <p>${escapeHtml(term ? pick(catalogue.termIntro) : pick(catalogue.intro))}</p>
          </div>
          <button class="beginner-glossary-close" type="button" aria-label="Close">×</button>
        </div>
        <div class="beginner-glossary-card-wrap">
          <div class="beginner-glossary-list">
            ${terms.map(item => `
              <article class="beginner-glossary-item">
                <b>${escapeHtml(pick(item.name))}</b>
                <p>${escapeHtml(pick(item.help))}</p>
              </article>
            `).join('')}
          </div>
        </div>
      </section>`;
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop || event.target.closest('.beginner-glossary-close')) {
        backdrop.remove();
      }
    });
    document.body.appendChild(backdrop);
    backdrop.querySelector('.beginner-glossary-close')?.focus();
  }

  function scan(root = document.body) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      const parent = node.parentElement;
      if (!parent || parent.closest('script,style,button,a,input,textarea,select,label,.beginner-glossary-backdrop') || !node.nodeValue.trim()) return;
      const text = node.nodeValue;
      const matches = [];
      catalogue.terms.forEach((term, index) => (term.aliases || []).forEach(alias => {
        const position = text.toLocaleLowerCase().indexOf(alias.toLocaleLowerCase());
        if (position >= 0) matches.push({ position, length: alias.length, index });
      }));
      if (!matches.length) return;
      matches.sort((a, b) => a.position - b.position || b.length - a.length);
      const match = matches[0];
      const fragment = document.createDocumentFragment();
      fragment.append(text.slice(0, match.position));
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'beginner-term';
      button.dataset.beginner = String(match.index);
      button.title = pick(catalogue.tap);
      button.textContent = text.slice(match.position, match.position + match.length);
      fragment.append(button, text.slice(match.position + match.length));
      node.replaceWith(fragment);
    });
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-beginner]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    openGlossary(catalogue.terms[Number(button.dataset.beginner)]);
  });

  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'beginner-glossary-launch';
  launcher.textContent = 'Aa · ' + pick(catalogue.button);
  launcher.addEventListener('click', () => openGlossary());
  document.body.appendChild(launcher);

  scan();
  new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
    if (node.nodeType === 1) scan(node);
  }))).observe(document.body, { childList: true, subtree: true });
})();
