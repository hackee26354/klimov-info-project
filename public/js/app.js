const searchForm = document.querySelector('#searchForm');
const keywordInput = document.querySelector('#keywordInput');
const keywordsHelp = document.querySelector('#keywordsHelp');
const errorBox = document.querySelector('#errorBox');
const urlsSection = document.querySelector('#urlsSection');
const urlList = document.querySelector('#urlList');
const downloadButton = document.querySelector('#downloadButton');
const progressSection = document.querySelector('#progressSection');
const progressText = document.querySelector('#progressText');
const sizeText = document.querySelector('#sizeText');
const progressBar = document.querySelector('#progressBar');
const savedList = document.querySelector('#savedList');
const clearButton = document.querySelector('#clearButton');
const contentSection = document.querySelector('#contentSection');
const selectedUrl = document.querySelector('#selectedUrl');
const contentView = document.querySelector('#contentView');

const storageKey = 'internetInfoContent';

let currentKeyword = '';
let selectedDownloadUrl = '';

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function hideError() {
  errorBox.hidden = true;
  errorBox.textContent = '';
}

function formatBytes(bytes) {
  if (!bytes) {
    return '0 Б';
  }

  if (bytes < 1024) {
    return `${bytes} Б`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} КБ`;
  }

  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}

function getSavedItems() {
  const saved = localStorage.getItem(storageKey);

  if (!saved) {
    return [];
  }

  try {
    return JSON.parse(saved);
  } catch (error) {
    localStorage.removeItem(storageKey);
    return [];
  }
}

function saveItems(items) {
  localStorage.setItem(storageKey, JSON.stringify(items));
}

function renderSavedItems() {
  const items = getSavedItems();
  savedList.innerHTML = '';

  if (items.length === 0) {
    savedList.innerHTML = '<p class="empty">Пока ничего не скачано.</p>';
    contentSection.hidden = true;
    return;
  }

  items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'saved-item';

    const text = document.createElement('div');
    text.className = 'saved-text';

    const keyword = document.createElement('strong');
    keyword.textContent = item.keyword;

    const url = document.createElement('span');
    url.textContent = item.url;

    const info = document.createElement('span');
    info.textContent = `${item.date}, ${formatBytes(item.size)}`;

    text.append(keyword, url, document.createElement('br'), info);

    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Открыть';
    button.addEventListener('click', () => showContent(item));

    row.append(text, button);
    savedList.append(row);
  });
}

function showContent(item) {
  selectedUrl.textContent = item.url;
  contentView.textContent = item.content;
  contentSection.hidden = false;
}

function setProgress(received, total) {
  if (total > 0) {
    const percent = Math.min(100, Math.round((received / total) * 100));
    progressText.textContent = `Загружено: ${percent}%`;
    sizeText.textContent = `Размер: ${formatBytes(received)} из ${formatBytes(total)}`;
    progressBar.style.width = `${percent}%`;
  } else {
    progressText.textContent = 'Загрузка...';
    sizeText.textContent = `Получено: ${formatBytes(received)}`;
    progressBar.style.width = '45%';
  }
}

function renderUrls(urls) {
  selectedDownloadUrl = '';
  downloadButton.disabled = true;
  urlList.innerHTML = '';

  urls.forEach((url, index) => {
    const label = document.createElement('label');
    label.className = 'url-item';

    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'url';
    radio.value = url;

    const text = document.createElement('div');
    text.className = 'url-text';

    const title = document.createElement('strong');
    title.textContent = `Вариант ${index + 1}`;

    const address = document.createElement('span');
    address.textContent = url;

    text.append(title, address);

    radio.addEventListener('change', () => {
      selectedDownloadUrl = url;
      downloadButton.disabled = false;
    });

    label.append(radio, text);
    urlList.append(label);
  });

  urlsSection.hidden = false;
}

async function readError(response) {
  try {
    const data = await response.json();
    return data.error || 'Произошла ошибка';
  } catch (error) {
    return 'Произошла ошибка';
  }
}

async function loadKeywords() {
  try {
    const response = await fetch('/api/keywords');

    if (!response.ok) {
      throw new Error('Не удалось загрузить ключевые слова');
    }

    const data = await response.json();
    keywordsHelp.textContent = 'Доступные ключевые слова: ';

    data.keywords.forEach((keyword) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'keyword-button';
      button.textContent = keyword;
      button.addEventListener('click', () => {
        keywordInput.value = keyword;
        searchForm.requestSubmit();
      });
      keywordsHelp.append(button);
    });
  } catch (error) {
    keywordsHelp.textContent = 'Не удалось загрузить подсказки.';
  }
}

async function findUrls(keyword) {
  hideError();
  urlsSection.hidden = true;
  progressSection.hidden = true;

  const response = await fetch(`/api/urls?keyword=${encodeURIComponent(keyword)}`);

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  const data = await response.json();
  currentKeyword = data.keyword;
  renderUrls(data.urls);
}

async function downloadSelectedUrl() {
  if (!selectedDownloadUrl) {
    showError('Выберите URL из списка');
    return;
  }

  hideError();
  progressSection.hidden = false;
  downloadButton.disabled = true;
  setProgress(0, 0);

  try {
    const response = await fetch(`/api/download?url=${encodeURIComponent(selectedDownloadUrl)}`);

    if (!response.ok) {
      throw new Error(await readError(response));
    }

    const total = Number(response.headers.get('X-Content-Length')) || 0;
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let received = 0;
    let content = '';

    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      received += value.length;
      content += decoder.decode(value, { stream: true });
      setProgress(received, total);
    }

    content += decoder.decode();
    setProgress(total || received, total || received);

    const item = {
      id: Date.now(),
      keyword: currentKeyword,
      url: selectedDownloadUrl,
      date: new Date().toLocaleString('ru-RU'),
      size: received,
      content
    };

    const items = getSavedItems();
    items.unshift(item);
    saveItems(items);
    renderSavedItems();
    showContent(item);
  } catch (error) {
    showError(error.message);
  } finally {
    downloadButton.disabled = false;
  }
}

searchForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const keyword = keywordInput.value.trim();

  if (!keyword) {
    showError('Введите ключевое слово');
    return;
  }

  try {
    await findUrls(keyword);
  } catch (error) {
    showError(error.message);
  }
});

downloadButton.addEventListener('click', downloadSelectedUrl);

clearButton.addEventListener('click', () => {
  localStorage.removeItem(storageKey);
  renderSavedItems();
});

loadKeywords();
renderSavedItems();
