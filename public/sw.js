// Service worker mínimo: hace que la app se pueda instalar en el celular («Agregar a pantalla de inicio»).
// No guarda nada en caché: todo se pide en vivo, así nunca se muestra una versión vieja.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
