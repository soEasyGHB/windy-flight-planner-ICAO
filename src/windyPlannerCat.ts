import bcast from '@windy/broadcast';
import metrics from '@windy/metrics';
import plugins from '@windy/plugins';
import store from '@windy/store';
import { getDistance } from '@windy/utils';
import { resolveArrivalUtc } from './windyPlannerUrl';
import type { WindyPlannerLink } from './windyPlannerUrl';

const LOWER_LEVEL = '250h';
const UPPER_LEVEL = '200h';
const CAT_RANGE = `${LOWER_LEVEL}-${UPPER_LEVEL}` as const;

let removeControl: (() => void) | undefined;

export type WindyFlightTiming = {
  departureTimestamp: number;
  arrivalUtc: string;
  speedMps: number;
  speedKnots: number;
};

const routePrefix = '/route-planner/ifr/';

export function calculateWindyFlightTiming(link: WindyPlannerLink, arrivalTime: string): WindyFlightTiming {
  if (link.partial) throw new Error('Для расчёта скорости нужен маршрут без разрывов и неоднозначных точек.');

  const departureTimestamp = Date.parse(link.requestedDepartureUtc);
  const arrivalUtc = resolveArrivalUtc(link.requestedDepartureUtc, arrivalTime);
  const points = new URL(link.url).pathname.slice(routePrefix.length).split(';').map(pair => {
    const [lat, lon] = pair.split(',').map(Number);
    return { lat, lon };
  });
  let distanceMeters = 0;
  for (let i = 1; i < points.length; i++) distanceMeters += getDistance(points[i - 1], points[i]);
  // Windy's IFR timeline uses total distance divided by a constant speed.
  const durationSeconds = (Date.parse(arrivalUtc) - departureTimestamp) / 1000;
  const speedMps = distanceMeters / durationSeconds;
  if (!Number.isFinite(speedMps) || speedMps <= 0) throw new Error('Не удалось рассчитать скорость по длине маршрута и времени полёта.');
  return { departureTimestamp, arrivalUtc, speedMps, speedKnots: metrics.speed.convertNumber(speedMps, 1, 'kt') };
}

export async function openPlannerWithCat(plannerUrl: string, pluginName: string, timing?: WindyFlightTiming): Promise<void> {
  const planner = plugins.rplanner;
  if (!planner?.open) throw new Error('В этой версии Windy планировщик IFR недоступен.');

  const url = new URL(plannerUrl);
  const coords = url.pathname.slice(routePrefix.length);
  const timestamp = timing?.departureTimestamp ?? Date.parse(url.search.slice(1).replace(/-(\d{2})$/, 'T$1:00Z'));

  await store.set('timestamp', timestamp);
  await planner.open({ params: { view: 'ifr', coords } });
  const panel = document.getElementById('plugin-rplanner');
  if (!planner.isOpen || !panel) throw new Error('Не удалось открыть планировщик IFR.');

  removeControl?.();
  removeControl = attachCatSelector(panel);
  await store.set('overlay', 'turbulence');
  if (timing) await applyIfrSpeed(panel, timing.speedMps);
  bcast.emit('rqstClose', pluginName);
}

function waitForSpeedControls(panel: HTMLElement): Promise<{input: HTMLInputElement; toggle: HTMLElement}> {
  return new Promise((resolve, reject) => {
    const observer = new MutationObserver(check);
    const timeout = window.setTimeout(() => {
      observer.disconnect();
      reject(new Error('Windy не показал поле скорости IFR.'));
    }, 8000);
    function check(): void {
      const input = panel.querySelector<HTMLInputElement>('.rplanner-speed__input');
      const toggle = input?.closest('.rplanner-speed')?.querySelector<HTMLElement>('[role="checkbox"][aria-checked]');
      if (!input || input.disabled || !toggle) return;
      observer.disconnect();
      window.clearTimeout(timeout);
      resolve({input, toggle});
    }
    observer.observe(panel, {childList: true, subtree: true, attributes: true, attributeFilter: ['aria-checked', 'disabled']});
    check();
  });
}

async function applyIfrSpeed(panel: HTMLElement, speedMps: number): Promise<void> {
  const {input, toggle} = await waitForSpeedControls(panel);
  // Drive the normal input callback even when Windy has already loaded its IFR store.
  const speed = metrics.speed.convertNumber(speedMps, 8);
  if (!Number.isFinite(speed) || speed < Number(input.min || 1)) throw new Error('Расчётная скорость ниже минимума поля Windy.');
  input.value = String(speed);
  input.dispatchEvent(new Event('input', {bubbles: true}));
  if (toggle.getAttribute('aria-checked') === 'false') toggle.click();
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  const setSpeed = store.get('rplannerMotionSpeed').ifr;
  if (!Number.isFinite(setSpeed) || Math.abs(setSpeed - speedMps) > 0.0001 || toggle.getAttribute('aria-checked') !== 'true') {
    throw new Error('Windy не применил расчётную скорость IFR.');
  }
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
