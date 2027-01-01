(() => {
  const app=(window.KITCHYAR_CONFIG||{}).appUrl;
  if(app) document.querySelectorAll('[data-app]').forEach(a=>a.href=app);
  const menu=document.querySelector('#menu'),nav=document.querySelector('#nav');
  function closeMenu(){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');}
  menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',closeMenu));document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});
  const steps={plan:['assets/plan.jpg','پلان و نمای روبه‌رو'],design:['assets/design-1.jpg','طراحی سه‌بعدی پس از چیدمان هوشمند'],revision:['assets/revisions.jpg','منوی ریویژن‌های پروژه'],cut:['assets/cut.jpg','قطعات و چیدمان ورق در Cut Master']};
  const revisions=[['assets/design-1.jpg','ریویژن ۱؛ مدرن روشن'],['assets/design-2.jpg','ریویژن ۲؛ نئوکلاسیک'],['assets/design-3.jpg','ریویژن ۳؛ مدرن تیره']];
  function tabs(selector,getValue,lookup,imgSel,buttonSel,captionSel){const buttons=[...document.querySelectorAll(selector)];function select(index,focus){const b=buttons[index],info=lookup(getValue(b));buttons.forEach((x,i)=>{x.classList.toggle('active',i===index);x.setAttribute('aria-selected',String(i===index));x.tabIndex=i===index?0:-1});const img=document.querySelector(imgSel),opener=document.querySelector(buttonSel);img.src=info[0];img.alt=info[1]+'؛ تصویر واقعی کیچیار';opener.dataset.view=info[0];opener.dataset.caption=img.alt;document.querySelector(captionSel).textContent=info[1];if(focus)b.focus()}
    buttons.forEach((b,i)=>{b.addEventListener('click',()=>select(i,false));b.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(['ArrowLeft','ArrowDown'].includes(e.key)?1:-1)+buttons.length)%buttons.length;select(next,true)}})});select(0,false);}
  tabs('[data-step]',x=>x.dataset.step,x=>steps[x],'#workflow-image','#workflow-image-button','#workflow-caption');tabs('[data-rev]',x=>Number(x.dataset.rev),x=>revisions[x],'#revision-image','#revision-image-button','#revision-caption');
  const lightbox=document.querySelector('#lightbox'),photo=document.querySelector('#lightbox-image'),caption=document.querySelector('#lightbox-caption');let prior=null;
  document.querySelectorAll('[data-view]').forEach(btn=>btn.addEventListener('click',()=>{prior=btn;photo.src=btn.dataset.view;photo.alt=btn.dataset.caption||'تصویر واقعی کیچیار';caption.textContent=photo.alt;lightbox.showModal();document.querySelector('#close-lightbox').focus()}));
  document.querySelector('#close-lightbox').addEventListener('click',()=>lightbox.close());lightbox.addEventListener('click',e=>{if(e.target===lightbox)lightbox.close()});lightbox.addEventListener('close',()=>prior?.focus());
})();
