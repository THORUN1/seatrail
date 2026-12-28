const CACHE = 'sea-trial-v5';
const FILES = [
  './',
  './index.html',
  './styles.css',
  './forms_schema.js',
  './app.js',
  './ui.js',
  './ARES_Shipyard_Logo_Transparent.png',
  './manifest.webmanifest',
  './images/image1.png',
  './images/image2.jpeg',
  './images/image4.png',
  './images/image5.png'
];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))));
self.addEventListener('fetch', e => e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))));
