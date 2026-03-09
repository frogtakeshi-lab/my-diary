/* ============================================
   My Diary v3 — 手帳風 Notebook App Logic
   ============================================ */

const MOODS = {
    great: { emoji: '🥰', label: '最高', value: 5, color: '#f8a4c8' },
    good: { emoji: '☺️', label: '良い', value: 4, color: '#a8e6cf' },
    neutral: { emoji: '🍀', label: '普通', value: 3, color: '#ffd3b6' },
    bad: { emoji: '🌧️', label: '悪い', value: 2, color: '#8ecae6' },
    terrible: { emoji: '💧', label: '最悪', value: 1, color: '#b8c0ff' }
};
const MAX_IMAGES = 4;
const IMG_MAX_SIZE = 800;
const IMG_QUALITY = 0.7;

// ─── Date Helpers ───
function todayStr() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function formatDateJa(ds) { if (!ds) return ''; const d = new Date(ds + 'T00:00:00'); const w = ['日', '月', '火', '水', '木', '金', '土']; return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${w[d.getDay()]}）`; }
function formatDateShort(ds) { if (!ds) return ''; const d = new Date(ds + 'T00:00:00'); return `${d.getMonth() + 1}/${d.getDate()}`; }
function getMonthLabel(y, m) { return `${y}年${m + 1}月`; }
function getMoodEmoji(mood) { return MOODS[mood] ? MOODS[mood].emoji : ''; }

// ─── Image Helper ───
function resizeImage(file) {
    return new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = e => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let w = img.width, h = img.height;
                if (w > IMG_MAX_SIZE || h > IMG_MAX_SIZE) {
                    if (w > h) { h = Math.round(h * IMG_MAX_SIZE / w); w = IMG_MAX_SIZE; }
                    else { w = Math.round(w * IMG_MAX_SIZE / h); h = IMG_MAX_SIZE; }
                }
                canvas.width = w; canvas.height = h;
                canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL('image/jpeg', IMG_QUALITY));
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

// ─── Diary Store ───
class DiaryStore {
    constructor(key = 'daily_diary_entries') { this.KEY = key; }
    getAll() { try { return JSON.parse(localStorage.getItem(this.KEY)) || []; } catch { return []; } }
    save(arr) { localStorage.setItem(this.KEY, JSON.stringify(arr)); }
    add(entry) { const arr = this.getAll(); entry.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); entry.createdAt = new Date().toISOString(); entry.updatedAt = entry.createdAt; arr.unshift(entry); this.save(arr); return entry; }
    update(id, data) { const arr = this.getAll(); const i = arr.findIndex(e => e.id === id); if (i === -1) return null; arr[i] = { ...arr[i], ...data, updatedAt: new Date().toISOString() }; this.save(arr); return arr[i]; }
    delete(id) { this.save(this.getAll().filter(e => e.id !== id)); }
    getById(id) { return this.getAll().find(e => e.id === id) || null; }
    search(q) { const lq = q.toLowerCase(); return this.getAll().filter(e => (e.title && e.title.toLowerCase().includes(lq)) || (e.body && e.body.toLowerCase().includes(lq)) || (e.tags && e.tags.some(t => t.toLowerCase().includes(lq)))); }
    getByDate(ds) { return this.getAll().filter(e => e.date === ds); }
    getByMonth(y, m) { const pre = `${y}-${String(m + 1).padStart(2, '0')}`; return this.getAll().filter(e => e.date && e.date.startsWith(pre)); }
    getAllTags() { const tags = new Set(); this.getAll().forEach(e => (e.tags || []).forEach(t => tags.add(t))); return [...tags].sort(); }
    exportData() { return JSON.stringify(this.getAll(), null, 2); }
    importData(json) { const data = JSON.parse(json); if (!Array.isArray(data)) throw new Error('Invalid'); const ex = this.getAll(); const ids = new Set(ex.map(e => e.id)); let n = 0; data.forEach(e => { if (!ids.has(e.id)) { ex.push(e); n++; } }); ex.sort((a, b) => (b.date || '').localeCompare(a.date || '')); this.save(ex); return n; }
}

// ─── Schedule Store ───
class ScheduleStore {
    constructor() { this.KEY = 'daily_diary_schedules'; }
    getAll() { try { return JSON.parse(localStorage.getItem(this.KEY)) || []; } catch { return []; } }
    save(arr) { localStorage.setItem(this.KEY, JSON.stringify(arr)); }
    add(s) { const arr = this.getAll(); s.id = 's_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); arr.push(s); this.save(arr); return s; }
    update(id, data) { const arr = this.getAll(); const i = arr.findIndex(e => e.id === id); if (i === -1) return null; arr[i] = { ...arr[i], ...data }; this.save(arr); return arr[i]; }
    delete(id) { this.save(this.getAll().filter(e => e.id !== id)); }
    getById(id) { return this.getAll().find(e => e.id === id) || null; }
    getByDate(ds) { return this.getAll().filter(e => e.date === ds); }
    getByMonth(y, m) { const pre = `${y}-${String(m + 1).padStart(2, '0')}`; return this.getAll().filter(e => e.date && e.date.startsWith(pre)); }
}

// ─── Main App ───
class DiaryApp {
    constructor() {
        this.diary = new DiaryStore(); this.schedule = new ScheduleStore();
        this.currentScreen = 'home'; this.homeTab = 'diary';
        this.editingId = null; this.editingImages = []; this.editingTags = []; this.editingVoices = []; this.editingDrawings = []; this.editingLocation = null;
        this.calYear = new Date().getFullYear(); this.calMonth = new Date().getMonth(); this.selectedCalDate = null;
        this.searchQuery = ''; this.activeTagFilter = null; this.fabOpen = false; this.editingScheduleId = null;
        this.mediaRecorder = null; this.recordingChunks = [];
        this.drawColor = '#4a3728'; this.drawSize = 2; this.drawEraser = false; this.isDrawing = false;
        this.initTheme(); this.initAccent(); this.initReminder(); this.bindEvents(); this.navigate('home');
    }

    // ── Theme ──
    initTheme() { if (localStorage.getItem('diary_theme') === 'dark') document.documentElement.setAttribute('data-theme', 'dark'); }
    toggleTheme() {
        const dark = document.documentElement.getAttribute('data-theme') === 'dark';
        if (dark) { document.documentElement.removeAttribute('data-theme'); localStorage.setItem('diary_theme', 'light'); }
        else { document.documentElement.setAttribute('data-theme', 'dark'); localStorage.setItem('diary_theme', 'dark'); }
    }

    // ── Accent Color ──
    initAccent() {
        const a = localStorage.getItem('diary_accent') || 'pink';
        if (a !== 'pink') document.documentElement.setAttribute('data-accent', a);
        document.querySelectorAll('.accent-dot').forEach(d => { d.classList.toggle('selected', d.dataset.accent === a); });
    }
    setAccent(accent) {
        localStorage.setItem('diary_accent', accent);
        if (accent === 'pink') document.documentElement.removeAttribute('data-accent');
        else document.documentElement.setAttribute('data-accent', accent);
        document.querySelectorAll('.accent-dot').forEach(d => d.classList.toggle('selected', d.dataset.accent === accent));
        this.showToast('テーマカラーを変更しました ♡');
    }

    // ── Reminder ──
    initReminder() {
        const enabled = localStorage.getItem('diary_reminder') === 'true';
        const time = localStorage.getItem('diary_reminder_time') || '21:00';
        const toggle = document.getElementById('reminder-toggle');
        const timeInput = document.getElementById('reminder-time');
        if (toggle) toggle.checked = enabled;
        if (timeInput) timeInput.value = time;
        if (enabled) this.startReminderCheck();
    }
    startReminderCheck() {
        if (this._reminderInterval) clearInterval(this._reminderInterval);
        this._reminderInterval = setInterval(() => {
            const now = new Date();
            const targetTime = localStorage.getItem('diary_reminder_time') || '21:00';
            const [h, m] = targetTime.split(':').map(Number);
            if (now.getHours() === h && now.getMinutes() === m && localStorage.getItem('diary_reminder') === 'true') {
                const lastNotif = localStorage.getItem('diary_last_notif');
                if (lastNotif !== todayStr()) {
                    localStorage.setItem('diary_last_notif', todayStr());
                    this.sendNotification();
                }
            }
        }, 30000);
    }
    async sendNotification() {
        if (!('Notification' in window)) return;
        if (Notification.permission === 'default') await Notification.requestPermission();
        if (Notification.permission === 'granted') { new Notification('📓 My Diary', { body: '今日の日記を書きましょう ♪', icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">📓</text></svg>' }); }
    }

    // ── Events ──
    bindEvents() {
        document.querySelectorAll('.nav-item').forEach(b => b.addEventListener('click', () => this.navigate(b.dataset.screen)));
        document.getElementById('btn-fab').addEventListener('click', () => this.toggleFab());
        document.getElementById('btn-fab-diary').addEventListener('click', () => { this.closeFab(); this.openEditor(); });
        document.getElementById('btn-fab-schedule').addEventListener('click', () => { this.closeFab(); this.openScheduleModal(); });
        document.getElementById('btn-back').addEventListener('click', () => this.goBack());
        document.getElementById('btn-theme').addEventListener('click', () => this.toggleTheme());
        document.getElementById('btn-search').addEventListener('click', () => this.toggleSearch());
        document.getElementById('search-input').addEventListener('input', e => { this.searchQuery = e.target.value; this.renderHome(); });
        document.getElementById('btn-search-clear').addEventListener('click', () => { document.getElementById('search-input').value = ''; this.searchQuery = ''; this.renderHome(); });
        document.getElementById('btn-menu').addEventListener('click', e => { e.stopPropagation(); this.toggleMenu(); });
        document.addEventListener('click', () => this.closeMenu());
        document.getElementById('btn-export').addEventListener('click', () => this.exportData());
        document.getElementById('btn-import').addEventListener('click', () => { document.getElementById('file-import').click(); this.closeMenu(); });
        document.getElementById('file-import').addEventListener('change', e => this.importData(e));
        document.querySelectorAll('.home-tab').forEach(t => t.addEventListener('click', () => this.switchHomeTab(t.dataset.tab)));
        document.querySelectorAll('.mood-btn').forEach(b => b.addEventListener('click', () => { document.querySelectorAll('.mood-btn').forEach(x => x.classList.remove('selected')); b.classList.add('selected'); }));
        document.getElementById('btn-save').addEventListener('click', () => this.saveEntry());
        document.getElementById('btn-delete').addEventListener('click', () => this.deleteEntry());
        document.getElementById('editor-image-input').addEventListener('change', e => this.handleImageInput(e));
        const tagInput = document.getElementById('editor-tag-input');
        tagInput.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && tagInput.value.trim()) { e.preventDefault(); this.addTag(tagInput.value.trim()); tagInput.value = ''; } if (e.key === 'Backspace' && !tagInput.value && this.editingTags.length) { this.editingTags.pop(); this.renderEditorTags(); } });
        document.getElementById('btn-prev-month').addEventListener('click', () => { this.calMonth--; if (this.calMonth < 0) { this.calMonth = 11; this.calYear--; } this.selectedCalDate = null; this.renderCalendar(); });
        document.getElementById('btn-next-month').addEventListener('click', () => { this.calMonth++; if (this.calMonth > 11) { this.calMonth = 0; this.calYear++; } this.selectedCalDate = null; this.renderCalendar(); });
        document.getElementById('schedule-modal-close').addEventListener('click', () => this.closeScheduleModal());
        document.getElementById('schedule-modal').addEventListener('click', e => { if (e.target === e.currentTarget) this.closeScheduleModal(); });
        document.querySelectorAll('.color-dot').forEach(d => d.addEventListener('click', () => { document.querySelectorAll('#schedule-color-picker .color-dot').forEach(x => x.classList.remove('selected')); d.classList.add('selected'); }));
        document.getElementById('btn-schedule-save').addEventListener('click', () => this.saveSchedule());
        document.getElementById('btn-schedule-delete').addEventListener('click', () => this.deleteSchedule());
        document.getElementById('image-viewer-close').addEventListener('click', () => this.closeImageViewer());
        document.getElementById('image-viewer').addEventListener('click', e => { if (e.target === e.currentTarget) this.closeImageViewer(); });
        document.getElementById('otd-close').addEventListener('click', e => { e.stopPropagation(); document.getElementById('on-this-day').classList.add('hidden'); });
        document.getElementById('on-this-day').addEventListener('click', () => { if (this._otdEntry) this.openEditor(this._otdEntry.id); });
        // Location
        document.getElementById('btn-location').addEventListener('click', () => this.getLocation());
        // Voice
        document.getElementById('btn-voice-record').addEventListener('click', () => this.toggleVoiceRecording());
        // Drawing
        document.getElementById('btn-draw-open').addEventListener('click', () => this.openDrawModal());
        document.getElementById('draw-modal-close').addEventListener('click', () => this.closeDrawModal());
        document.getElementById('draw-modal').addEventListener('click', e => { if (e.target === e.currentTarget) this.closeDrawModal(); });
        document.getElementById('btn-draw-save').addEventListener('click', () => this.saveDrawing());
        document.getElementById('btn-draw-cancel').addEventListener('click', () => this.closeDrawModal());
        document.getElementById('btn-draw-clear').addEventListener('click', () => this.clearDrawCanvas());
        document.getElementById('btn-draw-eraser').addEventListener('click', () => this.toggleEraser());
        document.querySelectorAll('.draw-color').forEach(d => d.addEventListener('click', () => { this.drawColor = d.dataset.color; this.drawEraser = false; document.getElementById('btn-draw-eraser').classList.remove('active'); document.querySelectorAll('.draw-color').forEach(x => x.classList.remove('selected')); d.classList.add('selected'); }));
        document.querySelectorAll('.draw-size').forEach(d => d.addEventListener('click', () => { this.drawSize = parseInt(d.dataset.size); document.querySelectorAll('.draw-size').forEach(x => x.classList.remove('selected')); d.classList.add('selected'); }));
        this.initDrawCanvas();
        // Settings
        document.querySelectorAll('.accent-dot').forEach(d => d.addEventListener('click', () => this.setAccent(d.dataset.accent)));
        document.getElementById('reminder-toggle').addEventListener('change', e => {
            localStorage.setItem('diary_reminder', e.target.checked);
            if (e.target.checked) { Notification.requestPermission(); this.startReminderCheck(); this.showToast('🔔 リマインダーをオンにしました'); }
            else { if (this._reminderInterval) clearInterval(this._reminderInterval); this.showToast('リマインダーをオフにしました'); }
        });
        document.getElementById('reminder-time').addEventListener('change', e => { localStorage.setItem('diary_reminder_time', e.target.value); });
        const btnSettingsExport = document.getElementById('btn-settings-export');
        const btnSettingsImport = document.getElementById('btn-settings-import');
        if (btnSettingsExport) btnSettingsExport.addEventListener('click', () => this.exportData());
        if (btnSettingsImport) btnSettingsImport.addEventListener('click', () => document.getElementById('file-import').click());
    }

    // ── FAB ──
    toggleFab() { this.fabOpen = !this.fabOpen; document.getElementById('btn-fab').classList.toggle('open', this.fabOpen); const m1 = document.getElementById('btn-fab-diary'), m2 = document.getElementById('btn-fab-schedule'); if (this.fabOpen) { m1.classList.remove('hidden'); m1.classList.add('show'); m2.classList.remove('hidden'); m2.classList.add('show'); } else { m1.classList.add('hidden'); m1.classList.remove('show'); m2.classList.add('hidden'); m2.classList.remove('show'); } }
    closeFab() { this.fabOpen = false; document.getElementById('btn-fab').classList.remove('open'); document.getElementById('btn-fab-diary').classList.add('hidden'); document.getElementById('btn-fab-schedule').classList.add('hidden'); }

    // ── Navigation ──
    navigate(screen) {
        this.currentScreen = screen; this.editingId = null; this.closeFab();
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById(`screen-${screen}`).classList.add('active');
        document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.screen === screen));
        const titles = { home: '✿ My Diary', calendar: '📅 カレンダー', stats: '📊 統計', editor: '✏️ 新しい日記', settings: '⚙️ 設定' };
        document.getElementById('header-title').textContent = titles[screen] || '✿ My Diary';
        document.getElementById('btn-back').classList.toggle('hidden', screen !== 'editor');
        document.getElementById('btn-fab').parentElement.classList.toggle('hidden', screen === 'editor' || screen === 'settings');
        document.getElementById('btn-search').classList.toggle('hidden', screen !== 'home');
        if (screen !== 'home') { document.getElementById('search-bar').classList.add('hidden'); this.searchQuery = ''; }
        switch (screen) { case 'home': this.renderHome(); break; case 'calendar': this.renderCalendar(); break; case 'stats': this.renderStats(); break; }
    }
    goBack() { this.navigate('home'); }
    switchHomeTab(tab) { this.homeTab = tab; document.querySelectorAll('.home-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab)); document.querySelector('.home-tabs').setAttribute('data-active', tab); document.querySelectorAll('.home-view').forEach(v => v.classList.remove('active')); document.getElementById(`home-${tab}`).classList.add('active'); this.renderHome(); }
    toggleSearch() { const bar = document.getElementById('search-bar'); bar.classList.toggle('hidden'); if (!bar.classList.contains('hidden')) document.getElementById('search-input').focus(); }
    toggleMenu() { document.getElementById('menu-dropdown').classList.toggle('hidden'); }
    closeMenu() { document.getElementById('menu-dropdown').classList.add('hidden'); }
    showToast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.remove('hidden'); t.classList.add('show'); setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.classList.add('hidden'), 300); }, 2200); }

    // ── On This Day ──
    checkOnThisDay() {
        const today = new Date(); const m = String(today.getMonth() + 1).padStart(2, '0'), d = String(today.getDate()).padStart(2, '0');
        const entries = this.diary.getAll().filter(e => e.date && e.date.endsWith(`-${m}-${d}`) && e.date !== todayStr());
        this._otdEntry = null;
        if (entries.length > 0) { const e = entries[0]; this._otdEntry = e; const year = new Date(e.date + 'T00:00:00').getFullYear(); const yearsAgo = today.getFullYear() - year; document.getElementById('otd-text').textContent = `${yearsAgo}年前: ${e.title || (e.body || '').slice(0, 40)}`; document.getElementById('on-this-day').classList.remove('hidden'); }
        else { document.getElementById('on-this-day').classList.add('hidden'); }
    }

    // ── Tag Filter ──
    renderTagFilter() {
        const tags = this.diary.getAllTags(); const bar = document.getElementById('tag-filter-bar'), scroll = document.getElementById('tag-filter-scroll');
        if (tags.length === 0) { bar.classList.add('hidden'); return; }
        bar.classList.remove('hidden');
        scroll.innerHTML = `<span class="tag-chip ${!this.activeTagFilter ? 'active' : ''}" data-tag="">すべて</span>` + tags.map(t => `<span class="tag-chip ${this.activeTagFilter === t ? 'active' : ''}" data-tag="${this.esc(t)}">${this.esc(t)}</span>`).join('');
        scroll.querySelectorAll('.tag-chip').forEach(c => c.addEventListener('click', () => { this.activeTagFilter = c.dataset.tag || null; this.renderHome(); }));
    }

    // ── Home ──
    renderHome() { this.checkOnThisDay(); this.renderTagFilter(); if (this.homeTab === 'diary') this.renderDiaryList(); else this.renderTimeline(); }

    renderDiaryList() {
        let entries = this.searchQuery ? this.diary.search(this.searchQuery) : this.diary.getAll();
        if (this.activeTagFilter) entries = entries.filter(e => (e.tags || []).includes(this.activeTagFilter));
        entries.sort((a, b) => { if (a.pinned && !b.pinned) return -1; if (!a.pinned && b.pinned) return 1; return (b.date || '').localeCompare(a.date || ''); });
        const listEl = document.getElementById('diary-list'), emptyEl = document.getElementById('home-empty');
        if (entries.length === 0) { listEl.innerHTML = ''; emptyEl.classList.remove('hidden'); if (this.searchQuery) { emptyEl.querySelector('.empty-icon').textContent = '🔍'; emptyEl.querySelector('.empty-text').textContent = '見つかりませんでした'; emptyEl.querySelector('.empty-sub').textContent = '別のキーワードで試してみてください'; } else { emptyEl.querySelector('.empty-icon').textContent = '📓'; emptyEl.querySelector('.empty-text').textContent = 'まだ日記がありません'; emptyEl.querySelector('.empty-sub').textContent = '下の「＋」ボタンから最初の日記を書きましょう ♪'; } return; }
        emptyEl.classList.add('hidden');
        const grouped = {}; entries.forEach(e => { const d = e.date || 'unknown'; if (!grouped[d]) grouped[d] = []; grouped[d].push(e); });
        const dates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));
        let html = '';
        dates.forEach(date => {
            html += `<div class="date-separator"><span class="date-separator-line"></span><span class="date-separator-text">${formatDateJa(date)}</span><span class="date-separator-line"></span></div>`;
            grouped[date].forEach((entry, idx) => {
                const preview = (entry.body || '').replace(/\n/g, ' ').slice(0, 120);
                const imgs = (entry.images || []).slice(0, 4);
                const tags = entry.tags || [];
                const hasVoice = (entry.voices || []).length > 0;
                const hasDraw = (entry.drawings || []).length > 0;
                html += `<div class="diary-entry${entry.pinned ? ' pinned' : ''}" data-id="${entry.id}" style="animation-delay:${idx * 0.04}s">
          ${entry.pinned ? '<span class="entry-pin-badge">📌</span>' : ''}
          <div class="entry-header"><span class="entry-date">${formatDateShort(entry.date)}</span><span class="entry-mood">${getMoodEmoji(entry.mood)}</span></div>
          ${entry.title ? `<div class="entry-title">${this.esc(entry.title)}</div>` : ''}
          <div class="entry-body">${this.esc(preview)}</div>
          ${imgs.length ? `<div class="entry-images">${imgs.map((src, i) => `<img class="entry-img-thumb" src="${src}" alt="添付${i + 1}" data-src="${src}">`).join('')}</div>` : ''}
          ${tags.length ? `<div class="entry-tags">${tags.map(t => `<span class="entry-tag">${this.esc(t)}</span>`).join('')}</div>` : ''}
          ${entry.location ? `<div class="entry-location">📍 ${this.esc(entry.location)}</div>` : ''}
          ${hasVoice || hasDraw ? `<div class="entry-attachments">${hasVoice ? '<span class="entry-attach-badge">🎤 ボイス</span>' : ''}${hasDraw ? '<span class="entry-attach-badge">✍️ 手書き</span>' : ''}</div>` : ''}
        </div>`;
            });
        });
        listEl.innerHTML = html;
        listEl.querySelectorAll('.diary-entry').forEach(el => {
            el.addEventListener('click', e => { if (e.target.classList.contains('entry-img-thumb')) { this.openImageViewer(e.target.dataset.src); return; } this.openEditor(el.dataset.id); });
            let timer; el.addEventListener('touchstart', () => { timer = setTimeout(() => this.togglePin(el.dataset.id), 600); });
            el.addEventListener('touchend', () => clearTimeout(timer)); el.addEventListener('touchmove', () => clearTimeout(timer));
        });
    }

    renderTimeline() {
        const todayS = todayStr(); const allDates = [];
        for (let i = -7; i <= 7; i++) { const d = new Date(); d.setDate(d.getDate() + i); allDates.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); }
        const items = [];
        allDates.forEach(ds => { this.diary.getByDate(ds).forEach(e => items.push({ type: 'diary', date: ds, time: '', data: e })); this.schedule.getByDate(ds).forEach(s => items.push({ type: 'schedule', date: ds, time: s.time || '00:00', data: s })); });
        items.sort((a, b) => (a.date + (a.time || '99:99')).localeCompare(b.date + (b.time || '99:99')));
        const listEl = document.getElementById('timeline-list'), emptyEl = document.getElementById('timeline-empty');
        if (items.length === 0) { listEl.innerHTML = ''; emptyEl.classList.remove('hidden'); return; }
        emptyEl.classList.add('hidden');
        const grouped = {}; items.forEach(item => { if (!grouped[item.date]) grouped[item.date] = []; grouped[item.date].push(item); });
        let html = '';
        Object.keys(grouped).sort().forEach(date => {
            html += `<div class="timeline-date-group"><div class="timeline-date-label">${formatDateJa(date)}${date === todayS ? ' — 今日' : ''}</div>`;
            grouped[date].forEach((item, idx) => {
                if (item.type === 'schedule') { const s = item.data; html += `<div class="timeline-item is-schedule" data-type="schedule" data-id="${s.id}" style="border-left-color:${s.color || '#e8a0bf'};animation-delay:${idx * 0.05}s"><span class="timeline-item-type type-schedule">予定</span>${s.time ? `<div class="timeline-item-time">${s.time}</div>` : ''}<div class="timeline-item-title">${this.esc(s.title)}</div>${s.memo ? `<div class="timeline-item-body">${this.esc(s.memo)}</div>` : ''}</div>`; }
                else { const e = item.data; html += `<div class="timeline-item" data-type="diary" data-id="${e.id}" style="animation-delay:${idx * 0.05}s"><span class="timeline-item-type type-diary">日記 ${getMoodEmoji(e.mood)}</span>${e.title ? `<div class="timeline-item-title">${this.esc(e.title)}</div>` : ''}<div class="timeline-item-body">${this.esc((e.body || '').replace(/\n/g, ' ').slice(0, 80))}</div></div>`; }
            });
            html += '</div>';
        });
        listEl.innerHTML = html;
        listEl.querySelectorAll('.timeline-item').forEach(el => el.addEventListener('click', () => { if (el.dataset.type === 'diary') this.openEditor(el.dataset.id); else this.openScheduleModal(el.dataset.id); }));
    }

    togglePin(id) { const entry = this.diary.getById(id); if (!entry) return; this.diary.update(id, { pinned: !entry.pinned }); this.showToast(entry.pinned ? 'ピン留め解除' : '📌 ピン留めしました'); this.renderHome(); }

    // ── Editor ──
    openEditor(id) {
        this.editingId = id || null; this.editingImages = []; this.editingTags = []; this.editingVoices = []; this.editingDrawings = []; this.editingLocation = null;
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById('screen-editor').classList.add('active'); this.currentScreen = 'editor';
        document.getElementById('header-title').textContent = id ? '✏️ 日記を編集' : '✏️ 新しい日記';
        document.getElementById('btn-back').classList.remove('hidden'); document.getElementById('btn-fab').parentElement.classList.add('hidden');
        document.getElementById('btn-search').classList.add('hidden');
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
        if (id) {
            const e = this.diary.getById(id);
            if (e) {
                document.getElementById('editor-date').value = e.date || ''; document.getElementById('editor-title').value = e.title || '';
                document.getElementById('editor-body').value = e.body || '';
                if (e.mood) { const mb = document.querySelector(`.mood-btn[data-mood="${e.mood}"]`); if (mb) mb.classList.add('selected'); }
                this.editingImages = (e.images || []).slice(); this.editingTags = (e.tags || []).slice();
                this.editingVoices = (e.voices || []).slice(); this.editingDrawings = (e.drawings || []).slice();
                this.editingLocation = e.location || null;
                document.getElementById('btn-delete').classList.remove('hidden');
            }
        } else {
            document.getElementById('editor-date').value = todayStr(); document.getElementById('editor-title').value = '';
            document.getElementById('editor-body').value = ''; document.getElementById('btn-delete').classList.add('hidden');
        }
        this.renderEditorImages(); this.renderEditorTags(); this.renderEditorVoices(); this.renderEditorDrawings();
        document.getElementById('location-display').textContent = this.editingLocation || '';
    }

    async handleImageInput(e) { const files = [...e.target.files]; e.target.value = ''; const remain = MAX_IMAGES - this.editingImages.length; if (remain <= 0) { this.showToast(`画像は最大${MAX_IMAGES}枚まで`); return; } for (const f of files.slice(0, remain)) { this.editingImages.push(await resizeImage(f)); } this.renderEditorImages(); }
    renderEditorImages() { const c = document.getElementById('editor-image-preview'); c.innerHTML = this.editingImages.map((src, i) => `<div class="preview-img-wrap"><img src="${src}" alt="プレビュー${i + 1}"><button class="preview-img-remove" data-idx="${i}">✕</button></div>`).join(''); c.querySelectorAll('.preview-img-remove').forEach(b => b.addEventListener('click', () => { this.editingImages.splice(parseInt(b.dataset.idx), 1); this.renderEditorImages(); })); }
    addTag(raw) { let tag = raw.replace(/^#/, '').trim(); if (!tag) return; tag = '#' + tag; if (!this.editingTags.includes(tag)) { this.editingTags.push(tag); this.renderEditorTags(); } }
    renderEditorTags() { const d = document.getElementById('editor-tags-display'); d.innerHTML = this.editingTags.map((t, i) => `<span class="tag-pill">${this.esc(t)}<span class="tag-pill-remove" data-idx="${i}">✕</span></span>`).join(''); d.querySelectorAll('.tag-pill-remove').forEach(b => b.addEventListener('click', () => { this.editingTags.splice(parseInt(b.dataset.idx), 1); this.renderEditorTags(); })); }

    saveEntry() {
        const date = document.getElementById('editor-date').value, title = document.getElementById('editor-title').value.trim(), body = document.getElementById('editor-body').value.trim();
        const moodBtn = document.querySelector('.mood-btn.selected'); const mood = moodBtn ? moodBtn.dataset.mood : '';
        if (!body && !title) { this.showToast('タイトルか本文を入力してください'); return; }
        const data = { date, title, body, mood, images: this.editingImages, tags: this.editingTags, voices: this.editingVoices, drawings: this.editingDrawings, location: this.editingLocation };
        if (this.editingId) { this.diary.update(this.editingId, data); this.showToast('更新しました ✓'); }
        else { this.diary.add(data); this.showToast('保存しました ♡'); }
        this.navigate('home');
    }
    deleteEntry() { if (!this.editingId) return; if (confirm('この日記を削除しますか？')) { this.diary.delete(this.editingId); this.showToast('削除しました'); this.navigate('home'); } }

    // ── Location ──
    getLocation() {
        if (!navigator.geolocation) { this.showToast('この端末では位置情報を利用できません'); return; }
        document.getElementById('location-display').textContent = '取得中…';
        navigator.geolocation.getCurrentPosition(
            async pos => {
                const lat = pos.coords.latitude.toFixed(4), lon = pos.coords.longitude.toFixed(4);
                let label = `${lat}, ${lon}`;
                try { const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=ja`); const d = await res.json(); if (d.address) { const a = d.address; label = a.city || a.town || a.village || a.county || label; } } catch { }
                this.editingLocation = label; document.getElementById('location-display').textContent = '📍 ' + label; this.showToast('場所を記録しました');
            },
            () => { document.getElementById('location-display').textContent = '取得できません'; this.showToast('位置情報の取得に失敗しました'); }
        );
    }

    // ── Voice Memo ──
    toggleVoiceRecording() {
        if (this.mediaRecorder && this.mediaRecorder.state === 'recording') { this.mediaRecorder.stop(); return; }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { this.showToast('この端末ではマイクを利用できません'); return; }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
            this.recordingChunks = [];
            this.mediaRecorder = new MediaRecorder(stream);
            this.mediaRecorder.ondataavailable = e => { if (e.data.size > 0) this.recordingChunks.push(e.data); };
            this.mediaRecorder.onstop = () => {
                stream.getTracks().forEach(t => t.stop());
                const blob = new Blob(this.recordingChunks, { type: 'audio/webm' });
                const reader = new FileReader(); reader.onload = () => { this.editingVoices.push(reader.result); this.renderEditorVoices(); }; reader.readAsDataURL(blob);
                document.getElementById('btn-voice-record').classList.remove('recording');
                document.getElementById('btn-voice-record').innerHTML = '<span class="voice-dot"></span> 録音する';
                document.getElementById('voice-status').textContent = '';
            };
            this.mediaRecorder.start();
            document.getElementById('btn-voice-record').classList.add('recording');
            document.getElementById('btn-voice-record').innerHTML = '<span class="voice-dot"></span> 停止';
            document.getElementById('voice-status').textContent = '録音中…';
        }).catch(() => this.showToast('マイクへのアクセスが拒否されました'));
    }
    renderEditorVoices() {
        const c = document.getElementById('voice-list');
        c.innerHTML = this.editingVoices.map((src, i) => `<div class="voice-item"><audio controls src="${src}"></audio><span class="voice-item-remove" data-idx="${i}">✕</span></div>`).join('');
        c.querySelectorAll('.voice-item-remove').forEach(b => b.addEventListener('click', () => { this.editingVoices.splice(parseInt(b.dataset.idx), 1); this.renderEditorVoices(); }));
    }

    // ── Handwriting ──
    initDrawCanvas() {
        const canvas = document.getElementById('draw-canvas'); if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const getPos = e => { const r = canvas.getBoundingClientRect(); const t = e.touches ? e.touches[0] : e; return { x: (t.clientX - r.left) * (canvas.width / r.width), y: (t.clientY - r.top) * (canvas.height / r.height) }; };
        const start = e => { e.preventDefault(); this.isDrawing = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
        const move = e => { if (!this.isDrawing) return; e.preventDefault(); const p = getPos(e); ctx.lineTo(p.x, p.y); ctx.strokeStyle = this.drawEraser ? '#fffcf5' : this.drawColor; ctx.lineWidth = this.drawEraser ? 20 : this.drawSize; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); };
        const end = () => { this.isDrawing = false; };
        canvas.addEventListener('mousedown', start); canvas.addEventListener('mousemove', move); canvas.addEventListener('mouseup', end); canvas.addEventListener('mouseleave', end);
        canvas.addEventListener('touchstart', start, { passive: false }); canvas.addEventListener('touchmove', move, { passive: false }); canvas.addEventListener('touchend', end);
    }
    openDrawModal() { document.getElementById('draw-modal').classList.remove('hidden'); this.clearDrawCanvas(); }
    closeDrawModal() { document.getElementById('draw-modal').classList.add('hidden'); }
    clearDrawCanvas() { const c = document.getElementById('draw-canvas'); c.getContext('2d').clearRect(0, 0, c.width, c.height); }
    toggleEraser() { this.drawEraser = !this.drawEraser; document.getElementById('btn-draw-eraser').classList.toggle('active', this.drawEraser); }
    saveDrawing() { const c = document.getElementById('draw-canvas'); const dataUrl = c.toDataURL('image/png'); this.editingDrawings.push(dataUrl); this.renderEditorDrawings(); this.closeDrawModal(); this.showToast('手書きメモを追加しました ✍️'); }
    renderEditorDrawings() {
        const c = document.getElementById('draw-previews');
        c.innerHTML = this.editingDrawings.map((src, i) => `<div class="draw-preview-wrap"><img src="${src}" alt="手書き${i + 1}"><button class="draw-preview-remove" data-idx="${i}">✕</button></div>`).join('');
        c.querySelectorAll('.draw-preview-remove').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); this.editingDrawings.splice(parseInt(b.dataset.idx), 1); this.renderEditorDrawings(); }));
        c.querySelectorAll('.draw-preview-wrap').forEach(w => w.addEventListener('click', () => this.openImageViewer(w.querySelector('img').src)));
    }

    // ── Schedule Modal ──
    openScheduleModal(id) {
        this.editingScheduleId = id || null; document.getElementById('schedule-modal').classList.remove('hidden');
        document.querySelectorAll('#schedule-color-picker .color-dot').forEach(d => d.classList.remove('selected'));
        document.querySelector('#schedule-color-picker .color-dot[data-color="#e8a0bf"]').classList.add('selected');
        if (id) { const s = this.schedule.getById(id); if (s) { document.getElementById('schedule-date').value = s.date || ''; document.getElementById('schedule-time').value = s.time || ''; document.getElementById('schedule-title').value = s.title || ''; document.getElementById('schedule-memo').value = s.memo || ''; if (s.color) { document.querySelectorAll('#schedule-color-picker .color-dot').forEach(d => d.classList.remove('selected')); const cd = document.querySelector(`#schedule-color-picker .color-dot[data-color="${s.color}"]`); if (cd) cd.classList.add('selected'); } document.getElementById('btn-schedule-delete').classList.remove('hidden'); } }
        else { document.getElementById('schedule-date').value = todayStr(); document.getElementById('schedule-time').value = ''; document.getElementById('schedule-title').value = ''; document.getElementById('schedule-memo').value = ''; document.getElementById('btn-schedule-delete').classList.add('hidden'); }
    }
    closeScheduleModal() { document.getElementById('schedule-modal').classList.add('hidden'); this.editingScheduleId = null; }
    saveSchedule() { const title = document.getElementById('schedule-title').value.trim(); if (!title) { this.showToast('タイトルを入力してください'); return; } const data = { date: document.getElementById('schedule-date').value, time: document.getElementById('schedule-time').value, title, memo: document.getElementById('schedule-memo').value.trim(), color: document.querySelector('#schedule-color-picker .color-dot.selected')?.dataset.color || '#e8a0bf' }; if (this.editingScheduleId) { this.schedule.update(this.editingScheduleId, data); this.showToast('予定を更新しました ✓'); } else { this.schedule.add(data); this.showToast('予定を追加しました ♡'); } this.closeScheduleModal(); this.renderHome(); }
    deleteSchedule() { if (!this.editingScheduleId) return; if (confirm('この予定を削除しますか？')) { this.schedule.delete(this.editingScheduleId); this.showToast('予定を削除しました'); this.closeScheduleModal(); this.renderHome(); } }

    // ── Image Viewer ──
    openImageViewer(src) { document.getElementById('image-viewer-img').src = src; document.getElementById('image-viewer').classList.remove('hidden'); }
    closeImageViewer() { document.getElementById('image-viewer').classList.add('hidden'); }

    // ── Calendar ──
    renderCalendar() {
        document.getElementById('calendar-title').textContent = getMonthLabel(this.calYear, this.calMonth);
        const firstDay = new Date(this.calYear, this.calMonth, 1).getDay(); const daysInMonth = new Date(this.calYear, this.calMonth + 1, 0).getDate();
        const daysInPrev = new Date(this.calYear, this.calMonth, 0).getDate();
        const monthEntries = this.diary.getByMonth(this.calYear, this.calMonth); const monthSchedules = this.schedule.getByMonth(this.calYear, this.calMonth);
        const entryDates = new Set([...monthEntries.map(e => e.date), ...monthSchedules.map(s => s.date)]); const today = todayStr();
        let html = ''; for (let i = firstDay - 1; i >= 0; i--)html += `<div class="calendar-day other-month">${daysInPrev - i}</div>`;
        for (let d = 1; d <= daysInMonth; d++) { const ds = `${this.calYear}-${String(this.calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; let cls = 'calendar-day'; if (ds === today) cls += ' today'; if (entryDates.has(ds)) cls += ' has-entry'; if (ds === this.selectedCalDate) cls += ' selected'; html += `<div class="${cls}" data-date="${ds}">${d}</div>`; }
        const total = firstDay + daysInMonth; const rem = total % 7 === 0 ? 0 : 7 - (total % 7); for (let i = 1; i <= rem; i++)html += `<div class="calendar-day other-month">${i}</div>`;
        const grid = document.getElementById('calendar-grid'); grid.innerHTML = html;
        grid.querySelectorAll('.calendar-day:not(.other-month)').forEach(el => el.addEventListener('click', () => { this.selectedCalDate = el.dataset.date; this.renderCalendar(); this.renderCalendarDayEntries(el.dataset.date); }));
        if (this.selectedCalDate) this.renderCalendarDayEntries(this.selectedCalDate); else document.getElementById('calendar-day-entries').innerHTML = '';
    }
    renderCalendarDayEntries(ds) {
        const entries = this.diary.getByDate(ds); const schedules = this.schedule.getByDate(ds); const c = document.getElementById('calendar-day-entries');
        if (entries.length === 0 && schedules.length === 0) { c.innerHTML = `<div class="diary-entry" style="text-align:center;cursor:default;opacity:0.6"><div class="entry-body">${formatDateJa(ds)} の記録はありません</div></div>`; return; }
        let html = '';
        schedules.forEach(s => { html += `<div class="diary-entry" data-type="schedule" data-id="${s.id}" style="border-left:3px solid ${s.color || '#e8a0bf'}"><div class="entry-header"><span class="entry-date">${s.time || '終日'}</span><span class="timeline-item-type type-schedule" style="font-size:0.6rem">予定</span></div><div class="entry-title">${this.esc(s.title)}</div>${s.memo ? `<div class="entry-body">${this.esc(s.memo)}</div>` : ''}</div>`; });
        entries.forEach(e => { html += `<div class="diary-entry" data-type="diary" data-id="${e.id}"><div class="entry-header"><span class="entry-date">${formatDateJa(e.date)}</span><span class="entry-mood">${getMoodEmoji(e.mood)}</span></div>${e.title ? `<div class="entry-title">${this.esc(e.title)}</div>` : ''}<div class="entry-body">${this.esc((e.body || '').replace(/\n/g, ' ').slice(0, 120))}</div></div>`; });
        c.innerHTML = html; c.querySelectorAll('.diary-entry[data-id]').forEach(el => el.addEventListener('click', () => { if (el.dataset.type === 'schedule') this.openScheduleModal(el.dataset.id); else this.openEditor(el.dataset.id); }));
    }

    // ── Stats ──
    renderStats() {
        const entries = this.diary.getAll(); document.getElementById('stat-total').textContent = entries.length;
        const now = new Date(); document.getElementById('stat-month').textContent = this.diary.getByMonth(now.getFullYear(), now.getMonth()).length;
        document.getElementById('stat-streak').textContent = this.calcStreak(entries); this.renderMoodChart(entries); this.renderMoodDistribution(entries);
    }
    calcStreak(entries) { if (!entries.length) return 0; const dates = [...new Set(entries.map(e => e.date).filter(Boolean))].sort((a, b) => b.localeCompare(a)); if (!dates.length) return 0; let streak = 0; const today = new Date(); today.setHours(0, 0, 0, 0); for (let i = 0; i < 365; i++) { const cd = new Date(today); cd.setDate(cd.getDate() - i); const cs = `${cd.getFullYear()}-${String(cd.getMonth() + 1).padStart(2, '0')}-${String(cd.getDate()).padStart(2, '0')}`; if (dates.includes(cs)) streak++; else if (i === 0) continue; else break; } return streak; }
    renderMoodChart(entries) {
        const canvas = document.getElementById('mood-chart'); const ctx = canvas.getContext('2d'); const cont = canvas.parentElement; const w = cont.clientWidth, h = cont.clientHeight;
        canvas.width = w * 2; canvas.height = h * 2; ctx.scale(2, 2); ctx.clearRect(0, 0, w, h);
        const pts = []; const today = new Date();
        for (let i = 29; i >= 0; i--) { const d = new Date(today); d.setDate(d.getDate() - i); const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; const de = entries.filter(e => e.date === ds && e.mood); if (de.length) { const avg = de.reduce((s, e) => s + (MOODS[e.mood]?.value || 3), 0) / de.length; pts.push({ date: ds, value: avg, day: d.getDate() }); } else pts.push({ date: ds, value: null, day: d.getDate() }); }
        const pad = { top: 16, right: 12, bottom: 24, left: 12 }; const cw = w - pad.left - pad.right, ch = h - pad.top - pad.bottom;
        const dark = document.documentElement.getAttribute('data-theme') === 'dark';
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.04)' : 'rgba(74,55,40,0.06)'; ctx.lineWidth = 1;
        for (let v = 1; v <= 5; v++) { const y = pad.top + ch - ((v - 1) / 4) * ch; ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + cw, y); ctx.stroke(); }
        const valid = pts.map((p, i) => p.value !== null ? { x: pad.left + (i / 29) * cw, y: pad.top + ch - ((p.value - 1) / 4) * ch, value: p.value } : null).filter(Boolean);
        if (valid.length > 1) {
            const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + ch); grad.addColorStop(0, 'rgba(232,160,191,0.2)'); grad.addColorStop(1, 'rgba(232,160,191,0.01)');
            ctx.beginPath(); ctx.moveTo(valid[0].x, pad.top + ch); valid.forEach((p, i) => { if (i === 0) ctx.lineTo(p.x, p.y); else { const pv = valid[i - 1]; const cx = (pv.x + p.x) / 2; ctx.bezierCurveTo(cx, pv.y, cx, p.y, p.x, p.y); } }); ctx.lineTo(valid[valid.length - 1].x, pad.top + ch); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
            ctx.beginPath(); valid.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else { const pv = valid[i - 1]; const cx = (pv.x + p.x) / 2; ctx.bezierCurveTo(cx, pv.y, cx, p.y, p.x, p.y); } }); ctx.strokeStyle = dark ? '#f5c6d0' : '#e8a0bf'; ctx.lineWidth = 2.5; ctx.stroke();
            valid.forEach(p => { const mk = Object.keys(MOODS).find(k => MOODS[k].value === Math.round(p.value)); const col = mk ? MOODS[mk].color : '#e8a0bf'; ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = dark ? '#252018' : '#fffcf5'; ctx.lineWidth = 1.5; ctx.stroke(); });
        } else if (valid.length === 1) { ctx.beginPath(); ctx.arc(valid[0].x, valid[0].y, 4, 0, Math.PI * 2); ctx.fillStyle = '#e8a0bf'; ctx.fill(); }
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.25)' : 'rgba(74,55,40,0.3)'; ctx.font = '9px "M PLUS Rounded 1c"'; ctx.textAlign = 'center'; pts.forEach((p, i) => { if (i % 5 === 0 || i === 29) ctx.fillText(`${p.day}`, pad.left + (i / 29) * cw, h - 4); });
    }
    renderMoodDistribution(entries) {
        const c = document.getElementById('mood-distribution'); const counts = {}; Object.keys(MOODS).forEach(k => counts[k] = 0); entries.forEach(e => { if (e.mood && counts[e.mood] !== undefined) counts[e.mood]++; }); const total = entries.filter(e => e.mood).length || 1;
        c.innerHTML = Object.keys(MOODS).map(key => { const m = MOODS[key], cnt = counts[key], pct = (cnt / total) * 100; return `<div class="mood-dist-row"><span class="mood-dist-emoji">${m.emoji}</span><div class="mood-dist-bar-wrap"><div class="mood-dist-bar" style="width:${pct}%;background:${m.color}"></div></div><span class="mood-dist-count">${cnt}</span></div>`; }).join('');
    }

    // ── Export / Import ──
    exportData() { const data = { diary: this.diary.getAll(), schedules: this.schedule.getAll() }; const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `diary_export_${todayStr()}.json`; a.click(); URL.revokeObjectURL(a.href); this.closeMenu(); this.showToast('エクスポートしました'); }
    importData(e) { const file = e.target.files[0]; if (!file) return; const reader = new FileReader(); reader.onload = ev => { try { const raw = JSON.parse(ev.target.result); let count = 0; if (Array.isArray(raw)) { count = this.diary.importData(JSON.stringify(raw)); } else if (raw.diary) { count = this.diary.importData(JSON.stringify(raw.diary)); if (raw.schedules) { const ex = this.schedule.getAll(); const ids = new Set(ex.map(s => s.id)); raw.schedules.forEach(s => { if (!ids.has(s.id)) { ex.push(s); count++; } }); this.schedule.save(ex); } } this.showToast(`${count}件インポートしました`); this.renderHome(); } catch { this.showToast('インポートに失敗しました'); } }; reader.readAsText(file); e.target.value = ''; }
    esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
}

document.addEventListener('DOMContentLoaded', () => new DiaryApp());
