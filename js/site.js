// Page behaviour: scroll reveal, click-to-play work videos, hero video courtesy.
(function () {
  'use strict';

  // reveal
  var items = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var sibs = Array.prototype.indexOf.call(e.target.parentNode.children, e.target);
        e.target.style.transitionDelay = Math.min(sibs, 5) * 60 + 'ms';
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  // work videos: the poster button is replaced by the video on first click
  document.querySelectorAll('.work[data-video]').forEach(function (fig) {
    var btn = fig.querySelector('.play');
    btn.addEventListener('click', function () {
      document.querySelectorAll('.work video').forEach(function (v) { v.pause(); });
      var v = document.createElement('video');
      var img = btn.querySelector('img');                    // poster/ -> video/, poster-en/ -> video-en/ (English captions)
      v.src = img.getAttribute('src').replace(/poster(-en)?\/[^/]*$/, 'video$1/') + fig.dataset.video + '.mp4';
      v.poster = img.src;
      v.controls = true; v.playsInline = true; v.muted = true; v.loop = fig.dataset.video === 'metalens';
      btn.replaceWith(v);
      v.play().catch(function () {});
      v.focus();
    });
  });

  // hero video: stop for reduced motion, and while it is off screen
  var hero = document.querySelector('.hero-video');
  if (hero) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { hero.removeAttribute('autoplay'); hero.pause(); }
    else if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) hero.play().catch(function () {}); else hero.pause();
      }).observe(hero);
    }
  }
})();
