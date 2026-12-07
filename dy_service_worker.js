'use strict';

// Daily You Web offline service worker.
// 仅缓存本应用静态资源；日记/附件数据存放在浏览器数据库，不经过本 SW。

var DY_CACHE = 'dailyyou-web-v3';
var DY_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './flutter_bootstrap.js',
  './flutter.js',
  './main.dart.js',
  './favicon.png',
  './icons/Icon-192.png',
  './icons/Icon-512.png',
  './icons/Icon-maskable-192.png',
  './icons/Icon-maskable-512.png',
  './sqflite_sw.js',
  './sqlite3.wasm'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(DY_CACHE).then(function (cache) {
      return Promise.all(DY_SHELL.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () {
          // 单个可选资源失败不阻断离线壳安装。
          return null;
        });
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys
        .filter(function (key) { return key !== DY_CACHE; })
        .map(function (key) { return caches.delete(key); }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(function (response) {
        var copy = response.clone();
        caches.open(DY_CACHE).then(function (cache) {
          cache.put('./index.html', copy);
        });
        return response;
      }).catch(function () {
        return caches.match('./index.html').then(function (cached) {
          return cached || Response.error();
        });
      })
    );
    return;
  }

  // 静态资源采用网络优先，避免应用更新后被旧缓存锁住；离线时回退缓存。
  event.respondWith(
    fetch(request).then(function (response) {
      if (response && response.status === 200 && response.type === 'basic') {
        var copy = response.clone();
        caches.open(DY_CACHE).then(function (cache) {
          cache.put(request, copy);
        });
      }
      return response;
    }).catch(function () {
      return caches.match(request).then(function (cached) {
        return cached || Response.error();
      });
    })
  );
});

self.addEventListener('message', function (event) {
  if (event.data === 'DY_SKIP_WAITING') self.skipWaiting();
});
