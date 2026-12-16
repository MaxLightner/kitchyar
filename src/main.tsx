import { installDiagnostics } from './utils/diagnostics';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

installDiagnostics();
async function boot(){
 // GitHub Pages has no custom COOP/COEP headers. A scoped service worker
 // supplies them on the next navigation before the editor is mounted.
 if(!crossOriginIsolated&&window.isSecureContext&&'serviceWorker' in navigator){
   const flag='kitchyar-packing-isolation-reload';
   try{
     const url=new URL(import.meta.env.BASE_URL+'packing-isolation-sw.js',location.origin);
     const existing=await navigator.serviceWorker.getRegistration(url.href);
     if(!existing||[existing.active,existing.waiting,existing.installing].some(w=>w?.scriptURL===url.href)){
       if(!sessionStorage.getItem(flag)){
         const ready=async()=>{
           await navigator.serviceWorker.register(url.href,{scope:import.meta.env.BASE_URL});
           if(navigator.serviceWorker.controller?.scriptURL===url.href)return true;
           return new Promise<boolean>(resolve=>{
             const timer=setTimeout(()=>{navigator.serviceWorker.removeEventListener('controllerchange',changed);resolve(false);},2200);
             const changed=()=>{if(navigator.serviceWorker.controller?.scriptURL!==url.href)return;clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',changed);resolve(true);};
             navigator.serviceWorker.addEventListener('controllerchange',changed);
             changed();
           });
         };
         const ok=await Promise.race([ready(),new Promise<boolean>(resolve=>setTimeout(()=>resolve(false),3500))]);
         if(ok){sessionStorage.setItem(flag,'1');location.reload();return;}
       }
     }
   }catch(e){console.warn('PackingSolver isolation unavailable',e);}
 }
 createRoot(document.getElementById('root')!).render(<App />);
}
void boot();
