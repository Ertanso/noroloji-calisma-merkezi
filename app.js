const state = {
  topics: [],
  topicIndex: 0,
  page: 1,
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
  fetch(`summaries/topic-${String(i + 1).padStart(2, '0')}.json`)
    .then(r => r.ok ? r.json() : null)
    .then(summary => {
      state.summary = summary;
      renderDiseaseSummaries(summary);
      updatePage();
    })
    .catch(() => {
      state.summary = null;
      renderDiseaseSummaries(null);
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
  el('pageTitle').textContent = topic.title;
  const summaryPage = state.summary?.pages?.[state.page - 1];
  if (summaryPage) {
    const exam = toList(summaryPage.exam);
    const keep = toList(summaryPage.keep);
    const teaching = String(summaryPage.teaching || page?.text || 'Bu sayfa için geniş açıklama bulunamadı.');
    el('pageText').innerHTML =
      formatTeaching(teaching) +
      (exam.length ? `<div class="lesson-block"><strong>🎯 Sınavda sorulabilir</strong>${exam.map(x => `<p>• ${escapeHtml(x)}</p>`).join('')}</div>` : '') +
      (keep.length ? `<div class="lesson-block lesson-keep"><strong>📌 Bu sayfadan aklında kalması gerekenler</strong>${keep.map(x => `<p>• ${escapeHtml(x)}</p>`).join('')}</div>` : '');
  } else {
    el('pageText').textContent = page?.text || 'Bu sayfadan çıkarılabilir metin bulunamadı.';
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
      `<div class="disease-section"><strong>${names[key] || key}</strong><p>${escapeHtml(value)}</p></div>`
    ).join('');
    return `<article class="disease-card"><h3>${i + 1}. ${escapeHtml(item.title)}</h3><div class="sections">${sections}</div></article>`;
  }).join('') || '<div class="no-result">Bu konuda ayrı hastalık özeti bulunamadı.</div>';
}

function escapeHtml(value) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function toList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  return String(value).split(/\n|•/).map(s => s.trim()).filter(Boolean);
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
      .map(([key, label]) => text[key] ? `${label}: ${text[key].replace(/^(?:📌 Slaytta|📚 Textbook|⚠️ Güncel fark):?\s*/, '')}` : '')
      .filter(Boolean)
      .join('\n');
  }
  const paragraphs = String(text)
    .replace(/\n+/g, ' ')
    .split(/(?<=\.)\s+(?=(?:📌|📚|⚠️|🧠|🎯|🚨)|[A-ZİĞÜŞÖÇ])/)
    .map(part => part.trim())
    .filter(Boolean);
  return paragraphs.map(part => `<p>${escapeHtml(part)}</p>`).join('');
}

el('slideSearch').oninput = e => {
  const query = e.target.value.trim().toLocaleLowerCase('tr');
  const results = el('searchResults');
  if (query.length < 2) { results.innerHTML = ''; return; }
  const topic = state.topics[state.topicIndex];
  const matches = state.summary?.pages
    ? state.summary.pages.filter(p =>
        `${p.title} ${p.slideText} ${p.teaching} ${(p.keep || []).join(' ')}`
          .toLocaleLowerCase('tr')
          .includes(query))
    : topic.content.filter(p => p.text.toLocaleLowerCase('tr').includes(query));
  const limitedMatches = matches.slice(0, 40);
  if (!matches.length) { results.innerHTML = '<div class="no-result">Bu konuda eşleşme bulunamadı.</div>'; return; }
  results.innerHTML = limitedMatches.map(p => {
    const text = (p.text || p.teaching || p.slideText || '').replace(/\s+/g, ' ');
    const idx = text.toLocaleLowerCase('tr').indexOf(query);
    const snippet = text.slice(Math.max(0, idx - 55), Math.min(text.length, idx + 150));
    return `<button class="result" data-page="${p.n}"><strong>Sayfa ${p.n}</strong><span>…${snippet}…</span></button>`;
  }).join('');
  results.querySelectorAll('.result').forEach(b => b.onclick = () => { state.page = Number(b.dataset.page); updatePage(); document.querySelector('[data-tab="page"]').click(); });
};

const slidePrompt = `Ben tıp fakültesi öğrencisiyim ve staj sınavlarıma hazırlanıyorum. Sana hocamın ders slaytını/PDF'sini yüklediğimde bu materyali yalnızca özetlemeni istemiyorum. Slaytın her sayfasını sırasıyla, hiçbir sayfayı atlamadan bana ders anlatır gibi öğretmeni istiyorum.

Slaytta bulunan bilgileri öncelikli kabul et; kısa veya açıklamasız noktaları güvenilir temel nöroloji textbookları ve güncel kılavuzlarla tamamla.
Her sayfa için: "📄 Sayfa X — [konu]" başlığı aç. Başlıklar, maddeler, tablolar, şemalar, grafikler, tanı kriterleri, tedavi algoritmaları, laboratuvar değerleri ve görselleri tek tek ele al.
Kısa klinik bilgileri normal fizyoloji → patofizyolojik bozukluk → organ değişikliği → semptom/bulgu → tanı → tedavi zinciriyle açıkla.
Her sayfanın sonunda "📌 Bu sayfadan aklında kalması gerekenler" altında 2-5 kritik mesaj ver.
Yaklaşık 5-10 sayfada bir "🩺 Staj sınavı kontrolü" yap, 3-5 soru sor ve cevapları hemen verme.
Slayt ile ek bilgiyi ayır; tarihsel veya güncel yaklaşım farkını "⚠️ Slaytta böyle verilmiş; ancak güncel yaklaşımda..." şeklinde belirt.
İlk PDF genel yapısını değerlendir ve toplam sayfa sayısını söyle, ardından Sayfa 1'den anlatmaya başla. Tek seferde bütün PDF'yi yüzeysel biçimde bitirme; bölümler halinde ilerle ve "devam" dediğimde kaldığım sayfanın hemen sonrasından devam et.`;

const diseasePrompt = `Ben tıp fakültesi öğrencisiyim ve staj/sözlü/yazılı sınavlarıma hazırlanıyorum. Bana belirtilen nöroloji hastalığını veya konusunu tıp öğrencisinin bilmesi gereken düzeyde, ezberletmek yerine neden-sonuç ilişkisi kurarak öğret.

Öncelikle ilgili nöroloji textbook bilgilerine ve güncel güvenilir kılavuzlara dayandır. Aşağıdaki sırayı uygula:
1. Tanım
2. Etiyoloji ve risk faktörleri
3. Patofizyoloji (normal fizyolojiden başlayarak basamak basamak)
4. Hasta profili, tipik başvuru ve 2-3 cümlelik senaryo
5. Klinik bulgular ve nedenleri
6. Tanı sırası: öykü → muayene → laboratuvar → görüntüleme → spesifik testler
7. Ayırıcı tanılar ve sınav ayrım noktaları
8. Acil yaklaşım → destek tedavisi → birinci basamak tedavi → alternatif/girişim/cerrahi
9. Komplikasyonlar ve prognoz
10. ⭐ Mutlaka bil, ⚠️ Sık karıştırılır, 🎯 Sözlüde sorulabilir, 🧠 Akılda tut
11. 5 adet kolaydan zora sözlü sınav sorusu sor; cevapları benim cevaplamamı bekle.

Türkçe anlat, önemli terimleri İngilizcesiyle verebilirsin. Güncel olmayan tedavi vermez, kaynaklar arasında fark varsa belirt.`;

el('promptText').value = slidePrompt;
document.querySelectorAll('.prompt-choice button').forEach(button => {
  button.onclick = () => {
    document.querySelectorAll('.prompt-choice button').forEach(b => b.classList.remove('active'));
    button.classList.add('active');
    el('promptText').value = button.dataset.prompt === 'slides' ? slidePrompt : diseasePrompt;
  };
});

el('openPrompt').onclick = () => el('promptDialog').showModal();
el('closePrompt').onclick = () => el('promptDialog').close();
el('copyPrompt').onclick = async () => {
  await navigator.clipboard.writeText(el('promptText').value);
  el('copyPrompt').textContent = 'Kopyalandı ✓';
  setTimeout(() => el('copyPrompt').textContent = 'Promptu kopyala', 1600);
};

el('menuButton').onclick = () => { el('sidebar').classList.add('open'); el('overlay').classList.add('show'); };
el('mobileClose').onclick = closeMobile;
el('overlay').onclick = closeMobile;
function closeMobile() { el('sidebar').classList.remove('open'); el('overlay').classList.remove('show'); }
