// Page switching, theme, file picking and downloading shared by all tools.
function route() {
  const id = location.hash.slice(1) || 'home';
  const sections = [...document.querySelectorAll('main > section')];
  const current = sections.find(s => s.id === id) || sections[0];
  sections.forEach(s => s.hidden = s !== current);
  document.getElementById('title').textContent = current.dataset.title || '';
  document.getElementById('homeBtn').hidden = current.id === 'home';
}
addEventListener('hashchange', route);
route();

(() => {
  const root = document.documentElement;
  try { root.dataset.theme = localStorage.getItem('toolbox.theme') || 'light'; } catch (e) {}
  document.getElementById('theme').onclick = () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('toolbox.theme', root.dataset.theme); } catch (e) {}
  };
})();

for (const button of document.querySelectorAll('[data-open]')) {
  button.onclick = () => document.getElementById(button.dataset.open).click();
}

// Files can be chosen with the input or dropped anywhere on the large work area.
function setupPicker(drop, input, onFiles) {
  const stage = drop.closest('.stage');
  input.onchange = () => { onFiles([...input.files]); input.value = ''; };
  stage.ondragover = e => { e.preventDefault(); stage.classList.add('over'); };
  stage.ondragleave = e => { if (!stage.contains(e.relatedTarget)) stage.classList.remove('over'); };
  stage.ondrop = e => { e.preventDefault(); stage.classList.remove('over'); onFiles([...e.dataTransfer.files]); };
}
// Hides the drop box once there is something to show.
function setFilled(element, filled) {
  element.closest('section').querySelector('.stage').classList.toggle('has', filled);
}
// A file dropped outside the work area must not replace the app.
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => e.preventDefault());

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

function loadImage(file) {
  return new Promise((done, fail) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(url); done(img); };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('Not a picture: ' + file.name)); };
    img.src = url;
  });
}
