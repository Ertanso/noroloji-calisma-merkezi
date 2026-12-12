const state = {
  topics: [],
  topicIndex: 0,
  page: 1,
  summary: null,
  summaryError: null,
  completed: JSON.parse(localStorage.getItem('noroloji-completed') || '{}')
};

const cleanTitle = title => title
  .replace(/^\d+-/, '')
  .replace(/_\d{6}_\d{6}/, '')
  .replace(/s\.sunum\.s|sunu\.s|s$/i, '')
  .replace(/[_-]+/g, ' ')
  .trim();

const fixedTitles = [
  'Nörolojik Muayene ve Semiyoloji',
  'Baş Ağrıları',
  'Baş Dönmesi',
  'Epilepsi, Senkop ve Nöbet',
  'Serebrovasküler Hastalıklar',
  'Nörolojik Aciller',
  'Beyin Ölümü',
  'Medulla Spinalis Hastalıkları',
  'Multipl Skleroz',
  'Motor Nöron Hastalıkları',
  'Polinöropatiler',
  'Nöromusküler Hastalıklar',
  'Hareket Bozuklukları',
  'Parkinson Hastalığı',
  'Alzheimer Hastalığı ve Demans'
];

const el = id => document.getElementById(id);

fetch('index.json')
  .then(r => r.json())
  .then(topics => {
    state.topics = topics.map((topic, i) => ({ ...topic, title: fixedTitles[i] || cleanTitle(topic.title) }));
    renderTopics();
    const savedTopic = Number(localStorage.getItem('noroloji-topic') || 0);
    selectTopic(Number.isInteger(savedTopic) ? savedTopic : 0);
  });

function renderTopics(filter = '') {
  const list = el('topicList');
  list.innerHTML = '';
  state.topics.forEach((topic, i) => {
    if (filter && !topic.title.toLocaleLowerCase('tr').includes(filter.toLocaleLowerCase('tr'))) return;
    const button = document.createElement('button');
    button.dataset.topic = i;
    button.innerHTML = `<span class="topic-num">${i + 1}</span><span class="topic-name">${topic.title}</span>`;
    button.onclick = () => {
      selectTopic(i);
      closeMobile();
    };
    list.appendChild(button);
  });
}

function flattenText(value) {
  if (value == null) return '';
  if (Array.isArray(value)) return value.map(flattenText).join(' ');
  if (typeof value === 'object') return Object.values(value).map(flattenText).join(' ');
  return String(value);
}

function selectTopic(i) {
  state.topicIndex = i;
  const topic = state.topics[i];
  if (!topic) return;
  state.page = 1;
  localStorage.setItem('noroloji-topic', i);
  document.querySelectorAll('.topic-list button').forEach(b => b.classList.toggle('active', Number(b.dataset.topic) === i));
  el('topicNumber').textContent = `KONU ${String(i + 1).padStart(2, '0')} · ${topic.pages} SAYFA`;
  el('topicTitle').textContent = topic.title;
  el('breadcrumbTopic').textContent = topic.title;
  el('pageCount').textContent = topic.pages;
  el('downloadPdf').href = topic.file;
  state.summary = null;
  state.summaryError = null;
  renderTopicOverview(null);
  renderDiseaseSummaries(null);
  fetch(`summaries/topic-${String(i + 1).padStart(2, '0')}.json`)
    .then(r => {
      if (!r.ok) throw new Error(`Özet dosyası yüklenemedi (HTTP ${r.status}).`);
      return r.json();
    })
    .then(summary => {
      if (state.topicIndex !== i) return;
      state.summary = summary;
      renderTopicOverview(summary);
      renderDiseaseSummaries(summary);
      renderAllLessons(summary);
      updatePage();
    })
    .catch(() => {
      if (state.topicIndex !== i) return;
      state.summary = null;
      state.summaryError = 'Bu dersin hazırlanmış anlatımı yüklenemedi. İnternet bağlantısını kontrol edip sayfayı yenileyin.';
      renderDiseaseSummaries(null);
      updatePage();
    });
  updatePage();
  updateProgress();
  el('pageTab').scrollTop = 0;
}

function updatePage() {
  const topic = state.topics[state.topicIndex];
  if (!topic) return;
  state.page = Math.max(1, Math.min(topic.pages, state.page));
  el('pageInput').value = state.page;
  el('slideBadge').textContent = `Sayfa ${state.page}`;
  el('pdfFrame').src = `${topic.file}#page=${state.page}&toolbar=1&navpanes=0&view=FitH`;
  const page = topic.content[state.page - 1];
  const summaryPage = state.summary?.pages?.[state.page - 1];
  el('pageTitle').textContent = `Sayfa ${state.page} — ${summaryPage?.title || topic.title}`;
  el('topicOverview').hidden = state.page !== 1 || !state.summary;
  if (summaryPage) {
    const quiz = state.summary?.checkpointQuizzes?.find(item => Number(item.afterPage) === state.page);
    el('pageText').innerHTML = renderPageLesson(summaryPage, state.page, quiz, state.topicIndex);
  } else {
    el('pageText').textContent = state.summaryError || page?.text || 'Bu sayfadan çıkarılabilir metin bulunamadı.';
  }
  const key = `${state.topicIndex}:${state.page}`;
  el('markPage').textContent = state.completed[key] ? 'Tamamlandı ✓' : 'Tamamlandı';
  el('markPage').classList.toggle('done', !!state.completed[key]);
  localStorage.setItem(`noroloji-page-${state.topicIndex}`, state.page);
  updateProgress();
}

function updateProgress() {
  const topic = state.topics[state.topicIndex];
  if (!topic) return;
  let done = 0;
  for (let p = 1; p <= topic.pages; p++) if (state.completed[`${state.topicIndex}:${p}`]) done++;
  const pct = Math.round(done / topic.pages * 100);
  el('progressText').textContent = `${pct}%`;
  el('progressBar').style.width = `${pct}%`;
}

el('prevPage').onclick = () => { state.page--; updatePage(); };
el('nextPage').onclick = () => { state.page++; updatePage(); };
el('pageMinus').onclick = () => { state.page--; updatePage(); };
el('pagePlus').onclick = () => { state.page++; updatePage(); };
el('pageInput').onchange = e => { state.page = Number(e.target.value); updatePage(); };
el('topicSearch').oninput = e => renderTopics(e.target.value);

el('markPage').onclick = () => {
  const key = `${state.topicIndex}:${state.page}`;
  if (state.completed[key]) delete state.completed[key];
  else state.completed[key] = true;
  localStorage.setItem('noroloji-completed', JSON.stringify(state.completed));
  updatePage();
};

document.querySelectorAll('.note-tabs button').forEach(button => {
  button.onclick = () => {
    document.querySelectorAll('.note-tabs button').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    button.classList.add('active');
    const tabId = button.dataset.tab === 'page' ? 'pageTab'
      : button.dataset.tab === 'all' ? 'allTab'
      : button.dataset.tab === 'summary' ? 'summaryTab'
      : 'searchTab';
    el(tabId).classList.add('active');
  };
});

function renderDiseaseSummaries(summary) {
  const container = el('diseaseSummaries');
  if (!summary) {
    container.innerHTML = '<div class="no-result">Bu konu için ders özeti henüz yüklenemedi.</div>';
    return;
  }
  const names = {
    tanım: 'Tanım',
    etiyoloji: 'Etiyoloji ve risk faktörleri',
    patofizyoloji: 'Patofizyoloji',
    hasta: 'Hasta profili ve tipik senaryo',
    bulgular: 'Klinik bulgular',
    tanı: 'Tanı',
    ayirici: 'Ayırıcı tanı',
    tedavi: 'Tedavi',
    komplikasyon: 'Komplikasyonlar ve prognoz',
    sinav: 'Sınavda bilmem gerekenler'
  };
  container.innerHTML = (summary.diseaseSummaries || []).map((item, i) => {
    const sections = Object.entries(item.sections || {}).map(([key, value]) =>
      `<div class="disease-section"><strong>${names[key] || key}</strong>${renderMarkdown(typeof value === 'string' ? value : JSON.stringify(value))}</div>`
    ).join('');
    return `<article class="disease-card"><h3>${i + 1}. ${escapeHtml(item.title)}</h3><div class="sections">${sections}</div></article>`;
  }).join('') || '<div class="no-result">Bu konuda ayrı hastalık özeti bulunamadı.</div>';
}

function renderPageLesson(page, pageNumber, quiz, topicIndex = state.topicIndex) {
  const exam = toList(page.exam);
  const keep = toList(page.keep);
  const teaching = page.teaching || 'Bu sayfa için geniş açıklama bulunamadı.';
  const visual = renderSourceVisual(page, pageNumber, topicIndex);
  return visual +
    formatTeaching(teaching) +
    (exam.length ? `<div class="lesson-block"><strong>🎯 Sınavda sorulabilir</strong>${exam.map(x => `<p>• ${escapeHtml(x)}</p>`).join('')}</div>` : '') +
    (keep.length ? `<div class="lesson-block lesson-keep"><strong>📌 Bu sayfadan aklında kalması gerekenler</strong>${keep.map(x => `<p>• ${escapeHtml(x)}</p>`).join('')}</div>` : '') +
    renderCheckpointQuiz(quiz);
}

function renderAllLessons(summary) {
  const container = el('allLessons');
  if (!summary?.pages) {
    container.innerHTML = '<div class="no-result">Bu dersin anlatımları yükleniyor...</div>';
    return;
  }
  const topicIndex = state.topicIndex;
  container.innerHTML = summary.pages.map((page, i) => {
    const pageNumber = Number(page.n) || i + 1;
    const quiz = summary.checkpointQuizzes?.find(item => Number(item.afterPage) === pageNumber);
    return `<details class="all-lesson" data-page="${pageNumber}"><summary><span>Sayfa ${pageNumber}</span><strong>${escapeHtml(page.title || summary.topic)}</strong></summary><div class="all-lesson-content">${renderPageLesson(page, pageNumber, quiz, topicIndex)}</div></details>`;
  }).join('');
  container.querySelectorAll('.all-lesson').forEach(item => {
    item.addEventListener('toggle', () => {
      if (!item.open || state.topicIndex !== topicIndex) return;
      state.page = Number(item.dataset.page);
      updatePage();
    });
  });
}

function escapeHtml(value) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function toList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  if (typeof value === 'object') return Object.values(value).flatMap(toList);
  return String(value).split(/\n|•/).map(s => s.trim()).filter(Boolean);
}

function renderTopicOverview(summary) {
  const container = el('topicOverview');
  if (!summary) {
    container.innerHTML = '';
    container.hidden = true;
    return;
  }
  const overview = summary.overview || summary.introduction || summary.description || '';
  const plan = summary.studyPlan || summary.plan || [];
  const planRows = Array.isArray(plan)
    ? plan.map(item => Array.isArray(item)
      ? item
      : typeof item === 'string'
        ? ['', item]
        : [item.pages || item.range || '', item.topic || item.title || item.description || ''])
    : Object.entries(plan).map(([range, topic]) => [range, topic]);
  const overviewHtml = overview
    ? `<div>${renderMarkdown(typeof overview === 'string' ? overview : JSON.stringify(overview))}</div>`
    : '';
  const planHtml = planRows.length
    ? `<h3>Bu dersin çalışma planı</h3><table><thead><tr><th>Sayfalar</th><th>Konu</th></tr></thead><tbody>${planRows.map(row => `<tr><td>${escapeHtml(row[0])}</td><td>${escapeHtml(row[1])}</td></tr>`).join('')}</tbody></table>`
    : '';
  container.innerHTML = (overviewHtml || planHtml)
    ? `${overviewHtml}${planHtml}`
    : `<h3>Dersin haritası</h3><p>${escapeHtml(summary.topic)} sunumu toplam ${summary.totalPages} sayfadır. Sayfaları sırayla inceleyin; slaytın metnini, mekanizmasını ve klinik bağlantısını birlikte çalışın.</p>`;
  container.hidden = false;
}

function renderSourceVisual(page, pageNumber = state.page, topicIndex = state.topicIndex) {
  const visual = page.visual;
  if (!visual) return '';
  if (visual.type === 'flow' && Array.isArray(visual.steps)) {
    return `<figure class="source-visual flow-visual"><figcaption>${escapeHtml(visual.title || visual.description || 'Mekanizma akışı')}</figcaption><div>${visual.steps.map((step, i) => `${i ? '<span aria-hidden="true">↓</span>' : ''}<strong>${escapeHtml(step)}</strong>`).join('')}</div></figure>`;
  }
  if (visual.type === 'source' && !visual.image && !visual.src) {
    const description = visual.description || 'Kaynak slayttaki görsel açıklaması.';
    return `<figure class="source-visual"><figcaption>Kaynak görsel</figcaption><p>${escapeHtml(description)}</p></figure>`;
  }
  const topicNumber = String(topicIndex + 1).padStart(2, '0');
  const pageNumberString = String(pageNumber).padStart(3, '0');
  const src = visual.image || visual.src || `summaries/assets/topic-${topicNumber}/page-${pageNumberString}.jpg`;
  const description = typeof visual === 'string'
    ? visual
    : visual.description || visual.caption || 'Slayttaki görsel.';
  return `<figure class="source-visual"><img src="${escapeHtml(src)}" alt="${escapeHtml(description)}" loading="lazy" onerror="if(!this.dataset.fallback&&this.src.endsWith('.jpg')){this.dataset.fallback='1';this.src=this.src.slice(0,-4)+'.png'}else{this.hidden=true}"><figcaption>${escapeHtml(description)}</figcaption></figure>`;
}

function renderCheckpointQuiz(quiz) {
  if (!quiz || !Array.isArray(quiz.questions) || !quiz.questions.length) return '';
  const answers = Array.isArray(quiz.answers) ? quiz.answers : [];
  return `<section class="checkpoint-quiz"><h3>🩺 Staj sınavı kontrolü</h3><p>Önce kendin cevapla; ardından örnek yanıtı açıp kontrol et.</p>${quiz.questions.map((question, i) => `<details><summary>${escapeHtml(question)}</summary><div>${renderMarkdown(answers[i] || 'Bu sorunun yanıtı için önce sayfa anlatımını tekrar gözden geçir.')}</div></details>`).join('')}</section>`;
}

function renderMarkdown(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const blocks = [];
  let paragraph = [];
  let list = [];
  let listType = '';
  let table = [];

  const inline = value => escapeHtml(value)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  const flushParagraph = () => {
    if (paragraph.length) blocks.push(`<p>${inline(paragraph.join(' '))}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (!list.length) return;
    const tag = listType === 'ol' ? 'ol' : 'ul';
    blocks.push(`<${tag}>${list.map(item => `<li>${inline(item)}</li>`).join('')}</${tag}>`);
    list = [];
    listType = '';
  };
  const flushTable = () => {
    if (table.length < 2) { table.forEach(row => paragraph.push(row)); table = []; return; }
    const rows = table.filter(row => !/^\s*\|?[\s:|-]+\|?\s*$/.test(row));
    const cells = row => row.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
    const head = cells(rows[0] || '');
    const body = rows.slice(1).map(cells);
    blocks.push(`<table><thead><tr>${head.map(cell => `<th>${inline(cell)}</th>`).join('')}</tr></thead><tbody>${body.map(row => `<tr>${row.map(cell => `<td>${inline(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    table = [];
  };
  const flush = () => { flushParagraph(); flushList(); flushTable(); };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    if (line.startsWith('|') && line.includes('|', 1)) {
      flushParagraph(); flushList(); table.push(line); continue;
    }
    flushTable();
    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flushParagraph(); flushList();
      const level = Math.min(4, Number(heading[1].length) + 1);
      blocks.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    if (/^---+$/.test(line)) { flush(); blocks.push('<hr>'); continue; }
    const item = line.match(/^([-*]|\d+[.)])\s+(.+)$/);
    if (item) {
      flushParagraph();
      const type = /^\d/.test(item[1]) ? 'ol' : 'ul';
      if (listType && listType !== type) flushList();
      listType = type;
      list.push(item[2]);
      continue;
    }
    if (line.startsWith('> ')) {
      flushParagraph(); flushList();
      blocks.push(`<blockquote>${inline(line.slice(2))}</blockquote>`);
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return blocks.join('');
}

function formatTeaching(text) {
  if (text && typeof text === 'object') {
    const labels = [
      ['slayt', '📌 Slaytta'],
      ['dersKitabi', '📚 Textbook'],
      ['gorsel', '🖼️ Görsel/tablo'],
      ['guncelUyari', '⚠️ Güncel yaklaşım']
    ];
    text = labels
      .map(([key, label]) => text[key] ? `${label}: ${String(text[key]).replace(/^(?:📌 Slaytta|📚 Textbook|⚠️ Güncel fark):?\s*/, '')}` : '')
      .filter(Boolean)
      .join('\n');
  }
  return renderMarkdown(text);
}

el('slideSearch').oninput = e => {
  const query = e.target.value.trim().toLocaleLowerCase('tr');
  const results = el('searchResults');
  if (query.length < 2) { results.innerHTML = ''; return; }
  const topic = state.topics[state.topicIndex];
  const matches = state.summary?.pages
    ? state.summary.pages.filter(p =>
        `${p.title} ${p.slideText} ${flattenText(p.teaching)} ${flattenText(p.keep)}`
          .toLocaleLowerCase('tr')
          .includes(query))
    : topic.content.filter(p => p.text.toLocaleLowerCase('tr').includes(query));
  const limitedMatches = matches.slice(0, 40);
  if (!matches.length) { results.innerHTML = '<div class="no-result">Bu konuda eşleşme bulunamadı.</div>'; return; }
  results.innerHTML = limitedMatches.map(p => {
    const text = (p.text || flattenText(p.teaching) || p.slideText || '').replace(/\s+/g, ' ');
    const idx = text.toLocaleLowerCase('tr').indexOf(query);
    const snippet = text.slice(Math.max(0, idx - 55), Math.min(text.length, idx + 150));
    return `<button class="result" data-page="${p.n}"><strong>Sayfa ${p.n}</strong><span>…${snippet}…</span></button>`;
  }).join('');
  results.querySelectorAll('.result').forEach(b => b.onclick = () => { state.page = Number(b.dataset.page); updatePage(); document.querySelector('[data-tab="page"]').click(); });
};

el('menuButton').onclick = () => { el('sidebar').classList.add('open'); el('overlay').classList.add('show'); };
el('mobileClose').onclick = closeMobile;
el('overlay').onclick = closeMobile;
function closeMobile() { el('sidebar').classList.remove('open'); el('overlay').classList.remove('show'); }
