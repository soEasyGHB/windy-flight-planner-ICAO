/** Catch unknown TS names and eager runtime initialization failures in the Svelte entry. */
import {readFileSync,writeFileSync,rmSync,mkdtempSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source=readFileSync('src/plugin.svelte','utf8');
const script=source.match(/<script\s+lang=["']ts["']>([\s\S]*?)<\/script>/)?.[1];
assert(script,'Svelte TS script missing');
const temp=mkdtempSync(join(tmpdir(),'windy-gpx-startup-'));
const entry='src/__windy_startup_smoke__.ts';
try {
  writeFileSync(entry,script);
  const output=join(temp,'__windy_startup_smoke__.js');
  let diagnostics='';
  try {
    execFileSync('tsc',['--target','es2022','--module','commonjs','--moduleResolution','node',
      '--lib','es2022,dom','--skipLibCheck','--esModuleInterop','--noEmitOnError','false',
      '--rootDir','src','--outDir',temp,entry],{encoding:'utf8',stdio:'pipe'});
  }catch(err){diagnostics=`${err.stdout??''}\n${err.stderr??''}`;}
  assert(existsSync(output),`Startup script did not transpile:\n${diagnostics}`);
  const unexpected=diagnostics.split(/\r?\n/).filter(line=>/error TS(?:2304|2552):/.test(line)&&!/Cannot find name 'L'/.test(line));
  assert.equal(unexpected.length,0,`Unresolved names:\n${unexpected.join('\n')}`);
  const compiled=readFileSync(output,'utf8');
  const plannerRequests=[];
  const catPlannerRequests=[];
  const redrawListeners=new Set();
  let currentForecastTimestamp=Date.parse('2026-11-16T18:00:00Z');
  let acceptStoreUpdates=true;
  const urlRequests=[];
  const sharedFiles=[];
  const downloadedFiles=[];
  const fake={
    '@windy/broadcast':{default:{
      emit(...args){plannerRequests.push(args);},
      on(name,fn){if(name==='redrawFinished')redrawListeners.add(fn);},
      off(name,fn){if(name==='redrawFinished')redrawListeners.delete(fn);}
    }},
    '@windy/store':{default:{
      set(key,value){
        if(key!=='timestamp'||!acceptStoreUpdates)return false;
        currentForecastTimestamp=value;
        for(const fn of Array.from(redrawListeners))fn({});
        return true;
      },
      get(key){return key==='timestamp'?currentForecastTimestamp:undefined;}
    }},
    '@windy/map':{map:{removeLayer(){}}},
    'svelte':{onMount(){},onDestroy(){}},
    './pluginConfig':{default:{title:'Flight Route Analyzer',name:'windy-plugin-flight-route-analyzer'}},
    './navdataConfig':{NAVDATA_GITHUB_REPO:'https://example.invalid'},
    './routeGpx':{
      departureIsoUtc:(date,time)=>{
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))throw Error('Invalid UTC');
        return `${date}T${time}:00Z`;
      }
    },
    './windyPlannerUrl':{
      buildWindyPlannerUrl: (_route,etd)=>{
        urlRequests.push(etd);
        const rounded=new Date(Math.floor((Date.parse(etd)+30*60*1000)/3600000)*3600000);
        const exact=rounded.toISOString().slice(0,13).replace('T','-');
        return {
          url:`https://www.windy.com/route-planner/ifr/55.9726,37.4146;50.0379,8.5622?${exact}`,
          requestedDepartureUtc:etd,urlTimeUtc:exact,outsideDocumentedSlot:rounded.getUTCHours()%3!==0,
          partial:false,pointsSent:2,from:'UUEE',to:'EDDF'
        };
      }
    },
    './windyPlannerCat':{
      calculateWindyFlightTiming:(link, arrivalTime)=>({
        departureTimestamp:Date.parse(link.requestedDepartureUtc),
        arrivalUtc:`2026-11-16T${arrivalTime}:00Z`,
        speedKnots:420,
        speedMps:216.066667
      }),
      openPlannerWithCat:async (...args)=>{catPlannerRequests.push(args);}
    },
    './gpxDownload':{
      prepareGpxPayload:(route,options)=>({
        xml:`<gpx>${options.departureUtc}</gpx>`,filename:'route.gpx',partial:false,pointCount:2,routeCount:1
      }),
      createGpxHref:()=> 'blob:new-dated-gpx',
      makeGpxShareFile:()=>({name:'route.gpx'}),
      triggerGpxDownload:(href,filename)=>downloadedFiles.push([href,filename])
    }
  };
  const exports={};
  const sandbox={
    exports,console:{warn(){},error(){},log(){}},Date,Math,JSON,URL,File,setTimeout,clearTimeout,
    navigator:{canShare:()=>true,share:async info=>{sharedFiles.push(info);}},
    require:name=>({__esModule:true,...(fake[name]??{})})
  };
  vm.createContext(sandbox);
  vm.runInContext(compiled,sandbox,{timeout:2000});
  assert.equal(typeof exports.onopen,'function');
  assert.doesNotThrow(()=>exports.onopen());
  vm.runInContext('etdDate="2026-11-13";etdTime="01:20"',sandbox,{timeout:2000});
  assert.equal(plannerRequests.length,0,'No empty native planner should be opened');
  // Link is NOT auto-generated: the user explicitly confirms the current UTC
  // before any URL is made clickable. This avoids stale iPad Safari hrefs.
  vm.runInContext('parsed={segments:[[{lat:55.9726,lon:37.4146},{lat:50.0379,lon:8.5622}]]};prepareGpxDownload()',sandbox,{timeout:2000});
  assert.equal(vm.runInContext('windyPlannerUrl',sandbox),'',
    'URL must not be precomputed with potentially stale UTC');
  const dateField={id:'fr-etd-date',value:'2026-11-16'};
  const timeField={id:'fr-etd-time',value:'18:20'};
  const arrivalField={id:'fr-eta-time',value:''};
  sandbox.document={getElementById:id=>id==='fr-etd-date'?dateField:id==='fr-etd-time'?timeField:id==='fr-eta-time'?arrivalField:null};
  vm.runInContext('generateWindyPlannerLink()',sandbox,{timeout:2000});
  const userTestedUrl='https://www.windy.com/route-planner/ifr/55.9726,37.4146;50.0379,8.5622?2026-11-16-18';
  assert.equal(vm.runInContext('windyPlannerUrl',sandbox),userTestedUrl);
  assert.equal(urlRequests.at(-1),'2026-11-16T18:20:00Z');
  assert.equal(vm.runInContext('etdTime',sandbox),'18:20');
  assert.equal(vm.runInContext('gpxXml',sandbox),'<gpx>2026-11-16T18:20:00Z</gpx>');
  assert.equal(vm.runInContext('windyPlannerNote',sandbox),'Ссылка сформирована',
    'Only the short success message should be displayed');
  // The user can tap the planner button before the iPad picker emits a change.
  timeField.value='21:00';
  await vm.runInContext('openCatPlanner()',sandbox,{timeout:2000});
  assert.equal(catPlannerRequests.length,0,'Stale UTC must not be sent to the planner');
  assert.equal(vm.runInContext('windyPlannerUrl',sandbox),'');
  timeField.value='18:20';
  vm.runInContext('generateWindyPlannerLink()',sandbox,{timeout:2000});
  await vm.runInContext('openCatPlanner()',sandbox,{timeout:2000});
  assert.deepEqual(catPlannerRequests,[[userTestedUrl,'windy-plugin-flight-route-analyzer',undefined]]);

  arrivalField.value='22:40';
  vm.runInContext('generateWindyPlannerLink()',sandbox,{timeout:2000});
  await vm.runInContext('openCatPlanner()',sandbox,{timeout:2000});
  assert.deepEqual(catPlannerRequests.at(-1),[userTestedUrl,'windy-plugin-flight-route-analyzer',{
    departureTimestamp:Date.parse('2026-11-16T18:20:00Z'),arrivalUtc:'2026-11-16T22:40:00Z',
    speedKnots:420,speedMps:216.066667
  }]);
  arrivalField.value='23:30';
  await vm.runInContext('openCatPlanner()',sandbox,{timeout:2000});
  assert.equal(catPlannerRequests.length,2,'A stale arrival time must not apply the previously calculated speed');
  arrivalField.value='';
  vm.runInContext('generateWindyPlannerLink()',sandbox,{timeout:2000});

  // Changing either input MUST invalidate the previously generated URL.
  timeField.value='21:00';
  vm.runInContext('departureInputChanged({currentTarget:{id:"fr-etd-time",value:"21:00"}})',sandbox,{timeout:2000});
  assert.equal(vm.runInContext('windyPlannerUrl',sandbox),'', 'Never retain an old URL after UTC changes');
  vm.runInContext('generateWindyPlannerLink()',sandbox,{timeout:2000});
  assert.equal(vm.runInContext('windyPlannerUrl',sandbox),
    'https://www.windy.com/route-planner/ifr/55.9726,37.4146;50.0379,8.5622?2026-11-16-21');
  // Even if an iPad picker never sent an event, generating reads live DOM.
  timeField.value='15:00';
  vm.runInContext('generateWindyPlannerLink()',sandbox,{timeout:2000});
  assert.equal(vm.runInContext('windyPlannerUrl',sandbox),
    'https://www.windy.com/route-planner/ifr/55.9726,37.4146;50.0379,8.5622?2026-11-16-15');
  timeField.value='invalid-time';
  vm.runInContext('generateWindyPlannerLink()',sandbox,{timeout:2000});
  assert.equal(vm.runInContext('windyPlannerUrl',sandbox),'','Invalid UTC must not produce a clickable old URL');
  assert.equal(vm.runInContext('windyPlannerNote',sandbox),'Ссылка не сформирована',
    'Only the short error message should be displayed');
  assert.equal(plannerRequests.length,0,'No internal native planner action should be sent');
  await vm.runInContext('gpxXml="<gpx/>";gpxDownloadHref="blob:test";gpxFileName="route.gpx";sharePlannerGpx()',sandbox,{timeout:2000});
  assert.equal(sharedFiles.length,1,'iPad should receive native share request');
  assert.equal(sharedFiles[0].files[0].name,'route.gpx');
  assert.equal(downloadedFiles.length,0,'Do not download if sharing succeeded');
  // Browser without a Share Sheet downloads immediately from the same click.
  sandbox.navigator={};
  await vm.runInContext('sharePlannerGpx()',sandbox,{timeout:2000});
  assert.deepEqual(downloadedFiles,[['blob:test','route.gpx']]);
  await vm.runInContext('parsed={segments:[]};etdDate="2026-11-13";etdTime="01:20";departureInputChanged()',sandbox,{timeout:2000});
  assert.equal(vm.runInContext('gpxXml',sandbox),'<gpx>2026-11-13T01:20:00Z</gpx>',
    'Changing UTC fields should regenerate GPX without a new route build');
  assert.equal(vm.runInContext('gpxDownloadHref',sandbox),'blob:new-dated-gpx');
  console.log('PASS: Svelte startup, IFR handoff with confirmed UTC, and GPX share');
}finally{
  rmSync(entry,{force:true});rmSync(temp,{recursive:true,force:true});
}
