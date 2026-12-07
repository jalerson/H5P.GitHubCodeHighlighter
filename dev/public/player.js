/* global H5PStandalone */
(async function () {
  'use strict';

  const ALL = 'todos';
  // Keep a reference: H5PStandalone is no longer reachable as a global after the first player loads.
  const Player = H5PStandalone.H5P;

  const listEl = document.getElementById('example-list');
  const playersEl = document.getElementById('players');
  const warningsEl = document.getElementById('warnings');

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'text') {
        node.textContent = value;
      }
      else {
        node.setAttribute(key, value);
      }
    }
    node.append(...children);
    return node;
  }

  function warn(message) {
    warningsEl.append(el('p', { class: 'warning', role: 'alert', text: message }));
  }

  const response = await fetch('/api/examples');
  const data = await response.json();

  const libraryFolder = `${data.library.machineName}-${data.library.majorVersion}.${data.library.minorVersion}`;
  const iconUrl = `/libraries/${libraryFolder}/icon.svg`;
  document.getElementById('library-icon').src = iconUrl;
  document.getElementById('favicon').href = iconUrl;
  document.getElementById('library-title').textContent = data.library.title;
  document.getElementById('library-version').textContent =
    `v${data.library.majorVersion}.${data.library.minorVersion}.${data.library.patchVersion}`;

  if (data.missingLibraries.length) {
    warn(`Bibliotecas ausentes: ${data.missingLibraries.join(', ')}. Execute "npm run setup" e recarregue a página.`);
  }

  const selected = decodeURIComponent(location.hash.slice(1)) || data.examples[0].id;

  const navItems = [{ id: ALL, title: 'Todos os exemplos', tag: '' }, ...data.examples];
  for (const item of navItems) {
    const link = el('a', { href: `#${item.id}` }, [
      el('span', { text: item.title }),
      item.tag ? el('span', { class: 'tag', text: item.tag }) : ''
    ]);
    if (item.id === selected) {
      link.setAttribute('aria-current', 'page');
    }
    listEl.append(el('li', {}, [link]));
  }

  const visible = selected === ALL
    ? data.examples
    : data.examples.filter((example) => example.id === selected);

  if (!visible.length) {
    warn(`Exemplo "${selected}" não encontrado.`);
  }

  for (const example of visible) {
    const containerId = `h5p-${example.id}`;
    const contentLink = el('a', { href: `/content/${example.id}/content/content.json`, target: '_blank', text: 'content.json' });
    const h5pLink = el('a', { href: `/content/${example.id}/h5p.json`, target: '_blank', text: 'h5p.json' });

    playersEl.append(el('section', { class: 'example' }, [
      el('header', {}, [
        el('h1', { text: example.title }),
        el('p', { class: 'muted' }, [
          el('code', { text: example.codeUrl }), ' · ', contentLink, ' · ', h5pLink
        ])
      ]),
      el('div', { id: containerId, class: 'h5p-host' })
    ]));

    try {
      await new Player(document.getElementById(containerId), {
        id: example.id,
        h5pJsonPath: `/content/${example.id}`,
        contentJsonPath: `/content/${example.id}/content`,
        librariesPath: '/libraries',
        frameJs: '/h5p-standalone/frame.bundle.js',
        frameCss: '/h5p-standalone/styles/h5p.css',
        frame: false,
        copyright: false,
        export: false,
        fullScreen: false
      });
    }
    catch (error) {
      console.error(error);
      warn(`Falha ao carregar "${example.title}": ${error.message || error}`);
    }
  }

  window.addEventListener('hashchange', () => location.reload());

  // Live reload: the dev server notifies when library or example files change.
  const events = new EventSource('/events');
  events.addEventListener('reload', () => location.reload());
})();
