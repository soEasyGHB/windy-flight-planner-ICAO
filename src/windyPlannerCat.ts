import bcast from '@windy/broadcast';
import plugins from '@windy/plugins';
import store from '@windy/store';

const LOWER_LEVEL = '250h';
const UPPER_LEVEL = '200h';
const CAT_RANGE = `${LOWER_LEVEL}-${UPPER_LEVEL}` as const;

let removeControl: (() => void) | undefined;

export async function openPlannerWithCat(plannerUrl: string, pluginName: string): Promise<void> {
  const planner = plugins.rplanner;
  if (!planner?.open) throw new Error('В этой версии Windy планировщик IFR недоступен.');

  const url = new URL(plannerUrl);
  const coords = url.pathname.slice('/route-planner/ifr/'.length);
  const timestamp = Date.parse(url.search.slice(1).replace(/-(\d{2})$/, 'T$1:00Z'));

  await store.set('timestamp', timestamp);
  await planner.open({ params: { view: 'ifr', coords } });
  const panel = document.getElementById('plugin-rplanner');
  if (!planner.isOpen || !panel) throw new Error('Не удалось открыть планировщик IFR.');

  bcast.emit('rqstClose', pluginName);
  removeControl?.();
  removeControl = attachCatSelector(panel);
  await store.set('overlay', 'turbulence');
}

function attachCatSelector(panel: HTMLElement): () => void {
  const select = document.createElement('select');
  select.id = 'fr-ifr-cat-range';
  select.setAttribute('aria-label', 'Эшелоны CAT на карте');
  const placeholder = new Option('CAT: эшелоны', '', true, true);
  placeholder.disabled = true;
  placeholder.hidden = true;
  const range = new Option('CAT: FL340–FL390', CAT_RANGE);
  select.append(placeholder, range);
  Object.assign(select.style, {
    minHeight: '32px',
    maxWidth: '100%',
    padding: '2px 6px',
    color: '#222',
    backgroundColor: '#fff',
    border: '1px solid #888',
    borderRadius: '6px',
  });

  const footer = document.createElement('div');
  footer.style.cssText = 'display:flex;justify-content:center;padding:4px 8px';
  const update = () => {
    if (store.get('overlay') !== 'turbulence' || !panel.querySelector('.rplanner-wrapper')) {
      select.remove();
      footer.remove();
      return;
    }
    const nativeControl = panel.querySelector('.rplanner-level-selector');
    if (!nativeControl && footer.parentElement !== panel) panel.append(footer);
    const target = nativeControl ?? footer;
    const available = store.get('availLevels');
    range.disabled = !available.includes(LOWER_LEVEL) || !available.includes(UPPER_LEVEL);
    select.value = !range.disabled && store.get('levelsRange') === CAT_RANGE
      ? CAT_RANGE
      : '';
    if (select.parentElement !== target) target.append(select);
    if (nativeControl) footer.remove();
  };

  select.addEventListener('change', () => {
    if (select.value === CAT_RANGE && !range.disabled && store.get('overlay') === 'turbulence') {
      store.set('level', UPPER_LEVEL);
      store.set('levelsRange', CAT_RANGE);
    }
    update();
  });

  const observer = new MutationObserver(update);
  observer.observe(panel, { childList: true, subtree: true });
  const keys = ['overlay', 'levelsRange', 'availLevels'] as const;
  keys.forEach(key => store.on(key, update));
  const onClose = (plugin: string) => {
    if (plugin === 'rplanner') cleanup();
  };
  function cleanup(): void {
    observer.disconnect();
    keys.forEach(key => store.off(key, update));
    bcast.off('pluginClosed', onClose);
    select.remove();
    footer.remove();
    removeControl = undefined;
  }
  bcast.on('pluginClosed', onClose);
  update();
  return cleanup;
}
