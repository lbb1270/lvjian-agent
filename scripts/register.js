'use strict';
// Full originals remain available if a preview fails to load.
document.addEventListener('error',event=>{
  const image=event.target;
  if(image instanceof HTMLImageElement && image.getAttribute('srcset')?.startsWith('previews/images/')){
    image.removeAttribute('srcset');
  }
},true);
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
    .then(()=>navigator.serviceWorker.ready)
    .then(registration=>{
      const warm=()=>registration.active?.postMessage('cache-portraits');
      if(document.readyState==='complete')warm();
      else window.addEventListener('load',warm,{once:true});
    })
    .catch(()=>{}); // Private browsing can prohibit storage. The app still runs.
}
