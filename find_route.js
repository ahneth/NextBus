// --- Find Route Tab: GPS Discovery, Lazy Leaflet Map, Smart Filter & 1-Tap Add ---
let leafletMap = null;
let mapLayerGroup = null;
let filterDebounceTimer = null;

function switchTab(tab) {
    appState.activeTab = tab;
    const isEta = tab === 'eta';

    document.getElementById('viewEta').classList.toggle('hidden', !isEta);
    document.getElementById('viewFind').classList.toggle('hidden', isEta);
    document.getElementById('navTabEta').classList.toggle('active', isEta);
    document.getElementById('navTabFind').classList.toggle('active', !isEta);

    if (!isEta && appState.find.mapVisible && leafletMap) {
        setTimeout(() => leafletMap.invalidateSize(), 60);
    }
}

function setSearchRadius(meters) {
    appState.find.radiusM = meters;
    document.querySelectorAll('.radius-pill').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.radius, 10) === meters);
    });

    if (appState.find.lat !== null && appState.find.lng !== null) {
        runNearbySearchForCoords(appState.find.lat, appState.find.lng, appState.find.accuracy);
    }
}


function updateInactiveToggleBtn() {
    const btn = document.getElementById('btnToggleInactive');
    if (!btn) return;
    btn.classList.toggle('active', appState.find.showInactive);
    btn.innerText = appState.find.showInactive
        ? getDisplayName('No Bus ✓', '無班次 ✓')
        : getDisplayName('No Bus', '顯示無班次');
}

function toggleShowInactive() {
    appState.find.showInactive = !appState.find.showInactive;
    updateInactiveToggleBtn();
    updateFindStatusBanner();
    renderNearbyList();
}

function toggleNearbyMap() {
    appState.find.mapVisible = !appState.find.mapVisible;
    const wrap = document.getElementById('nearbyMapWrap');
    const btn = document.getElementById('btnToggleMap');

    wrap.classList.toggle('hidden', !appState.find.mapVisible);
    btn.innerText = appState.find.mapVisible
        ? getDisplayName('Hide Map', '隱藏地圖')
        : getDisplayName('Show Map', '顯示地圖');

    if (appState.find.mapVisible) {
        initOrUpdateMap();
    }
}

function initOrUpdateMap() {
    if (!appState.find.mapVisible) return;
    if (typeof L === 'undefined') return;

    const lat = appState.find.lat ?? 22.3193;
    const lng = appState.find.lng ?? 114.1694;

    if (!leafletMap) {
        leafletMap = L.map('nearbyMap', { zoomControl: true, attributionControl: true }).setView([lat, lng], 17);
        leafletMap.attributionControl.setPrefix(false);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '© OpenStreetMap'
        }).addTo(leafletMap);
        mapLayerGroup = L.layerGroup().addTo(leafletMap);
    }

    mapLayerGroup.clearLayers();

    if (appState.find.lat !== null && appState.find.lng !== null) {
        // Radius circle
        L.circle([lat, lng], {
            radius: appState.find.radiusM,
            color: '#0284C7',
            fillColor: '#38BDF8',
            fillOpacity: 0.14,
            weight: 1.5
        }).addTo(mapLayerGroup);

        // User location dot
        L.circleMarker([lat, lng], {
            radius: 7,
            color: '#FFFFFF',
            weight: 2.5,
            fillColor: '#0284C7',
            fillOpacity: 1
        }).bindTooltip(getDisplayName('You are here', '你的位置')).addTo(mapLayerGroup);

        // Bus stop group markers
        appState.find.groups.forEach(g => {
            const hasKmb = g.operators.includes('kmb');
            const hasCtb = g.operators.includes('ctb');
            const color = (hasKmb && hasCtb) ? '#00B8A9' : (hasCtb ? '#EAB308' : '#E4002B');
            const marker = L.circleMarker([g.lat, g.lng], {
                radius: 7,
                color: '#FFFFFF',
                weight: 2,
                fillColor: color,
                fillOpacity: 0.95
            }).addTo(mapLayerGroup);

            marker.bindTooltip(`${getDisplayName(g.name_en, g.name_tc)} (${Math.round(g.distM)}m)`);
            marker.on('click', () => focusStopGroupCard(g.id));
        });

        // Highlight & flash the selected route's exact bus stop pin
        const sel = appState.find.selectedPinStop;
        if (sel && sel.lat && sel.lng) {
            const pulseIcon = L.divIcon({
                className: 'map-pulse-icon',
                html: '<div class="map-pulse-wrap"><div class="map-pulse-ring"></div><div class="map-pulse-core"></div></div>',
                iconSize: [28, 28],
                iconAnchor: [14, 14]
            });
            const selMarker = L.marker([sel.lat, sel.lng], { icon: pulseIcon, zIndexOffset: 1000 })
                .addTo(mapLayerGroup);
            selMarker.bindTooltip(sel.label, { permanent: false, direction: 'top', offset: [0, -10] }).openTooltip();
            const zoom = Math.max(17, appState.find.radiusM <= 50 ? 18 : 17);
            leafletMap.setView([sel.lat, sel.lng], zoom, { animate: true });
        } else {
            const zoom = appState.find.radiusM <= 50 ? 18 : (appState.find.radiusM <= 250 ? 16 : 15);
            leafletMap.setView([lat, lng], zoom);
        }
    }

    setTimeout(() => leafletMap.invalidateSize(), 60);
}

function focusStopGroupCard(groupId) {
    appState.find.collapsedGroups.delete(groupId);
    renderNearbyList();
    const el = document.getElementById(`card-${groupId}`);
    if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        el.classList.add('highlight');
        setTimeout(() => el.classList.remove('highlight'), 1400);
    }
}

async function locateAndFindNearby() {
    appState.find.isLocating = true;
    document.getElementById('txtLocate').innerText = getDisplayName('Locating...', '定位中...');

    try {
        const pos = await getUserPosition();
        appState.find.isLocating = false;
        document.getElementById('txtLocate').innerText = getDisplayName('Locate', '定位');
        await runNearbySearchForCoords(pos.lat, pos.lng, pos.accuracy);
    } catch (err) {
        appState.find.isLocating = false;
        document.getElementById('txtLocate').innerText = getDisplayName('Locate', '定位');
        const listEl = document.getElementById('nearbyList');
        listEl.innerHTML = `<div class="empty-card">
            ${getDisplayName(
                'GPS access was denied or unavailable. Allow location access on HTTPS, or test with a sample location:',
                '無法取得 GPS 定位。請在 HTTPS 網頁允許位置權限，或選擇測試地點：'
            )}
            <div class="sim-gps-row">
                <button class="pill-btn" onclick="runNearbySearchForCoords(22.3122, 114.2255, 15)">${getDisplayName('Kwun Tong', '觀塘')}</button>
                <button class="pill-btn" onclick="runNearbySearchForCoords(22.2952, 114.2704, 15)">${getDisplayName('LOHAS Park', '日出康城')}</button>
                <button class="pill-btn" onclick="runNearbySearchForCoords(22.3193, 114.1694, 15)">${getDisplayName('Mong Kok', '旺角')}</button>
            </div>
        </div>`;
    }
}

async function runNearbySearchForCoords(lat, lng, accuracy) {
    appState.find.lat = lat;
    appState.find.lng = lng;
    appState.find.accuracy = accuracy;

    showLoading(true);
    try {
        const [kmbStops, ctbStops] = await Promise.all([
            loadAllKmbStopsOnDemand(),
            loadAllCtbStopsOnDemand()
        ]);

        appState.find.kmbLoadedCount = kmbStops.length;
        appState.find.ctbLoadedCount = ctbStops.length;
        const allStops = [...kmbStops, ...ctbStops];
        const radius = appState.find.radiusM;

        const nearbyStops = [];
        let minDist = Infinity;
        for (const s of allStops) {
            const distM = haversineMeters(lat, lng, s.lat, s.long);
            if (distM < minDist) minDist = distM;
            if (distM <= radius) {
                nearbyStops.push({ ...s, distM });
            }
        }
        appState.find.nearestStopDistM = Number.isFinite(minDist) ? Math.round(minDist) : null;

        const groups = clusterNearbyStops(nearbyStops);

        // Fetch live routes & ETAs on demand for each matched nearby stop (capped cleanly for dense 200m areas)
        const stopsToQuery = groups.slice(0, 14).flatMap(g => g.stops);
        const stopRoutesMap = new Map();

        await Promise.all(stopsToQuery.map(async (s) => {
            const routes = s.operator === 'kmb'
                ? await fetchNearbyKmbStopRoutes(s)
                : await fetchNearbyCtbStopRoutes(s);
            stopRoutesMap.set(`${s.operator}|${s.id}`, routes);
        }));

        groups.forEach(g => {
            const seen = new Set();
            const merged = [];
            g.stops.forEach(s => {
                const list = stopRoutesMap.get(`${s.operator}|${s.id}`) || [];
                list.forEach(r => {
                    const key = `${r.operator}|${r.route}|${r.bound}|${(r.dest_tc || r.dest_en || '').trim()}`;
                    if (!seen.has(key)) {
                        seen.add(key);
                        merged.push(r);
                    }
                });
            });
            // Natural route sort (e.g. 5D, 298X, 797)
            merged.sort((a, b) => a.route.localeCompare(b.route, undefined, { numeric: true }));
            g.routes = merged;
        });

        // Keep only groups that have at least 1 active route (or keep all if none have ETAs yet)
        const activeGroups = groups.filter(g => g.routes.length > 0);
        appState.find.groups = activeGroups.length > 0 ? activeGroups : groups;
        appState.find.collapsedGroups.clear();
        appState.find.selectedPinStop = null;

        updateFindStatusBanner();
        renderNearbyList();
        if (appState.find.mapVisible) {
            initOrUpdateMap();
        }

        // If user already has a filter typed, also trigger via-stop check if needed
        if (appState.find.filterQuery.trim().length >= 2) {
            triggerOnDemandViaStops();
        }
    } finally {
        showLoading(false);
    }
}

function updateFindStatusBanner() {
    const row = document.getElementById('findStatusRow');
    const txt = document.getElementById('findStatusText');
    if (appState.find.lat === null) {
        row.classList.add('hidden');
        return;
    }

    const visibleGroups = appState.find.groups.filter(g =>
        appState.find.showInactive || g.routes.some(r => r.etas && r.etas.length > 0)
    );
    const groupCount = visibleGroups.length;
    const routeCount = appState.find.groups.reduce((sum, g) => sum + g.routes.filter(r =>
        appState.find.showInactive || (r.etas && r.etas.length > 0)
    ).length, 0);
    const accStr = appState.find.accuracy ? `±${appState.find.accuracy}m · ` : '';

    txt.innerText = getDisplayName(
        `${accStr}${groupCount} stop groups · ${routeCount} routes (${appState.find.radiusM}m)`,
        `${accStr}${groupCount} 個車站群組 · ${routeCount} 條路線 (${appState.find.radiusM}米)`
    );
    row.classList.remove('hidden');
}

function toggleStopGroupCollapse(groupId) {
    if (appState.find.collapsedGroups.has(groupId)) {
        appState.find.collapsedGroups.delete(groupId);
    } else {
        appState.find.collapsedGroups.add(groupId);
    }
    renderNearbyList();
}

function handleFindFilterInput(val) {
    appState.find.filterQuery = val;
    document.getElementById('btnClearFilter').classList.toggle('hidden', val.length === 0);
    renderNearbyList();

    if (filterDebounceTimer) clearTimeout(filterDebounceTimer);
    if (val.trim().length >= 2 && appState.find.groups.length > 0) {
        filterDebounceTimer = setTimeout(() => {
            triggerOnDemandViaStops();
        }, 350);
    }
}

function clearFindFilter() {
    const inp = document.getElementById('findFilterInput');
    inp.value = '';
    handleFindFilterInput('');
    inp.focus();
}

async function triggerOnDemandViaStops() {
    const allRoutes = appState.find.groups.flatMap(g => g.routes);
    const needFetch = allRoutes.filter(r => !Array.isArray(r.viaStops));
    if (needFetch.length === 0) return;

    const viaEl = document.getElementById('findViaStatus');
    appState.find.isLoadingVia = true;
    viaEl.innerText = getDisplayName('Checking via stops...', '載入途經車站...');
    viaEl.classList.remove('hidden');

    // Fetch downstream stops in small batches so mobile stays responsive
    const batchSize = 8;
    for (let i = 0; i < needFetch.length; i += batchSize) {
        const batch = needFetch.slice(i, i + batchSize);
        await Promise.all(batch.map(r => loadDownstreamViaStops(r)));
    }

    appState.find.isLoadingVia = false;
    viaEl.classList.add('hidden');
    renderNearbyList();
}

function getNearbyBookmarkId(r) {
    return `${r.route}-${r.operator}-${r.bound}-${r.stop.id}`;
}


function selectNearbyRouteForMap(groupIdx, routeIdx) {
    const g = appState.find.groups[groupIdx];
    if (!g || !g.routes[routeIdx]) return;
    const r = g.routes[routeIdx];
    const stopLat = r.stop && r.stop.lat ? r.stop.lat : g.lat;
    const stopLng = r.stop && r.stop.long ? r.stop.long : g.lng;
    const stopName = r.stop ? getDisplayName(r.stop.name_en, r.stop.name_tc) : getDisplayName(g.name_en, g.name_tc);
    const routeKey = `${g.id}|${r.operator}|${r.route}|${r.bound}`;

    appState.find.selectedPinStop = {
        lat: stopLat,
        lng: stopLng,
        label: `${r.route} · ${stopName}`,
        groupId: g.id,
        routeKey: routeKey
    };

    // Auto-show map if hidden so user immediately sees where the stop is
    if (!appState.find.mapVisible) {
        appState.find.mapVisible = true;
        document.getElementById('nearbyMapWrap').classList.remove('hidden');
        document.getElementById('btnToggleMap').innerText = getDisplayName('Hide Map', '隱藏地圖');
    }

    initOrUpdateMap();
    renderNearbyList();
}

function toggleNearbyFavorite(groupIdx, routeIdx) {
    const group = appState.find.groups[groupIdx];
    if (!group || !group.routes[routeIdx]) return;
    const r = group.routes[routeIdx];
    const bId = getNearbyBookmarkId(r);

    let bookmarks = getBookmarks();
    const exists = bookmarks.some(b => b.id === bId);

    if (exists) {
        bookmarks = bookmarks.filter(b => b.id !== bId);
        delete appState.favoriteEtas[bId];
        delete appState.favoriteErrors[bId];
        appState.expandedFavIds.delete(bId);
    } else {
        bookmarks.push({
            id: bId,
            route: r.route,
            dirObj: {
                operator: r.operator,
                bound: r.bound,
                service_type: r.service_type,
                dest_en: r.dest_en,
                dest_tc: r.dest_tc
            },
            stop: {
                id: r.stop.id,
                seq: r.seq,
                name_en: r.stop.name_en,
                name_tc: r.stop.name_tc
            }
        });
        if (r.etas && r.etas.length > 0) {
            appState.favoriteEtas[bId] = [...r.etas];
        }
    }

    saveBookmarks(bookmarks);
    renderBookmarks();
    renderNearbyList();

    if (!exists) {
        ensureAutoRefreshRunning();
    }
}

function matchRouteAgainstQuery(r, q) {
    if (!q) return { matched: true, viaStop: null };
    const lower = q.toLowerCase();

    // 1. Route number match
    if ((r.route || '').toLowerCase().includes(lower)) {
        return { matched: true, viaStop: null };
    }
    // 2. Final destination match (EN or TC)
    if ((r.dest_en || '').toLowerCase().includes(lower) || (r.dest_tc || '').toLowerCase().includes(lower)) {
        return { matched: true, viaStop: null };
    }
    // 3. Downstream intermediate stops match
    if (Array.isArray(r.viaStops)) {
        const hit = r.viaStops.find(s =>
            (s.name_en || '').toLowerCase().includes(lower) ||
            (s.name_tc || '').toLowerCase().includes(lower)
        );
        if (hit) {
            return { matched: true, viaStop: hit };
        }
    }
    return { matched: false, viaStop: null };
}

function renderNearbyList() {
    const listEl = document.getElementById('nearbyList');
    if (appState.find.lat === null) {
        listEl.innerHTML = `<div class="empty-card">${getDisplayName(
            'Tap <strong>Locate</strong> to find nearby bus stops and routes within your selected radius.',
            '點擊 <strong>定位</strong> 尋找指定範圍內的附近巴士站及路線。'
        )}</div>`;
        return;
    }

    if (appState.find.groups.length === 0) {
        const totalLoaded = appState.find.kmbLoadedCount + appState.find.ctbLoadedCount;
        let msgHtml = '';
        if (totalLoaded === 0) {
            msgHtml = getDisplayName(
                'Could not load bus stop directory from the open data API (KMB: 0, CTB: 0). Tap <strong>Locate</strong> to retry.',
                '無法從開放數據 API 載入巴士站列表（九巴：0，城巴：0）。請點擊 <strong>定位</strong> 重試。'
            );
        } else {
            const nearestNote = appState.find.nearestStopDistM !== null
                ? getDisplayName(
                    ` Nearest loaded stop is ${appState.find.nearestStopDistM}m away (KMB: ${appState.find.kmbLoadedCount}, CTB: ${appState.find.ctbLoadedCount}).`,
                    ` 最近已載入車站距離 ${appState.find.nearestStopDistM} 米（九巴：${appState.find.kmbLoadedCount}，城巴：${appState.find.ctbLoadedCount}）。`
                )
                : '';
            msgHtml = getDisplayName(
                `No bus stops found within ${appState.find.radiusM}m.${nearestNote}`,
                `${appState.find.radiusM}米內找不到已載入的巴士站。${nearestNote}`
            );
        }
        listEl.innerHTML = `<div class="empty-card">${msgHtml}</div>`;
        return;
    }

    const q = appState.find.filterQuery.trim();
    const savedIds = new Set(getBookmarks().map(b => b.id));
    const nowMs = Date.now();
    const minUnit = getDisplayName('m', '分');
    const nowLabel = getDisplayName('Now', '即將');

    const groupHtmlList = [];

    appState.find.groups.forEach((g, gIdx) => {
        const matchedEntries = [];
        g.routes.forEach((r, rIdx) => {
            const hasActiveEta = r.etas && r.etas.length > 0;
            if (!appState.find.showInactive && !hasActiveEta) return;
            const res = matchRouteAgainstQuery(r, q);
            if (res.matched) {
                matchedEntries.push({ r, rIdx, viaStop: res.viaStop });
            }
        });

        if (matchedEntries.length === 0 && (q || !appState.find.showInactive)) return;

        const isCollapsed = !q && appState.find.collapsedGroups.has(g.id);
        const groupName = getDisplayName(g.name_en, g.name_tc);
        const poleNote = g.stops.length > 1
            ? getDisplayName(`${g.stops.length} nearby poles grouped`, `已合併附近 ${g.stops.length} 個站位`)
            : g.operators.map(o => o.toUpperCase()).join(' / ');

        let bodyHtml = '';
        if (!isCollapsed) {
            if (matchedEntries.length === 0) {
                bodyHtml = `<div class="nearby-route-row"><span class="eta-chip-none">${getDisplayName('No active buses right now', '暫無實時班次')}</span></div>`;
            } else {
                bodyHtml = matchedEntries.map(({ r, rIdx, viaStop }) => {
                    const opClass = r.operator === 'ctb' ? 'ctb' : 'kmb';
                    const destName = getDisplayName(r.dest_en, r.dest_tc);
                    const bId = getNearbyBookmarkId(r);
                    const isSaved = savedIds.has(bId);

                    let etaHtml = `<span class="eta-chip-none">${getDisplayName('No bus', '無班次')}</span>`;
                    if (r.etas && r.etas.length > 0) {
                        const d = new Date(r.etas[0].eta);
                        const diff = Math.max(0, Math.floor((d.getTime() - nowMs) / 60000));
                        const mTxt = diff === 0 ? nowLabel : `${diff}${minUnit}`;
                        const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                        etaHtml = `<div class="nearby-eta-mini">
                            <span class="nearby-eta-min ${diff < 5 ? 'urgent' : ''}">${mTxt}</span>
                            <span class="nearby-eta-clock">${hhmm}</span>
                        </div>`;
                    }

                    const viaHtml = viaStop
                        ? `<span class="nearby-via-tag">${getDisplayName('Via', '經')} ${getDisplayName(viaStop.name_en, viaStop.name_tc)}</span>`
                        : '';

                    const routeKey = `${g.id}|${r.operator}|${r.route}|${r.bound}`;
                    const isPinSelected = appState.find.selectedPinStop && appState.find.selectedPinStop.routeKey === routeKey;

                    return `<div class="nearby-route-row${isPinSelected ? ' pin-selected' : ''}" onclick="selectNearbyRouteForMap(${gIdx}, ${rIdx})">
                        <div class="nearby-route-left">
                            <div class="nearby-route-top">
                                <span class="route-badge ${opClass}">${r.route}</span>
                                <span class="fav-dest">→ ${destName}</span>
                            </div>
                            ${viaHtml}
                        </div>
                        <div class="nearby-route-right">
                            ${etaHtml}
                            <button class="btn-star-add ${isSaved ? 'saved' : ''}" onclick="event.stopPropagation(); toggleNearbyFavorite(${gIdx}, ${rIdx})" title="${isSaved ? getDisplayName('Remove from ETA', '從實時到站移除') : getDisplayName('Add to ETA', '加入實時到站')}" aria-label="Toggle favorite">${isSaved ? '★' : '☆'}</button>
                        </div>
                    </div>`;
                }).join('');
            }
        }

        groupHtmlList.push(`<div class="stop-group-card" id="card-${g.id}">
            <div class="stop-group-header" onclick="toggleStopGroupCollapse('${g.id}')">
                <div class="stop-group-title-wrap">
                    <span class="stop-group-name">${groupName}</span>
                    <span class="stop-group-sub">${poleNote}</span>
                </div>
                <div class="stop-group-meta">
                    <span class="dist-badge">${Math.round(g.distM)}m</span>
                    <span class="count-badge">${matchedEntries.length} ${getDisplayName('rt', '線')}</span>
                </div>
            </div>
            <div class="stop-routes-body">${bodyHtml}</div>
        </div>`);
    });

    if (groupHtmlList.length === 0) {
        if (!q && !appState.find.showInactive) {
            listEl.innerHTML = `<div class="empty-card">
                ${getDisplayName(
                    'No active buses at nearby stops right now.',
                    '附近車站暫時沒有實時班次。'
                )}
                <div class="sim-gps-row">
                    <button class="pill-btn" onclick="toggleShowInactive()">${getDisplayName('Show Inactive Routes', '顯示無班次路線')}</button>
                </div>
            </div>`;
        } else {
            listEl.innerHTML = `<div class="empty-card">${getDisplayName(
                'No nearby routes match your filter.',
                '附近沒有符合篩選條件的路線。'
            )}</div>`;
        }
    } else {
        listEl.innerHTML = groupHtmlList.join('');
    }
}
