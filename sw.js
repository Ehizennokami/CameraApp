const CACHE='cameraapp-v1.1.2';

const SHELL=[
  './',
  './index.html',
  './style.css',
  './app.js',
  './weather.js',
  './astronomy.js',
  './camera-data.js',
  './presets.js',
  './manifest.json',
  './icon.svg',
  './apple-touch-icon.png'
];

self.addEventListener('install',e=>{

  e.waitUntil(

    caches.open(CACHE)
      .then(c=>c.addAll(SHELL))
      .then(()=>self.skipWaiting())

  );

});

self.addEventListener('activate',e=>{

  e.waitUntil(

    caches.keys()

      .then(keys=>Promise.all(

        keys.filter(
          k=>k.startsWith('cameraapp-')
          &&k!==CACHE
        ).map(
          k=>caches.delete(k)
        )

      ))

      .then(()=>self.clients.claim())

  );

});

self.addEventListener('fetch',e=>{

  if(
    e.request.method!=='GET'
    ||
    new URL(e.request.url).origin
      !==self.location.origin
  ){
    return;
  }

  const url=new URL(e.request.url);

  if(
    !url.pathname.startsWith(
      new URL(self.registration.scope).pathname
    )
  ){
    return;
  }

  if(e.request.mode==='navigate'){

    e.respondWith(

      fetch(e.request)
        .catch(()=>caches.match('./index.html'))

    );

    return;

  }

  e.respondWith(

    caches.match(e.request)
      .then(r=>r||fetch(e.request))

  );

});
