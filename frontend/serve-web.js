const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { createShareImageMiddleware } = require('./share-image-middleware.cjs');
const shareImage = createShareImageMiddleware();

const PORT = 3000;
const DIST_DIR = path.join(__dirname, 'dist');

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.map': 'application/json',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const server = http.createServer((req, res) => shareImage(req, res, () => {
  // Decode URI and remove query string
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  
  // Try to serve the file directly
  let filePath = path.join(DIST_DIR, urlPath);
  
  // If it's a directory, try index.html
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }
  
  // If file doesn't exist, try adding .html
  if (!fs.existsSync(filePath)) {
    const htmlPath = filePath + '.html';
    if (fs.existsSync(htmlPath)) {
      filePath = htmlPath;
    } else {
      // For SPA routing, serve root index.html
      filePath = path.join(DIST_DIR, 'index.html');
    }
  }

  if (fs.existsSync(filePath)) {
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    
    const compressible = ['.html', '.js', '.css', '.json', '.svg', '.map'].includes(ext);
    const gzip = compressible && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const cacheControl = /[\\/]_expo[\\/]static[\\/]/.test(filePath)
      ? 'public, max-age=31536000, immutable'
      : ext === '.html' ? 'no-cache' : 'public, max-age=3600';
    const headers = { 'Content-Type': contentType, 'Cache-Control': cacheControl };
    if (gzip) {
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
    }
    res.writeHead(200, headers);
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => res.destroy());
    if (gzip) stream.pipe(zlib.createGzip()).pipe(res);
    else stream.pipe(res);
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  }
}));

server.listen(PORT, '0.0.0.0', () => {
  console.log(`IntownLocal web preview running on http://0.0.0.0:${PORT}`);
});
