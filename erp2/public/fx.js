// Small UI effects shared by login + dashboard: click ripple and top progress bar
(function(){
  var bar=document.createElement('div');bar.id='bar';document.body.appendChild(bar);
  window.nprog=function(){bar.classList.remove('go');void bar.offsetWidth;bar.classList.add('go');};
  document.addEventListener('pointerdown',function(e){
    var el=e.target.closest&&e.target.closest('.btn,.tile,.nav-item,.iconbtn');if(!el)return;
    var r=el.getBoundingClientRect(),s=document.createElement('span');s.className='rip';
    s.style.left=(e.clientX-r.left)+'px';s.style.top=(e.clientY-r.top)+'px';el.appendChild(s);
    setTimeout(function(){s.remove()},700);
  });
})();
