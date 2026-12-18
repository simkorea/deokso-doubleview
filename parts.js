/* 현장 부품 (_starter 공통판 — 현장에서 고치지 않는다)
 * 표시가 있는 요소가 페이지에 있을 때만, 그리고 필요한 순간에만 라이브러리를 불러온다 → 첫 화면 무게 0.
 *
 *  1) 확대 갤러리 (PhotoSwipe)   <a href="images/plan-84a.jpg" data-gallery="평면도"><img src="images/plan-84a.jpg" alt="84A 평면도" width=".." height=".."></a>
 *     같은 data-gallery 값끼리 한 묶음으로 넘겨 본다. 처음 누를 때 불러온다.
 *  2) 슬라이더 (Swiper)           <div class="swiper"><div class="swiper-wrapper"><div class="swiper-slide">..</div></div>
 *                                   <div class="swiper-pagination"></div><button class="swiper-button-prev"></button><button class="swiper-button-next"></button></div>
 *     화면 가까이 오면 불러온다. 점·화살표는 넣은 것만 켜진다.
 *  3) 360° VR (Photo Sphere Viewer) <button type="button" data-vr="images/vr/84a.jpg" data-vr-title="84A 거실">84A VR 보기</button>
 *     누를 때 불러온다. 사진은 가로:세로 2:1 파노라마(equirectangular).
 */
(() => {
  const script = document.currentScript;
  const base = new URL('./vendor/', script ? script.src : location.href).href;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = (href) => {
    if ([...document.styleSheets].some((s) => s.href === href)) return;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
  };
  const js = (src) => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('불러오기 실패: ' + src)); document.head.appendChild(s);
  });
  const fail = (e) => console.error('[parts]', e);

  /* ── 1. 확대 갤러리 ── */
  const sizeOf = (a) => new Promise((ok) => {
    const img = a.querySelector('img');
    const same = img && img.complete && img.naturalWidth && new URL(img.currentSrc || img.src, location.href).href === a.href;
    if (same) return ok({ src: a.href, width: img.naturalWidth, height: img.naturalHeight, alt: img.alt });
    const big = new Image();
    big.onload = () => ok({ src: a.href, width: big.naturalWidth, height: big.naturalHeight, alt: img ? img.alt : '' });
    big.onerror = () => ok({ src: a.href, width: 1600, height: 1200, alt: img ? img.alt : '' });
    big.src = a.href;
  });
  let PhotoSwipe;
  document.addEventListener('click', async (e) => {
    const a = e.target.closest && e.target.closest('a[data-gallery]');
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return; // 새 탭 열기는 그대로 둔다
    e.preventDefault();
    try {
      if (!PhotoSwipe) {
        css(base + 'photoswipe/photoswipe.css');
        PhotoSwipe = (await import(base + 'photoswipe/photoswipe.esm.min.js')).default;
      }
      const group = [...document.querySelectorAll('a[data-gallery]')].filter((x) => x.dataset.gallery === a.dataset.gallery);
      const items = await Promise.all(group.map(sizeOf));
      const pswp = new PhotoSwipe({
        dataSource: items, index: group.indexOf(a), bgOpacity: 0.94, wheelToZoom: true,
        secondaryZoomLevel: 2, maxZoomLevel: 4, // 평면도 글자를 읽을 만큼 확대
        showHideAnimationType: reduce ? 'none' : 'zoom',
        closeTitle: '닫기', zoomTitle: '확대', arrowPrevTitle: '이전', arrowNextTitle: '다음', errorMsg: '이미지를 불러오지 못했습니다',
      });
      pswp.on('destroy', () => a.focus());
      pswp.init();
    } catch (err) { fail(err); location.href = a.href; } // 실패하면 그림만이라도 연다
  });

  /* ── 2. 슬라이더 ── */
  const sliders = document.querySelectorAll('.swiper');
  if (sliders.length) {
    let ready;
    const load = () => ready || (ready = (css(base + 'swiper/swiper-bundle.min.css'), js(base + 'swiper/swiper-bundle.min.js')));
    const io = new IntersectionObserver((entries) => {
      entries.filter((en) => en.isIntersecting).forEach((en) => {
        io.unobserve(en.target);
        const el = en.target;
        load().then(() => {
          /* global Swiper */
          new Swiper(el, {
            speed: reduce ? 0 : 500, spaceBetween: 16, keyboard: { enabled: true },
            a11y: { prevSlideMessage: '이전', nextSlideMessage: '다음', paginationBulletMessage: '{{index}}번째로 이동' },
            ...(el.querySelector('.swiper-pagination') ? { pagination: { el: el.querySelector('.swiper-pagination'), clickable: true } } : {}),
            ...(el.querySelector('.swiper-button-next') ? { navigation: { nextEl: el.querySelector('.swiper-button-next'), prevEl: el.querySelector('.swiper-button-prev') } } : {}),
          });
        }).catch(fail); // 실패해도 슬라이드는 가로로 그대로 보인다
      });
    }, { rootMargin: '400px 0px' });
    sliders.forEach((el) => io.observe(el));
  }

  /* ── 3. 360° VR ── <head> 의 importmap 이 'three' 를 ./vendor/three/three.module.js 로 연결한다 */
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest && e.target.closest('[data-vr]');
    if (!btn) return;
    e.preventDefault();
    const box = document.createElement('div');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', btn.dataset.vrTitle || '360도 VR');
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#000';
    box.innerHTML = '<div style="position:absolute;inset:0"></div><button type="button" aria-label="VR 닫기" style="position:absolute;top:12px;right:12px;z-index:2;min-width:48px;min-height:48px;border:0;border-radius:24px;background:rgba(0,0,0,.6);color:#fff;font-size:24px;cursor:pointer">✕</button>';
    document.body.appendChild(box);
    const prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    let viewer;
    const close = () => { try { viewer && viewer.destroy(); } catch {} box.remove(); document.body.style.overflow = prevOverflow; document.removeEventListener('keydown', onKey); btn.focus(); };
    const onKey = (ev) => { if (ev.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    box.querySelector('button').addEventListener('click', close);
    box.querySelector('button').focus();
    try {
      css(base + 'photo-sphere-viewer/index.css');
      const { Viewer } = await import(base + 'photo-sphere-viewer/index.module.js');
      viewer = new Viewer({
        container: box.firstElementChild, panorama: new URL(btn.dataset.vr, location.href).href,
        caption: btn.dataset.vrTitle || '', navbar: ['zoom', 'move', 'caption', 'fullscreen'],
        loadingTxt: '불러오는 중…', lang: { zoom: '확대', zoomOut: '축소', zoomIn: '확대', moveUp: '위', moveDown: '아래', moveLeft: '왼쪽', moveRight: '오른쪽', fullscreen: '전체 화면' },
      });
      // 처음에 천천히 한 바퀴 돌려 "돌려 볼 수 있다"를 알려 준다 (움직임 줄이기 설정이면 생략)
      if (!reduce) viewer.addEventListener('ready', () => { try { viewer.animate({ yaw: '+90deg', speed: '2rpm' }); } catch {} }, { once: true });
    } catch (err) { fail(err); close(); }
  });
})();
