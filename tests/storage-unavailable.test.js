import assert from 'node:assert/strict';
import {resolveObjectURL} from 'node:buffer';
import {test} from 'node:test';

class Element extends EventTarget {
  children = [];

  append(...children) {
    this.children.push(...children);
  }

  replaceChildren() {
    this.children = [];
  }

  setAttribute() {}
  reset() {}

  click() {
    if (!this.disabled) this.dispatchEvent(new Event('click'));
  }
}

test('downloads the current ledger when browser storage is unavailable', async (t) => {
  const fields = {
    claim: 'Eight groups finished',
    source: 'Fictional workshop report',
    locator: 'Results table',
    passage: 'Eight groups submitted the exercise',
  };
  const ids = [...Object.keys(fields), 'entry', 'export', 'status', 'records', 'count', 'sample', 'show-credit'];
  const elements = Object.fromEntries(ids.map((id) => [id, new Element()]));
  const downloads = [];
  t.after(() => { delete globalThis.document; });
  globalThis.document = {
    getElementById: (id) => elements[id],
    createElement(tag) {
      const element = new Element();
      if (tag === 'a') {
        element.addEventListener('click', () => {
          downloads.push({name: element.download, blob: resolveObjectURL(element.href)});
        });
      }
      return element;
    },
  };
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('Storage access denied', 'SecurityError');
    },
  });
  t.after(() => {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  });

  await import('../site/app.js');
  assert.equal(elements.export.disabled, true);

  for (const [id, value] of Object.entries(fields)) elements[id].value = value;
  elements.entry.dispatchEvent(new Event('submit', {cancelable: true}));

  assert.match(elements.status.textContent, /storage is unavailable/i);
  assert.equal(elements.export.disabled, false);
  elements.export.click();

  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].name, 'claim-source-ledger.md');
  const markdown = await downloads[0].blob.text();
  assert.match(markdown, /^## Eight groups finished$/m);
  assert.match(markdown, /^- Source: Fictional workshop report$/m);
  assert.match(markdown, /^- Locator: Results table$/m);
  assert.match(markdown, /^> Eight groups submitted the exercise$/m);
});
