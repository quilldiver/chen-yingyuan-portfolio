const projects = window.portfolioProjects;
const categories = { all: '全部作品', web: 'Web和APP', dashboard: '大屏设计', industrial: '工控软件', scene: '3D场景' };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const params = new URLSearchParams(location.search);
const validCategory = key => Object.hasOwn(categories, key) ? key : 'all';
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const matchesCategory = (project, category) => category === 'all' || project.categories.includes(category);
const categoryText = project => project.categories.map(key => categories[key]).join(' · ');
const detailURL = (project, category) => `./project.html?id=${encodeURIComponent(project.id)}&from=${encodeURIComponent(category)}`;
const listURL = category => `./works.html?category=${encodeURIComponent(category)}`;

// Share the same bounded pill motion between the main navigation and filters.
function attachPillMenu(container, { itemSelector, activeSelector, leading = 0, trailing = 0 }) {
  const items = [...container.querySelectorAll(itemSelector)];
  const pill = container.querySelector('.nav-pill');
  let hovered;
  let focused;
  function place(animate = false) {
    const target = hovered || focused || container.querySelector(activeSelector);
    if (!target) return;
    container.querySelector('[data-pill-target]')?.removeAttribute('data-pill-target');
    target.setAttribute('data-pill-target', '');
    const x = Math.max(leading, Math.min(target.offsetLeft, container.clientWidth - target.offsetWidth - trailing));
    const geometry = [['x', x], ['y', target.offsetTop], ['width', target.offsetWidth], ['height', target.offsetHeight]];
    // A font-weight resize notification must not cancel an already correct slide.
    if (!animate && container.hasAttribute('data-pill-ready') && geometry.every(([key,value]) => container.style.getPropertyValue('--pill-' + key) === value + 'px')) return;
    container.toggleAttribute('data-pill-motion', animate && container.hasAttribute('data-pill-ready'));
    for (const [key, value] of geometry) {
      container.style.setProperty('--pill-' + key, value + 'px');
    }
    container.setAttribute('data-pill-ready', '');
    if (!animate) pill.getBoundingClientRect();
  }
  for (const item of items) {
    item.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      hovered = item; place(true);
    });
    item.addEventListener('pointerleave', () => { hovered = null; place(true); });
    item.addEventListener('pointercancel', () => { hovered = null; place(true); });
    item.addEventListener('focus', () => { focused = item.matches(':focus-visible') ? item : null; place(true); });
    item.addEventListener('blur', () => { focused = null; place(true); });
  }
  const resize = new ResizeObserver(() => place());
  resize.observe(container);
  items.forEach(item => resize.observe(item));
  document.fonts.ready.then(() => place());
  place();
  return { refresh: place };
}
attachPillMenu(document.querySelector('.nav-links'), {
  itemSelector: '.nav-link', activeSelector: '[aria-current]', leading: 4, trailing: 10,
});

// Reuse the homepage's fade-in-up rhythm for newly rendered text.
const words = 'Segmenter' in Intl ? new Intl.Segmenter('zh-CN',{granularity:'word'}) : null;
const revealObserver = new IntersectionObserver(entries=>{
  for(const entry of entries) if(entry.isIntersecting) {entry.target.classList.add('revealed');revealObserver.unobserve(entry.target)}
},{threshold:.1});
function revealText(root=document) {
  for(const element of root.querySelectorAll('[data-reveal]:not([data-split])')) {
    element.dataset.split='';
    if(element.dataset.reveal==='group') {revealObserver.observe(element);continue}
    const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT,{acceptNode:node=>node.data.trim()?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT});
    const nodes=[]; while(walker.nextNode()) nodes.push(walker.currentNode);
    let index=0;
    for(const node of nodes) {
      const fragment=document.createDocumentFragment();
      const segments=words?Array.from(words.segment(node.data),part=>part.segment):node.data.split(/(\s+)/);
      for(const part of segments) {
        if(!part.trim()) {fragment.append(part);continue}
        const span=document.createElement('span');span.className='reveal-token';span.textContent=part;
        span.style.setProperty('--word-delay',Math.min(index++*32,480)+'ms');fragment.append(span);
      }
      node.replaceWith(fragment);
    }
    revealObserver.observe(element);
  }
}
document.documentElement.classList.add('reveal-enabled');

function cardHTML(project,category,index=0) {
  const videoCount=project.blocks.filter(block=>block.type==='video').length;
  return `<a class="project-card" href="${detailURL(project,category)}" data-project="${project.id}" aria-label="查看${project.title}">
    <span class="project-cover"><img src="${project.cover}" alt="${project.title}作品封面" width="1200" height="750" loading="${index<3?'eager':'lazy'}" decoding="async">${videoCount?`<span class="project-badge" data-reveal="group">${videoCount} 段视频</span>`:''}</span>
    <div class="project-caption"><p class="project-kind" data-reveal>${project.kind}</p><h2 data-reveal>${project.title}</h2></div></a>`;
}

if(document.body.dataset.page==='gallery') {
  const filters=document.querySelector('.filter-bar');
  const grid=document.querySelector('.gallery-grid');
  let edgeCover;
  function clearEdgeHighlight() {
    edgeCover?.removeAttribute('data-edge-lit');
    edgeCover = null;
  }
  // Delegate to the persistent grid so freshly filtered cards get the same edge light.
  grid.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') { clearEdgeHighlight(); return; }
    const card = event.target.closest?.('.project-card');
    if (!card) { clearEdgeHighlight(); return; }
    const cover = card.querySelector('.project-cover');
    if (edgeCover !== cover) { clearEdgeHighlight(); edgeCover = cover; }
    const rect = cover.getBoundingClientRect();
    cover.style.setProperty('--card-light-x', Math.max(0, Math.min(rect.width, event.clientX - rect.left)).toFixed(1) + 'px');
    cover.style.setProperty('--card-light-y', Math.max(0, Math.min(rect.height, event.clientY - rect.top)).toFixed(1) + 'px');
    cover.setAttribute('data-edge-lit', '');
  }, { passive: true });
  grid.addEventListener('pointerout', event => {
    const card = event.target.closest?.('.project-card');
    if (card && !card.contains(event.relatedTarget)) clearEdgeHighlight();
  });
  grid.addEventListener('pointerleave', clearEdgeHighlight);
  grid.addEventListener('pointercancel', clearEdgeHighlight);
  grid.addEventListener('focusin', event => {
    const card = event.target.closest?.('.project-card');
    if (!card?.matches(':focus-visible')) return;
    const cover = card.querySelector('.project-cover');
    cover.style.setProperty('--card-light-x', '50%');
    cover.style.setProperty('--card-light-y', '0px');
  });
  const menu=document.createElement('div');menu.className='filter-menu';menu.dataset.reveal='group';
  const pill=document.createElement('span');pill.className='nav-pill filter-pill';pill.setAttribute('aria-hidden','true');menu.append(pill);filters.append(menu);
  let category=validCategory(params.get('category'));
  let entrance=[];
  for(const [key,label] of Object.entries(categories)) {
    const button=document.createElement('button');button.type='button';button.className='filter-button';button.dataset.filter=key;
    button.innerHTML=`<span>${label}</span><span class="filter-count">${projects.filter(project=>matchesCategory(project,key)).length}</span>`;
    button.addEventListener('click',()=>setCategory(key,true));menu.append(button);
  }
  const filterNavigation=attachPillMenu(menu,{itemSelector:'.filter-button',activeSelector:'[aria-pressed="true"]'});
  function setCategory(next,push=false) {
    category=next;
    clearEdgeHighlight();
    entrance.forEach(animation=>animation.cancel());
    menu.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.filter===category)));
    filterNavigation.refresh(push);
    const visible=projects.filter(project=>matchesCategory(project,category));
    grid.innerHTML=visible.map((project,index)=>cardHTML(project,category,index)).join('');
    document.title=`${category==='all'?'作品集':categories[category]} · 陈英元`;
    if(push) history.pushState({category},'',listURL(category));
    revealText(grid);
    entrance=reducedMotion.matches?[]:[...grid.children].map((card,index)=>card.animate([{opacity:0,transform:'translateY(22px)'},{opacity:1,transform:'translateY(0)'}],{duration:650,delay:Math.min(index,5)*65,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'}));
  }
  window.addEventListener('popstate',()=>setCategory(validCategory(new URLSearchParams(location.search).get('category'))));
  setCategory(category);
}

if(document.body.dataset.page==='project') {
  const project=projects.find(item=>item.id===params.get('id'));
  const main=document.querySelector('#project-content');
  const from=validCategory(params.get('from'));
  if(!project) {
    document.title='未找到作品 · 陈英元';
    main.innerHTML='<div class="error-state"><h1>未找到这件作品</h1><p>可以返回作品列表，继续浏览其他项目。</p><a class="back-link" href="./works.html">返回作品列表</a></div>';
  } else {
    document.title=project.title+' · 陈英元';
    let images=[];
    function imageHTML(block,cover=false) {
      const index=images.length;images.push(block);
      return `<${cover?'div':'figure'} class="${cover?'case-cover':'artwork'}"><button type="button" data-image="${index}" aria-label="放大查看${escapeHTML(block.alt)}"><img src="${block.src}" alt="${escapeHTML(block.alt)}" width="${block.width}" height="${block.height}" loading="${cover?'eager':'lazy'}" decoding="async"></button></${cover?'div':'figure'}>`;
    }
    const first=project.blocks[0];
    const hasCover=first?.type==='image';
    const cover=hasCover?imageHTML(first,true):`<div class="case-cover"><img src="${project.cover}" alt="${project.title}封面" width="1600" height="900"></div>`;
    const imageCount=project.blocks.reduce((total,block)=>total+(block.type==='image'?1:block.type==='gallery'?block.images.length:0),0);
    const videoCount=project.blocks.filter(block=>block.type==='video').length;
    const blocks=project.blocks.slice(hasCover?1:0).map(block=>{
      if(block.type==='heading') return `<h3 class="story-section" data-reveal>${escapeHTML(block.text)}</h3>`;
      if(block.type==='image') return imageHTML(block);
      if(block.type==='gallery') return `<div class="photo-grid">${block.images.map(image=>imageHTML(image)).join('')}</div>`;
      return `<figure class="video-artwork"><video controls playsinline preload="metadata" poster="${block.poster}" width="${block.width}" height="${block.height}" aria-label="${escapeHTML(block.title)}"><source src="${block.src}" type="video/mp4">你的浏览器暂不支持视频。<a href="${block.src}">打开视频文件</a></video><figcaption data-reveal>${escapeHTML(block.title)}</figcaption></figure>`;
    }).join('');
    const siblings=projects.filter(item=>matchesCategory(item,from));
    const next=siblings[(siblings.findIndex(item=>item.id===project.id)+1)%siblings.length];
    main.innerHTML=`<nav class="breadcrumbs" aria-label="当前位置"><a href="./index.html#work">作品集</a><span aria-hidden="true">/</span><a href="${listURL(from)}">${categories[from]}</a><span aria-hidden="true">/</span><span aria-current="page">${project.title}</span></nav>
      <header class="case-intro"><div><p class="page-eyebrow" data-reveal>${categoryText(project)}</p><h1 class="case-title" data-reveal>${project.title}</h1><p class="case-type" data-reveal>${project.kind}${project.date?' · '+project.date:''}</p></div><div><p class="case-summary" data-reveal>${project.summary}</p><div class="case-tags">${project.tags.map(tag=>`<span class="case-tag" data-reveal>${tag}</span>`).join('')}</div></div></header>
      ${cover}<div class="case-story"><header class="story-heading"><h2 data-reveal>项目展示</h2><p data-reveal>${[imageCount?imageCount+' 张设计图':'',videoCount?videoCount+' 段演示视频':''].filter(Boolean).join(' · ')}</p></header>${blocks}</div>
      <footer class="case-end"><a class="back-link" href="${listURL(from)}">返回${categories[from]}</a>${next&&next.id!==project.id?`<a class="next-project" href="${detailURL(next,from)}"><small data-reveal>下一件作品</small><strong data-reveal>${next.title}</strong></a>`:''}</footer>`;
    setupLightbox(images);
    const videos=[...main.querySelectorAll('video')];
    for(const video of videos) video.addEventListener('play',()=>videos.forEach(other=>{if(other!==video)other.pause()}));
  }
}

function setupLightbox(images) {
  const dialog=document.querySelector('.image-dialog');
  const image=dialog.querySelector('img');
  const caption=dialog.querySelector('.lightbox-caption');
  const zoom=dialog.querySelector('[data-action="zoom"]');
  const stage=dialog.querySelector('.lightbox-stage');
  let current=0;
  function show(index) {
    current=(index+images.length)%images.length;
    const item=images[current];
    image.src=item.src;image.alt=item.alt;image.width=item.width;image.height=item.height;
    image.style.setProperty('--art-width',item.width+'px');
    caption.textContent=`${current+1} / ${images.length} · ${item.alt}`;
    dialog.removeAttribute('data-zoom');zoom.textContent='原尺寸';zoom.setAttribute('aria-pressed','false');stage.scrollTo(0,0);
  }
  function toggleZoom() {
    const expanded=dialog.toggleAttribute('data-zoom');zoom.textContent=expanded?'适应屏幕':'原尺寸';zoom.setAttribute('aria-pressed',String(expanded));
  }
  for(const button of document.querySelectorAll('[data-image]')) button.addEventListener('click',()=>{
    show(Number(button.dataset.image));dialog.showModal();document.body.style.overflow='hidden';
  });
  dialog.querySelector('[data-action="close"]').addEventListener('click',()=>dialog.close());
  dialog.querySelector('[data-action="previous"]').addEventListener('click',()=>show(current-1));
  dialog.querySelector('[data-action="next"]').addEventListener('click',()=>show(current+1));
  zoom.addEventListener('click',toggleZoom);image.addEventListener('click',toggleZoom);
  dialog.addEventListener('keydown',event=>{
    if(event.key==='ArrowLeft'||event.key==='ArrowRight') {event.preventDefault();show(current+(event.key==='ArrowRight'?1:-1))}
  });
  stage.addEventListener('click',event=>{if(event.target===stage)dialog.close()});
  dialog.addEventListener('close',()=>{document.body.style.removeProperty('overflow')});
}
revealText();
