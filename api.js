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
                return { id: rs.stop, seq: rs.seq, name_en: sInfo ? sInfo.name_en : rs.stop, name_tc: sInfo ? sInfo.name_tc : rs.stop };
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
                return { id: rs.stop, seq: rs.seq, name_en: sInfo ? sInfo.name_en : rs.stop, name_tc: sInfo ? sInfo.name_tc : rs.stop };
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
