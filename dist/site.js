const revealItems = document.querySelectorAll('[data-reveal]');
if ('IntersectionObserver' in window) {
  document.documentElement.classList.add('reveal-enabled');
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('revealed');
      reveal.unobserve(entry.target);
    }
  }, { threshold: 0.1 });
  revealItems.forEach(item => reveal.observe(item));

  const navLinks = [...document.querySelectorAll('.nav-links a')];
  const navigation = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      navLinks.forEach(link => {
        if (link.hash === '#' + entry.target.id) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }
  }, { threshold: 0.5 });
  document.querySelectorAll('.screen').forEach(section => navigation.observe(section));
}

const folders = {
  web: ['Web和APP', 'Web 管理端、移动端 App 与小程序的界面和交互设计，涵盖信息架构、操作路径与多端组件库。'],
  dashboard: ['大屏设计', '工业数据可视化大屏，涵盖图表规范、信息层级和 UI 动效。'],
  industrial: ['工控软件', '面向物联网与工业互联网的 B 端产品设计，涵盖业务场景理解、界面交互、标注交付与上线还原核对。'],
  scene: ['3D场景', '基于 Blender 的工业园区数字沙盘，展示厂房、道路流光、园区发光边界与玻璃幕墙反射。'],
};
const dialog = document.querySelector('.project-dialog');
const title = document.querySelector('#project-title');
const description = document.querySelector('#project-description');
const scene = document.querySelector('#project-scene');

document.querySelectorAll('[data-folder]').forEach(button => {
  button.addEventListener('click', () => {
    const key = button.dataset.folder;
    [title.textContent, description.textContent] = folders[key];
    scene.hidden = key !== 'scene';
    dialog.showModal();
  });
});
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});
scene.querySelector('a').addEventListener('click', () => dialog.close());
