// --- IndexedDB Lightweight Cache (24h TTL for static stop lists) ---
const IDB_NAME = 'NextBusHKCache';
const IDB_STORE = 'kv';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function openCacheDb() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) { reject(new Error('No IndexedDB')); return; }
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains(IDB_STORE)) {
                req.result.createObjectStore(IDB_STORE);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function idbGet(key) {
    try {
        const db = await openCacheDb();
        return await new Promise((resolve) => {
            const tx = db.transaction(IDB_STORE, 'readonly');
            const req = tx.objectStore(IDB_STORE).get(key);
            req.onsuccess = () => {
                const rec = req.result;
                if (rec && (Date.now() - rec.ts) < CACHE_TTL_MS) {
                    resolve(rec.val);
                } else {
                    resolve(null);
                }
            };
            req.onerror = () => resolve(null);
        });
    } catch (e) {
        return null;
    }
}

async function idbSet(key, val) {
    try {
        const db = await openCacheDb();
        await new Promise((resolve) => {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put({ ts: Date.now(), val }, key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    } catch (e) {}
}

// --- Core Fetch Logic (KMB & Citybus Open Data APIs) ---
async function populateMatches() {
    appState.availableDirs = [];

    // 1. KMB Matches - Fetch Master List once per session and filter locally
    try {
        if (!kmbRouteListCache) {
            const kmbRes = await fetch(`https://data.etabus.gov.hk/v1/transport/kmb/route/`);
            if (kmbRes.ok) {
                const kmbJson = await kmbRes.json();
                kmbRouteListCache = kmbJson.data;
            }
        }

        if (kmbRouteListCache) {
            const matches = kmbRouteListCache.filter(r => r.route === appState.route);
            if (matches.length > 0) {
                const seenBounds = new Set();
                matches.sort((a, b) => parseInt(a.service_type) - parseInt(b.service_type)).forEach(r => {
                    if (!seenBounds.has(r.bound)) {
                        seenBounds.add(r.bound);
                        appState.availableDirs.push({
                            operator: 'kmb',
                            bound: r.bound,
                            service_type: r.service_type,
                            dest_en: r.dest_en,
                            dest_tc: r.dest_tc
                        });
                    }
                });
            }
        }
    } catch (e) { console.warn("KMB search issue", e); }

    // 2. CTB Matches
    try {
        const ctbRes = await fetch(`https://rt.data.gov.hk/v2/transport/citybus/route/CTB/${appState.route}`);
        if (ctbRes.ok) {
            const ctbJson = await ctbRes.json();
            if (ctbJson.data && Object.keys(ctbJson.data).length > 0 && ctbJson.data.route) {
                const rd = ctbJson.data;
                appState.availableDirs.push({ operator: 'ctb', bound: 'outbound', dest_en: rd.dest_en, dest_tc: rd.dest_tc });
                appState.availableDirs.push({ operator: 'ctb', bound: 'inbound', dest_en: rd.orig_en, dest_tc: rd.orig_tc });
            }
        }
    } catch (e) { console.warn("CTB search issue", e); }
}

async function populateStopsForDir() {
    appState.availableStops = [];
    if (!appState.selectedDirObj) return;

    const { operator, bound, service_type } = appState.selectedDirObj;

    try {
        if (operator === 'kmb') {
            const boundMap = { 'O': 'outbound', 'I': 'inbound' };
            const pathDir = boundMap[bound] || 'outbound';

            const rsRes = await fetch(`https://data.etabus.gov.hk/v1/transport/kmb/route-stop/${appState.route}/${pathDir}/${service_type}`);
            const rsJson = await rsRes.json();
            const routeStops = rsJson.data;

            const fetchPromises = routeStops.map(async (rs) => {
                if (!cache.kmb.stops[rs.stop]) {
                    try {
                        const stopRes = await fetch(`https://data.etabus.gov.hk/v1/transport/kmb/stop/${rs.stop}`);
                        if (stopRes.ok) {
                            const stopJson = await stopRes.json();
                            cache.kmb.stops[rs.stop] = stopJson.data;
                        }
                    } catch (err) {}
                }
            });

            await Promise.all(fetchPromises);

            appState.availableStops = routeStops.map(rs => {
                const sInfo = cache.kmb.stops[rs.stop];
                return {
                    id: rs.stop,
                    seq: rs.seq,
                    name_en: sInfo ? sInfo.name_en : rs.stop,
                    name_tc: sInfo ? sInfo.name_tc : rs.stop,
                    lat: sInfo ? parseFloat(sInfo.lat) : null,
                    long: sInfo ? parseFloat(sInfo.long) : null
                };
            });

        } else if (operator === 'ctb') {
            const r = await fetch(`https://rt.data.gov.hk/v2/transport/citybus/route-stop/CTB/${appState.route}/${bound}`);
            const j = await r.json();
            const routeStops = j.data;

            const fetchPromises = routeStops.map(async (rs) => {
                if (!cache.ctb.stops[rs.stop]) {
                    try {
                        const stopRes = await fetch(`https://rt.data.gov.hk/v2/transport/citybus/stop/${rs.stop}`);
                        if (stopRes.ok) {
                            const stopJson = await stopRes.json();
                            cache.ctb.stops[rs.stop] = stopJson.data;
                        }
                    } catch (err) {}
                }
            });

            await Promise.all(fetchPromises);

            appState.availableStops = routeStops.map(rs => {
                const sInfo = cache.ctb.stops[rs.stop];
                return {
                    id: rs.stop,
                    seq: rs.seq,
                    name_en: sInfo ? sInfo.name_en : rs.stop,
                    name_tc: sInfo ? sInfo.name_tc : rs.stop,
                    lat: sInfo ? parseFloat(sInfo.lat) : null,
                    long: sInfo ? parseFloat(sInfo.long) : null
                };
            });
        }
    } catch (e) { console.error("Error populating stops", e); }
}

// Reusable ETA fetcher for both active search and Live Commute Board favorites
async function fetchEtasForRouteStop(route, dirObj, stopId) {
    const { operator, bound, service_type } = dirObj;
    let rawEtas = [];

    if (operator === 'kmb') {
        const svcType = service_type || '1';
        const res = await fetch(`https://data.etabus.gov.hk/v1/transport/kmb/eta/${stopId}/${route}/${svcType}`);
        const j = await res.json();
        rawEtas = (j.data || []).filter(e => e.dir === bound);
    } else {
        const res = await fetch(`https://rt.data.gov.hk/v2/transport/citybus/eta/CTB/${stopId}/${route}`);
        const j = await res.json();
        const dirCode = bound === 'outbound' ? 'O' : 'I';
        rawEtas = (j.data || []).filter(e => e.dir === dirCode);
    }

    return rawEtas
        .filter(e => e.eta)
        .sort((a, b) => new Date(a.eta) - new Date(b.eta))
        .slice(0, 3);
}

async function fetchEtaData() {
    if (!appState.route || !appState.selectedDirObj || !appState.selectedStopId) return;
    try {
        appState.etas = await fetchEtasForRouteStop(appState.route, appState.selectedDirObj, appState.selectedStopId);
        renderEtas();
    } catch (e) {
        document.getElementById('etaContainer').innerHTML = `<div class="message-box" style="color: #DC2626;">${getDisplayName('Error fetching ETAs.', '讀取預計抵達時間失敗。')}</div>`;
    }
}

async function fetchAllFavoriteEtas() {
    const bookmarks = getBookmarks();
    if (bookmarks.length === 0) return;

    await Promise.all(bookmarks.map(async (b) => {
        try {
            appState.favoriteEtas[b.id] = await fetchEtasForRouteStop(b.route, b.dirObj, b.stop.id);
            appState.favoriteErrors[b.id] = false;
        } catch (err) {
            appState.favoriteErrors[b.id] = true;
        }
    }));

    renderBookmarks();
}

// --- On-Demand Live Data for Find Route Tab ---
async function fetchJsonWithRetry(url, retries = 1) {
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            const res = await fetch(url);
            if (res.ok) return await res.json();
        } catch (e) {}
        if (attempt < retries) {
            await new Promise(r => setTimeout(r, 350));
        }
    }
    return null;
}

async function loadAllKmbStopsOnDemand() {
    if (cache.kmb.allStops) return cache.kmb.allStops;

    const cached = await idbGet('kmb_all_stops_v1');
    if (cached && Array.isArray(cached) && cached.length > 0) {
        cache.kmb.allStops = cached;
        cached.forEach(s => { cache.kmb.stops[s.id] = s; });
        return cached;
    }

    let json = await fetchJsonWithRetry('https://data.etabus.gov.hk/v1/transport/kmb/stop', 1);
    if (!json || !Array.isArray(json.data) || json.data.length === 0) {
        json = await fetchJsonWithRetry('https://data.etabus.gov.hk/v1/transport/kmb/stop/', 1);
    }
    if (!json || !Array.isArray(json.data) || json.data.length === 0) return [];

    const normalized = json.data
        .filter(s => s.lat && s.long)
        .map(s => ({
            id: s.stop,
            operator: 'kmb',
            name_en: s.name_en || s.stop,
            name_tc: s.name_tc || s.name_en || s.stop,
            lat: parseFloat(s.lat),
            long: parseFloat(s.long)
        }));

    cache.kmb.allStops = normalized;
    normalized.forEach(s => { cache.kmb.stops[s.id] = s; });
    idbSet('kmb_all_stops_v1', normalized);
    return normalized;
}

async function loadAllCtbStopsOnDemand() {
    if (cache.ctb.allStops && cache.ctb.allStops.length > 0) return cache.ctb.allStops;

    // Daily cache-bust param so browser picks up each 05:37 HKT GitHub Actions refresh
    const todayKey = new Date().toISOString().slice(0, 10);
    const json = await fetchJsonWithRetry(`./ctb_stops.json?d=${todayKey}`, 1);
    if (!json || !Array.isArray(json.stops) || json.stops.length === 0) {
        return [];
    }

    const normalized = json.stops
        .filter(s => s.lat && s.long)
        .map(s => ({
            id: s.id,
            operator: 'ctb',
            name_en: s.name_en || s.id,
            name_tc: s.name_tc || s.name_en || s.id,
            lat: parseFloat(s.lat),
            long: parseFloat(s.long),
            routes: Array.isArray(s.routes) ? s.routes : []
        }));

    cache.ctb.allStops = normalized;
    normalized.forEach(s => { cache.ctb.stops[s.id] = s; });

    // Pre-populate Citybus route-stop sequences for instant downstream via-stop filtering
    if (json.routeStops && typeof json.routeStops === 'object') {
        Object.entries(json.routeStops).forEach(([rk, stopIds]) => {
            if (!Array.isArray(stopIds)) return;
            cache.ctb.routeStops[`ctb|${rk}|1`] = stopIds.map((sid, idx) => {
                const info = cache.ctb.stops[sid];
                return {
                    seq: idx + 1,
                    id: sid,
                    name_en: info ? info.name_en : '',
                    name_tc: info ? info.name_tc : ''
                };
            });
        });
    }

    return normalized;
}

// Returns array of unique route entries serving a KMB stop in 1 API call
async function fetchNearbyKmbStopRoutes(stopObj) {
    const json = await fetchJsonWithRetry(`https://data.etabus.gov.hk/v1/transport/kmb/stop-eta/${stopObj.id}`, 0);
    if (!json || !Array.isArray(json.data)) return [];

    const routeMap = new Map();
    json.data.forEach(e => {
        if (!e.route) return;
        const destKey = (e.dest_tc || e.dest_en || '').trim();
        const key = `${e.route}|${e.dir}|${destKey}`;
        const svcNum = parseInt(e.service_type, 10) || 1;
        if (!routeMap.has(key)) {
            routeMap.set(key, {
                operator: 'kmb',
                route: e.route,
                bound: e.dir,
                service_type: String(svcNum),
                seq: parseInt(e.seq, 10) || 0,
                dest_en: e.dest_en || '',
                dest_tc: e.dest_tc || '',
                stop: stopObj,
                etas: [],
                viaStops: null
            });
        } else {
            // Prefer primary (lowest) service_type when merging duplicate special departures
            const existing = routeMap.get(key);
            if (svcNum < parseInt(existing.service_type, 10)) {
                existing.service_type = String(svcNum);
            }
        }
        if (e.eta) {
            const list = routeMap.get(key).etas;
            if (!list.some(x => x.eta === e.eta)) {
                list.push(e);
            }
        }
    });

    const results = Array.from(routeMap.values());
    results.forEach(r => {
        r.etas.sort((a, b) => new Date(a.eta) - new Date(b.eta));
        r.etas = r.etas.slice(0, 3);
    });
    return results;
}

// Fetch live ETAs for all Citybus routes serving a stop listed in ctb_stops.json
async function fetchNearbyCtbStopRoutes(stopObj) {
    const knownRoutes = Array.isArray(stopObj.routes) ? stopObj.routes : [];
    if (knownRoutes.length === 0) return [];

    const uniqueRouteCodes = [...new Set(knownRoutes.map(r => r.route))];
    const etaByRoute = new Map();

    await Promise.all(uniqueRouteCodes.map(async (routeCode) => {
        const json = await fetchJsonWithRetry(
            `https://rt.data.gov.hk/v2/transport/citybus/eta/CTB/${stopObj.id}/${routeCode}`,
            0
        );
        if (json && Array.isArray(json.data)) {
            etaByRoute.set(routeCode, json.data);
        }
    }));

    return knownRoutes.map(kr => {
        const dirCode = kr.bound === 'outbound' ? 'O' : 'I';
        const raw = (etaByRoute.get(kr.route) || []).filter(e => e.dir === dirCode && e.eta);
        const deduped = [];
        raw.forEach(e => {
            if (!deduped.some(x => x.eta === e.eta)) deduped.push(e);
        });
        deduped.sort((a, b) => new Date(a.eta) - new Date(b.eta));

        return {
            operator: 'ctb',
            route: kr.route,
            bound: kr.bound,
            service_type: '1',
            seq: parseInt(kr.seq, 10) || 0,
            dest_en: kr.dest_en || (deduped[0] ? deduped[0].dest_en : '') || '',
            dest_tc: kr.dest_tc || (deduped[0] ? deduped[0].dest_tc : '') || '',
            stop: stopObj,
            etas: deduped.slice(0, 3),
            viaStops: null
        };
    });
}

// Lazily fetch downstream intermediate stops (seq > currentStopSeq) for a discovered route
async function loadDownstreamViaStops(routeItem) {
    if (Array.isArray(routeItem.viaStops)) return routeItem.viaStops;

    const { operator, route, bound, service_type, seq } = routeItem;
    const cacheKey = `${operator}|${route}|${bound}|${service_type}`;

    let fullStopList = cache[operator].routeStops[cacheKey];
    if (!fullStopList) {
        if (operator === 'kmb') {
            const pathDir = bound === 'I' ? 'inbound' : 'outbound';
            const json = await fetchJsonWithRetry(
                `https://data.etabus.gov.hk/v1/transport/kmb/route-stop/${route}/${pathDir}/${service_type}`,
                0
            );
            if (json && Array.isArray(json.data)) {
                fullStopList = json.data.map(rs => {
                    const info = cache.kmb.stops[rs.stop];
                    return {
                        seq: parseInt(rs.seq, 10) || 0,
                        id: rs.stop,
                        name_en: info ? info.name_en : '',
                        name_tc: info ? info.name_tc : ''
                    };
                });
                cache.kmb.routeStops[cacheKey] = fullStopList;
            }
        } else if (operator === 'ctb') {
            const json = await fetchJsonWithRetry(
                `https://rt.data.gov.hk/v2/transport/citybus/route-stop/CTB/${route}/${bound}`,
                0
            );
            if (json && Array.isArray(json.data)) {
                fullStopList = json.data.map(rs => {
                    const info = cache.ctb.stops[rs.stop];
                    return {
                        seq: parseInt(rs.seq, 10) || 0,
                        id: rs.stop,
                        name_en: info ? info.name_en : '',
                        name_tc: info ? info.name_tc : ''
                    };
                });
                cache.ctb.routeStops[cacheKey] = fullStopList;
            }
        }
    }

    if (!fullStopList) {
        routeItem.viaStops = [];
        return [];
    }

    // Only keep downstream stops strictly after the current stop (seq > currentStopSeq)
    const downstream = seq > 0
        ? fullStopList.filter(s => s.seq > seq)
        : fullStopList;
    routeItem.viaStops = downstream;
    return downstream;
}
