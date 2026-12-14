// Settings and the About / disclaimer box. Choices are remembered in this browser.
(() => {
  const $ = id => document.getElementById(id);
  const KEY = 'toolbox.settings';
  const DEFAULTS = { theme: 'light', iType: 'image/jpeg', iDpi: '150', pSize: 'a4', xMode: 'one', wMode: 'pages', hf: 'first' };
  let S = { ...DEFAULTS };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  const SHARED = { xMode: ['xMode'], wMode: ['wMode'], hf: ['xHf', 'wHf'] };
  const dark = matchMedia('(prefers-color-scheme: dark)');
  function theme() {
    document.documentElement.dataset.theme = S.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : S.theme;
  }
  dark.addEventListener('change', theme);

  // Copies the saved choices into the settings box and into the tools.
  function apply() {
    theme();
    $('sTheme').value = S.theme;
    for (const id of ['iType', 'iDpi', 'pSize']) $(id).value = $('s-' + id).value = S[id];
    for (const [key, ids] of Object.entries(SHARED)) for (const id of [...ids, 's-' + key]) $(id).value = S[key];
  }
  apply();
  // Choices that can be made both in a tool and in the settings box.
  for (const [key, ids] of Object.entries(SHARED)) {
    for (const id of [...ids, 's-' + key]) $(id).addEventListener('change', () => { S[key] = $(id).value; save(); apply(); });
  }

  $('sTheme').onchange = () => { S.theme = $('sTheme').value; save(); theme(); };
  for (const id of ['iType', 'iDpi', 'pSize']) {
    $('s-' + id).onchange = () => { S[id] = $(id).value = $('s-' + id).value; save(); };
  }
  $('theme').onclick = () => {
    S.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    save(); apply();
  };
  $('sReset').onclick = () => { S = { ...DEFAULTS }; save(); apply(); };

  const dialog = $('settings');
  const open = about => {
    $('about').open = about;
    dialog.showModal();
    if (about) $('about').scrollIntoView();
    else dialog.querySelector('.rows').scrollTop = 0;
  };
  $('settingsBtn').onclick = () => open(false);
  $('aboutBtn').onclick = () => open(true);
  $('sClose').onclick = () => dialog.close();
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
})();
