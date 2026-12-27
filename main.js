/* Антоан Стойков, личен сайт. Чист JavaScript, без библиотеки.

   Всяка сцена (.world) е сглобена от пластове на различна дълбочина (data-d).
   Когато мишката или страницата се движи, близките пластове се местят повече от далечните
   и плоските картини изглеждат като макет, в който можеш да надникнеш.
   На телефон се движи само Антоан: за повече пластове паметта на видеокартата не стига. */

(function () {
  'use strict';

  /* ── Помощни ── */
  const root = document.documentElement;
  const $ = (selector, el) => (el || document).querySelector(selector);
  const $$ = (selector, el) => [...(el || document).querySelectorAll(selector)];
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');          // човекът е поискал по-малко движение
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');       // има истинска мишка, не пръст
  const pinned = matchMedia('(min-width: 900px) and (min-aspect-ratio: 13/10)');   // първата сцена стои на място, както в style.css


  /* ── Език ──
     Текстовете стоят двойно в HTML и CSS показва само единия.
     Атрибутите (alt, href, src) не могат да стоят двойно, затова английският им е в data-en-… */
  const TITLES = { bg: 'Антоан Стойков – Java разработчик', en: 'Antoan Stoykov – Java developer' };
  const ATTRIBUTES = { alt: 'data-en-alt', href: 'data-en-href', src: 'data-en-src', 'aria-label': 'data-en-label' };
  const video = $('.screen video');

  const translated = Object.entries(ATTRIBUTES).flatMap(([name, source]) =>
    $$(`[${source}]`)
      .filter(el => el !== video)
      .map(el => ({ el, name, bg: el.getAttribute(name) || '', en: el.getAttribute(source) })));

  function setLang(lang) {
    root.lang = root.dataset.lang = lang;
    document.title = TITLES[lang];
    for (const t of translated) {
      if (t.el.getAttribute(t.name) !== t[lang]) t.el.setAttribute(t.name, t[lang]);
    }
    if (video.paused) {
      video.src = video.dataset[lang + 'Src'];
      $('.screen').classList.remove('on');
    }
    try { localStorage.setItem('lang', lang); } catch (e) { /* частен прозорец: просто не се помни */ }
  }

  $('[data-lang-switch]').addEventListener('click', () => setLang(root.dataset.lang === 'en' ? 'bg' : 'en'));
  setLang(root.dataset.lang);


  /* ── Сняг: малките снежинки са по-далеч и падат по-бавно ── */
  class Snow {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.share = canvas.hasAttribute('data-few') ? .35 : 1;
      this.resize();
    }

    resize() {
      const density = Math.min(devicePixelRatio || 1, 1.5), { clientWidth, clientHeight } = this.canvas;
      if (clientWidth === this.w && clientHeight === this.h) return;   // на телефон само се е скрила адресната лента
      this.w = clientWidth;
      this.h = clientHeight;
      this.canvas.width = this.w * density;
      this.canvas.height = this.h * density;
      this.ctx.setTransform(density, 0, 0, density, 0, 0);
      const count = Math.round(Math.min(230, this.w * this.h / 5600) * this.share);
      this.flakes = Array.from({ length: count }, () => this.flake());
    }

    flake() {
      const near = Math.pow(Math.random(), 2.2);     // 0 = далеч, 1 = пред носа ти; повечето са далеч
      return {
        x: Math.random() * this.w,
        y: Math.random() * this.h,
        near,
        radius: .8 + near * 3.6,
        speed: 16 + near * 64,
        sway: Math.random() * Math.PI * 2,
        alpha: .85 - near * .4
      };
    }

    draw(time, dt, lookX) {
      const { ctx, w, h } = this;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      for (const f of this.flakes) {
        f.y += f.speed * dt;
        f.x += Math.sin(time * .7 + f.sway) * (6 + f.near * 12) * dt;
        if (f.y > h + 6) { f.y = -6; f.x = Math.random() * w; }     // излезе отдолу, влиза отгоре
        const x = ((f.x - lookX * (8 + f.near * 46)) % w + w) % w;
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawStars(canvas) {
    const density = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });   // неподвижна картина, без собствен пласт
    canvas.width = w * density;
    canvas.height = h * density;
    ctx.scale(density, density);
    ctx.fillStyle = '#fff4e6';
    let seed = 77;                                   // едно и също число дава едно и също небе всеки път
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < w * h / 6500; i++) {
      ctx.globalAlpha = .25 + random() * .75;
      ctx.beginPath();
      ctx.arc(random() * w, Math.pow(random(), 1.4) * h * .62, .5 + random() * random() * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }


  /* ── Сцена с дълбочина ── */
  const look = { x: 0, y: 0 };      // накъде сочи мишката, от -1 до 1

  // Няколко вълни с различна скорост, за да не личи, че пламъкът се повтаря.
  const flame = (time, shift) =>
    .86 + .07 * Math.sin(time * 7.3 + shift) + .05 * Math.sin(time * 12.1 + shift * 2) + .04 * Math.sin(time * 23.7 + shift * 3);

  class World {
    constructor(el) {
      this.el = el;
      this.isHero = el.classList.contains('hero');
      this.layers = $$(mouse.matches ? '[data-d]' : '.z-giant', el).map(node => ({ node, depth: Number(node.dataset.d) }));
      this.lamps = $$(mouse.matches || el.classList.contains('room') ? '[data-lamp]' : 'none', el).map((node, i) => ({ node, shift: i * 2.4 }));
      this.snow = $('.snow', el) ? new Snow($('.snow', el)) : null;
      this.x = 0;                   // накъде гледа камерата сега
      this.y = 0;
      this.near = false;            // вижда ли се сцената на екрана
      this.born = 0;                // кога е нарисувана за първи път
    }

    frame(time, dt) {
      if (this.isHero && this.hideIfCovered()) return;
      this.follow(time, dt);
      if (!calm.matches) {
        this.placeLayers(time);
        for (const { node, shift } of this.lamps) node.style.opacity = flame(time, shift).toFixed(3);
      }
      if (this.snow) this.snow.draw(time, calm.matches ? 0 : dt, this.x);
    }

    // На широк екран първата сцена стои на място, докато страницата я покрива. Покрита сцена не се рисува.
    hideIfCovered() {
      const covered = pinned.matches && scrollY > this.el.offsetHeight * 1.12;
      this.el.style.visibility = covered ? 'hidden' : '';
      return covered;
    }

    // Камерата догонва мишката плавно. Без мишка (на телефон) се полюлява сама.
    follow(time, dt) {
      const sway = mouse.matches ? .14 : .6, ease = Math.min(1, dt * 4.5);
      this.x += (look.x + sway * Math.sin(time * .42) - this.x) * ease;
      this.y += (look.y + sway * .6 * Math.sin(time * .31 + 1) - this.y) * ease;
    }

    // Сърцето на 3D ефекта: колкото по-голяма е дълбочината на пласта, толкова повече се мести.
    placeLayers(time) {
      const zoom = this.isHero ? this.zoom(time) : 0;
      const box = this.el.getBoundingClientRect();
      const passed = this.isHero ? 0 : clamp((box.top + box.height / 2 - innerHeight / 2) / innerHeight, -1, 1);
      for (const { node, depth } of this.layers) {
        const x = -this.x * depth * 34;
        const y = -this.y * depth * 15 + passed * depth * 34 + zoom * (1 - depth) * 46;
        const scale = 1 + zoom * depth * .16;
        node.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      }
    }

    // При отваряне камерата се отдръпва от хижата за две секунди, при скрол влиза към нея.
    zoom(time) {
      this.born = this.born || time;
      const opening = Math.pow(1 - clamp((time - this.born) / 2.2, 0, 1), 3);
      return clamp(scrollY / innerHeight, 0, 1.2) + opening;
    }
  }

  const worlds = $$('.world').map(el => new World(el));


  /* ── Цикълът, както в игра: рисуват се само сцените, които се виждат ── */
  let last = 0, running = false;

  function tick(now) {
    const visible = worlds.filter(world => world.near);
    if (!visible.length || document.hidden) { running = false; return; }
    const dt = Math.min(.05, (now - last) / 1000);     // секунди от миналия кадър
    last = now;
    visible.forEach(world => world.frame(now / 1000, dt));
    if (calm.matches) { running = false; return; }     // една спокойна картина и толкова
    requestAnimationFrame(tick);
  }

  function wake() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(tick);
  }

  const watcher = new IntersectionObserver(entries => {
    for (const entry of entries) {
      worlds.find(world => world.el === entry.target).near = entry.isIntersecting;
      entry.target.classList.toggle('near', entry.isIntersecting);
    }
    wake();
  }, { rootMargin: '10% 0px' });
  worlds.forEach(world => watcher.observe(world.el));

  document.addEventListener('visibilitychange', wake);
  if (calm.matches) addEventListener('scroll', wake, { passive: true });


  /* ── Мишката накланя света, а в нощната сцена носи и фенера ── */
  const hero = $('.hero');
  if (mouse.matches) {
    addEventListener('pointermove', e => {
      look.x = e.clientX / innerWidth * 2 - 1;
      look.y = e.clientY / innerHeight * 2 - 1;
    }, { passive: true });
    hero.addEventListener('pointermove', e => {
      const box = hero.getBoundingClientRect();
      hero.style.setProperty('--lx', e.clientX - box.left + 'px');
      hero.style.setProperty('--ly', e.clientY - box.top + 'px');
      hero.classList.add('lit');
    }, { passive: true });
    hero.addEventListener('pointerleave', () => hero.classList.remove('lit'));
  }

  const stars = $('.stars');
  drawStars(stars);
  let resizing;
  addEventListener('resize', () => {
    clearTimeout(resizing);                            // чакаме прозорецът да спре да се мени
    resizing = setTimeout(() => {
      drawStars(stars);
      worlds.forEach(world => world.snow && world.snow.resize());
      wake();
    }, 160);
  });


  /* ── Репликите се изписват буква по буква, както в играта ── */
  const LETTER_MS = 24;

  // Обвива всяка буква в невидим <span> и връща буквите подред.
  function hideLetters(line) {
    const letters = [], texts = [];
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) texts.push(walker.currentNode);
    for (const text of texts) {
      const result = document.createDocumentFragment();
      for (const part of text.data.split(/(\s+)/)) {
        if (!part.trim()) { result.append(part); continue; }
        const word = document.createElement('span');
        word.style.whiteSpace = 'nowrap';              // думата да не се чупи по средата на ред
        for (const char of part) {
          const letter = document.createElement('span');
          letter.className = 'hush';
          letter.textContent = char;
          word.append(letter);
          letters.push(letter);
        }
        result.append(word);
      }
      text.replaceWith(result);
    }
    return letters;
  }

  function type(p) {
    const line = $$(':scope > span', p).find(span => getComputedStyle(span).display !== 'none');
    const letters = hideLetters(line), start = performance.now();
    let shown = 0;
    requestAnimationFrame(function step(now) {
      const due = Math.min(letters.length, Math.floor((now - start) / LETTER_MS));
      while (shown < due) letters[shown++].classList.remove('hush');
      if (shown < letters.length) requestAnimationFrame(step);
    });
  }

  if (!calm.matches) {
    const speaker = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        speaker.unobserve(entry.target);               // всяка реплика се изписва само веднъж
        type(entry.target);
      }
    }, { threshold: .6 });
    $$('[data-type]').forEach(p => speaker.observe(p));
  }

  // Отговорите в началото се избират и с клавишите 1, 2 и 3.
  const answers = $$('[data-keys] .answers a');
  addEventListener('keydown', e => {
    const atTop = scrollY < innerHeight * .5, answer = answers[e.key - 1];
    if (atTop && answer && !e.ctrlKey && !e.metaKey && !e.altKey) answer.click();
  });


  /* ── Трейлър: до първото пускане е само картина с бутон ── */
  const screen = $('.screen');
  video.removeAttribute('controls');
  $('.play', screen).addEventListener('click', () => {
    video.setAttribute('controls', '');
    screen.classList.add('on');
    video.play();
    video.focus();
  });
  video.addEventListener('ended', () => {
    video.removeAttribute('controls');
    screen.classList.remove('on');
    video.load();
  });


  /* ── Кристалите: светнат ли и петте, вратата се отваря ── */
  const cave = $('.cave'), opened = $('.opened');
  const GEMS = ['1', '2', '3', '4', '5'], DOOR = '6';
  const light = id => $(`[data-gem="${id}"]`, cave);
  const isLit = id => light(id).classList.contains('on');

  function setGem(id, on) {
    light(id).classList.toggle('on', on);
    $(`button[data-touch="${id}"]`, cave).setAttribute('aria-pressed', on);
    const allLit = GEMS.every(isLit);
    light(DOOR).classList.toggle('on', allLit);
    opened.hidden = !allLit;
    if (allLit) opened.scrollIntoView({ block: 'nearest' });
  }

  $$('[data-touch]', cave).forEach(el => {
    const id = el.dataset.touch;
    el.addEventListener('click', () => setGem(id, !isLit(id)));
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') light(id).classList.add('peek'); });
    el.addEventListener('pointerleave', () => light(id).classList.remove('peek'));
  });
  setGem('1', true);      // Java свети от самото начало


  /* ── Копиране на имейла ── */
  $$('[data-copy]').forEach(button => {
    const label = button.innerHTML;
    button.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(button.dataset.copy); } catch (e) { return; }
      button.innerHTML = '<span class="bg">Копирано</span><span class="en" lang="en">Copied</span>';
      setTimeout(() => { button.innerHTML = label; }, 1800);
    });
  });
})();
