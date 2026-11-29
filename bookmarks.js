// --- Bookmarks & Live Commute Board Logic ---
const BOOKMARK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="#8E8E93" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
</svg>`;

function getBookmarks() {
    try {
        return JSON.parse(localStorage.getItem('hkBusBookmarks') || '[]');
    } catch (e) {
        return [];
    }
}

function saveBookmarks(list) {
    localStorage.setItem('hkBusBookmarks', JSON.stringify(list));
}

function getBookmarkId() {
    if (!appState.route || !appState.selectedDirObj || !appState.selectedStopId) return null;
    return `${appState.route}-${appState.selectedDirObj.operator}-${appState.selectedDirObj.bound}-${appState.selectedStopId}`;
}

function handleEditorAction() {
    if (appState.editingBookmarkId) {
        saveModifiedBookmark();
    } else {
        toggleBookmark();
    }
}

function toggleBookmark() {
    const bId = getBookmarkId();
    if (!bId) return;

    let bookmarks = getBookmarks();
    const exists = bookmarks.some(b => b.id === bId);

    if (exists) {
        bookmarks = bookmarks.filter(b => b.id !== bId);
        delete appState.favoriteEtas[bId];
        delete appState.favoriteErrors[bId];
        appState.expandedFavIds.delete(bId);
    } else {
        const currentStop = appState.availableStops.find(s => s.id === appState.selectedStopId);
        bookmarks.push({
            id: bId,
            route: appState.route,
            dirObj: appState.selectedDirObj,
            stop: currentStop
        });
        if (appState.etas.length > 0) {
            appState.favoriteEtas[bId] = [...appState.etas];
        }
    }

    saveBookmarks(bookmarks);
    updateBookmarkBtn();
    renderBookmarks();

    if (!exists) {
        fetchAllFavoriteEtas();
        ensureAutoRefreshRunning();
    }
}

function saveModifiedBookmark() {
    const oldId = appState.editingBookmarkId;
    const newId = getBookmarkId();
    if (!oldId || !newId) return;

    const bookmarks = getBookmarks();
    const idx = bookmarks.findIndex(b => b.id === oldId);
    if (idx === -1) {
        cancelModifyBookmark();
        return;
    }

    // Prevent accidental duplicate if modified into another existing favorite
    const duplicateExists = bookmarks.some((b, i) => i !== idx && b.id === newId);
    if (duplicateExists) {
        alert(getDisplayName(
            'This route and stop is already in your favorites.',
            '此路線及車站已在常用路線中。'
        ));
        return;
    }

    const currentStop = appState.availableStops.find(s => s.id === appState.selectedStopId);
    bookmarks[idx] = {
        id: newId,
        route: appState.route,
        dirObj: appState.selectedDirObj,
        stop: currentStop
    };
    saveBookmarks(bookmarks);

    if (oldId !== newId) {
        delete appState.favoriteEtas[oldId];
        delete appState.favoriteErrors[oldId];
        if (appState.expandedFavIds.has(oldId)) {
            appState.expandedFavIds.delete(oldId);
            appState.expandedFavIds.add(newId);
        }
    }
    if (appState.etas.length > 0) {
        appState.favoriteEtas[newId] = [...appState.etas];
    }

    appState.editingBookmarkId = null;
    renderEditorModeBanner();
    setSearchPanelOpen(false);
    updateBookmarkBtn();
    renderBookmarks();
    fetchAllFavoriteEtas();
    ensureAutoRefreshRunning();
}

function cancelModifyBookmark() {
    appState.editingBookmarkId = null;
    renderEditorModeBanner();
    updateBookmarkBtn();
    setSearchPanelOpen(false);
    renderBookmarks();
}

async function loadBookmarkIntoEditor(b, editingId) {
    if (!b) return;
    appState.editingBookmarkId = editingId || null;
    setSearchPanelOpen(true);
    renderEditorModeBanner();
    renderBookmarks();

    showLoading(true);
    document.getElementById('routeInput').value = b.route;
    appState.route = b.route;
    appState.selectedDirObj = null;
    appState.selectedStopId = '';
    appState.etas = [];

    await populateMatches();

    appState.selectedDirObj = appState.availableDirs.find(d =>
        d.operator === b.dirObj.operator &&
        d.bound === b.dirObj.bound &&
        (!b.dirObj.service_type || d.service_type === b.dirObj.service_type)
    ) || b.dirObj;

    renderDirectionsDropdown();

    await populateStopsForDir();
    appState.selectedStopId = b.stop ? b.stop.id : '';
    renderStopsDropdown();

    showLoading(false);
    updateBookmarkBtn();

    if (appState.selectedStopId) {
        fetchEtaData();
        ensureAutoRefreshRunning();
    } else {
        renderEtas();
    }
}

function startModifyBookmark(id) {
    const target = getBookmarks().find(b => b.id === id);
    if (!target) return;
    loadBookmarkIntoEditor(target, id);
}

function updateBookmarkBtn() {
    const btn = document.getElementById('btnBookmark');
    const bId = getBookmarkId();

    if (appState.editingBookmarkId) {
        btn.classList.remove('saved');
        btn.classList.add('modifying');
        btn.innerText = getDisplayName('Save', '儲存');
        btn.title = getDisplayName('Save changes', '儲存修改');
        btn.disabled = !bId;
        return;
    }

    btn.classList.remove('modifying');
    btn.innerHTML = BOOKMARK_SVG;
    btn.title = getDisplayName('Save to Favorites', '加入常用路線');

    if (!bId) {
        btn.disabled = true;
        btn.classList.remove('saved');
        return;
    }

    btn.disabled = false;
    const bookmarks = getBookmarks();
    if (bookmarks.some(b => b.id === bId)) {
        btn.classList.add('saved');
    } else {
        btn.classList.remove('saved');
    }
}

function toggleEditFavorites() {
    appState.editFavoritesMode = !appState.editFavoritesMode;
    if (appState.editFavoritesMode) {
        appState.expandedFavIds.clear();
    } else if (appState.editingBookmarkId) {
        appState.editingBookmarkId = null;
        renderEditorModeBanner();
        setSearchPanelOpen(false);
    }
    const editBtn = document.getElementById('btnEditFavs');
    editBtn.classList.toggle('editing', appState.editFavoritesMode);
    editBtn.innerText = appState.editFavoritesMode
        ? getDisplayName('Done', '完成')
        : getDisplayName('Edit', '編輯');
    renderBookmarks();
}

function moveBookmark(index, delta) {
    const bookmarks = getBookmarks();
    const target = index + delta;
    if (target < 0 || target >= bookmarks.length) return;

    const [item] = bookmarks.splice(index, 1);
    bookmarks.splice(target, 0, item);
    saveBookmarks(bookmarks);
    renderBookmarks();
}

function removeBookmarkById(id) {
    let bookmarks = getBookmarks().filter(b => b.id !== id);
    saveBookmarks(bookmarks);
    delete appState.favoriteEtas[id];
    delete appState.favoriteErrors[id];
    appState.expandedFavIds.delete(id);

    if (appState.editingBookmarkId === id) {
        appState.editingBookmarkId = null;
        renderEditorModeBanner();
        setSearchPanelOpen(false);
    }

    if (bookmarks.length === 0) {
        appState.editFavoritesMode = false;
        document.getElementById('btnEditFavs').classList.remove('editing');
    }
    updateBookmarkBtn();
    renderBookmarks();
}

function handleFavoriteClick(id) {
    if (appState.editFavoritesMode) return;

    // When the Add Route editor at the top is open, copy clicked route info into the editor
    if (appState.searchOpen && !appState.editingBookmarkId) {
        const target = getBookmarks().find(b => b.id === id);
        if (target) {
            loadBookmarkIntoEditor(target, null);
        }
        return;
    }

    // Otherwise toggle independent expansion
    if (appState.expandedFavIds.has(id)) {
        appState.expandedFavIds.delete(id);
    } else {
        appState.expandedFavIds.add(id);
    }
    renderBookmarks();
}

function expandAllFavorites() {
    if (appState.editFavoritesMode) return;
    getBookmarks().forEach(b => appState.expandedFavIds.add(b.id));
    renderBookmarks();
}

function collapseAllFavorites() {
    appState.expandedFavIds.clear();
    renderBookmarks();
}

function renderBookmarks() {
    const board = document.getElementById('favoritesBoard');
    const editBtn = document.getElementById('btnEditFavs');
    const expandAllBtn = document.getElementById('btnExpandAll');
    const collapseAllBtn = document.getElementById('btnCollapseAll');
    const bookmarks = getBookmarks();

    if (bookmarks.length === 0) {
        editBtn.classList.add('hidden');
        expandAllBtn.classList.add('hidden');
        collapseAllBtn.classList.add('hidden');
        board.innerHTML = `<div class="empty-card">${getDisplayName(
            'No saved routes yet. Tap <strong>+ Route</strong> to search and bookmark your daily buses.',
            '暫未收藏路線。點擊右上角 <strong>+ 路線</strong> 搜尋並收藏你的常用巴士。'
        )}</div>`;
        return;
    }

    editBtn.classList.remove('hidden');
    editBtn.classList.toggle('editing', appState.editFavoritesMode);
    editBtn.innerText = appState.editFavoritesMode
        ? getDisplayName('Done', '完成')
        : getDisplayName('Edit', '編輯');

    if (appState.editFavoritesMode) {
        expandAllBtn.classList.add('hidden');
        collapseAllBtn.classList.add('hidden');
    } else {
        expandAllBtn.classList.remove('hidden');
        collapseAllBtn.classList.remove('hidden');
        const expandedCount = bookmarks.filter(b => appState.expandedFavIds.has(b.id)).length;
        expandAllBtn.disabled = expandedCount === bookmarks.length;
        collapseAllBtn.disabled = expandedCount === 0;
    }

    const nowMs = Date.now();
    const minUnit = getDisplayName('m', '分');
    const nowLabel = getDisplayName('Now', '即將');

    board.innerHTML = bookmarks.map((b, idx) => {
        const opClass = b.dirObj && b.dirObj.operator === 'ctb' ? 'ctb' : 'kmb';
        const destName = b.dirObj ? getDisplayName(b.dirObj.dest_en, b.dirObj.dest_tc) : '';
        const stopName = b.stop ? getDisplayName(b.stop.name_en, b.stop.name_tc) : '';
        const etas = appState.favoriteEtas[b.id];
        const hasErr = appState.favoriteErrors[b.id];
        const isExpanded = !appState.editFavoritesMode && appState.expandedFavIds.has(b.id);
        const isBeingModified = appState.editingBookmarkId === b.id;

        let rightHtml = '';
        if (appState.editFavoritesMode) {
            rightHtml = `<div class="fav-edit-actions">
                <button class="icon-action-btn modify-btn" onclick="event.stopPropagation(); startModifyBookmark('${b.id}')" title="${getDisplayName('Modify', '修改')}" aria-label="Modify">✎</button>
                <button class="icon-action-btn" onclick="event.stopPropagation(); moveBookmark(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
                <button class="icon-action-btn" onclick="event.stopPropagation(); moveBookmark(${idx}, 1)" ${idx === bookmarks.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
                <button class="icon-action-btn delete-btn" onclick="event.stopPropagation(); removeBookmarkById('${b.id}')" aria-label="Remove">×</button>
            </div>`;
        } else if (hasErr) {
            rightHtml = `<div class="fav-etas"><span class="eta-chip-none">${getDisplayName('Retry', '重試')}</span></div>`;
        } else if (!etas) {
            rightHtml = `<div class="fav-etas"><span class="eta-chip-none">...</span></div>`;
        } else if (etas.length === 0) {
            rightHtml = `<div class="fav-etas"><span class="eta-chip-none">${getDisplayName('No bus', '無班次')}</span></div>`;
        } else {
            const firstDiff = Math.max(0, Math.floor((new Date(etas[0].eta).getTime() - nowMs) / 60000));
            const firstText = firstDiff === 0 ? nowLabel : `${firstDiff}${minUnit}`;
            const urgentClass = firstDiff < 5 ? 'urgent' : '';

            let secondHtml = '';
            if (etas.length > 1) {
                const secondDiff = Math.max(0, Math.floor((new Date(etas[1].eta).getTime() - nowMs) / 60000));
                const secondText = secondDiff === 0 ? nowLabel : `${secondDiff}${minUnit}`;
                secondHtml = `<span class="eta-chip-secondary">· ${secondText}</span>`;
            }

            rightHtml = `<div class="fav-etas">
                <span class="eta-chip-primary ${urgentClass}">${firstText}</span>
                ${secondHtml}
            </div>`;
        }

        let detailHtml = '';
        if (isExpanded) {
            if (!etas || etas.length === 0) {
                detailHtml = `<div class="fav-detail"><div class="fav-detail-row"><span class="fav-detail-rmk">${getDisplayName('No upcoming buses. Service may have ended.', '暫無班次，可能已過服務時間。')}</span></div></div>`;
            } else {
                const rows = etas.map((e, i) => {
                    const etaDate = new Date(e.eta);
                    const diffMins = Math.max(0, Math.floor((etaDate.getTime() - nowMs) / 60000));
                    const minText = diffMins === 0 ? nowLabel : `${diffMins} ${getDisplayName('min', '分鐘')}`;
                    const timeFormatted = etaDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    const remark = getDisplayName(e.rmk_en, e.rmk_tc) || getDisplayName('Real-time', '實時班次');
                    return `<div class="fav-detail-row">
                        <div class="fav-detail-left">
                            <span class="fav-detail-num">${i + 1}</span>
                            <span class="fav-detail-rmk">${remark}</span>
                        </div>
                        <div class="fav-detail-right">
                            <span class="fav-detail-min ${diffMins < 5 ? 'urgent' : ''}">${minText}</span>
                            <span class="fav-detail-time">${timeFormatted}</span>
                        </div>
                    </div>`;
                }).join('');
                detailHtml = `<div class="fav-detail">${rows}</div>`;
            }
        }

        return `<div class="fav-card ${opClass}${isBeingModified ? ' editing-active' : ''}">
            <div class="fav-main" onclick="handleFavoriteClick('${b.id}')">
                <div class="fav-info">
                    <div class="fav-title-row">
                        <span class="route-badge ${opClass}">${b.route}</span>
                        <span class="fav-dest">→ ${destName}</span>
                    </div>
                    <div class="fav-stop">${stopName}</div>
                </div>
                ${rightHtml}
            </div>
            ${detailHtml}
        </div>`;
    }).join('');
}
