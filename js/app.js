// Page switching, file picking and downloading shared by all tools.
function route() {
  const id = location.hash.slice(1) || 'home';
  const sections = [...document.querySelectorAll('main > section')];
  const known = sections.some(s => s.id === id) ? id : 'home';
  sections.forEach(s => s.hidden = s.id !== known);
}
addEventListener('hashchange', route);
route();

function setupPicker(drop, input, onFiles) {
  input.onchange = () => { onFiles([...input.files]); input.value = ''; };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); onFiles([...e.dataTransfer.files]); };
}
// A file dropped outside the drop box must not replace the app.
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
