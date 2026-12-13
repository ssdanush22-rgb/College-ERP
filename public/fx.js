// UI effects shared by login + dashboard. Purely visual: touches no data or API calls.
(function(){
  var root=document.documentElement,reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
  var bar=document.createElement('div');bar.id='bar';document.body.appendChild(bar);
  window.nprog=function(){bar.classList.remove('go');void bar.offsetWidth;bar.classList.add('go');};

  // ---- adaptive performance: weak devices get "lite" mode automatically ----
  var qs=location.search,ls=null;try{ls=localStorage.getItem('fx')}catch(e){}
  if(/[?&]lite=1/.test(qs))ls='lite';if(/[?&]full=1/.test(qs))ls='full';
  var weak=(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=2)||(navigator.deviceMemory&&navigator.deviceMemory<=2)||(navigator.connection&&navigator.connection.saveData);
  var auto=null;try{auto=sessionStorage.getItem('fxAuto')}catch(e){}
  function lite(){root.classList.add('lite');try{sessionStorage.setItem('fxAuto','lite')}catch(e){}}
  var isTouch=matchMedia('(hover:none) and (pointer:coarse)').matches;
  var isLite=ls==='lite'||(ls!=='full'&&(weak||auto==='lite'));
  if(isLite)root.classList.add('lite');
  // frame-rate probe: desktop only, if the first seconds run below ~40fps, switch to lite on the fly
  if(!isLite&&!isTouch&&innerWidth>820&&ls!=='full'&&!reduce){
    var probe=function(){var n=0,t0=0,last=0,bad=0;
      (function f(t){if(!t0){t0=t;last=t;}else{if(t-last>34)bad++;last=t;n++;}
        if(t-t0<2200)requestAnimationFrame(f);
        else if(n>20&&bad/n>.35)lite();})(performance.now());};
    if(document.readyState==='complete')setTimeout(probe,500);else addEventListener('load',function(){setTimeout(probe,500)});
  }
  document.addEventListener('visibilitychange',function(){root.classList.toggle('paused',document.hidden)});

  // ---- click ripple (desktop/hover only so mobile taps feel instant) ----
  if(!isTouch&&!reduce){
    document.addEventListener('pointerdown',function(e){
      if(root.classList.contains('lite'))return;
      var el=e.target.closest&&e.target.closest('.btn,.tile,.nav-item,.iconbtn');if(!el)return;
      var r=el.getBoundingClientRect(),s=document.createElement('span');s.className='rip';
      s.style.left=(e.clientX-r.left)+'px';s.style.top=(e.clientY-r.top)+'px';el.appendChild(s);
      setTimeout(function(){s.remove()},700);
    });
  }

  // ---- cursor glow (a moving layer, no repaint), card spotlight, hero parallax ----
  if(!reduce&&matchMedia('(hover:hover)').matches){
    var glow=document.createElement('div');glow.id='glow';document.body.appendChild(glow);
    var ticking=false,ev;
    document.addEventListener('pointermove',function(e){
      if(root.classList.contains('lite'))return;
      ev=e;if(ticking)return;ticking=true;
      requestAnimationFrame(function(){
        ticking=false;glow.style.opacity=1;
        glow.style.transform='translate3d('+ev.clientX+'px,'+ev.clientY+'px,0)';
        root.style.setProperty('--px',(ev.clientX/innerWidth-.5).toFixed(3));
        root.style.setProperty('--py',(ev.clientY/innerHeight-.5).toFixed(3));
        var c=ev.target.closest&&ev.target.closest('.card,.stat,.tile,.qa,.uc');
        if(c){var r=c.getBoundingClientRect();c.style.setProperty('--cx',(ev.clientX-r.left)+'px');c.style.setProperty('--cy',(ev.clientY-r.top)+'px');}
      });
    },{passive:true});
  }

  // ---- slow, smooth count-up for plain whole-number stats ----
  function countUp(el){
    if(el.dataset.c)return;var t=el.textContent.trim();
    if(!/^\d{1,7}$/.test(t))return;el.dataset.c=1;
    var n=+t;if(reduce||n<2||root.classList.contains('lite'))return;var t0=performance.now(),d=2600;
    (function step(now){var p=Math.min((now-t0)/d,1),e=1-Math.pow(1-p,4);
      el.textContent=Math.round(n*e);if(p<1)requestAnimationFrame(step);else el.textContent=n;})(t0);
  }
  function scan(){document.querySelectorAll('.stat b').forEach(countUp);}
  new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});scan();
})();