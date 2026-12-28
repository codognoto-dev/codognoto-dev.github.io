/* Revision 6 — independent UI modules and deterministic scroll animation.
   The site stays readable without JS or when reduced motion is requested. */
(() => {
  'use strict';
  const root = document.documentElement;
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  root.classList.add('has-js');

  // User intent can explicitly override the device preference. Query values
  // movimento=on/off are also useful when testing a freshly downloaded build.
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const query = new URLSearchParams(location.search).get('movimento');
  let preference = ['on','off'].includes(query) ? query : 'system';
  if (preference === 'system') {
    try {
      const stored = localStorage.getItem('marcella-motion');
      if (stored === 'on' || stored === 'off') preference = stored;
    } catch (_) { /* file:// and privacy-restricted contexts still work */ }
  }
  let motionOn = preference === 'on' || (preference === 'system' && !media.matches);
  const nodes = $$('.reveal');
  const frames = $$('.editorial-frame');
  const header = $('.header');
  const progress = $('.scroll-progress');
  const sections = $$('#sobre,#cuidado,#tecnologia,#tratamentos,#consulta,#resultados,#depoimentos,#contato');
  const navLinks = $$('#nav a');
  const bookingBar = $('.mobile-booking');
  const hero = $('#inicio');
  const contact = $('#contato');
  const mobile = matchMedia('(max-width:800px)');
  const motionToggle = $('.motion-toggle');
  const motionEnable = $('.motion-enable');
  let frameRequested = false;

  // Stagger only independent siblings. Avoid nested opacity animations.
  $$('[data-stagger]').forEach(group => {
    let index=0;
    $$('.reveal', group).forEach(node => {
      if (node.closest('[data-stagger]') !== group) return;
      node.style.setProperty('--reveal-delay', Math.min(index++*102,306)+'ms');
    });
  });

  function state(node, value) {
    if (node.dataset.revealState !== value) node.dataset.revealState = value;
  }

  nodes.forEach(node => {
    node.addEventListener('animationend', event => {
      if (event.target === node &&
          (event.animationName.startsWith('enter-') || event.animationName === 'line-enter') &&
          node.dataset.revealState === 'entering') {
        state(node, 'shown');
      }
    });
  });

  function updateMotion() {
    motionOn = preference === 'on' || (preference === 'system' && !media.matches);
    root.dataset.motion = motionOn ? 'on' : 'off';
    root.dataset.motionSource = preference;
    nodes.forEach(node => state(node, motionOn ? 'pending' : 'shown'));
    motionToggle.hidden = false;
    motionToggle.textContent = motionOn ? 'Animações: ativadas' : 'Animações: desativadas';
    motionToggle.setAttribute('aria-pressed', String(motionOn));
    motionEnable.hidden = motionOn;
    requestFrame();
  }

  function chooseMotion(value) {
    preference = value;
    try { localStorage.setItem('marcella-motion', value); } catch (_) {}
    // Prevent a prior testing query from undoing the user's choice on reload.
    try {
      const url = new URL(location.href);
      url.searchParams.set('movimento', value);
      history.replaceState(null, '', url.href);
    } catch (_) {}
    updateMotion();
  }

  motionToggle.addEventListener('click', () => chooseMotion(motionOn ? 'off' : 'on'));
  motionEnable.addEventListener('click', () => chooseMotion('on'));
  media.addEventListener?.('change', () => {
    if (preference === 'system') updateMotion();
  });

  function update() {
    frameRequested = false;
    const viewport = Math.max(1, window.visualViewport?.height || innerHeight);
    const headerHeight = header.getBoundingClientRect().height;
    const bottomTrigger = viewport * .91;
    const replayMargin = 170;
    // Batch geometry reads before changing state. Geometry is rechecked on every
    // scroll frame, independently of IntersectionObserver and CSS scroll timelines.
    const transitions = [];
    if (motionOn) {
      for (const el of nodes) {
        const rect = el.getBoundingClientRect();
        const current = el.dataset.revealState;
        const focused = el.contains(document.activeElement);
        const farOutside = rect.bottom < -replayMargin || rect.top > viewport+replayMargin;
        const inView = rect.top <= bottomTrigger && rect.bottom >= headerHeight - 25;
        if (focused && current !== 'shown') transitions.push([el,'shown']);
        else if (farOutside && current !== 'pending') transitions.push([el,'pending']);
        else if (inView && current === 'pending') transitions.push([el,'entering']);
      }
    }
    const max = Math.max(1, root.scrollHeight-innerHeight);
    const heroBottom = hero.getBoundingClientRect().bottom;
    const contactTop = contact.getBoundingClientRect().top;
    const barOn = mobile.matches && heroBottom < viewport*.30 && contactTop > viewport*.54;
    let activeId = '';
    for (const section of sections) {
      const rect = section.getBoundingClientRect();
      if (rect.top <= headerHeight + viewport*.25 && rect.bottom > headerHeight + 35) activeId = section.id;
    }
    const drifts = [];
    if (motionOn) {
      for (const el of frames) {
        const r=el.getBoundingClientRect();
        if (r.bottom>-150 && r.top<viewport+150) {
          const f=(r.top+r.height/2-viewport/2)/viewport;
          drifts.push([el,Math.max(-9,Math.min(9,f*(mobile.matches?10:18)))+'px']);
        }
      }
    }
    // Paint. Only entering nodes animate; offscreen nodes may replay on return.
    transitions.forEach(([el,next]) => state(el,next));
    progress.style.transform = 'scaleX('+Math.max(0,Math.min(1,scrollY/max))+')';
    header.classList.toggle('scrolled',scrollY>16);
    if (bookingBar.classList.contains('is-visible') !== barOn) {
      bookingBar.classList.toggle('is-visible',barOn);
      bookingBar.inert=!barOn;
      bookingBar.setAttribute('aria-hidden',String(!barOn));
      document.body.classList.toggle('booking-visible',barOn);
    }
    navLinks.forEach(link=>{
      const active=link.hash === '#'+activeId;
      link.classList.toggle('active',active);
      if(active)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
    drifts.forEach(([el,drift])=>el.style.setProperty('--drift',drift));
  }
  function requestFrame() {
    if(frameRequested) return;
    frameRequested=true;
    requestAnimationFrame(update);
  }

  // Scroll events are enough by themselves. The optional observers handle
  // lazy-loaded images, changing layout and initial deep links as well.
  addEventListener('scroll', requestFrame,{passive:true});
  addEventListener('resize', requestFrame,{passive:true});
  addEventListener('load',requestFrame,{once:true});
  addEventListener('pageshow',requestFrame);
  window.visualViewport?.addEventListener('resize',requestFrame,{passive:true});
  document.addEventListener('focusin',event=>{
    const el=event.target.closest?.('.reveal');
    if(el)state(el,'shown');
  });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(requestFrame,{threshold:0,rootMargin:'0px 0px 100px 0px'});
    nodes.forEach(el=>observer.observe(el));
  }
  if ('ResizeObserver' in window) new ResizeObserver(requestFrame).observe(document.body);
  updateMotion();
  // A second safety check also covers resources that resolve after DOM ready.
  setTimeout(requestFrame,500);
  setTimeout(requestFrame,1500);

  // Each UI module is isolated from the reveal engine if it fails.
  function safeInit(name, fn) {
    try { fn(); } catch (error) { console.warn(name, error); }
  }
  safeInit('Menu',()=>{
    const toggle=$('.menu-toggle'), nav=$('#nav'), label=$('.sr-only',toggle);
    function close(){
      toggle.setAttribute('aria-expanded','false');
      nav.classList.remove('open');
      label.textContent='Abrir menu';
    }
    toggle.addEventListener('click',()=>{
      if(toggle.getAttribute('aria-expanded')==='true')return close();
      toggle.setAttribute('aria-expanded','true');
      nav.classList.add('open');
      label.textContent='Fechar menu';
    });
    nav.addEventListener('click',e=>{if(e.target.closest('a'))close()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){close();toggle.focus()}});
    document.addEventListener('click',e=>{if(!header.contains(e.target))close()});
    matchMedia('(min-width:1121px)').addEventListener?.('change',close);
  });

  safeInit('Tecnologia',()=>{
    const data=[
      ['Tricoscopia digital','A avaliação ampliada dos fios e do couro cabeludo auxilia a investigação de alterações capilares e o acompanhamento da evolução clínica.'],
      ['LEDterapia','Recurso que utiliza luz em comprimentos de onda específicos. Sua indicação e aplicação dependem do quadro clínico e da avaliação médica.'],
      ['Mesoterapia','Procedimento injetável que pode compor determinados planos terapêuticos, quando individualmente indicado e acompanhado.'],
      ['MMP','A microinfusão de medicamentos na pele é uma técnica que pode ser considerada em alguns protocolos capilares, após avaliação médica.']
    ];
    const tabs=$$('.tech-tab'),panel=$('#tech-panel'),content=$('.tech-content',panel),title=$('#tech-title'),body=$('.tech-panel-text',panel);
    let featureAnimation;
    function select(index,focus=false){
      tabs.forEach((tab,i)=>{
        const on=i===index;
        tab.classList.toggle('active',on);
        tab.setAttribute('aria-selected',String(on));
        tab.tabIndex=on?0:-1;
        $('.plus',tab).textContent=on?'−':'+';
      });
      panel.setAttribute('aria-labelledby',tabs[index].id);
      title.textContent=data[index][0];
      body.textContent=data[index][1];
      featureAnimation?.cancel();
      if(motionOn&&content.animate)featureAnimation=content.animate(
        [{opacity:.2,transform:'translateY(12px)'},{opacity:1,transform:'none'}],
        {duration:450,easing:'cubic-bezier(.16,1,.3,1)'});
      if(focus)tabs[index].focus();
      requestFrame();
    }
    tabs.forEach((tab,index)=>{
      tab.addEventListener('click',()=>select(index));
      tab.addEventListener('keydown',e=>{
        let i=index;
        if(e.key==='ArrowDown'||e.key==='ArrowRight')i=(i+1)%tabs.length;
        else if(e.key==='ArrowUp'||e.key==='ArrowLeft')i=(i+tabs.length-1)%tabs.length;
        else if(e.key==='Home')i=0;
        else if(e.key==='End')i=tabs.length-1;
        else return;
        e.preventDefault();select(i,true);
      });
    });
  });

  safeInit('Saúde capilar',()=>{
    const details=$$('.accordion details'),animations=new WeakMap();
    function setOpen(detail,open) {
      const summary=$('summary',detail),answer=$('.answer',detail);
      const running=animations.get(detail);
      const start=detail.getBoundingClientRect().height;
      if(running){running.cancel();animations.delete(detail)}
      if(!motionOn||!detail.animate){
        detail.open=open;detail.classList.remove('closing');detail.style.height='';requestFrame();return;
      }
      detail.classList.toggle('closing',!open);
      detail.open=true;
      detail.style.height='';
      const end=summary.getBoundingClientRect().height+(open?answer.getBoundingClientRect().height:0)+1;
      detail.style.height=start+'px';
      const animation=detail.animate([{height:start+'px'},{height:end+'px'}],{duration:360,easing:'cubic-bezier(.2,.7,.2,1)'});
      animations.set(detail,animation);
      animation.onfinish=()=>{
        if(animations.get(detail)!==animation)return;
        animations.delete(detail);detail.open=open;detail.classList.remove('closing');detail.style.height='';requestFrame();
      };
    }
    details.forEach(detail=>{
      $('summary',detail).addEventListener('click',event=>{
        event.preventDefault();
        const opening=!detail.open||detail.classList.contains('closing');
        if(opening)details.forEach(other=>{
          if(other!==detail&&other.open&&!other.classList.contains('closing'))setOpen(other,false);
        });
        setOpen(detail,opening);
      });
    });
  });

  safeInit('Depoimentos',()=>{
    const track=$('.review-track'),cards=$$('.testimonial-card',track),previous=$('.review-prev'),next=$('.review-next'),position=$('.review-position');
    let current=0,scrollTimer;
    function sync(){
      current=cards.reduce((best,card,i)=>Math.abs(card.offsetLeft-track.scrollLeft)<Math.abs(cards[best].offsetLeft-track.scrollLeft)?i:best,0);
      previous.disabled=current===0;
      next.disabled=current===cards.length-1;
      position.textContent=(current+1)+' de '+cards.length;
    }
    function go(index){
      index=Math.max(0,Math.min(cards.length-1,index));
      track.scrollTo({left:cards[index].offsetLeft,behavior:motionOn?'smooth':'auto'});
    }
    previous.addEventListener('click',()=>go(current-1));
    next.addEventListener('click',()=>go(current+1));
    track.addEventListener('scroll',()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(sync,65)},{passive:true});
    track.addEventListener('keydown',e=>{
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(current+(e.key==='ArrowRight'?1:-1))}
    });
    addEventListener('resize',sync,{passive:true});
    sync();
  });

  safeInit('Agendamento',()=>{
    const dialog=$('.booking-dialog');
    // Add the verified WhatsApp number (country code + DDD + number) before launch.
    const whatsappNumber='';
    const text='Olá, gostaria de informações sobre uma consulta com a Dra. Marcella.';
    const url=whatsappNumber?'https://wa.me/'+whatsappNumber+'?text='+encodeURIComponent(text):'';
    $$('.booking-trigger').forEach(button=>button.addEventListener('click',()=>{
      if(url){location.href=url;return}
      if(typeof dialog.showModal==='function')dialog.showModal();
      else dialog.setAttribute('open','');
    }));
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  });

  $('#year').textContent=new Date().getFullYear();
})();
