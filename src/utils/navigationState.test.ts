import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLanguageFromLocation, shouldHideGlobalDock } from './navigationState';

test('resolveLanguageFromLocation prefers URL lang query parameter then document lang', () => {
  assert.equal(resolveLanguageFromLocation('?lang=en', 'fa'), 'en');
  assert.equal(resolveLanguageFromLocation('?lang=fa', 'en'), 'fa');
  assert.equal(resolveLanguageFromLocation('', 'en'), 'en');
  assert.equal(resolveLanguageFromLocation('', 'fa'), 'fa');
  assert.equal(resolveLanguageFromLocation('', undefined), 'fa');
});

test('shouldHideGlobalDock hides dock on simulation, studio sub-flows, and 5-artwork selection', () => {
  assert.equal(shouldHideGlobalDock('/dotgallery/dotvisionx/rug', '?view=sim', null), true);
  assert.equal(shouldHideGlobalDock('/dotgallery/dotvisionx/rug', '', { npvSim: true }), true);
  assert.equal(shouldHideGlobalDock('/dotgallery/dotvisionx/rug', '', { npvSelection: { ids: [] } }), true);
  assert.equal(shouldHideGlobalDock('/dotgallery/studio/room', '', null), true);
  assert.equal(shouldHideGlobalDock('/dotgallery/studio/compare', '', null), true);
  assert.equal(shouldHideGlobalDock('/dotgallery/studio/exhibition', '', null), true);
  assert.equal(shouldHideGlobalDock('/final-selection-test', '?step=sim', null), true);
});

test('shouldHideGlobalDock keeps dock visible on main gallery, catalog, artists, cart, and info pages', () => {
  assert.equal(shouldHideGlobalDock('/', '', null), false);
  assert.equal(shouldHideGlobalDock('/dotgallery', '?lang=en', null), false);
  assert.equal(shouldHideGlobalDock('/dotgallery/studio', '?lang=en', null), false);
  assert.equal(shouldHideGlobalDock('/dotgallery/dotvisionx/rug', '', null), false);
  assert.equal(shouldHideGlobalDock('/cart', '', null), false);
  assert.equal(shouldHideGlobalDock('/blog', '?lang=en', null), false);
});
