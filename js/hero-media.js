(() => {
  const placeholder = document.querySelector('.hero-video');
  const video = window.heroVideo || placeholder;
  const hero = document.getElementById('hero');
  if (!video || !hero) return;
  if (video !== placeholder) placeholder.replaceWith(video);

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  let visible = hero.getBoundingClientRect().bottom > 0;
  let ready = false;
  let failed = false;
  let blocked = false;
  let retryUsed = false;
  let playPending = false;
  let resumeRequested = false;
  let frameRequest = null;
  let scaleAnimation = null;
  let visualsReady = false;
  const optedOut = () => motion.matches || !!connection?.saveData;
  const gestures = ['pointerdown', 'keydown'];
  const removeRetry = () => gestures.forEach((event) => window.removeEventListener(event, retry));

  const markReady = () => {
    frameRequest = null;
    if (ready || failed || optedOut() || video.paused || video.readyState < 2) return;
    ready = true;
    video.classList.add('is-ready');
    performance.mark('hero:first-frame');
    window.dispatchEvent(new Event('hero:frame'));
    // Opacity belongs exclusively to frame readiness, not to the entrance animation.
    if (video.animate) {
      scaleAnimation = video.animate([{ transform: 'scale(1.06)' }, { transform: 'scale(1)' }], {
        duration: 2200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
      });
    }
  };

  const watchFrame = () => {
    if (ready || failed || optedOut() || video.paused || video.readyState < 2 || frameRequest !== null) return;
    if (video.requestVideoFrameCallback) frameRequest = video.requestVideoFrameCallback(markReady);
    else {
      // Two rendering turns after 'playing' avoid exposing an undecoded video surface.
      frameRequest = requestAnimationFrame(() => { frameRequest = requestAnimationFrame(markReady); });
    }
  };

  const cancelFrame = () => {
    if (frameRequest === null) return;
    if (video.requestVideoFrameCallback && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frameRequest);
    else cancelAnimationFrame(frameRequest);
    frameRequest = null;
  };

  const play = () => {
    if (failed || blocked || !visualsReady || optedOut() || !visible || document.hidden || !video.getAttribute('src')) return;
    if (playPending) { resumeRequested = true; return; }
    playPending = true;
    video.autoplay = true;
    Promise.resolve(video.play()).then(watchFrame).catch((error) => {
      if (error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        blocked = true;
        if (!retryUsed) gestures.forEach((event) => window.addEventListener(event, retry, { passive: true }));
      } else fail();
    }).finally(() => {
      playPending = false;
      if (resumeRequested) {
        resumeRequested = false;
        if (video.paused) play();
      }
    });
  };

  function retry(event) {
    if (!event.isTrusted || retryUsed || optedOut() || !visible || document.hidden) return;
    retryUsed = true;
    removeRetry();
    blocked = false;
    play();
  }

  function fail() {
    failed = true;
    video.pause();
    video.classList.remove('is-ready');
    cancelFrame();
    removeRetry();
    scaleAnimation?.cancel();
  }

  const syncPlayback = () => {
    if (optedOut()) {
      video.pause();
      cancelFrame();
      removeRetry();
      scaleAnimation?.cancel();
      video.classList.remove('is-ready');
      // A preference change stops an in-flight download as well as playback.
      if (video.hasAttribute('src')) {
        video.removeAttribute('src');
        video.load();
      }
      return;
    }
    if (!visible || document.hidden) {
      video.pause();
      cancelFrame();
    } else play();
  };

  const imageReady = (image) => new Promise((resolve) => {
    const done = () => {
      image.removeEventListener('load', done);
      image.removeEventListener('error', done);
      if (image.naturalWidth && image.decode) image.decode().catch(() => {}).then(resolve);
      else resolve();
    };
    if (image.complete) done();
    else {
      image.addEventListener('load', done, { once: true });
      image.addEventListener('error', done, { once: true });
    }
  });
  // Let the actual first-viewport LCP images paint before starting full video playback.
  // Metadata still starts in the head, and a failed image cannot block playback indefinitely.
  let visualDeadline;
  const firstViewportImages = Array.from(document.querySelectorAll('.hero-poster, .cloud-image'));
  Promise.race([
    Promise.all(firstViewportImages.map(imageReady)),
    new Promise((resolve) => { visualDeadline = setTimeout(resolve, Math.max(0, 4000 - performance.now())); })
  ]).then(() => {
    clearTimeout(visualDeadline);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      visualsReady = true;
      const poster = document.querySelector('.hero-poster');
      if (poster?.naturalWidth) video.poster = poster.currentSrc || poster.src;
      performance.mark('hero:visuals-ready');
      syncPlayback();
    }));
  });

  video.addEventListener('playing', watchFrame);
  video.addEventListener('loadeddata', watchFrame);
  video.addEventListener('error', fail);
  document.addEventListener('visibilitychange', syncPlayback);
  window.addEventListener('hero:source-ready', syncPlayback, { once: true });
  if (motion.addEventListener) motion.addEventListener('change', syncPlayback);
  else motion.addListener?.(syncPlayback);
  connection?.addEventListener?.('change', syncPlayback);

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.05;
      syncPlayback();
    }, { threshold: [0, 0.05] });
    observer.observe(hero);
  }
  if (video.error) fail();
  else syncPlayback();
})();
