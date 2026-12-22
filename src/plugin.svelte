<div class="plugin__mobile-header">{title}</div>
<section class="plugin__content flightplanner">
  <div class="plugin__title plugin__title--chevron-back" on:click={() => bcast.emit('rqstOpen', 'menu')}>{title}</div>

  <div class="fr-main-stack">
    <section class="fr-card" aria-labelledby="fr-section-route">
      <h3 id="fr-section-route">Ввод маршрута</h3>
      <label for="fr-route-input">Маршрут из OFP</label>
      <textarea id="fr-route-input" bind:value={routeText} on:input={routeInputChanged} rows="8" spellcheck="false" placeholder="EHAM DCT EDDF DCT LTFM DCT OMDB"></textarea>
      <div class="fr-buttons">
        <button type="button" class="primary" on:click={runRoute}>Построить маршрут</button>
        <button type="button" on:click={clearRoute}>Очистить</button>
      </div>
    </section>

    <section class="fr-card" aria-labelledby="fr-section-export">
      <h3 id="fr-section-export">Планировщик полёта</h3>
      <div class="fr-etd-stack" role="group" aria-label="Время вылета и прилёта UTC">
        <div>
          <label for="fr-etd-date">Дата вылета (UTC)</label>
          <div class="fr-etd-control">
            <input id="fr-etd-date" type="date" bind:value={etdDate} on:input={departureInputChanged} on:change={departureInputChanged} />
          </div>
        </div>
        <div>
          <label for="fr-etd-time">Время вылета (UTC)</label>
          <div class="fr-etd-control">
            <input id="fr-etd-time" type="time" step="60" bind:value={etdTime} on:input={departureInputChanged} on:change={departureInputChanged} />
          </div>
        </div>
        <div class="fr-arrival">
          <label for="fr-eta-time">Время прилёта (UTC)</label>
          <div class="fr-etd-control">
            <input id="fr-eta-time" type="time" step="60" bind:value={etaTime} on:input={arrivalInputChanged} on:change={arrivalInputChanged} />
          </div>
        </div>
      </div>
      <div class="fr-export-actions">
        <button type="button" class="primary" disabled={!gpxXml} on:click={sharePlannerGpx}>Скачать GPX</button>
        <button type="button" class="fr-prepare-url" disabled={!parsed} on:click={generateWindyPlannerLink}>Сформировать план</button>
      </div>
      {#if windyPlannerUrl}
        <div class="fr-url-preview" role="status" aria-live="polite">
          <p class="fr-url-status">{windyPlannerNote}</p>
          {#if generatedTiming}
            <p class="fr-speed-summary">
              <strong>{generatedTiming.speedKnots.toLocaleString('ru-RU')} узл.</strong> для Windy, без поправки на ветер.
              Прилёт {generatedTiming.arrivalUtc.slice(0,16).replace('T',' ')} UTC.
            </p>
          {/if}
          <input id="fr-windy-generated-url" type="text" readonly aria-label="Ссылка Windy" value={windyPlannerUrl} on:focus={selectWindyUrlInput} />
          <div class="fr-export-actions">
            <button type="button" class="fr-prepare-url" on:click={openCatPlanner} disabled={openingCatPlanner}>Открыть в планировщике</button>
          </div>
        </div>
      {:else if windyPlannerNote}
        <p class="fr-url-error" role="alert">{windyPlannerNote}</p>
      {/if}
    </section>
  </div>

  <details class="fr-settings">
    <summary>Настройки</summary>
    <div class="fr-settings-inner">
      <details class="fr-settings-group">
        <summary>Ошибки и предупреждения</summary>
        <div class="fr-settings-body">
          <label class="fr-toggle" for="fr-show-warnings">
            <input id="fr-show-warnings" type="checkbox" bind:checked={showDiagnostics} on:change={savePreferences}/>
            Показывать подробные ошибки и предупреждения
          </label>
          {#if showDiagnostics}
            <p class:fr-warning={gpxIsPartial} class="fr-feedback" role="status" aria-live="polite">{gpxFeedback}</p>
            <p class="fr-info" role="status" aria-live="polite">{status}</p>
            {#if parsed}
              <p class="fr-small">Точек: {parsed.points.length}; подтверждённая длина: {Math.round(parsed.distanceNm)} NM; подписей: {labeledCount}.</p>
              {#each routeIssues(parsed) as issue}
                <p class="fr-warning" role="alert">{issue}</p>
              {/each}
              {#if parsed.ambiguous.length}
                <p class="fr-warning">Неоднозначные FIX требуют проверки координат перед использованием GPX.</p>
              {/if}
              <details class="fr-coordinates">
                <summary>Координаты распознанных точек ({parsed.points.length})</summary>
                <div class="fr-scrolltable"><table><thead><tr><th>FIX</th><th>Широта</th><th>Долгота</th><th>Источник</th></tr></thead><tbody>
                  {#each parsed.points as point}
                    <tr><td>{point.ident}</td><td>{point.lat.toFixed(4)}</td><td>{point.lon.toFixed(4)}</td><td>{visiblePointSource(point.source)}</td></tr>
                  {/each}
                </tbody></table></div>
              </details>
            {/if}
            <p class="fr-small">Маршрут и GPX — схематичное представление для визуализации. Не использовать как официальный навигационный документ. Неподтверждённые участки не соединяются.</p>
          {/if}
        </div>
      </details>

      <details class="fr-settings-group">
        <summary>Навигационные базы данных</summary>
        <div class="fr-settings-body">
          <p class="fr-small">Для обновления AIRAC открой папку Google Drive <a href="https://drive.google.com/drive/folders/14eS_Ir19Uv7FPc2cVZWBR6_yKBvGTu5C" target="_blank" rel="noopener noreferrer">Windy-NAVDATA</a>.</p>
          <p class="fr-small">В архиве <code>navdata.zip</code> замени файлы <code>earth_fix.dat</code>, <code>earth_nav.dat</code> и <code>earth_awy.dat</code> данными <strong>одного цикла AIRAC</strong>. Загрузи обновлённый <code>navdata.zip</code> в эту же папку вместо прежнего.</p>
          <p class="fr-small">После обновления опубликованной базы нажми «Проверить базу данных». Используй только навигационные данные, на распространение которых есть разрешение.</p>
          <div class="fr-buttons fr-db-actions">
            <button type="button" class="primary" disabled={busy} on:click={updateHosted}>{busy?'Проверка базы…':'Проверить базу данных'}</button>
          </div>
          {#if githubCycle}
            <p class="fr-info">AIRAC {githubCycle}; обновлено {githubGenerated || 'неизвестно'}; точек {githubPoints.toLocaleString('ru-RU')}; вершин трасс {githubVertices.toLocaleString('ru-RU')}.</p>
          {:else if showDiagnostics}
            <p class="fr-warning">Актуальная база пока не загружена. Доступны встроенные и дополнительные открытые источники.</p>
          {/if}
          <p class="fr-small">Загружено точек: {pointTotal.toLocaleString('ru-RU')}; трасс: {airways}; дополнительных источников: {loadedSources}/3. Навигационная база предназначена для визуализации, не для IFR-навигации.</p>
        </div>
      </details>
    </div>
  </details>
</section>

<script lang="ts">
  import bcast from '@windy/broadcast';
  import {map} from '@windy/map';
  import {onMount,onDestroy} from 'svelte';
  import config from './pluginConfig';
  import {loadDemo,loadOpenSources,airwayCount,parseNamedFixRoute,mapLabelPoints,totalPoints,sourceCount,loadGithubSnapshot} from './navdb';
  import {NAVDATA_GITHUB_REPO} from './navdataConfig';
  import {routeIssues,departureIsoUtc} from './routeGpx';
  import {buildWindyPlannerUrl} from './windyPlannerUrl';
  import {calculateWindyFlightTiming,openPlannerWithCat} from './windyPlannerCat';
  import type {WindyFlightTiming} from './windyPlannerCat';
  import {prepareGpxPayload,createGpxHref,makeGpxShareFile,triggerGpxDownload} from './gpxDownload';
  import type {ParsedRoute} from './navdb';

  const {title}=config;
  const repoUrl=NAVDATA_GITHUB_REPO;
  const SAVED_ROUTE_KEY='windy-flight-route-analyzer:route:v2';
  const SETTINGS_KEY='windy-flight-route-analyzer:settings:v2';
  const DEPARTURE_KEY='windy-flight-route-analyzer:departure:v1';
  const initialETD=new Date(Date.now()+2*3600000).toISOString().slice(0,16);
  let routeText='EHAM DCT EDDF DCT LTFM DCT OMDB';
  let etdDate=initialETD.slice(0,10);
  let etdTime=initialETD.slice(11,16);
  let etaTime='';
  let showDiagnostics=true;
  let status='Навигационная база загружается.';
  let parsed:ParsedRoute|null=null;
  let lines:L.Polyline[]=[];
  let markers:Array<L.CircleMarker|L.Marker>=[];
  let labeledCount=0;
  let busy=false;
  let githubCycle='';
  let githubGenerated='';
  let githubPoints=0;
  let githubVertices=0;
  let pointTotal=0;
  let loadedSources=0;
  let airways=0;

  let gpxDownloadHref='';
  let gpxFileName='windy-route.gpx';
  let gpxXml='';
  let gpxIsPartial=false;
  let gpxFeedback='Построй маршрут, чтобы подготовить GPX.';
  let windyPlannerUrl='';
  let windyPlannerNote='';
  let generatedDepartureUtc='';
  let generatedArrivalTime='';
  let generatedTiming:WindyFlightTiming|undefined;
  let openingCatPlanner=false;

  function visiblePointSource(source:string):string {
    return source === 'GitHub snapshot' || /X[ -]?Plane/i.test(source) ? 'Навигационная база' : source;
  }
  function saveRoute():void {
    try {localStorage.setItem(SAVED_ROUTE_KEY,routeText);} catch (_err) { /* private mode */ }
  }
  function saveDeparture():void {
    try {
      departureIsoUtc(etdDate,etdTime);
      localStorage.setItem(DEPARTURE_KEY,JSON.stringify({etdDate,etdTime,etaTime}));
    } catch (_err) { /* invalid entry or private mode: do not save */ }
  }
  function departureInputChanged(event?:Event):void {
    // Read the actual DOM value: an input handler can run before Svelte's
    // bind:value listener has propagated its update (notably on iPad Safari).
    const field=event?.currentTarget as HTMLInputElement|undefined;
    if(field?.id==='fr-etd-date')etdDate=field.value;
    if(field?.id==='fr-etd-time')etdTime=field.value;
    saveDeparture();
    prepareGpxDownload();
  }
  function arrivalInputChanged(event:Event):void {
    etaTime=(event.currentTarget as HTMLInputElement).value;
    saveDeparture();
    clearPlannerLink();
  }
  function savePreferences():void {
    try {localStorage.setItem(SETTINGS_KEY,JSON.stringify({showDiagnostics}));} catch (_err) { /* private mode */ }
  }
  function restoreSettings():void {
    try {
      const route=localStorage.getItem(SAVED_ROUTE_KEY);
      if(typeof route==='string' && route.length<=50000)routeText=route;
      else {
        // One-time compatibility with v0.10.x: retain the previously entered route.
        const legacy=localStorage.getItem('windy-flight-route-analyzer:flight:v1');
        if(legacy){
          const data=JSON.parse(legacy) as {routeText?:unknown};
          if(typeof data.routeText==='string'&&data.routeText.length<=50000)routeText=data.routeText;
        }
      }
      let departure=localStorage.getItem(DEPARTURE_KEY);
      // One-time migration from the previous flight planner, retaining ETD only.
      if(!departure)departure=localStorage.getItem('windy-flight-route-analyzer:flight:v1');
      if(departure){
        const value=JSON.parse(departure) as {etdDate?:unknown;etdTime?:unknown;etaTime?:unknown};
        if(typeof value.etdDate==='string'&&typeof value.etdTime==='string'){
          try {
            departureIsoUtc(value.etdDate,value.etdTime);
            etdDate=value.etdDate;etdTime=value.etdTime;
          } catch (_err) { /* Keep a valid default for invalid saved ETD */ }
        }
        if(typeof value.etaTime==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.etaTime))etaTime=value.etaTime;
      }
      const prefs=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}') as {showDiagnostics?:unknown};
      if(typeof prefs.showDiagnostics==='boolean')showDiagnostics=prefs.showDiagnostics;
    } catch (_err) { /* invalid or unavailable local storage */ }
  }
  function clearGpxDownload():void {
    if(gpxDownloadHref.startsWith('blob:')) {
      try {URL.revokeObjectURL(gpxDownloadHref);} catch (_err) { /* unsupported WebView */ }
    }
    gpxDownloadHref='';gpxXml='';gpxIsPartial=false;
    clearPlannerLink();
  }
  function clearPlannerLink():void {
    windyPlannerUrl='';windyPlannerNote='';generatedDepartureUtc='';generatedArrivalTime='';generatedTiming=undefined;
  }
  function prepareGpxDownload():void {
    clearGpxDownload();
    if(!parsed){gpxFeedback='Сначала построй маршрут.';return;}
    try {
      const departureUtc=departureIsoUtc(etdDate,etdTime);
      // Generating a Windy URL is an explicit separate step: there must be no
      // old, cached href if the user changes a date, time, or route.
      const item=prepareGpxPayload(parsed,{departureUtc,routeText});
      gpxXml=item.xml;
      gpxFileName=item.filename;
      gpxIsPartial=item.partial;
      gpxDownloadHref=createGpxHref(item);
      gpxFeedback=item.partial
        ? `Частичный GPX ${item.filename} готов: ${item.pointCount} точек, ${item.routeCount} отдельных участка(ов). ETD ${etdDate} ${etdTime} UTC записано в файл. Проверь разрывы и неоднозначные FIX.`
        : `GPX ${item.filename} готов: ${item.pointCount} точек. ETD ${etdDate} ${etdTime} UTC записано в файл. Нажми «Скачать GPX».`;
    } catch(err) {
      gpxFeedback='GPX недоступен: '+String(err);
      status=gpxFeedback;
    }
  }
  function clearMap():void {
    for(const layer of [...lines,...markers]) {
      try {map.removeLayer(layer);} catch(err) {console.warn('Ошибка удаления линии маршрута',err);}
    }
    lines=[];markers=[];
  }
  function routeInputChanged():void {
    parsed=null;
    clearGpxDownload();
    clearMap();
    gpxFeedback='Маршрут изменён. Нажми «Построить маршрут».';
    status='Маршрут изменён; предыдущий GPX сброшен.';
    saveRoute();
  }
  function clearRoute():void {
    routeText='';parsed=null;labeledCount=0;
    clearGpxDownload();clearMap();
    gpxFeedback='Сначала введи маршрут.';
    status='Маршрут очищен.';
    saveRoute();
  }
  function safeLabel(s:string):string {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function runRoute():void {
    saveRoute();clearMap();labeledCount=0;
    clearGpxDownload();
    try {parsed=parseNamedFixRoute(routeText);} catch(err) {
      parsed=null;status='Ошибка разбора маршрута: '+String(err);gpxFeedback='Не удалось подготовить GPX.';return;
    }
    // GPX is prepared independently of Windy map rendering and network access.
    prepareGpxDownload();
    const safeSegments=parsed.segments.filter(segment=>segment.length>=2);
    const namedFixes=mapLabelPoints(parsed);
    if(!safeSegments.length && !namedFixes.length){status='Нет распознанных точек. Проверь базу и маршрут.';return;}
    const coords:[number,number][]=[];
    for(const segment of safeSegments){
      const points=segment.map(p=>[p.lat,p.lon] as [number,number]);
      coords.push(...points);
      try {lines.push(new L.Polyline(points,{color:'#ff853b',weight:4,opacity:.9}).addTo(map));}
      catch(err){console.warn('Не удалось нарисовать участок',err);}
    }
    for(const point of namedFixes){
      let drawn=false;
      let marker:L.CircleMarker|undefined;
      try {
        marker=new L.CircleMarker([point.lat,point.lon],{
          radius:3.5,color:'#fff',weight:1.4,fillColor:'#ff853b',fillOpacity:1,interactive:false
        });
        if(typeof marker.bindTooltip!=='function')throw Error('Tooltip недоступен');
        const label=document.createElement('span');label.textContent=point.ident;
        marker.bindTooltip(label,{permanent:true,direction:'right',offset:[7,0],className:'fr-route-fix-tooltip',opacity:1,interactive:false});
        markers.push(marker.addTo(map));drawn=true;
      } catch(err) {
        if(marker)try {map.removeLayer(marker);}catch(_e){}
        try {
          const icon=new L.DivIcon({html:`<span class="fr-waypoint">${safeLabel(point.ident)}</span>`,className:'fr-label-icon',iconSize:[90,22],iconAnchor:[5,11]});
          markers.push(new L.Marker([point.lat,point.lon],{icon,interactive:false,zIndexOffset:10000}).addTo(map));
          drawn=true;
        } catch(fallbackErr) {console.warn('Не удалось подписать FIX',point.ident,fallbackErr);}
      }
      if(drawn)labeledCount++;
    }
    if(!coords.length)coords.push(...namedFixes.map(p=>[p.lat,p.lon] as [number,number]));
    if(coords.length){
      try {map.fitBounds(coords,{padding:[35,35],maxZoom:8});}
      catch(_err) {try {map.setView(coords[0],5);}catch(_e) {}}
    }
    const issues=routeIssues(parsed);
    status=`Маршрут: ${parsed.points.length} точек, ${Math.round(parsed.distanceNm)} NM по подтверждённым отрезкам. ${issues.length?`Предупреждений: ${issues.length}.`:'Разрывов не обнаружено.'}`;
  }
  function currentDeparture():{date:string;time:string;iso:string} {
    const dateField=typeof document==='undefined'?null:document.getElementById('fr-etd-date') as HTMLInputElement|null;
    const timeField=typeof document==='undefined'?null:document.getElementById('fr-etd-time') as HTMLInputElement|null;
    const date=dateField?.value??etdDate;
    const time=timeField?.value??etdTime;
    return {date,time,iso:departureIsoUtc(date,time)};
  }
  function currentArrivalTime():string {
    const field=typeof document==='undefined'?null:document.getElementById('fr-eta-time') as HTMLInputElement|null;
    if(field?.validity?.badInput)throw Error('Проверь время прилёта (UTC).');
    return field?.value??etaTime;
  }

  function generateWindyPlannerLink():void {
    // The native iPad picker can display a new value before Svelte has
    // propagated bind:value. Always read the actual inputs on this click.
    clearPlannerLink();
    let arrivalTime='';
    try {
      const {date:nextDate,time:nextTime,iso:requestedUtc}=currentDeparture();
      arrivalTime=currentArrivalTime();
      if(!parsed)throw Error('Сначала построй маршрут');
      // Synchronize ETD and the GPX, THEN create an independent URL preview.
      etdDate=nextDate;etdTime=nextTime;etaTime=arrivalTime;
      saveDeparture();
      prepareGpxDownload();
      const link=buildWindyPlannerUrl(parsed,requestedUtc);
      generatedTiming=arrivalTime?calculateWindyFlightTiming(link,arrivalTime):undefined;
      windyPlannerUrl=link.url;
      generatedDepartureUtc=requestedUtc;
      generatedArrivalTime=arrivalTime;
      windyPlannerNote='Ссылка сформирована';
      status=(generatedTiming
        ? `Открытие IFR: вылет ${requestedUtc}, прилёт ${generatedTiming.arrivalUtc}, скорость ${generatedTiming.speedKnots} узл. без поправки на ветер. `
        : `URL: выбрано ${requestedUtc}; передано ${link.urlTimeUtc} (ближайший полный час). `+
          (link.outsideDocumentedSlot?'Windy документирует только трёхчасовые слоты: этот час может быть проигнорирован. ':''))+
        (link.partial?'ВНИМАНИЕ: передан только самый длинный подтверждённый участок.':'');
    }catch(err) {
      clearPlannerLink();
      windyPlannerNote=arrivalTime && err instanceof Error ? err.message : 'Ссылка не сформирована';
      status='Не удалось сформировать ссылку: '+String(err);
    }
  }
  function checkGeneratedLinkFreshness():boolean {
    // Safari can show a changed date/time before emitting an input event.
    try {
      const current=currentDeparture().iso;
      if(!windyPlannerUrl || current!==generatedDepartureUtc || currentArrivalTime()!==generatedArrivalTime)
        throw Error('Дата или время изменились после формирования ссылки');
      return true;
    }catch(err) {
      clearPlannerLink();
      windyPlannerNote='Ссылка не сформирована';
      status='Ссылка устарела. Сформируй URL заново. '+String(err);
      return false;
    }
  }
  async function openCatPlanner():Promise<void> {
    if (openingCatPlanner || !checkGeneratedLinkFreshness()) return;
    openingCatPlanner=true;
    try {
      await openPlannerWithCat(windyPlannerUrl,config.name,generatedTiming);
    } catch (err) {
      windyPlannerNote=err instanceof Error ? err.message : 'Не удалось открыть планировщик.';
    } finally {
      openingCatPlanner=false;
    }
  }
  function selectWindyUrlInput(event:FocusEvent):void {
    (event.currentTarget as HTMLInputElement).select();
  }
  function downloadGpxFallback():void {
    if(!gpxDownloadHref){gpxFeedback='GPX пока не готов. Сначала построй маршрут.';return;}
    try {
      triggerGpxDownload(gpxDownloadHref,gpxFileName);
      gpxFeedback=(gpxIsPartial?'Запрошено сохранение частичного GPX. ':'Запрошено сохранение GPX. ')+
        'Если браузер не сохранил файл, попробуй Safari или меню «Поделиться» на iPad.';
    }catch(err){gpxFeedback='Не удалось скачать GPX: '+String(err);}
  }
  async function sharePlannerGpx():Promise<void> {
    if(!gpxXml){gpxFeedback='GPX не готов. Сначала построй маршрут.';return;}
    // Primary path on iPad: the native Share Sheet, including "Save to Files".
    // Keep a normal browser download fallback without adding a third button.
    let file:File|null=null;
    try {file=makeGpxShareFile({xml:gpxXml,filename:gpxFileName,partial:gpxIsPartial,pointCount:0,routeCount:0});}
    catch(_err){/* Browser cannot construct a File; use regular download. */}
    if(!file || typeof navigator.share!=='function') {downloadGpxFallback();return;}
    if(typeof navigator.canShare==='function') {
      try {if(!navigator.canShare({files:[file]})){downloadGpxFallback();return;}}
      catch(_err){downloadGpxFallback();return;}
    }
    try {
      // Call directly in the click handler, before any await, to preserve user activation.
      const sharing=navigator.share({files:[file]});
      gpxFeedback='В меню iPad выбери «Сохранить в Файлы» или нужное приложение.';
      await sharing;
      gpxFeedback='GPX передан в выбранное приложение.';
    }catch(err){
      if(err instanceof Error && err.name==='AbortError'){gpxFeedback='Сохранение GPX отменено.';return;}
      gpxFeedback='Не удалось поделиться GPX: '+String(err)+'. Попробуй снова или открой Safari.';
    }
  }
  async function updateHosted():Promise<void> {
    if(busy)return;
    busy=true;
    try {
      status='Проверяю опубликованную навигационную базу…';
      const result=await loadGithubSnapshot(repoUrl);
      githubCycle=result.cycle;
      githubGenerated=result.generated;
      githubPoints=result.points;
      githubVertices=result.airwayVertices;
      pointTotal=totalPoints();airways=airwayCount();
      runRoute();
      status=`AIRAC ${result.cycle}: ${result.points} точек, ${result.airwayVertices} вершин трасс. Маршрут обновлён.`;
    } catch(err) {
      console.warn('Navigation data refresh failed',err);
      status='Не удалось обновить опубликованную навигационную базу. Проверь доступность источника и попробуй позже.';
    } finally {busy=false;}
  }
  async function reloadSources():Promise<void> {
    try {
      await loadOpenSources(msg=>{status=msg;pointTotal=totalPoints();loadedSources=sourceCount();});
      pointTotal=totalPoints();loadedSources=sourceCount();
      if(routeText)runRoute();
    }catch(err){status='Не удалось загрузить дополнительные источники: '+String(err);}
  }
  export const onopen=()=>{
    if(parsed?.points.length)try {runRoute();}catch(err){console.warn('Route redraw failed',err);status='Ошибка карты: '+String(err);}
  };
  onMount(()=>{
    restoreSettings();
    try {loadDemo();pointTotal=totalPoints();runRoute();}
    catch(err){console.error('Initial route error',err);status='Ошибка запуска: '+String(err);}
    void (async()=>{await updateHosted();await reloadSources();})();
  });
  onDestroy(()=>{saveRoute();saveDeparture();savePreferences();clearGpxDownload();clearMap();});
</script>

<style lang="less">
  .flightplanner {
    --fr-panel: #fff;
    --fr-field: #f8f6f5;
    --fr-raised: #f0edec;
    --fr-border: #ded8d5;
    --fr-field-border: #9c918d;
    --fr-text: #312a28;
    --fr-muted: #605451;
    --fr-accent: var(--color-red, #9d0300);
    --fr-focus: #922a24;
    --fr-warning-bg: #fff1d9;
    --fr-warning-text: #624010;
    --fr-error-text: #9d211f;
    --fr-input-scheme: light;
    padding-block: 16px;
    padding-inline: max(14px, calc((100% - 510px) / 2));
    background: var(--color-background-primary, #f8f8f8);
    color: var(--fr-text);
    font-size: 13px;
    line-height: 1.5;

    .fr-main-stack {
      display: grid;
      gap: 12px;
      margin: 12px 0;
    }

    .fr-card,
    .fr-settings {
      min-width: 0;
      background: var(--fr-panel);
      border: 1px solid var(--fr-border);
      border-radius: 12px;
      box-shadow: 0 2px 6px rgba(0, 0, 0, .16);
    }

    .fr-card {
      padding: 14px;

      h3 {
        margin: 0 0 14px;
        padding-left: 9px;
        border-left: 3px solid #d1504c;
        color: var(--fr-text);
        font-size: 16px;
        font-weight: 650;
        line-height: 1.25;
      }

      label {
        display: block;
        margin-bottom: 5px;
        color: var(--fr-muted);
        font-weight: 500;
      }
    }

    textarea,
    #fr-windy-generated-url {
      box-sizing: border-box;
      width: 100%;
      min-width: 0;
      border: 1px solid var(--fr-field-border);
      border-radius: 7px;
      background: var(--fr-field);
      color: var(--fr-text);
    }

    textarea {
      display: block;
      min-height: 172px;
      resize: vertical;
      padding: 10px 11px;
      font: inherit;
      font-family: ui-monospace, Menlo, Consolas, monospace;
      font-size: 13px;
      line-height: 1.5;

      &::placeholder { color: var(--fr-muted); }
    }

    #fr-route-input,
    #fr-windy-generated-url,
    #fr-etd-date,
    #fr-etd-time,
    #fr-eta-time {
      @media (pointer: coarse) { font-size: 16px; }
    }

    .fr-etd-stack {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
      gap: 10px 12px;
      margin-bottom: 14px;

      > div {
        min-width: 0;
        text-align: center;
      }

      label { font-size: 12px; }
    }

    .fr-arrival {
      grid-column-start: 1;
      grid-column-end: -1;
    }

    /* Size the field frame in CSS independently of WebKit's native input. */
    .fr-etd-control {
      display: flex;
      box-sizing: border-box;
      height: 46px;
      min-width: 0;
      padding-inline: 8px;
      border: 1px solid var(--fr-field-border);
      border-radius: 7px;
      background: var(--fr-field);

      &:focus-within {
        outline: 2px solid var(--fr-focus);
        outline-offset: 2px;
      }
    }

    #fr-etd-date,
    #fr-etd-time,
    #fr-eta-time {
      display: flex;
      flex: 1 1 0;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      width: 100%;
      min-width: 0;
      max-width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      border: 0;
      box-shadow: none;
      background: transparent;
      color: var(--fr-text);
      -webkit-appearance: none;
      appearance: none;
      text-align: center;
      font-family: inherit;
      font-variant-numeric: tabular-nums;
      color-scheme: var(--fr-input-scheme);

      &:focus { outline: none; }

      &::-webkit-datetime-edit,
      &::-webkit-datetime-edit-fields-wrapper,
      &::-webkit-date-and-time-value {
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: center;
        height: 100%;
        min-width: 0;
        padding: 0;
      }

      &::-webkit-calendar-picker-indicator {
        align-self: center;
        margin: 0;
      }
    }

    .fr-buttons,
    .fr-export-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 12px;

      > button { flex: 1 1 105px; }
    }

    button {
      box-sizing: border-box;
      min-height: 46px;
      padding: 8px 11px;
      border: 1px solid var(--fr-field-border);
      border-radius: 7px;
      background: var(--fr-raised);
      color: var(--fr-text);
      font: inherit;
      font-weight: 600;
      line-height: 1.3;
      text-align: center;
      cursor: pointer;

      &:disabled {
        opacity: .58;
        cursor: not-allowed;
      }

      @media (hover: hover) {
        &:hover:not(:disabled) { filter: brightness(1.19); }
      }
    }

    #fr-section-route ~ .fr-buttons > .primary,
    .fr-export-actions > .fr-prepare-url,
    .fr-db-actions .primary {
      flex: 2 1 148px;
      border-color: #b25d59;
      background: var(--fr-accent);
      color: #fff;
    }

    textarea:focus-visible,
    input:focus-visible,
    button:focus-visible,
    a:focus-visible,
    summary:focus-visible {
      outline: 2px solid var(--fr-focus);
      outline-offset: 2px;
    }

    .fr-url-preview {
      min-width: 0;
      margin-top: 14px;
      padding: 12px;
      border: 1px solid var(--fr-border);
      border-radius: 8px;
      background: var(--fr-field);
    }

    .fr-url-status {
      margin: 0 0 8px;
      color: var(--fr-muted);
      font-weight: 600;
    }

    .fr-speed-summary {
      margin: 0 0 8px;
      color: var(--fr-muted);
      font-size: 12px;
    }

    #fr-windy-generated-url {
      height: 44px;
      padding: 8px 10px;
      background: var(--fr-panel);
      font-family: inherit;
    }

    .fr-url-error { color: var(--fr-error-text); }
    .fr-feedback, .fr-info, .fr-small, .fr-url-error { font-size: 12px; }
    .fr-info { white-space: pre-wrap; }

    .fr-settings { margin: 12px 0; }

    .fr-settings summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      box-sizing: border-box;
      min-height: 44px;
      font-weight: 600;
      cursor: pointer;
      list-style: none;

      &::-webkit-details-marker { display: none; }

      &::after {
        content: "";
        box-sizing: border-box;
        flex: 0 0 7px;
        height: 7px;
        margin: 0 3px 3px;
        border-right: 1.5px solid var(--fr-muted);
        border-bottom: 1.5px solid var(--fr-muted);
        transform: rotate(45deg);
      }

      &:focus-visible { outline-offset: -3px; }
    }

    .fr-settings > summary { padding: 4px 14px; }

    .fr-settings[open] > summary::after,
    .fr-settings-group[open] > summary::after,
    .fr-coordinates[open] > summary::after {
      margin-bottom: 0;
      transform: rotate(225deg);
    }

    .fr-settings-inner { padding: 0 14px; }
    .fr-settings-group { border-top: 1px solid var(--fr-border); }
    .fr-settings-body { padding: 0 0 12px; }

    .fr-settings-body a {
      color: var(--fr-focus);
      overflow-wrap: anywhere;
      text-decoration: underline;
      text-underline-offset: 2px;
    }

    .fr-settings-body code {
      padding: 1px 3px;
      border-radius: 3px;
      background: var(--fr-field);
      color: var(--fr-muted);
    }

    .fr-small { color: var(--fr-muted); }

    .fr-settings-body .fr-warning {
      padding: 7px 9px;
      border-left: 3px solid #d49500;
      border-radius: 4px;
      background: var(--fr-warning-bg);
      color: var(--fr-warning-text);
      font-size: 12px;
    }

    .fr-toggle {
      display: flex;
      align-items: center;
      gap: 9px;
      min-height: 44px;
      cursor: pointer;

      input {
        width: 18px;
        height: 18px;
        flex: none;
        accent-color: var(--fr-accent);
      }
    }

    .fr-scrolltable {
      max-width: 100%;
      overflow-x: auto;
      border: 1px solid var(--fr-border);
      border-radius: 7px;
      background: var(--fr-field);
    }

    table {
      min-width: 340px;
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }

    th, td {
      padding: 6px 8px;
      border-bottom: 1px solid var(--fr-border);
      text-align: left;
    }

    th { background: var(--fr-raised); }
    tr:last-child td { border-bottom: 0; }
  }

  :global(.dark-content) .flightplanner,
  .flightplanner:global(.dark-content) {
    --fr-panel: #333;
    --fr-field: #272727;
    --fr-raised: #404040;
    --fr-border: #515151;
    --fr-field-border: #767676;
    --fr-text: #f8f8f8;
    --fr-muted: #d3cecb;
    --fr-focus: var(--color-orange-light, #ffe3a1);
    --fr-warning-bg: #463820;
    --fr-warning-text: #ffe3a1;
    --fr-error-text: #ffb8af;
    --fr-input-scheme: dark;
  }

  :global(#device-desktop) .flightplanner .plugin__title,
  :global(#device-tablet) .flightplanner .plugin__title,
  :global(#device-mobile) .flightplanner .plugin__title {
    margin-bottom: 16px;
    color: var(--fr-text);
    font-size: 23px;
    font-weight: 600;
    line-height: 1.2;
  }

  :global(.fr-route-fix-tooltip) {background:rgba(255,255,255,.95)!important;color:#24333e!important;border:1px solid #64717a!important;font-weight:700!important;box-shadow:none!important;}
  :global(.fr-waypoint) {font-size:12px;font-weight:700;color:#fff;background:#303f4d;border-radius:5px;padding:2px 5px;white-space:nowrap;}
</style>
