'use strict';
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
    .then(()=>navigator.serviceWorker.ready)
    .then(registration=>registration.active?.postMessage('cache-portraits'))
    .catch(()=>{}); // Private browsing can prohibit storage. The app still runs.
}
