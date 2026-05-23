const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const sources = require('./data/sources.json');

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

function normalizeKeyword(value) {
  return value.trim().toLowerCase();
}

function getAllUrls() {
  return Object.values(sources).flat();
}

function isAllowedUrl(url) {
  return getAllUrls().includes(url);
}

function serveStatic(req, res) {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);
  let filePath = decodeURIComponent(requestUrl.pathname);

  if (filePath === '/') {
    filePath = '/index.html';
  }

  const fullPath = path.normalize(path.join(PUBLIC_DIR, filePath));

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Доступ к файлу запрещен' });
    return;
  }

  fs.readFile(fullPath, (error, content) => {
    if (error) {
      sendJson(res, 404, { error: 'Файл не найден' });
      return;
    }

    const ext = path.extname(fullPath);
    res.writeHead(200, {
      'Content-Type': mimeTypes[ext] || 'application/octet-stream'
    });
    res.end(content);
  });
}

function handleUrls(req, res) {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);
  const keyword = normalizeKeyword(requestUrl.searchParams.get('keyword') || '');

  if (!keyword) {
    sendJson(res, 400, { error: 'Введите ключевое слово' });
    return;
  }

  const urls = sources[keyword];

  if (!urls) {
    sendJson(res, 404, {
      error: 'По этому ключевому слову ничего не найдено',
      keywords: Object.keys(sources)
    });
    return;
  }

  sendJson(res, 200, { keyword, urls });
}

async function handleDownload(req, res) {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);
  const targetUrl = requestUrl.searchParams.get('url') || '';

  if (!isAllowedUrl(targetUrl)) {
    sendJson(res, 400, { error: 'Этот URL отсутствует в списке сервера' });
    return;
  }

  try {
    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Educational Node.js HTTP client',
        'Accept-Encoding': 'identity'
      }
    });

    if (!response.ok) {
      sendJson(res, response.status, {
        error: `Не удалось скачать страницу. Статус: ${response.status}`
      });
      return;
    }

    const contentType = response.headers.get('content-type') || 'text/plain; charset=utf-8';
    const contentLength = response.headers.get('content-length') || '';

    res.writeHead(200, {
      'Content-Type': contentType,
      'X-Content-Length': contentLength,
      'X-Source-Url': targetUrl,
      'Cache-Control': 'no-store'
    });

    const reader = response.body.getReader();

    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      const canWrite = res.write(Buffer.from(value));

      if (!canWrite) {
        await new Promise((resolve) => res.once('drain', resolve));
      }
    }

    res.end();
  } catch (error) {
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'Ошибка при скачивании контента' });
    } else {
      res.destroy(error);
    }
  }
}

const server = http.createServer((req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);

  if (requestUrl.pathname === '/api/keywords') {
    sendJson(res, 200, { keywords: Object.keys(sources) });
    return;
  }

  if (requestUrl.pathname === '/api/urls') {
    handleUrls(req, res);
    return;
  }

  if (requestUrl.pathname === '/api/download') {
    handleDownload(req, res);
    return;
  }

  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
});
