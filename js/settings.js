// Settings and the About / disclaimer box. Choices are remembered in this browser.
(() => {
  const $ = id => document.getElementById(id);
  const KEY = 'toolbox.settings';
  const DEFAULTS = { theme: 'light', iType: 'image/jpeg', iDpi: '150', pSize: 'a4', xMode: 'one' };
  let S = { ...DEFAULTS };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  const dark = matchMedia('(prefers-color-scheme: dark)');
  function theme() {
    document.documentElement.dataset.theme = S.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : S.theme;
  }
  dark.addEventListener('change', theme);

  // Copies the saved choices into the settings box and into the tools.
  function apply() {
    theme();
    $('sTheme').value = S.theme;
    for (const id of ['iType', 'iDpi', 'pSize', 'xMode']) $(id).value = $('s-' + id).value = S[id];
  }
  apply();
  $('xMode').onchange = () => { S.xMode = $('s-xMode').value = $('xMode').value; save(); };

  $('sTheme').onchange = () => { S.theme = $('sTheme').value; save(); theme(); };
  for (const id of ['iType', 'iDpi', 'pSize', 'xMode']) {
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
