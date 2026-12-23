/* Seclusa Calendar - single-file app (classic script for file:// support) */
(() => {
  'use strict';

  const hasOwn = (obj, key) => obj != null && Object.prototype.hasOwnProperty.call(obj, key);

  function dateKey(year, month, day) {
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function isValidDateKey(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    const d = parseDateKey(key);
    return !Number.isNaN(d.getTime()) && dateKey(d.getFullYear(), d.getMonth(), d.getDate()) === key;
  }

  function safeId() {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
    return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  }

  let storageWarned = false;

  function safeSet(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      if (!storageWarned) {
        storageWarned = true;
        alert('Could not save your data (storage is full or unavailable). Changes may be lost — export a backup.');
      }
      return false;
    }
  }

  function safeGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function formatTime(t) {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hour = h % 12 || 12;
    return `${hour}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  function formatTimeRange(start, end) {
    if (!start) return 'All day';
    let str = formatTime(start);
    if (end) str += ` \u2013 ${formatTime(end)}`;
    return str;
  }

  function addDaysKey(key, n) {
    const d = parseDateKey(key);
    d.setDate(d.getDate() + n);
    return dateKey(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function dayOffset(fromKey, toKey) {
    /* UTC midnight of each calendar day — local ms/86400000 drifts across DST. */
    const a = parseDateKey(fromKey);
    const b = parseDateKey(toKey);
    return Math.round(
      (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
        Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) /
        86400000,
    );
  }

  function timeToMinutes(t) {
    if (!t) return 0;
    const [h, m] = t.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }

  /* Week column span. A later end date fills through midnight, and the last
     day starts at midnight. An all-day event fills the column. */
  function weekEventMinutes(ev, key) {
    const startKey = (ev && ev.originalDate) || key;
    const hasTime = !!(ev && ev.time);
    let minutes = hasTime ? timeToMinutes(ev.time) : 0;
    let endMin;
    if (!hasTime && !(ev && ev.endTime)) endMin = 1440;
    else if (ev && ev.endTime) endMin = timeToMinutes(ev.endTime);
    else endMin = Math.min(minutes + 60, 1440);
    if (ev && ev.endDate && ev.endDate > startKey) {
      if (key > startKey) minutes = 0;
      if (key < ev.endDate) endMin = 1440;
      else if (ev.endTime) endMin = timeToMinutes(ev.endTime);
      else endMin = 1440;
    }
    if (endMin <= minutes) endMin = Math.min(minutes + 60, 1440);
    return { minutes, endMin };
  }

  /* Side-by-side lanes for events that overlap in one week column.
     Back-to-back events (one ends as the next starts) share a lane. */
  function assignWeekLanes(evs, key) {
    const items = (evs || []).map((ev) => {
      const span = weekEventMinutes(ev, key);
      return { ev, minutes: span.minutes, endMin: span.endMin, lane: 0, cols: 1 };
    });
    items.sort((a, b) => a.minutes - b.minutes || b.endMin - a.endMin);
    let cluster = [];
    let clusterEnd = -1;
    const flush = (group) => {
      const laneEnds = [];
      for (const item of group) {
        let lane = 0;
        while (lane < laneEnds.length && laneEnds[lane] > item.minutes) lane += 1;
        laneEnds[lane] = item.endMin;
        item.lane = lane;
      }
      const cols = Math.max(laneEnds.length, 1);
      for (const item of group) item.cols = cols;
    };
    for (const item of items) {
      if (cluster.length && item.minutes >= clusterEnd) {
        flush(cluster);
        cluster = [];
        clusterEnd = -1;
      }
      cluster.push(item);
      if (item.endMin > clusterEnd) clusterEnd = item.endMin;
    }
    if (cluster.length) flush(cluster);
    return items;
  }

  const LANGS = {
    en: {
      months: [
        'January',
        'February',
        'March',
        'April',
        'May',
        'June',
        'July',
        'August',
        'September',
        'October',
        'November',
        'December',
      ],
      days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      today: 'Today',
    },
    fr: {
      months: [
        'Janvier',
        'Février',
        'Mars',
        'Avril',
        'Mai',
        'Juin',
        'Juillet',
        'Août',
        'Septembre',
        'Octobre',
        'Novembre',
        'Décembre',
      ],
      days: ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'],
      today: "Aujourd'hui",
    },
    de: {
      months: [
        'Januar',
        'Februar',
        'März',
        'April',
        'Mai',
        'Juni',
        'Juli',
        'August',
        'September',
        'Oktober',
        'November',
        'Dezember',
      ],
      days: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
      today: 'Heute',
    },
    es: {
      months: [
        'Enero',
        'Febrero',
        'Marzo',
        'Abril',
        'Mayo',
        'Junio',
        'Julio',
        'Agosto',
        'Septiembre',
        'Octubre',
        'Noviembre',
        'Diciembre',
      ],
      days: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
      today: 'Hoy',
    },
    it: {
      months: [
        'Gennaio',
        'Febbraio',
        'Marzo',
        'Aprile',
        'Maggio',
        'Giugno',
        'Luglio',
        'Agosto',
        'Settembre',
        'Ottobre',
        'Novembre',
        'Dicembre',
      ],
      days: ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'],
      today: 'Oggi',
    },
    nl: {
      months: [
        'Januari',
        'Februari',
        'Maart',
        'April',
        'Mei',
        'Juni',
        'Juli',
        'Augustus',
        'September',
        'Oktober',
        'November',
        'December',
      ],
      days: ['Zo', 'Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za'],
      today: 'Vandaag',
    },
    pt: {
      months: [
        'Janeiro',
        'Fevereiro',
        'Março',
        'Abril',
        'Maio',
        'Junho',
        'Julho',
        'Agosto',
        'Setembro',
        'Outubro',
        'Novembro',
        'Dezembro',
      ],
      days: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
      today: 'Hoje',
    },
    tr: {
      months: [
        'Ocak',
        'Şubat',
        'Mart',
        'Nisan',
        'Mayıs',
        'Haziran',
        'Temmuz',
        'Ağustos',
        'Eylül',
        'Ekim',
        'Kasım',
        'Aralık',
      ],
      days: ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'],
      today: 'Bugün',
    },
    sr: {
      months: [
        'Јануар',
        'Фебруар',
        'Март',
        'Април',
        'Мај',
        'Јун',
        'Јул',
        'Август',
        'Септембар',
        'Октобар',
        'Новембар',
        'Децембар',
      ],
      days: ['Нед', 'Пон', 'Уто', 'Сре', 'Чет', 'Пет', 'Суб'],
      today: 'Данас',
    },
    'sr-lat': {
      months: [
        'Januar',
        'Februar',
        'Mart',
        'April',
        'Maj',
        'Jun',
        'Jul',
        'Avgust',
        'Septembar',
        'Oktobar',
        'Novembar',
        'Decembar',
      ],
      days: ['Ned', 'Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub'],
      today: 'Danas',
    },
  };

  function getLangData(lang) {
    return hasOwn(LANGS, lang) ? LANGS[lang] : LANGS.en;
  }

  const STORAGE_KEY = 'privacy_calendar_events';
  const HOLIDAYS_STORAGE_KEY = 'privacy_calendar_holidays_v2';
  const SETTINGS_KEY = 'ambr3_calendar_settings';
  const APP_NAME_KEY = 'ambr3_calendar_appname';
  const NOTIFIED_STORAGE_KEY = 'privacy_calendar_notified';
  const HOLIDAY_COLOR = '#dc2626';
  const IMPORTANT_COLOR = '#f97316';
  const STORAGE_MAX_BYTES = 4 * 1024 * 1024;
  const MAX_STORED_EVENTS = 10000;
  const REMINDER_MINUTES = [0, 10, 30, 60, 1440];
  const DEFAULT_COUNTRIES = ['uk'];
  const DEFAULT_IMPORTANT_DATES = ['valentines', 'halloween', 'mothers_day', 'fathers_day', 'new_years_eve'];

  function createInitialState() {
    return {
      currentDate: new Date(),
      selectedDate: null,
      currentView: 'month',
      weekStart: 1,
      lang: 'en',
      appName: '',
      events: {},
      selectedCountries: DEFAULT_COUNTRIES.slice(),
      enabledImportantDates: DEFAULT_IMPORTANT_DATES.slice(),
      allCountryHolidays: {},
      importantDatesData: {},
      holidayCoverFrom: null,
      holidayCoverTo: null,
      dragEvent: null,
      notifiedEvents: {},
      editingKey: null,
      countdowns: [],
    };
  }

  function sanitizeEvent(ev) {
    if (!ev || typeof ev !== 'object') return null;
    const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
    const e = {};
    const rawId = typeof ev.id === 'string' ? ev.id.replace(/[\r\n]/g, '').slice(0, 200) : '';
    e.id = rawId || safeId();
    e.title = String(ev.title || '').replace(/[\r\n]+/g, ' ').slice(0, 300);
    e.time = timeRe.test(ev.time || '') ? ev.time : null;
    e.endTime = timeRe.test(ev.endTime || '') ? ev.endTime : null;
    e.endDate = isValidDateKey(ev.endDate) ? ev.endDate : null;
    /* Same-day end before start is invalid; overnight spans use endDate. */
    if (e.time && e.endTime && !e.endDate && timeToMinutes(e.endTime) <= timeToMinutes(e.time)) {
      e.endTime = null;
    }
    /* null and "" are "no reminder". Number(null) is 0, which is a real choice
       ("at time of event"), so only explicit numbers and numeric strings count. */
    let reminder = null;
    if (typeof ev.reminder === 'number' || (typeof ev.reminder === 'string' && ev.reminder !== '')) {
      const rem = typeof ev.reminder === 'number' ? ev.reminder : Number(ev.reminder);
      if (REMINDER_MINUTES.indexOf(rem) !== -1) reminder = rem;
    }
    e.reminder = reminder;
    e.desc = String(ev.desc || '').replace(/\r\n?/g, '\n').slice(0, 2000);
    e.color = /^#[0-9a-fA-F]{6}$/.test(ev.color || '') ? ev.color : '#6cb5e6';
    if (ev.recurrence && typeof ev.recurrence === 'object') {
      const freq = ev.recurrence.frequency;
      if (freq === 'daily' || freq === 'weekly' || freq === 'monthly' || freq === 'yearly') {
        e.recurrence = {
          frequency: freq,
          interval: Math.min(99, Math.max(1, parseInt(ev.recurrence.interval, 10) || 1)),
          endDate: isValidDateKey(ev.recurrence.endDate) ? ev.recurrence.endDate : null,
        };
      }
    }
    /* Never trust holiday/important/country from persisted or imported events;
       built-in public dates are synthesized at read time in getEventsForKey. */
    if (ev.birthday) e.birthday = true;
    return e;
  }

  function safeCssColor(color) {
    return /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#6cb5e6';
  }

  function loadEvents(state) {
    const raw = safeGet(STORAGE_KEY);
    try {
      state.events = raw ? JSON.parse(raw) : {};
      if (!state.events || typeof state.events !== 'object' || Array.isArray(state.events)) {
        state.events = {};
        return;
      }
      for (const key of Object.keys(state.events)) {
        if (!isValidDateKey(key) || !Array.isArray(state.events[key])) {
          delete state.events[key];
          continue;
        }
        state.events[key] = state.events[key].map(sanitizeEvent).filter(Boolean);
        if (!state.events[key].length) delete state.events[key];
      }
    } catch {
      // Keep the unreadable copy so the next save does not silently overwrite it.
      if (raw) {
        try { localStorage.setItem(STORAGE_KEY + '_unreadable', raw); } catch { /* ignore */ }
      }
      state.events = {};
    }
  }

  function saveEvents(state) {
    const json = JSON.stringify(state.events);
    if (json.length > STORAGE_MAX_BYTES) {
      alert('Calendar is too large to save (over 4 MB), so this change was not saved. Export a backup and remove some events.');
      return false;
    }
    return safeSet(STORAGE_KEY, json);
  }

  function loadHolidayPreference(state, COUNTRY_META, IMPORTANT_DATES_META) {
    const saved = safeGet(HOLIDAYS_STORAGE_KEY);
    if (!saved) return;
    try {
      const parsed = JSON.parse(saved);
      if (parsed && Array.isArray(parsed.countries)) {
        state.selectedCountries = parsed.countries.filter((c) => hasOwn(COUNTRY_META, c));
      }
      if (parsed && Array.isArray(parsed.important)) {
        state.enabledImportantDates = parsed.important.filter((id) => hasOwn(IMPORTANT_DATES_META, id));
      }
    } catch {
      /* keep defaults */
    }
  }

  function saveHolidayPreference(state) {
    safeSet(
      HOLIDAYS_STORAGE_KEY,
      JSON.stringify({
        countries: state.selectedCountries,
        important: state.enabledImportantDates,
      }),
    );
  }

  function loadSettings(state, LANGS) {
    try {
      const s = JSON.parse(safeGet(SETTINGS_KEY) || '{}');
      state.weekStart = 1;
      if (s && s.lang && hasOwn(LANGS, s.lang)) state.lang = s.lang;
    } catch {
      /* keep defaults */
    }
  }

  function saveSettings(state) {
    safeSet(SETTINGS_KEY, JSON.stringify({ weekStart: state.weekStart, lang: state.lang }));
  }

  const COUNTRY_META = {
    uk: { name: 'United Kingdom', flag: '🇬🇧' },
    us: { name: 'United States', flag: '🇺🇸' },
    ie: { name: 'Ireland', flag: '🇮🇪' },
    fr: { name: 'France', flag: '🇫🇷' },
    de: { name: 'Germany', flag: '🇩🇪' },
    es: { name: 'Spain', flag: '🇪🇸' },
    pt: { name: 'Portugal', flag: '🇵🇹' },
    it: { name: 'Italy', flag: '🇮🇹' },
    nl: { name: 'Netherlands', flag: '🇳🇱' },
    be: { name: 'Belgium', flag: '🇧🇪' },
    ch: { name: 'Switzerland', flag: '🇨🇭' },
    at: { name: 'Austria', flag: '🇦🇹' },
    se: { name: 'Sweden', flag: '🇸🇪' },
    no: { name: 'Norway', flag: '🇳🇴' },
    dk: { name: 'Denmark', flag: '🇩🇰' },
    fi: { name: 'Finland', flag: '🇫🇮' },
    pl: { name: 'Poland', flag: '🇵🇱' },
    gr: { name: 'Greece', flag: '🇬🇷' },
    tr: { name: 'Turkey', flag: '🇹🇷' },
    jp: { name: 'Japan', flag: '🇯🇵' },
    kr: { name: 'South Korea', flag: '🇰🇷' },
    cn: { name: 'China', flag: '🇨🇳' },
    th: { name: 'Thailand', flag: '🇹🇭' },
    ph: { name: 'Philippines', flag: '🇵🇭' },
    in_: { name: 'India', flag: '🇮🇳' },
    id: { name: 'Indonesia', flag: '🇮🇩' },
    au: { name: 'Australia', flag: '🇦🇺' },
    nz: { name: 'New Zealand', flag: '🇳🇿' },
    ca: { name: 'Canada', flag: '🇨🇦' },
    mx: { name: 'Mexico', flag: '🇲🇽' },
    br: { name: 'Brazil', flag: '🇧🇷' },
    ar: { name: 'Argentina', flag: '🇦🇷' },
    co: { name: 'Colombia', flag: '🇨🇴' },
    cl: { name: 'Chile', flag: '🇨🇱' },
    za: { name: 'South Africa', flag: '🇿🇦' },
    ae: { name: 'UAE', flag: '🇦🇪' },
  };

  const IMPORTANT_DATES_META = {
    valentines: { name: "Valentine's Day", icon: '💕', fixed: '02-14' },
    april_fools: { name: "April Fools' Day", icon: '🤡', fixed: '04-01' },
    earth_day: { name: 'Earth Day', icon: '🌍', fixed: '04-22' },
    halloween: { name: 'Halloween', icon: '🎃', fixed: '10-31' },
    remembrance: { name: 'Remembrance Day', icon: '🕊️', fixed: '11-11' },
    new_years_eve: { name: "New Year's Eve", icon: '🎆', fixed: '12-31' },
    womens_day: { name: "International Women's Day", icon: '💜', fixed: '03-08' },
    mens_day: { name: "International Men's Day", icon: '💙', fixed: '11-19' },
    world_health: { name: 'World Health Day', icon: '🏥', fixed: '04-07' },
    world_env: { name: 'World Environment Day', icon: '🌿', fixed: '06-05' },
    teachers_day: { name: "World Teachers' Day", icon: '📚', fixed: '10-05' },
    hug_day: { name: 'National Hug Day', icon: '🤗', fixed: '01-21' },
    pizza_day: { name: 'World Pizza Day', icon: '🍕', fixed: '02-09' },
    coffee_day: { name: 'International Coffee Day', icon: '☕', fixed: '10-01' },
    kindness_day: { name: 'World Kindness Day', icon: '💛', fixed: '11-13' },
    mothers_day: { name: "Mother's Day", icon: '🌹', computed: 'us_mothers' },
    fathers_day: { name: "Father's Day", icon: '👔', computed: 'us_fathers' },
  };

  function getEaster(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
  }

  function getEasterMonday(year) {
    const e = getEaster(year);
    e.setDate(e.getDate() + 1);
    return e;
  }

  function getGoodFriday(year) {
    const e = getEaster(year);
    e.setDate(e.getDate() - 2);
    return e;
  }

  // ===== COUNTDOWNS & BIRTHDAYS =====
  const COUNTDOWN_STORAGE_KEY = 'privacy_calendar_countdowns';

  const PRESET_COUNTDOWNS = [
    { id: 'new_year', name: "New Year's Day", month: 1, day: 1 },
    { id: 'valentines', name: "Valentine's Day", month: 2, day: 14 },
    { id: 'good_friday', name: 'Good Friday', easter: -2 },
    { id: 'easter', name: 'Easter Sunday', easter: 0 },
    { id: 'halloween', name: 'Halloween', month: 10, day: 31 },
    { id: 'christmas', name: 'Christmas Day', month: 12, day: 25 },
    { id: 'new_years_eve', name: "New Year's Eve", month: 12, day: 31 },
  ];

  function getEasterKey(year) {
    const d = getEaster(year);
    return dateKey(year, d.getMonth(), d.getDate());
  }

  function nextAnnualDate(month, day, todayKey) {
    const t = parseDateKey(todayKey);
    const from = t.getFullYear();
    for (let y = from; y <= from + 1; y++) {
      const lastDay = new Date(y, month, 0).getDate();
      const d = Math.min(day, lastDay);
      const cand = dateKey(y, month - 1, d);
      if (cand >= todayKey) return cand;
    }
    return null;
  }

  function resolvePresetNextDate(preset, todayKey) {
    if (preset.easter != null) {
      const t = parseDateKey(todayKey);
      const from = t.getFullYear();
      for (let y = from; y <= from + 1; y++) {
        const cand = addDaysKey(getEasterKey(y), preset.easter);
        if (cand >= todayKey) return cand;
      }
      return null;
    }
    return nextAnnualDate(preset.month, preset.day, todayKey);
  }

  function daysToGoLabel(days) {
    if (days === 0) return 'Today';
    if (days === 1) return 'Tomorrow';
    if (days < 0) return 'Passed';
    return `${days} days`;
  }

  function firstMonday(year, month) {
    const d = new Date(year, month, 1);
    while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
    return [d.getFullYear(), d.getMonth(), d.getDate()];
  }

  function lastMonday(year, month) {
    const d = new Date(year, month + 1, 0);
    while (d.getDay() !== 1) d.setDate(d.getDate() - 1);
    return [d.getFullYear(), d.getMonth(), d.getDate()];
  }

  function nthWeekdayOfMonth(year, month, weekday, n) {
    const d = new Date(year, month, 1);
    let count = 0;
    while (d.getMonth() === month) {
      if (d.getDay() === weekday) {
        count++;
        if (count === n) return d.getDate();
      }
      d.setDate(d.getDate() + 1);
    }
    return null;
  }

  function lastWeekdayOfMonth(year, month, weekday) {
    const d = new Date(year, month + 1, 0);
    while (d.getDay() !== weekday) d.setDate(d.getDate() - 1);
    return d.getDate();
  }

  function buildClockChanges(year, dst) {
    if (!dst) return {};
    const h = {};
    if (dst === 'eu') {
      const spring = lastWeekdayOfMonth(year, 2, 0);
      const autumn = lastWeekdayOfMonth(year, 9, 0);
      h[dateKey(year, 2, spring)] = 'Clocks go forward';
      h[dateKey(year, 9, autumn)] = 'Clocks go back';
    } else if (dst === 'us') {
      const spring = nthWeekdayOfMonth(year, 2, 0, 2);
      const autumn = nthWeekdayOfMonth(year, 10, 0, 1);
      h[dateKey(year, 2, spring)] = 'Clocks go forward';
      h[dateKey(year, 10, autumn)] = 'Clocks go back';
    } else if (dst === 'nz') {
      const spring = lastWeekdayOfMonth(year, 8, 0);
      const autumn = nthWeekdayOfMonth(year, 3, 0, 1);
      h[dateKey(year, 8, spring)] = 'Clocks go forward';
      h[dateKey(year, 3, autumn)] = 'Clocks go back';
    }
    return h;
  }

  const DST_RULES = {
    uk: 'eu',
    ie: 'eu',
    fr: 'eu',
    de: 'eu',
    es: 'eu',
    pt: 'eu',
    it: 'eu',
    nl: 'eu',
    be: 'eu',
    ch: 'eu',
    at: 'eu',
    se: 'eu',
    no: 'eu',
    dk: 'eu',
    fi: 'eu',
    pl: 'eu',
    gr: 'eu',
    us: 'us',
    ca: 'us',
    nz: 'nz',
  };

  const WORLD_HOLIDAYS_DATA = {
    uk: {
      fixed: {
        '01-01': "New Year's Day",
        '03-01': "St David's Day",
        '03-17': "St Patrick's Day",
        '04-23': "St George's Day",
        '07-12': 'Battle of the Boyne',
        '11-05': 'Bonfire Night',
        '12-25': 'Christmas Day',
        '12-26': 'Boxing Day',
      },
      computed(year) {
        const h = {};
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Easter Monday';
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Good Friday';
        h[dateKey(...firstMonday(year, 4))] = 'Early May Bank Holiday';
        h[dateKey(...lastMonday(year, 4))] = 'Spring Bank Holiday';
        h[dateKey(...lastMonday(year, 7))] = 'Summer Bank Holiday';
        return h;
      },
    },
    us: {
      fixed: {
        '01-01': "New Year's Day",
        '06-19': 'Juneteenth',
        '07-04': 'Independence Day',
        '11-11': 'Veterans Day',
        '12-25': 'Christmas Day',
      },
      computed(year) {
        const h = {};
        h[dateKey(year, 0, nthWeekdayOfMonth(year, 0, 1, 3))] = 'Martin Luther King Jr. Day';
        h[dateKey(year, 1, nthWeekdayOfMonth(year, 1, 1, 3))] = "Presidents' Day";
        h[dateKey(year, 4, lastWeekdayOfMonth(year, 4, 1))] = 'Memorial Day';
        h[dateKey(year, 8, nthWeekdayOfMonth(year, 8, 1, 1))] = 'Labor Day';
        h[dateKey(year, 10, nthWeekdayOfMonth(year, 10, 4, 4))] = 'Thanksgiving Day';
        return h;
      },
    },
    fr: {
      fixed: {
        '01-01': "Jour de l'An",
        '05-01': 'Fête du Travail',
        '05-08': 'Victoire 1945',
        '07-14': 'Fête Nationale',
        '08-15': 'Assomption',
        '11-01': 'Toussaint',
        '11-11': 'Armistice',
        '12-25': 'Noël',
      },
      computed(year) {
        const h = {};
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Lundi de Pâques';
        return h;
      },
    },
    de: {
      fixed: {
        '01-01': 'Neujahrstag',
        '05-01': 'Tag der Arbeit',
        '10-03': 'Tag der Deutschen Einheit',
        '12-25': 'Erster Weihnachtstag',
        '12-26': 'Zweiter Weihnachtstag',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Karfreitag';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Ostermontag';
        h[dateKey(year, 9, 31)] = 'Reformationstag';
        h[dateKey(year, 10, 1)] = 'Allerheiligen';
        return h;
      },
    },
    es: {
      fixed: {
        '01-01': 'Año Nuevo',
        '01-06': 'Día de Reyes',
        '05-01': 'Día del Trabajo',
        '08-15': 'Asunción',
        '10-12': 'Fiesta Nacional',
        '11-01': 'Todos los Santos',
        '12-06': 'Día de la Constitución',
        '12-08': 'Inmaculada Concepción',
        '12-25': 'Navidad',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Viernes Santo';
        return h;
      },
    },
    it: {
      fixed: {
        '01-01': 'Capodanno',
        '01-06': 'Epifania',
        '04-25': 'Festa della Liberazione',
        '05-01': 'Festa del Lavoro',
        '06-02': 'Festa della Repubblica',
        '08-15': 'Ferragosto',
        '11-01': 'Ognissanti',
        '12-08': 'Immacolata Concezione',
        '12-25': 'Natale',
        '12-26': 'Santo Stefano',
      },
      computed(year) {
        const h = {};
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = "Lunedì dell'Angelo";
        return h;
      },
    },
    jp: {
      fixed: {
        '01-01': '元日 (New Year)',
        '02-11': '建国記念の日',
        '02-23': '天皇誕生日',
        '05-03': '憲法記念日',
        '05-04': 'みどりの日',
        '05-05': 'こどもの日',
        '08-11': '山の日',
        '11-03': '文化の日',
        '11-23': '勤労感謝の日',
      },
      computed(year) {
        const h = {};
        h[dateKey(year, 0, nthWeekdayOfMonth(year, 0, 1, 2))] = '成人の日';
        h[dateKey(year, 6, nthWeekdayOfMonth(year, 6, 1, 3))] = '海の日';
        h[dateKey(year, 8, nthWeekdayOfMonth(year, 8, 1, 3))] = '敬老の日';
        h[dateKey(year, 9, nthWeekdayOfMonth(year, 9, 1, 2))] = 'スポーツの日';
        return h;
      },
    },
    au: {
      fixed: {
        '01-01': "New Year's Day",
        '01-26': 'Australia Day',
        '04-25': 'ANZAC Day',
        '12-25': 'Christmas Day',
        '12-26': 'Boxing Day',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Good Friday';
        const easter = getEaster(year);
        easter.setDate(easter.getDate() - 1);
        h[dateKey(easter.getFullYear(), easter.getMonth(), easter.getDate())] = 'Easter Saturday';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Easter Monday';
        h[dateKey(year, 5, nthWeekdayOfMonth(year, 5, 1, 2))] = "Queen's Birthday";
        return h;
      },
    },
    ca: {
      fixed: {
        '01-01': "New Year's Day",
        '07-01': 'Canada Day',
        '11-11': 'Remembrance Day',
        '12-25': 'Christmas Day',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Good Friday';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Easter Monday';
        const vd = new Date(year, 4, 24);
        while (vd.getDay() !== 1) vd.setDate(vd.getDate() - 1);
        h[dateKey(vd.getFullYear(), vd.getMonth(), vd.getDate())] = 'Victoria Day';
        h[dateKey(year, 9, nthWeekdayOfMonth(year, 9, 1, 2))] = 'Thanksgiving';
        return h;
      },
    },
    in_: {
      fixed: {
        '01-26': 'Republic Day',
        '08-15': 'Independence Day',
        '10-02': 'Gandhi Jayanti',
      },
      computed: null,
    },
    br: {
      fixed: {
        '01-01': 'Ano Novo',
        '04-21': 'Tiradentes',
        '05-01': 'Dia do Trabalho',
        '09-07': 'Independência',
        '10-12': 'Nossa Senhora Aparecida',
        '11-02': 'Finados',
        '11-15': 'Proclamação da República',
        '12-25': 'Natal',
      },
      computed(year) {
        const h = {};
        const easter = getEaster(year);
        const carnival = new Date(easter);
        carnival.setDate(carnival.getDate() - 48);
        h[dateKey(carnival.getFullYear(), carnival.getMonth(), carnival.getDate())] = 'Carnaval';
        const corpus = new Date(easter);
        corpus.setDate(corpus.getDate() + 60);
        h[dateKey(corpus.getFullYear(), corpus.getMonth(), corpus.getDate())] = 'Corpus Christi';
        return h;
      },
    },
    cn: {
      fixed: {
        '01-01': '元旦',
        '05-01': '劳动节',
        '10-01': '国庆节',
        '10-02': '国庆节',
      },
      computed(year) {
        const h = {};
        const dates = {
          2024: [
            ['02-10', '春节'],
            ['02-11', '春节'],
            ['02-12', '春节'],
            ['04-04', '清明节'],
            ['06-10', '端午节'],
            ['09-17', '中秋节'],
          ],
          2025: [
            ['01-29', '春节'],
            ['01-30', '春节'],
            ['01-31', '春节'],
            ['04-04', '清明节'],
            ['05-31', '端午节'],
            ['10-06', '中秋节'],
          ],
          2026: [
            ['02-17', '春节'],
            ['02-18', '春节'],
            ['02-19', '春节'],
            ['04-05', '清明节'],
            ['06-19', '端午节'],
            ['09-25', '中秋节'],
          ],
          2027: [
            ['02-06', '春节'],
            ['02-07', '春节'],
            ['02-08', '春节'],
            ['04-05', '清明节'],
            ['06-09', '端午节'],
            ['10-15', '中秋节'],
          ],
        };
        if (dates[year]) {
          for (const [mmdd, name] of dates[year]) {
            h[`${year}-${mmdd}`] = name;
          }
        }
        return h;
      },
    },
    kr: {
      fixed: {
        '01-01': 'New Year',
        '03-01': 'Independence Movement Day',
        '05-05': "Children's Day",
        '06-06': 'Memorial Day',
        '08-15': 'Liberation Day',
        '10-03': 'National Foundation Day',
        '10-09': 'Hangul Day',
        '12-25': 'Christmas',
      },
      computed(year) {
        const h = {};
        const lunar = {
          2024: [
            ['02-10', 'Seollal'],
            ['02-11', 'Seollal'],
            ['02-12', 'Seollal'],
            ['04-10', "Buddha's Birthday"],
            ['09-17', 'Chuseok'],
            ['09-18', 'Chuseok'],
            ['09-19', 'Chuseok'],
          ],
          2025: [
            ['01-29', 'Seollal'],
            ['01-30', 'Seollal'],
            ['01-31', 'Seollal'],
            ['05-05', "Buddha's Birthday"],
            ['10-06', 'Chuseok'],
            ['10-07', 'Chuseok'],
            ['10-08', 'Chuseok'],
          ],
          2026: [
            ['02-17', 'Seollal'],
            ['02-18', 'Seollal'],
            ['02-19', 'Seollal'],
            ['05-24', "Buddha's Birthday"],
            ['09-25', 'Chuseok'],
            ['09-26', 'Chuseok'],
            ['09-27', 'Chuseok'],
          ],
          2027: [
            ['02-06', 'Seollal'],
            ['02-07', 'Seollal'],
            ['02-08', 'Seollal'],
            ['05-13', "Buddha's Birthday"],
            ['10-15', 'Chuseok'],
            ['10-16', 'Chuseok'],
            ['10-17', 'Chuseok'],
          ],
        };
        if (lunar[year]) {
          for (const [mmdd, name] of lunar[year]) h[`${year}-${mmdd}`] = name;
        }
        return h;
      },
    },
    ie: {
      fixed: {
        '01-01': "New Year's Day",
        '03-17': "St. Patrick's Day",
        '10-31': 'Halloween',
        '12-25': 'Christmas Day',
        '12-26': "St. Stephen's Day",
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Good Friday';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Easter Monday';
        h[dateKey(year, 4, nthWeekdayOfMonth(year, 4, 1, 1))] = 'May Bank Holiday';
        h[dateKey(year, 5, nthWeekdayOfMonth(year, 5, 1, 1))] = 'June Bank Holiday';
        h[dateKey(year, 7, nthWeekdayOfMonth(year, 7, 1, 1))] = 'August Bank Holiday';
        h[dateKey(year, 9, lastWeekdayOfMonth(year, 9, 1))] = 'October Bank Holiday';
        return h;
      },
    },
    pt: {
      fixed: {
        '01-01': 'Ano Novo',
        '04-25': 'Dia da Liberdade',
        '05-01': 'Dia do Trabalhador',
        '06-10': 'Dia de Portugal',
        '08-15': 'Assunção',
        '10-05': 'Implantação da República',
        '11-01': 'Dia de Todos os Santos',
        '12-01': 'Restauração da Independência',
        '12-25': 'Natal',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Sexta-feira Santa';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Segunda-feira de Páscoa';
        return h;
      },
    },
    nl: {
      fixed: {
        '01-01': 'Nieuwjaarsdag',
        '04-27': 'Koningsdag',
        '05-05': 'Bevrijdingsdag',
        '12-25': 'Eerste Kerstdag',
        '12-26': 'Tweede Kerstdag',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Goede Vrijdag';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Tweede Paasdag';
        const easter = getEaster(year);
        const asc = new Date(easter);
        asc.setDate(asc.getDate() + 39);
        h[dateKey(asc.getFullYear(), asc.getMonth(), asc.getDate())] = 'Hemelvaartsdag';
        const whit = new Date(easter);
        whit.setDate(whit.getDate() + 50);
        h[dateKey(whit.getFullYear(), whit.getMonth(), whit.getDate())] = 'Pinkstermaandag';
        return h;
      },
    },
    be: {
      fixed: {
        '01-01': 'Nieuwjaarsdag',
        '05-01': 'Dag van de Arbeid',
        '07-21': 'Nationale Feestdag',
        '08-15': 'Onze-Lieve-Vrouwe Hemelvaart',
        '11-01': 'Allerheiligen',
        '11-11': 'Wapenstilstand',
        '12-25': 'Kerstmis',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Goede Vrijdag';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Paasmaandag';
        const easter = getEaster(year);
        const whit = new Date(easter);
        whit.setDate(whit.getDate() + 50);
        h[dateKey(whit.getFullYear(), whit.getMonth(), whit.getDate())] = 'Pinkstermaandag';
        return h;
      },
    },
    ch: {
      fixed: {
        '01-01': 'Neujahr',
        '05-01': 'Tag der Arbeit',
        '08-01': 'Bundesfeier',
        '12-25': 'Weihnachten',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Karfreitag';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Ostermontag';
        const easter = getEaster(year);
        const asc = new Date(easter);
        asc.setDate(asc.getDate() + 39);
        h[dateKey(asc.getFullYear(), asc.getMonth(), asc.getDate())] = 'Auffahrt';
        const whit = new Date(easter);
        whit.setDate(whit.getDate() + 50);
        h[dateKey(whit.getFullYear(), whit.getMonth(), whit.getDate())] = 'Pfingstmontag';
        return h;
      },
    },
    at: {
      fixed: {
        '01-01': 'Neujahr',
        '01-06': 'Heilige Drei Könige',
        '05-01': 'Staatsfeiertag',
        '08-15': 'Mariä Himmelfahrt',
        '10-26': 'Nationalfeiertag',
        '11-01': 'Allerheiligen',
        '12-08': 'Maria Empfängnis',
        '12-25': 'Christtag',
        '12-26': 'Stefanstag',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Karfreitag';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Ostermontag';
        const easter = getEaster(year);
        const asc = new Date(easter);
        asc.setDate(asc.getDate() + 39);
        h[dateKey(asc.getFullYear(), asc.getMonth(), asc.getDate())] = 'Christi Himmelfahrt';
        const corpus = new Date(easter);
        corpus.setDate(corpus.getDate() + 60);
        h[dateKey(corpus.getFullYear(), corpus.getMonth(), corpus.getDate())] = 'Fronleichnam';
        const whit = new Date(easter);
        whit.setDate(whit.getDate() + 50);
        h[dateKey(whit.getFullYear(), whit.getMonth(), whit.getDate())] = 'Pfingstmontag';
        return h;
      },
    },
    se: {
      fixed: {
        '01-01': 'Nyårsdagen',
        '01-06': 'Trettondedag Jul',
        '05-01': 'Första maj',
        '06-06': 'Sveriges nationaldag',
        '12-25': 'Juldagen',
        '12-26': 'Annandag jul',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Långfredag';
        const easter = getEaster(year);
        h[dateKey(easter.getFullYear(), easter.getMonth(), easter.getDate())] = 'Påskdagen';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Annandag påsk';
        const asc = new Date(easter);
        asc.setDate(asc.getDate() + 39);
        h[dateKey(asc.getFullYear(), asc.getMonth(), asc.getDate())] = 'Kristi Himmelsfärdsdag';
        const whit = new Date(easter);
        whit.setDate(whit.getDate() + 49);
        h[dateKey(whit.getFullYear(), whit.getMonth(), whit.getDate())] = 'Pingstdagen';
        return h;
      },
    },
    no: {
      fixed: {
        '01-01': 'Nyttårsdag',
        '05-01': 'Arbeidernes dag',
        '05-17': 'Grunnlovsdagen',
        '12-25': 'Første juledag',
        '12-26': 'Andre juledag',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Langfredag';
        const easter = getEaster(year);
        h[dateKey(easter.getFullYear(), easter.getMonth(), easter.getDate())] = 'Første påskedag';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Andre påskedag';
        const asc = new Date(easter);
        asc.setDate(asc.getDate() + 39);
        h[dateKey(asc.getFullYear(), asc.getMonth(), asc.getDate())] = 'Kristi Himmelfartsdag';
        const whit = new Date(easter);
        whit.setDate(whit.getDate() + 49);
        h[dateKey(whit.getFullYear(), whit.getMonth(), whit.getDate())] = 'Første pinsedag';
        return h;
      },
    },
    dk: {
      fixed: {
        '01-01': 'Nytårsdag',
        '06-05': 'Grundlovsdag',
        '12-25': 'Første juledag',
        '12-26': 'Anden juledag',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Langfredag';
        const easter = getEaster(year);
        h[dateKey(easter.getFullYear(), easter.getMonth(), easter.getDate())] = 'Første påskedag';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Anden påskedag';
        const asc = new Date(easter);
        asc.setDate(asc.getDate() + 39);
        h[dateKey(asc.getFullYear(), asc.getMonth(), asc.getDate())] = 'Kristi Himmelfartsdag';
        const whit = new Date(easter);
        whit.setDate(whit.getDate() + 49);
        h[dateKey(whit.getFullYear(), whit.getMonth(), whit.getDate())] = 'Første pinsedag';
        return h;
      },
    },
    fi: {
      fixed: {
        '01-01': 'Uudenvuodenpäivä',
        '01-06': 'Loppiainen',
        '05-01': 'Vappu',
        '12-06': 'Itsenäisyyspäivä',
        '12-25': 'Joulupäivä',
        '12-26': 'Tapaninpäivä',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Pitkäperjantai';
        const easter = getEaster(year);
        h[dateKey(easter.getFullYear(), easter.getMonth(), easter.getDate())] = 'Pääsiäispäivä';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = '2. pääsiäispäivä';
        const asc = new Date(easter);
        asc.setDate(asc.getDate() + 39);
        h[dateKey(asc.getFullYear(), asc.getMonth(), asc.getDate())] = 'Helatorstai';
        const whit = new Date(easter);
        whit.setDate(whit.getDate() + 49);
        h[dateKey(whit.getFullYear(), whit.getMonth(), whit.getDate())] = 'Helluntaipäivä';
        const ms = new Date(year, 5, 20);
        while (ms.getDay() !== 6) ms.setDate(ms.getDate() + 1);
        h[dateKey(ms.getFullYear(), ms.getMonth(), ms.getDate())] = 'Juhannuspäivä';
        return h;
      },
    },
    pl: {
      fixed: {
        '01-01': 'Nowy Rok',
        '01-06': 'Trzech Króli',
        '05-01': 'Święto Pracy',
        '05-03': 'Święto Konstytucji',
        '08-15': 'Wniebowzięcie NMP',
        '11-01': 'Wszystkich Świętych',
        '11-11': 'Święto Niepodległości',
        '12-25': 'Boże Narodzenie',
        '12-26': 'Drugi dzień Bożego Narodzenia',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Wielki Piątek';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Poniedziałek Wielkanocny';
        const easter = getEaster(year);
        const corpus = new Date(easter);
        corpus.setDate(corpus.getDate() + 60);
        h[dateKey(corpus.getFullYear(), corpus.getMonth(), corpus.getDate())] = 'Boże Ciało';
        return h;
      },
    },
    gr: {
      fixed: {
        '01-01': 'Πρωτοχρονιά',
        '01-06': 'Θεοφάνεια',
        '03-25': 'Εικοσι-πέμπτη Μαρτίου',
        '05-01': 'Εργατική Πρωτομαγιά',
        '08-15': 'Κοίμηση Θεοτόκου',
        '10-28': 'Επέτειος του ΟΧΙ',
        '12-25': 'Χριστούγεννα',
        '12-26': 'Επομένη Χριστουγέννων',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Μεγάλη Παρασκευή';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Δευτέρα Πάσχα';
        return h;
      },
    },
    tr: {
      fixed: {
        '01-01': 'Yılbaşı',
        '04-23': 'Ulusal Egemenlik Bayramı',
        '05-01': 'Emek ve Dayanışma Günü',
        '05-19': 'Gençlik ve Spor Bayramı',
        '07-15': 'Demokrasi Bayramı',
        '08-30': 'Zafer Bayramı',
        '10-29': 'Cumhuriyet Bayramı',
      },
      computed(year) {
        const h = {};
        const islamic = {
          2024: [
            ['04-10', 'Ramazan Bayramı'],
            ['04-11', 'Ramazan Bayramı'],
            ['04-12', 'Ramazan Bayramı'],
            ['06-17', 'Kurban Bayramı'],
            ['06-18', 'Kurban Bayramı'],
            ['06-19', 'Kurban Bayramı'],
            ['06-20', 'Kurban Bayramı'],
          ],
          2025: [
            ['03-30', 'Ramazan Bayramı'],
            ['03-31', 'Ramazan Bayramı'],
            ['04-01', 'Ramazan Bayramı'],
            ['06-07', 'Kurban Bayramı'],
            ['06-08', 'Kurban Bayramı'],
            ['06-09', 'Kurban Bayramı'],
            ['06-10', 'Kurban Bayramı'],
          ],
          2026: [
            ['03-20', 'Ramazan Bayramı'],
            ['03-21', 'Ramazan Bayramı'],
            ['03-22', 'Ramazan Bayramı'],
            ['05-27', 'Kurban Bayramı'],
            ['05-28', 'Kurban Bayramı'],
            ['05-29', 'Kurban Bayramı'],
            ['05-30', 'Kurban Bayramı'],
          ],
          2027: [
            ['03-09', 'Ramazan Bayramı'],
            ['03-10', 'Ramazan Bayramı'],
            ['03-11', 'Ramazan Bayramı'],
            ['05-17', 'Kurban Bayramı'],
            ['05-18', 'Kurban Bayramı'],
            ['05-19', 'Kurban Bayramı'],
            ['05-20', 'Kurban Bayramı'],
          ],
        };
        if (islamic[year]) {
          for (const [mmdd, name] of islamic[year]) h[`${year}-${mmdd}`] = name;
        }
        return h;
      },
    },
    th: {
      fixed: {
        '01-01': "New Year's Day",
        '04-06': 'Chakri Memorial Day',
        '04-13': 'Songkran',
        '04-14': 'Songkran',
        '04-15': 'Songkran',
        '05-01': 'Labour Day',
        '05-04': 'Coronation Day',
        '07-28': "King's Birthday",
        '08-12': "Queen's Birthday",
        '10-13': 'King Bhumibol Memorial',
        '10-23': 'Chulalongkorn Day',
        '12-05': 'King Bhumibol Birthday',
        '12-10': 'Constitution Day',
      },
      computed: null,
    },
    ph: {
      fixed: {
        '01-01': "New Year's Day",
        '04-09': 'Araw ng Kagitingan',
        '05-01': 'Labor Day',
        '06-12': 'Independence Day',
        '08-21': 'Ninoy Aquino Day',
        '11-01': "All Saints' Day",
        '11-30': 'Bonifacio Day',
        '12-25': 'Christmas Day',
        '12-30': 'Rizal Day',
        '12-31': 'Last Day of Year',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Good Friday';
        const easter = getEaster(year);
        easter.setDate(easter.getDate() - 3);
        h[dateKey(easter.getFullYear(), easter.getMonth(), easter.getDate())] = 'Maundy Thursday';
        h[dateKey(year, 7, lastWeekdayOfMonth(year, 7, 1))] = 'National Heroes Day';
        return h;
      },
    },
    id: {
      fixed: {
        '01-01': 'Tahun Baru',
        '05-01': 'Hari Buruh',
        '08-17': 'Hari Kemerdekaan',
        '12-25': 'Natal',
      },
      computed(year) {
        const h = {};
        const islamic = {
          2024: [
            ['04-10', 'Idul Fitri'],
            ['04-11', 'Idul Fitri'],
            ['06-17', 'Idul Adha'],
            ['07-07', 'Tahun Baru Islam'],
          ],
          2025: [
            ['03-30', 'Idul Fitri'],
            ['03-31', 'Idul Fitri'],
            ['06-07', 'Idul Adha'],
            ['06-26', 'Tahun Baru Islam'],
          ],
          2026: [
            ['03-20', 'Idul Fitri'],
            ['03-21', 'Idul Fitri'],
            ['05-27', 'Idul Adha'],
            ['06-16', 'Tahun Baru Islam'],
          ],
          2027: [
            ['03-09', 'Idul Fitri'],
            ['03-10', 'Idul Fitri'],
            ['05-17', 'Idul Adha'],
            ['06-05', 'Tahun Baru Islam'],
          ],
        };
        if (islamic[year]) {
          for (const [mmdd, name] of islamic[year]) h[`${year}-${mmdd}`] = name;
        }
        const buddha = {
          2024: '05-23',
          2025: '05-12',
          2026: '05-31',
          2027: '05-19',
        };
        if (buddha[year]) h[`${year}-${buddha[year]}`] = 'Waisak';
        const asc = new Date(getEaster(year));
        asc.setDate(asc.getDate() + 39);
        h[dateKey(asc.getFullYear(), asc.getMonth(), asc.getDate())] = 'Kenaikan Yesus';
        return h;
      },
    },
    nz: {
      fixed: {
        '01-01': "New Year's Day",
        '01-02': "Day after New Year's",
        '02-06': 'Waitangi Day',
        '04-25': 'ANZAC Day',
        '12-25': 'Christmas Day',
        '12-26': 'Boxing Day',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Good Friday';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Easter Monday';
        h[dateKey(year, 5, nthWeekdayOfMonth(year, 5, 1, 1))] = "Queen's Birthday";
        h[dateKey(year, 9, nthWeekdayOfMonth(year, 9, 1, 4))] = 'Labour Day';
        return h;
      },
    },
    mx: {
      fixed: {
        '01-01': 'Año Nuevo',
        '05-01': 'Día del Trabajo',
        '09-16': 'Día de la Independencia',
        '11-02': 'Día de los Muertos',
        '12-25': 'Navidad',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Viernes Santo';
        h[dateKey(year, 0, nthWeekdayOfMonth(year, 0, 1, 1))] = 'Día de los Reyes';
        h[dateKey(year, 1, nthWeekdayOfMonth(year, 1, 1, 1))] = 'Día de la Constitución';
        h[dateKey(year, 2, nthWeekdayOfMonth(year, 2, 1, 3))] = 'Natalicio de Benito Juárez';
        h[dateKey(year, 9, nthWeekdayOfMonth(year, 9, 1, 2))] = 'Día de la Raza';
        h[dateKey(year, 10, nthWeekdayOfMonth(year, 10, 1, 3))] = 'Revolución Mexicana';
        return h;
      },
    },
    ar: {
      fixed: {
        '01-01': 'Año Nuevo',
        '05-01': 'Día del Trabajador',
        '05-25': 'Revolución de Mayo',
        '06-20': 'Día de la Bandera',
        '07-09': 'Día de la Independencia',
        '12-08': 'Inmaculada Concepción',
        '12-25': 'Navidad',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Viernes Santo';
        const easter = getEaster(year);
        const carnivalMon = new Date(easter);
        carnivalMon.setDate(carnivalMon.getDate() - 48);
        h[dateKey(carnivalMon.getFullYear(), carnivalMon.getMonth(), carnivalMon.getDate())] = 'Carnaval';
        return h;
      },
    },
    co: {
      fixed: {
        '01-01': 'Año Nuevo',
        '01-06': 'Día de los Reyes Magos',
        '03-19': 'Día de San José',
        '05-01': 'Día del Trabajo',
        '07-20': 'Día de la Independencia',
        '08-07': 'Batalla de Boyacá',
        '08-15': 'Asunción de la Virgen',
        '10-12': 'Día de la Raza',
        '11-01': 'Todos los Santos',
        '11-11': 'Independencia de Cartagena',
        '12-08': 'Inmaculada Concepción',
        '12-25': 'Navidad',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Viernes Santo';
        const easter = getEaster(year);
        const asc = new Date(easter);
        asc.setDate(asc.getDate() + 39);
        h[dateKey(asc.getFullYear(), asc.getMonth(), asc.getDate())] = 'Ascensión del Señor';
        const corpus = new Date(easter);
        corpus.setDate(corpus.getDate() + 60);
        h[dateKey(corpus.getFullYear(), corpus.getMonth(), corpus.getDate())] = 'Corpus Christi';
        const sacred = new Date(easter);
        sacred.setDate(sacred.getDate() + 68);
        h[dateKey(sacred.getFullYear(), sacred.getMonth(), sacred.getDate())] = 'Sagrado Corazón';
        return h;
      },
    },
    cl: {
      fixed: {
        '01-01': 'Año Nuevo',
        '05-01': 'Día del Trabajo',
        '05-21': 'Día de las Glorias Navales',
        '06-26': 'San Pedro y San Pablo',
        '07-16': 'Virgen del Carmen',
        '08-15': 'Asunción de la Virgen',
        '09-18': 'Fiestas Patrias',
        '09-19': 'Glorias del Ejército',
        '10-12': 'Encuentro de Dos Mundos',
        '11-01': 'Día de los Santos',
        '12-08': 'Inmaculada Concepción',
        '12-25': 'Navidad',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Viernes Santo';
        return h;
      },
    },
    za: {
      fixed: {
        '01-01': "New Year's Day",
        '03-21': 'Human Rights Day',
        '04-27': 'Freedom Day',
        '05-01': "Workers' Day",
        '06-16': 'Youth Day',
        '08-09': "National Women's Day",
        '09-24': 'Heritage Day',
        '12-16': 'Day of Reconciliation',
        '12-25': 'Christmas Day',
        '12-26': 'Day of Goodwill',
      },
      computed(year) {
        const h = {};
        const gf = getGoodFriday(year);
        h[dateKey(gf.getFullYear(), gf.getMonth(), gf.getDate())] = 'Good Friday';
        const em = getEasterMonday(year);
        h[dateKey(em.getFullYear(), em.getMonth(), em.getDate())] = 'Family Day';
        return h;
      },
    },
    ae: {
      fixed: {
        '01-01': "New Year's Day",
        '12-02': 'National Day',
        '12-03': 'National Day (observed)',
      },
      computed(year) {
        const h = {};
        const islamic = {
          2024: [
            ['04-10', 'Eid al-Fitr'],
            ['04-11', 'Eid al-Fitr'],
            ['06-17', 'Eid al-Adha'],
            ['06-18', 'Eid al-Adha'],
            ['06-19', 'Eid al-Adha'],
            ['07-07', 'Islamic New Year'],
          ],
          2025: [
            ['03-30', 'Eid al-Fitr'],
            ['03-31', 'Eid al-Fitr'],
            ['06-07', 'Eid al-Adha'],
            ['06-08', 'Eid al-Adha'],
            ['06-09', 'Eid al-Adha'],
            ['06-26', 'Islamic New Year'],
          ],
          2026: [
            ['03-20', 'Eid al-Fitr'],
            ['03-21', 'Eid al-Fitr'],
            ['05-27', 'Eid al-Adha'],
            ['05-28', 'Eid al-Adha'],
            ['05-29', 'Eid al-Adha'],
            ['06-16', 'Islamic New Year'],
          ],
          2027: [
            ['03-09', 'Eid al-Fitr'],
            ['03-10', 'Eid al-Fitr'],
            ['05-17', 'Eid al-Adha'],
            ['05-18', 'Eid al-Adha'],
            ['05-19', 'Eid al-Adha'],
            ['06-05', 'Islamic New Year'],
          ],
        };
        if (islamic[year]) {
          for (const [mmdd, name] of islamic[year]) h[`${year}-${mmdd}`] = name;
        }
        return h;
      },
    },
  };

  function precomputeAllHolidays(WORLD_HOLIDAYS_DATA, yearFrom, yearTo) {
    const allCountryHolidays = {};
    const thisYear = new Date().getFullYear();
    const from = yearFrom == null ? thisYear - 1 : yearFrom;
    const to = yearTo == null ? thisYear + 2 : yearTo;
    for (const [code, data] of Object.entries(WORLD_HOLIDAYS_DATA)) {
      allCountryHolidays[code] = {};
      for (let y = from; y <= to; y++) {
        for (const [mmdd, name] of Object.entries(data.fixed || {})) {
          allCountryHolidays[code][`${y}-${mmdd}`] = name;
        }
        const mergeEntries = (entries) => {
          for (const [k, name] of Object.entries(entries)) {
            const existing = allCountryHolidays[code][k];
            allCountryHolidays[code][k] = existing && existing !== name ? `${existing} \u00B7 ${name}` : name;
          }
        };
        if (data.computed) mergeEntries(data.computed(y));
        const dst = DST_RULES[code];
        if (dst) mergeEntries(buildClockChanges(y, dst));
      }
    }
    return allCountryHolidays;
  }

  function precomputeImportantDates(IMPORTANT_DATES_META, yearFrom, yearTo) {
    const importantDatesData = {};
    const thisYear = new Date().getFullYear();
    const from = yearFrom == null ? thisYear - 1 : yearFrom;
    const to = yearTo == null ? thisYear + 2 : yearTo;
    for (const [id, meta] of Object.entries(IMPORTANT_DATES_META)) {
      importantDatesData[id] = {};
      if (meta.fixed) {
        for (let y = from; y <= to; y++) {
          importantDatesData[id][`${y}-${meta.fixed}`] = meta.name;
        }
      }
      if (meta.computed === 'us_mothers') {
        for (let y = from; y <= to; y++) {
          const day = nthWeekdayOfMonth(y, 4, 0, 2);
          if (day) importantDatesData[id][dateKey(y, 4, day)] = meta.name;
        }
      }
      if (meta.computed === 'us_fathers') {
        for (let y = from; y <= to; y++) {
          const day = nthWeekdayOfMonth(y, 5, 0, 3);
          if (day) importantDatesData[id][dateKey(y, 5, day)] = meta.name;
        }
      }
    }
    return importantDatesData;
  }

  /* Grow the holiday tables when the user navigates outside the cached band. */
  function ensureHolidayCoverage(state) {
    const y = state.currentDate.getFullYear();
    const needFrom = y - 1;
    const needTo = y + 2;
    if (
      state.holidayCoverFrom != null &&
      state.holidayCoverTo != null &&
      needFrom >= state.holidayCoverFrom &&
      needTo <= state.holidayCoverTo
    ) {
      return;
    }
    const from =
      state.holidayCoverFrom == null ? needFrom : Math.min(state.holidayCoverFrom, needFrom);
    const to = state.holidayCoverTo == null ? needTo : Math.max(state.holidayCoverTo, needTo);
    state.allCountryHolidays = precomputeAllHolidays(WORLD_HOLIDAYS_DATA, from, to);
    state.importantDatesData = precomputeImportantDates(IMPORTANT_DATES_META, from, to);
    state.holidayCoverFrom = from;
    state.holidayCoverTo = to;
  }

  function isRecurringOnDate(startDate, targetDate, recurrence) {
    if (targetDate <= startDate) return false;
    if (recurrence.endDate) {
      const endDate = parseDateKey(recurrence.endDate);
      if (targetDate > endDate) return false;
    }
    const dayDiff = dayOffset(
      dateKey(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()),
      dateKey(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()),
    );
    const interval = recurrence.interval || 1;

    switch (recurrence.frequency) {
      case 'daily':
        return dayDiff % interval === 0;
      case 'weekly':
        return dayDiff % (7 * interval) === 0;
      case 'monthly': {
        const monthDiff =
          (targetDate.getFullYear() - startDate.getFullYear()) * 12 + (targetDate.getMonth() - startDate.getMonth());
        if (monthDiff % interval !== 0) return false;
        const startDay = startDate.getDate();
        const targetDay = targetDate.getDate();
        const lastDayOfTargetMonth = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0).getDate();
        return targetDay === Math.min(startDay, lastDayOfTargetMonth);
      }
      case 'yearly': {
        const yearDiff = targetDate.getFullYear() - startDate.getFullYear();
        return (
          yearDiff % interval === 0 &&
          targetDate.getMonth() === startDate.getMonth() &&
          targetDate.getDate() === startDate.getDate()
        );
      }
      default:
        return false;
    }
  }

  function buildEventIndex(state) {
    const recurring = [];
    const spanning = [];
    for (const [dateStr, dayEvents] of Object.entries(state.events || {})) {
      if (!Array.isArray(dayEvents)) continue;
      let startDate = null;
      for (const ev of dayEvents) {
        if (!ev) continue;
        if (ev.recurrence && ev.recurrence.frequency !== 'none') {
          if (!startDate) startDate = parseDateKey(dateStr);
          recurring.push({ dateStr, startDate, ev });
        }
        if (ev.endDate && ev.endDate > dateStr) {
          if (!startDate) startDate = parseDateKey(dateStr);
          spanning.push({
            dateStr,
            startDate,
            endDate: parseDateKey(ev.endDate),
            spanDays: dayOffset(dateStr, ev.endDate),
            ev,
          });
        }
      }
    }
    return { recurring, spanning };
  }

  function getRecurringEventsForKey(state, key, index) {
    const targetDate = parseDateKey(key);
    const results = [];
    const list = index ? index.recurring : buildEventIndex(state).recurring;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item.dateStr === key) continue;
      if (isRecurringOnDate(item.startDate, targetDate, item.ev.recurrence)) {
        results.push({ ...item.ev, originalDate: item.dateStr });
      }
    }
    return results;
  }

  function getHolidaysForKey(state, key) {
    const holidays = [];
    for (const code of state.selectedCountries) {
      if (state.allCountryHolidays[code] && state.allCountryHolidays[code][key]) {
        holidays.push({ name: state.allCountryHolidays[code][key], country: COUNTRY_META[code]?.name || code });
      }
    }
    for (const id of state.enabledImportantDates) {
      if (state.importantDatesData[id] && state.importantDatesData[id][key]) {
        holidays.push({
          name: state.importantDatesData[id][key],
          country: '__important__',
          icon: IMPORTANT_DATES_META[id]?.icon || '📌',
        });
      }
    }
    return holidays;
  }

  function getSpanningEventsForKey(state, key, index) {
    const target = parseDateKey(key);
    const results = [];
    const list = index ? index.spanning : buildEventIndex(state).spanning;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const ev = item.ev;
      if (!ev.recurrence || ev.recurrence.frequency === 'none') {
        if (item.dateStr !== key && target >= item.startDate && target <= item.endDate) {
          results.push({ ...ev, originalDate: item.dateStr });
        }
      } else {
        const maxSpan = Math.min(item.spanDays, 366);
        for (let offset = 1; offset <= maxSpan; offset++) {
          const candKey = addDaysKey(key, -offset);
          if (
            candKey === item.dateStr ||
            isRecurringOnDate(item.startDate, parseDateKey(candKey), ev.recurrence)
          ) {
            results.push({ ...ev, originalDate: item.dateStr });
            break;
          }
        }
      }
    }
    return results;
  }

  function getEventsForKey(state, key, index) {
    const userEvs = state.events[key] || [];
    const recurringEvs = getRecurringEventsForKey(state, key, index);
    const spanningEvs = getSpanningEventsForKey(state, key, index);
    const allUserEvs = [...recurringEvs, ...spanningEvs, ...userEvs];

    const holidays = getHolidaysForKey(state, key);
    if (holidays.length > 0) {
      const holidayEvs = holidays.map((h, i) => ({
        id: h.country === '__important__' ? `__important_${i}__` : `__holiday_${i}__`,
        title: h.name,
        color: h.country === '__important__' ? IMPORTANT_COLOR : HOLIDAY_COLOR,
        holiday: h.country !== '__important__',
        important: h.country === '__important__',
        country: h.country,
        icon: h.icon,
      }));
      return [...holidayEvs, ...allUserEvs];
    }
    return allUserEvs;
  }

  function applyAppName(state, name) {
    name = String(name || '').replace(/[\r\n]/g, '').slice(0, 30);
    state.appName = name;
    safeSet(APP_NAME_KEY, name);
    if (typeof document !== 'undefined') {
      document.title = name || 'Seclusa Calendar';
    }
  }

  function loadAppName(state) {
    const saved = safeGet(APP_NAME_KEY);
    if (saved) {
      applyAppName(state, saved);
    }
  }

  /* Theme lives in src/shell.js (system / light / dark). Import maps the old
     bw value to dark so backups from before the template alignment still work. */
  function currentThemeMode() {
    if (
      typeof window !== 'undefined' &&
      window.SeclusaTheme &&
      typeof window.SeclusaTheme.current === 'function'
    ) {
      return window.SeclusaTheme.current();
    }
    return 'dark';
  }

  function applyImportedTheme(raw) {
    let mode = String(raw || '');
    if (mode === 'bw') mode = 'dark';
    if (mode !== 'light' && mode !== 'dark' && mode !== 'system') return;
    if (
      typeof window !== 'undefined' &&
      window.SeclusaTheme &&
      typeof window.SeclusaTheme.set === 'function'
    ) {
      window.SeclusaTheme.set(mode);
    }
  }

  function notificationPermission() {
    try {
      if (typeof Notification === 'undefined') return 'unsupported';
      return Notification.permission;
    } catch {
      return 'unsupported';
    }
  }

  function syncReminderBtn() {
    const btn = document.getElementById('reminder-permission-btn');
    if (!btn) return;
    const permission = notificationPermission();
    if (permission === 'unsupported') {
      btn.textContent = 'Notifications unavailable';
      btn.disabled = true;
      return;
    }
    if (permission === 'granted') {
      btn.textContent = 'Notifications enabled';
      btn.disabled = true;
    } else if (permission === 'denied') {
      btn.textContent = 'Notifications blocked by browser';
      btn.disabled = true;
    } else {
      btn.textContent = 'Enable notifications';
      btn.disabled = false;
    }
  }

  function initReminders(state) {
    syncReminderBtn();
    if (notificationPermission() === 'unsupported') return;
    const btn = document.getElementById('reminder-permission-btn');
    if (btn) {
      btn.addEventListener('click', () => {
        try {
          Promise.resolve(Notification.requestPermission(syncReminderBtn))
            .then(syncReminderBtn)
            .catch(() => {});
        } catch {
          syncReminderBtn();
        }
      });
    }
    checkReminders(state);
    let reminderTimer = null;
    const stopReminderTimer = () => {
      if (reminderTimer == null) return;
      clearInterval(reminderTimer);
      reminderTimer = null;
    };
    const startReminderTimer = () => {
      if (reminderTimer != null) return;
      reminderTimer = setInterval(() => checkReminders(state), 30000);
    };
    startReminderTimer();
    window.addEventListener('pagehide', stopReminderTimer);
    window.addEventListener('pageshow', () => {
      checkReminders(state);
      startReminderTimer();
    });
  }

  function loadNotified(state) {
    try {
      const raw = safeGet(NOTIFIED_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const keys = Object.keys(parsed);
        const kept = {};
        const start = Math.max(0, keys.length - 500);
        for (let i = start; i < keys.length; i++) {
          const k = keys[i];
          if (typeof k === 'string' && k.length <= 300 && parsed[k]) kept[k] = true;
        }
        state.notifiedEvents = kept;
      }
    } catch {
      /* keep empty */
    }
  }

  function saveNotified(state) {
    const ids = Object.keys(state.notifiedEvents);
    if (ids.length > 500) {
      for (const id of ids.slice(0, ids.length - 500)) delete state.notifiedEvents[id];
    }
    safeSet(NOTIFIED_STORAGE_KEY, JSON.stringify(state.notifiedEvents));
  }

  function checkReminders(state) {
    if (notificationPermission() !== 'granted') return;
    const now = new Date();
    const nowKey = dateKey(now.getFullYear(), now.getMonth(), now.getDate());
    let dirty = false;
    const tryNotify = (key, ev) => {
      if (ev.holiday || ev.important || !ev.time || ev.reminder == null) return;
      const [h, m] = ev.time.split(':').map(Number);
      const d = parseDateKey(key);
      d.setHours(h, m, 0, 0);
      const minDiff = Math.round((d.getTime() - now.getTime()) / 60000);
      if (minDiff < 0 || minDiff > ev.reminder) return;
      const nid = key + '_' + ev.id + '_' + ev.reminder;
      if (state.notifiedEvents[nid]) return;
      state.notifiedEvents[nid] = true;
      dirty = true;
      const when =
        ev.reminder === 0
          ? 'now'
          : ev.reminder === 1440
            ? '1 day before'
            : ev.reminder >= 60
              ? `${Math.round(ev.reminder / 60)} hour(s) before`
              : `${ev.reminder} minutes before`;
      try {
        new Notification(ev.title, { body: `${formatTime(ev.time)} \u00B7 ${when}`, tag: nid });
      } catch {
        /* notifications may fail on some platforms */
      }
    };
    for (const [key, evs] of Object.entries(state.events)) {
      if (key < nowKey) continue;
      for (const ev of evs) tryNotify(key, ev);
    }
    /* Recurring series live on their start date, which is often in the past.
       "1 day before" has to see tomorrow's occurrence, not only today's. */
    for (const [key, evs] of Object.entries(state.events)) {
      for (const ev of evs) {
        if (!ev.recurrence || ev.recurrence.frequency === 'none' || ev.reminder == null || !ev.time) continue;
        const occurrences = reminderOccurrenceKeys(key, ev.recurrence, nowKey, ev.reminder);
        for (let i = 0; i < occurrences.length; i++) tryNotify(occurrences[i], ev);
      }
    }
    /* Multi-day timed events: remind on each day they span (today + tomorrow for 1-day reminders). */
    const idx = buildEventIndex(state);
    for (const spanKey of [nowKey, addDaysKey(nowKey, 1)]) {
      for (const ev of getSpanningEventsForKey(state, spanKey, idx)) tryNotify(spanKey, ev);
    }
    if (dirty) saveNotified(state);
  }

  /* Occurrence dates from today through the reminder horizon (at most two days,
     because the longest reminder is one day). */
  function reminderOccurrenceKeys(startKey, recurrence, nowKey, reminderMin) {
    const minutes = REMINDER_MINUTES.indexOf(reminderMin) === -1 ? 0 : reminderMin;
    const horizonDays = Math.min(2, Math.ceil(minutes / 1440) + 1);
    const end = addDaysKey(nowKey, horizonDays);
    const keys = [];
    if (startKey >= nowKey && startKey <= end) keys.push(startKey);
    const start = parseDateKey(startKey);
    let key = nowKey;
    while (key <= end) {
      if (key !== startKey && isRecurringOnDate(start, parseDateKey(key), recurrence)) keys.push(key);
      key = addDaysKey(key, 1);
    }
    return keys;
  }

  const LAST_BACKUP_KEY = 'seclusa-calendar-last-backup';

  function showBackupToast(message) {
    const el = document.getElementById('toast');
    if (!el) {
      alert(message);
      return;
    }
    el.textContent = message;
    el.classList.add('open');
    clearTimeout(showBackupToast._t);
    showBackupToast._t = setTimeout(() => el.classList.remove('open'), 2600);
  }

  function refreshBackupMeta() {
    const label = document.getElementById('bu-last');
    const nag = document.getElementById('bu-nag');
    if (label && typeof lastBackupLabel === 'function') label.textContent = lastBackupLabel(LAST_BACKUP_KEY);
    if (nag && typeof lastBackupNagText === 'function') {
      const text = lastBackupNagText(LAST_BACKUP_KEY);
      nag.textContent = text;
      nag.hidden = !text;
    }
  }

  function markBackupDone() {
    if (typeof lastBackupMark === 'function') lastBackupMark(LAST_BACKUP_KEY);
    refreshBackupMeta();
  }

  function promptBackupPassword(title, body, okLabel) {
    return new Promise((resolve) => {
      const dlg = document.getElementById('dlg-password');
      if (!dlg) {
        resolve(window.prompt(title + '\n\n' + body) || null);
        return;
      }
      document.getElementById('pw-title').textContent = title;
      document.getElementById('pw-text').textContent = body;
      const input = document.getElementById('pw-input');
      input.value = '';
      document.getElementById('pw-ok').textContent = okLabel;
      let settled = false;
      const cleanup = () => {
        dlg.removeEventListener('cancel', onCancel);
        dlg.removeEventListener('close', onClose);
        document.getElementById('pw-ok').onclick = null;
        document.getElementById('pw-cancel').onclick = null;
        input.onkeydown = null;
      };
      const done = (v) => {
        if (settled) return;
        settled = true;
        input.value = '';
        cleanup();
        if (dlg.open) dlg.close();
        resolve(v);
      };
      const onCancel = () => done(null);
      const onClose = () => { if (!dlg.open) done(null); };
      dlg.addEventListener('cancel', onCancel);
      dlg.addEventListener('close', onClose);
      document.getElementById('pw-ok').onclick = () => done(input.value);
      document.getElementById('pw-cancel').onclick = () => done(null);
      input.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          done(input.value);
        }
      };
      if (dlg.open) dlg.close();
      dlg.showModal();
      setTimeout(() => input.focus(), 50);
    });
  }

  async function promptNewBackupPassword() {
    const first = await promptBackupPassword(
      'Set a password',
      'The export is encrypted with this password. There is no way to recover the calendar without it.',
      'Encrypt and export',
    );
    if (!first) return null;
    const second = await promptBackupPassword(
      'Confirm password',
      'The export is encrypted with this password. There is no way to recover the calendar without it.',
      'Encrypt and export',
    );
    if (second === null) return null;
    if (first !== second) {
      showBackupToast('Passwords do not match');
      return null;
    }
    const minLen = typeof MIN_PASSWORD_LENGTH === 'number' ? MIN_PASSWORD_LENGTH : 8;
    if (first.length < minLen) {
      showBackupToast('Use at least ' + minLen + ' characters.');
      return null;
    }
    return first;
  }

  function jsonExportContent(state) {
    const data = {
      version: 4,
      exported: new Date().toISOString(),
      events: state.events,
      countdowns: state.countdowns || [],
      settings: {
        countries: state.selectedCountries,
        important: state.enabledImportantDates,
        weekStart: state.weekStart,
        lang: state.lang,
        theme: currentThemeMode(),
        appName: state.appName || '',
      },
    };
    return JSON.stringify(data, null, 2);
  }

  function defaultExportName(kind) {
    const stamp = typeof backupDateStamp === 'function'
      ? backupDateStamp()
      : (() => {
          const date = new Date();
          return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        })();
    if (kind === 'ics') return `seclusa-calendar-${stamp}.ics`;
    if (kind === 'enc') return `seclusa-calendar-${stamp}.enc.json`;
    return `seclusa-calendar-${stamp}.json`;
  }

  function icsDateStr(d) {
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  }

  function icsDateTimeStr(d) {
    return `${icsDateStr(d)}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
  }

  function icsUtcDateTimeStr(d) {
    return (
      `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}` +
      `T${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}${String(d.getUTCSeconds()).padStart(2, '0')}Z`
    );
  }

  function icsEscape(s) {
    return String(s).replace(/[\\;,]/g, (m) => '\\' + m).replace(/\r\n|\r|\n/g, '\\n');
  }

  function icsUnescape(s) {
    return s.replace(/\\([\\,;nN])/g, (_, ch) => {
      if (ch === 'n' || ch === 'N') return '\n';
      return ch;
    });
  }

  /* Timed ICS instants: Z → local calendar day/time; otherwise wall-clock as written
     (floating local, or TZID without a full VTIMEZONE table). */
  function parseIcsDateTime(dtstart) {
    const mm = String(dtstart || '').match(/(\d{4})(\d{2})(\d{2})[T](\d{2})(\d{2})(\d{2})?/);
    if (!mm) return null;
    const isUtc = /Z\s*$/i.test(String(dtstart).trim());
    if (isUtc) {
      const utc = new Date(
        Date.UTC(+mm[1], +mm[2] - 1, +mm[3], +mm[4], +mm[5], +(mm[6] || 0)),
      );
      return {
        key: dateKey(utc.getFullYear(), utc.getMonth(), utc.getDate()),
        time: `${String(utc.getHours()).padStart(2, '0')}:${String(utc.getMinutes()).padStart(2, '0')}`,
      };
    }
    return {
      key: `${mm[1]}-${mm[2]}-${mm[3]}`,
      time: `${mm[4]}:${mm[5]}`,
    };
  }

  function icsExportContent(state) {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Seclusa Calendar//EN', 'CALSCALE:GREGORIAN'];
    for (const [key, evs] of Object.entries(state.events)) {
      for (const ev of evs) {
        if (ev.holiday || ev.important) continue;
        const [y, m, d] = key.split('-').map(Number);
        lines.push(
          'BEGIN:VEVENT',
          `UID:${icsEscape(ev.id)}@seclusacalendar`,
          `DTSTAMP:${icsUtcDateTimeStr(new Date())}`,
          `SUMMARY:${icsEscape(ev.title)}`,
        );
        if (ev.time) {
          const start = new Date(y, m - 1, d);
          const [hh, mm] = ev.time.split(':').map(Number);
          start.setHours(hh, mm, 0, 0);
          let end;
          if (ev.endDate && ev.endDate > key) {
            end = parseDateKey(ev.endDate);
            if (ev.endTime) {
              const [eh, em] = ev.endTime.split(':').map(Number);
              end.setHours(eh, em, 0, 0);
            } else {
              end.setHours(23, 59, 0, 0);
            }
          } else if (ev.endTime) {
            end = new Date(start);
            const [eh, em] = ev.endTime.split(':').map(Number);
            end.setHours(eh, em, 0, 0);
          } else {
            end = new Date(start);
            end.setHours(end.getHours() + 1);
          }
          lines.push(`DTSTART:${icsDateTimeStr(start)}`, `DTEND:${icsDateTimeStr(end)}`);
        } else {
          /* RFC 5545 DATE DTEND is exclusive: always +1 day past the inclusive last day. */
          const lastDay = ev.endDate && ev.endDate >= key ? ev.endDate : key;
          const endKey = addDaysKey(lastDay, 1);
          lines.push(`DTSTART;VALUE=DATE:${key.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${endKey.replace(/-/g, '')}`);
        }
        if (ev.desc) lines.push(`DESCRIPTION:${icsEscape(ev.desc)}`);
        if (ev.recurrence && ev.recurrence.frequency !== 'none') {
          const f = { daily: 'DAILY', weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY' }[ev.recurrence.frequency];
          let rrule = `FREQ=${f}`;
          if (ev.recurrence.interval > 1) rrule += `;INTERVAL=${ev.recurrence.interval}`;
          if (ev.recurrence.endDate) {
            rrule += ev.time
              ? `;UNTIL=${ev.recurrence.endDate.replace(/-/g, '')}T235959`
              : `;UNTIL=${ev.recurrence.endDate.replace(/-/g, '')}`;
          }
          lines.push(`RRULE:${rrule}`);
        }
        lines.push('END:VEVENT');
      }
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  /* Save picker or download. No folder handle is kept between exports. */
  async function saveExportBlob(blob, suggestedName, types) {
    if (typeof saveBlob === 'function') return saveBlob(blob, suggestedName, types);
    if (typeof downloadBlob === 'function') {
      downloadBlob(blob, suggestedName);
      return 'download';
    }
    return null;
  }

  async function prepareJsonPayload(state, encrypted) {
    let text = jsonExportContent(state);
    let name = defaultExportName('json');
    let type = 'application/json';
    if (encrypted) {
      if (!cryptoBox || !cryptoBox.supported) {
        showBackupToast('Encryption is unavailable in this browser.');
        return null;
      }
      const password = await promptNewBackupPassword();
      if (!password) return null;
      try {
        showBackupToast('Encrypting…');
        const box = await cryptoBox.encrypt(text, password);
        text = JSON.stringify(box, null, 2);
        name = defaultExportName('enc');
        type = 'application/octet-stream';
      } catch (err) {
        showBackupToast(err && err.message ? err.message : 'Backup failed.');
        return null;
      }
    }
    return { text, name, type, encrypted: !!encrypted };
  }

  async function shareJson(state, encrypted) {
    const prepared = await prepareJsonPayload(state, encrypted);
    if (!prepared) return false;
    const file = new File([prepared.text], prepared.name, { type: prepared.type });
    const result = typeof shareFile === 'function' ? await shareFile(file) : 'unavailable';
    if (result === 'shared') {
      markBackupDone();
      showBackupToast(prepared.encrypted ? 'Encrypted backup shared.' : 'Backup shared.');
      return true;
    }
    if (result === 'abort') return false;
    showBackupToast('Sharing isn’t available here. Use Save / Download instead.');
    return false;
  }

  async function exportJson(state, encrypted) {
    const prepared = await prepareJsonPayload(state, !!encrypted);
    if (!prepared) return false;
    const blob = new Blob([prepared.text], { type: 'application/json' });
    const how = await saveExportBlob(blob, prepared.name, [{
      description: 'Seclusa backup',
      accept: { 'application/json': ['.json'] },
    }]);
    if (how === null) return false;
    markBackupDone();
    if (how === 'picker') {
      showBackupToast(prepared.encrypted ? 'Encrypted backup saved.' : 'Backup saved.');
    } else {
      showBackupToast(prepared.encrypted ? 'Encrypted backup downloaded.' : 'Backup downloaded.');
    }
    return true;
  }

  async function shareIcs(state) {
    const text = icsExportContent(state);
    const name = defaultExportName('ics');
    const file = new File([text], name, { type: 'text/calendar' });
    const result = typeof shareFile === 'function' ? await shareFile(file) : 'unavailable';
    if (result === 'shared') {
      markBackupDone();
      showBackupToast('iCalendar shared.');
      return true;
    }
    if (result === 'abort') return false;
    showBackupToast('Sharing isn’t available here. Use Save / Download instead.');
    return false;
  }

  async function exportIcs(state) {
    const text = icsExportContent(state);
    const name = defaultExportName('ics');
    const blob = new Blob([text], { type: 'text/calendar' });
    const how = await saveExportBlob(blob, name, [{
      description: 'iCalendar',
      accept: { 'text/calendar': ['.ics'] },
    }]);
    if (how === null) return false;
    markBackupDone();
    showBackupToast(how === 'picker' ? 'iCalendar saved.' : 'iCalendar downloaded.');
    return true;
  }

  function importIcs(state, onDone, text, opts) {
    if (typeof text !== 'string' || text.length > 5 * 1024 * 1024) {
      alert('File too large (max 5 MB)');
      return;
    }
    const merge = !!(opts && opts.merge);
    const unfolded = [];
    for (const rawLine of text.split(/\r\n|\r|\n/)) {
      if (/^[ \t]/.test(rawLine) && unfolded.length) unfolded[unfolded.length - 1] += rawLine.slice(1);
      else unfolded.push(rawLine.trim());
    }
    const items = [];
    let cur = null;
    let nestedDepth = 0;
    for (const line of unfolded) {
      if (!line) continue;
      const upper = line.toUpperCase();
      if (upper === 'BEGIN:VEVENT') {
        cur = {};
        nestedDepth = 0;
        continue;
      }
      if (upper === 'END:VEVENT') {
        if (cur) items.push(cur);
        cur = null;
        nestedDepth = 0;
        continue;
      }
      if (!cur) continue;
      if (upper.startsWith('BEGIN:')) {
        nestedDepth++;
        continue;
      }
      if (upper.startsWith('END:')) {
        if (nestedDepth > 0) nestedDepth--;
        continue;
      }
      if (nestedDepth > 0) continue;
      const ci = line.indexOf(':');
      if (ci < 0) continue;
      const name = line.slice(0, ci).toUpperCase();
      const val = line.slice(ci + 1);
      const prior = cur[name] ? cur[name] + '\n' : '';
      cur[name] = (prior + val).slice(0, 10000);
      const base = name.split(';')[0];
      if (base !== name && cur[base] == null) cur[base] = cur[name];
    }

    const previousEvents = state.events;
    let snapshot = null;
    if (merge) {
      snapshot = {};
      for (const [k, arr] of Object.entries(previousEvents || {})) {
        snapshot[k] = Array.isArray(arr) ? arr.slice() : [];
      }
    } else {
      state.events = {};
    }

    let count = 0;
    for (const v of items) {
      if (count >= MAX_STORED_EVENTS) break;
      const startProp = Object.keys(v).find((k) => k === 'DTSTART' || k.startsWith('DTSTART;'));
      const dtstart = startProp ? v[startProp].trim() : '';
      if (!dtstart || !v.SUMMARY) continue;
      const isAllDay =
        (startProp.toUpperCase().includes('VALUE=DATE') && !dtstart.includes('T')) ||
        /^\d{8}$/.test(dtstart);
      let key,
        time = '';
      if (isAllDay) {
        const mm = dtstart.match(/^(\d{4})(\d{2})(\d{2})/);
        if (!mm) continue;
        key = `${mm[1]}-${mm[2]}-${mm[3]}`;
      } else {
        const parsed = parseIcsDateTime(dtstart);
        if (!parsed) continue;
        key = parsed.key;
        time = parsed.time;
      }
      if (!isValidDateKey(key)) continue;

      let endTime = '';
      let endDate = null;
      const endProp = Object.keys(v).find((k) => k === 'DTEND' || k.startsWith('DTEND;'));
      if (endProp && v[endProp]) {
        const dend = v[endProp].trim();
        if (isAllDay) {
          const em = dend.match(/^(\d{4})(\d{2})(\d{2})/);
          if (em) {
            const exclusiveEnd = `${em[1]}-${em[2]}-${em[3]}`;
            if (isValidDateKey(exclusiveEnd)) {
              const inclusiveEnd = addDaysKey(exclusiveEnd, -1);
              if (inclusiveEnd > key) endDate = inclusiveEnd;
            }
          }
        } else {
          const endParsed = parseIcsDateTime(dend);
          if (endParsed) {
            endTime = endParsed.time;
            if (endParsed.key > key) endDate = endParsed.key;
          }
        }
      }

      let recurrence = null;
      if (v.RRULE) {
        const fmap = { DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly' };
        const freq = (v.RRULE.match(/FREQ=([A-Z]+)/) || [])[1];
        const interval = parseInt((v.RRULE.match(/INTERVAL=(\d+)/) || [])[1], 10) || 1;
        const until = v.RRULE.match(/UNTIL=(\d{4})(\d{2})(\d{2})/) || [];
        if (hasOwn(fmap, freq)) {
          recurrence = {
            frequency: fmap[freq],
            interval,
            endDate: until.length ? `${until[1]}-${until[2]}-${until[3]}` : null,
          };
        }
      }

      const rawUid = v.UID ? icsUnescape(v.UID).replace(/@seclusacalendar$/i, '') : safeId();
      const ev = sanitizeEvent({
        id: rawUid,
        title: icsUnescape(v.SUMMARY || ''),
        time,
        endTime,
        endDate,
        desc: icsUnescape(v.DESCRIPTION || ''),
        color: '#6cb5e6',
        recurrence,
      });
      if (!ev) continue;
      if (!state.events[key]) state.events[key] = [];
      if (!state.events[key].find((e) => e.id === ev.id)) {
        state.events[key].push(ev);
        count++;
      }
    }

    if (count === 0) {
      state.events = merge ? snapshot : previousEvents;
      alert('No new events found in this .ics file');
      return;
    }
    if (eventCount(state.events) > MAX_STORED_EVENTS) {
      state.events = merge ? snapshot : previousEvents;
      alert('Too many events after merge (max 10000)');
      return;
    }
    if (!saveEvents(state)) {
      state.events = merge ? snapshot : previousEvents;
      return;
    }
    onDone();
    alert(`Imported ${count} event(s)`);
  }

  function eventCount(events) {
    let n = 0;
    if (!events || typeof events !== 'object') return 0;
    for (const arr of Object.values(events)) {
      if (Array.isArray(arr)) n += arr.length;
    }
    return n;
  }

  /* How many events a merge would store, counting an incoming id only once per day. */
  function mergedEventCount(current, incoming) {
    let total = eventCount(current);
    for (const [key, evs] of Object.entries(incoming || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Array.isArray(evs)) continue;
      const have = new Set((current[key] || []).map((e) => e && e.id));
      for (const raw of evs) {
        const ev = sanitizeEvent(raw);
        if (!ev || have.has(ev.id)) continue;
        have.add(ev.id);
        total += 1;
        if (total > MAX_STORED_EVENTS) return total;
      }
    }
    return total;
  }

  function validateCalendarImport(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)
        || !data.events || typeof data.events !== 'object' || Array.isArray(data.events)) {
      throw new Error('Invalid calendar file');
    }
    const count = Object.values(data.events).reduce((n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0);
    if (count > 10000) throw new Error('Too many events in file (max 10000)');
    return { eventDays: Object.keys(data.events).length };
  }

  function applyCalendarImport(state, data, opts) {
    const validation = validateCalendarImport(data);
    const merge = !!(opts && opts.merge);
    if (merge && mergedEventCount(state.events, data.events) > MAX_STORED_EVENTS) {
      throw new Error('Too many events after merge (max 10000)');
    }
    const prevEvents = {};
    for (const [k, arr] of Object.entries(state.events || {})) {
      prevEvents[k] = Array.isArray(arr) ? arr.slice() : [];
    }
    if (merge) {
      for (const [key, evs] of Object.entries(data.events)) {
        if (!isValidDateKey(key) || !Array.isArray(evs)) continue;
        if (!state.events[key]) state.events[key] = [];
        for (const raw of evs) {
          const ev = sanitizeEvent(raw);
          if (!ev) continue;
          if (!state.events[key].find((e) => e.id === ev.id)) state.events[key].push(ev);
        }
      }
    } else {
      /* Replace wipes events, countdowns and settings, then applies the file. */
      state.events = {};
      for (const [key, evs] of Object.entries(data.events)) {
        if (!isValidDateKey(key) || !Array.isArray(evs)) continue;
        state.events[key] = evs.map(sanitizeEvent).filter(Boolean);
        if (!state.events[key].length) delete state.events[key];
      }
    }
    if (!saveEvents(state)) {
      state.events = prevEvents;
      throw new Error('Could not save imported events');
    }
    if (!merge) {
      state.countdowns = [];
      state.selectedCountries = DEFAULT_COUNTRIES.slice();
      state.enabledImportantDates = DEFAULT_IMPORTANT_DATES.slice();
      state.weekStart = 1;
      state.lang = 'en';
      applyAppName(state, '');
      applyImportedTheme('dark');
      if (data.settings && Array.isArray(data.settings.countries)) {
        state.selectedCountries = data.settings.countries.filter((c) => hasOwn(COUNTRY_META, c));
      }
      if (data.settings && Array.isArray(data.settings.important)) {
        state.enabledImportantDates = data.settings.important.filter((id) => hasOwn(IMPORTANT_DATES_META, id));
      }
      if (data.settings && typeof data.settings === 'object') {
        state.weekStart = 1;
        if (data.settings.lang && hasOwn(LANGS, data.settings.lang)) state.lang = data.settings.lang;
        if (typeof data.settings.theme === 'string') applyImportedTheme(data.settings.theme);
        if (typeof data.settings.appName === 'string') applyAppName(state, data.settings.appName);
      }
      saveSettings(state);
      saveHolidayPreference(state);
    }
    if (Array.isArray(data.countdowns)) {
      const imported = data.countdowns
        .slice(0, 500)
        .filter((x) => x && typeof x === 'object' && isValidDateKey(String(x.date || '')))
        .map((x) => {
          const cleanId = String(x.id || '').replace(/[\r\n]/g, '').slice(0, 100);
          return {
            id: cleanId || safeId(),
            name: String(x.name || '').replace(/[\r\n]/g, '').slice(0, 40),
            date: x.date,
            yearly: x.yearly !== false,
          };
        });
      if (merge) {
        const seen = new Set(state.countdowns.map((c) => c.id));
        for (const cd of imported) {
          if (seen.has(cd.id)) continue;
          state.countdowns.push(cd);
          seen.add(cd.id);
        }
        state.countdowns = state.countdowns.slice(0, 50);
      } else {
        state.countdowns = imported.slice(0, 50);
      }
    }
    saveCountdowns(state);
    if (typeof document !== 'undefined') {
      try {
        populateSettings(state);
        const h = makeHelpers(state);
        const tb = document.getElementById('today-btn');
        if (tb) tb.textContent = h.L().today;
        buildJumpOptions(state, h);
      } catch (_) {}
    }
    return { ...validation, merge };
  }

  function handleImportFile(state, onDone, file) {
    if (file && file.size > 5 * 1024 * 1024) {
      alert('File too large (max 5 MB)');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      alert('Failed to read file');
    };
    reader.onload = async (e) => {
      const name = (file.name || '').toLowerCase();
      if (name.endsWith('.ics')) {
        try {
          const choice = await chooseMerge(
            'Import iCalendar',
            'Merge adds these events to your calendar. Replace removes the events you have now first (countdowns and settings stay). Cancel leaves your calendar as it is.',
          );
          if (!choice) return;
          importIcs(state, onDone, String(e.target.result), { merge: choice === 'merge' });
        } catch {
          alert('Failed to parse iCalendar file');
        }
        return;
      }
      try {
        let data = JSON.parse(e.target.result);
        if (typeof isEncryptedContainer === 'function' && isEncryptedContainer(data)) {
          const password = await promptBackupPassword(
            'Password required',
            'This file is encrypted. Enter the password it was exported with.',
            'Decrypt and import',
          );
          if (password === null) return;
          try {
            data = JSON.parse(await cryptoBox.decrypt(data, password));
          } catch (err) {
            alert(err && err.message ? err.message : 'Wrong password, or the file is damaged.');
            return;
          }
        }
        validateCalendarImport(data);
        const choice = await chooseMerge(
          'Import calendar',
          'Merge adds these events to your calendar. Replace removes your events, countdowns and settings first, then loads the file. Cancel leaves your calendar as it is.',
        );
        if (!choice) return;
        applyCalendarImport(state, data, { merge: choice === 'merge' });
        onDone();
        showBackupToast('Events imported successfully');
      } catch (err) {
        alert(err && err.message ? err.message : 'Failed to parse calendar file');
      }
    };
    reader.readAsText(file);
  }

  function makeDraggable(state, el, key, evId) {
    el.draggable = true;
    el.addEventListener('dragstart', (e) => {
      state.dragEvent = { id: evId, fromKey: key };
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData('text/plain', evId);
      } catch {
        /* ignore */
      }
      el.classList.add('drag-source');
    });
    el.addEventListener('dragend', () => {
      state.dragEvent = null;
      el.classList.remove('drag-source');
      document.querySelectorAll('.drop-active').forEach((d) => d.classList.remove('drop-active'));
    });
  }

  function setupDrop(state, el, onDone) {
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.classList.add('drop-active');
    });
    el.addEventListener('dragleave', (e) => {
      if (!el.contains(e.relatedTarget)) el.classList.remove('drop-active');
    });
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('drop-active');
      if (!state.dragEvent) return;
      const toKey = el.dataset.key;
      const fromKey = state.dragEvent.fromKey;
      if (!toKey || toKey === fromKey) return;
      const list = state.events[fromKey] || [];
      const idx = list.findIndex((x) => x.id === state.dragEvent.id);
      if (idx < 0) return;
      const ev = list[idx];
      const prevEndDate = ev.endDate;
      list.splice(idx, 1);
      if (!list.length) delete state.events[fromKey];
      if (ev.endDate) ev.endDate = addDaysKey(ev.endDate, dayOffset(fromKey, toKey));
      if (!state.events[toKey]) state.events[toKey] = [];
      state.events[toKey].push(ev);
      if (!saveEvents(state)) {
        state.events[toKey].pop();
        if (!state.events[toKey].length) delete state.events[toKey];
        ev.endDate = prevEndDate;
        if (!state.events[fromKey]) state.events[fromKey] = [];
        state.events[fromKey].splice(idx, 0, ev);
        return;
      }
      onDone();
    });
  }

  function viewTitle(state) {
    const { monthName, startOfWeek } = makeHelpers(state);
    if (state.currentView === 'year') return String(state.currentDate.getFullYear());
    if (state.currentView === 'week') {
      const s = startOfWeek(state.currentDate);
      const e = new Date(s);
      e.setDate(e.getDate() + 6);
      if (s.getFullYear() !== e.getFullYear())
        return `${monthName(s.getMonth())} ${s.getFullYear()} \u2013 ${monthName(e.getMonth())} ${e.getFullYear()}`;
      if (s.getMonth() !== e.getMonth())
        return `${monthName(s.getMonth())} \u2013 ${monthName(e.getMonth())} ${e.getFullYear()}`;
      return `${monthName(s.getMonth())} ${s.getFullYear()}`;
    }
    return `${monthName(state.currentDate.getMonth())} ${state.currentDate.getFullYear()}`;
  }

  function makeHelpers(state) {
    const data = getLangData(state.lang);
    const L = () => data;
    const monthName = (m) => data.months[m] || '';
    const dayName = (d) => data.days[d] || '';
    const daysOrder = () => {
      const out = [];
      for (let i = 0; i < 7; i++) out.push((state.weekStart + i) % 7);
      return out;
    };
    const startOfWeek = (date) => {
      const d = new Date(date);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - ((d.getDay() - state.weekStart + 7) % 7));
      return d;
    };
    const formatShortDate = (d) => `${d.getDate()} ${monthName(d.getMonth()).slice(0, 3)} ${d.getFullYear()}`;
    return { L, monthName, dayName, daysOrder, startOfWeek, formatShortDate };
  }

  function renderCalendar(state) {
    ensureHolidayCoverage(state);
    const helpers = makeHelpers(state);
    const currentMonthEl = document.getElementById('current-month');
    currentMonthEl.textContent = viewTitle(state);
    updateViewButtons(state);
    const cal = document.getElementById('calendar');
    if (cal) cal.dataset.view = state.currentView;
    if (state.currentView === 'week') return renderWeekView(state, helpers);
    if (state.currentView === 'year') return renderYearView(state, helpers);
    if (state.currentView === 'list') return renderListView(state, helpers);
    renderMonthView(state, helpers);
  }

  /* Next occurrence on or after fromKey (including the series start if still ahead). */
  function nextRecurringKey(startKey, recurrence, fromKey) {
    if (!recurrence) return startKey;
    if (startKey >= fromKey) return startKey;
    const start = parseDateKey(startKey);
    if (isRecurringOnDate(start, parseDateKey(fromKey), recurrence)) return fromKey;
    let key = fromKey;
    const limit = addDaysKey(fromKey, 366 * 3);
    while (key < limit) {
      key = addDaysKey(key, 1);
      if (isRecurringOnDate(start, parseDateKey(key), recurrence)) return key;
    }
    return startKey;
  }

  function updateViewButtons(state) {
    document.querySelectorAll('#pane-calendar .view-btn').forEach((b) => {
      const active = b.dataset.view === state.currentView;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
  }

  function getTodayKey() {
    const today = new Date();
    return dateKey(today.getFullYear(), today.getMonth(), today.getDate());
  }

  function renderMonthView(state, helpers) {
    const { dayName, daysOrder } = helpers;
    const weekdayHeader = document.getElementById('weekday-header');
    const daysGrid = document.getElementById('days-grid');
    document.getElementById('month-view').classList.remove('hidden');
    weekdayHeader.classList.remove('hidden');
    daysGrid.classList.remove('hidden');
    document.getElementById('week-view').classList.add('hidden');
    document.getElementById('year-view').classList.add('hidden');

    weekdayHeader.textContent = '';
    daysOrder().forEach((d) => {
      const span = document.createElement('span');
      span.textContent = dayName(d);
      weekdayHeader.appendChild(span);
    });

    const year = state.currentDate.getFullYear();
    const month = state.currentDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrev = new Date(year, month, 0).getDate();
    const todayKey = getTodayKey();
    const lead = (firstDay - state.weekStart + 7) % 7;

    daysGrid.textContent = '';
    const idx = buildEventIndex(state);

    const cells = [];
    for (let i = lead - 1; i >= 0; i--) {
      const day = daysInPrev - i;
      cells.push(createDayCell(state, helpers, new Date(year, month - 1, day), day, true, false, idx));
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      const key = dateKey(year, month, day);
      cells.push(createDayCell(state, helpers, d, day, false, key === todayKey, idx));
    }
    const totalCells = lead + daysInMonth;
    const remaining = (7 - (totalCells % 7)) % 7;
    for (let day = 1; day <= remaining; day++) {
      cells.push(createDayCell(state, helpers, new Date(year, month + 1, day), day, true, false, idx));
    }
    const weeks = Math.max(1, Math.ceil(cells.length / 7));
    daysGrid.style.gridTemplateRows = 'repeat(' + weeks + ', minmax(0, 1fr))';
    cells.forEach((c) => daysGrid.appendChild(c));
    renderMonthDeck(state, helpers, idx);

    const list = document.getElementById('month-events-list');
    list.classList.add('hidden');
    list.textContent = '';
  }

  function renderListView(state, helpers) {
    document.getElementById('month-view').classList.add('hidden');
    document.getElementById('week-view').classList.add('hidden');
    document.getElementById('year-view').classList.add('hidden');
    renderMonthEventsList(state, helpers);
  }

  function createDayCell(state, helpers, date, dayNum, isOther, isToday, idx) {
    const cell = document.createElement('div');
    cell.className = 'day-cell';
    cell.setAttribute('role', 'gridcell');
    cell.setAttribute('aria-label', helpers.formatShortDate(date));
    if (isOther) cell.classList.add('other-month');
    if (isToday) {
      cell.classList.add('today');
      cell.setAttribute('aria-current', 'date');
    }

    const key = dateKey(date.getFullYear(), date.getMonth(), date.getDate());
    cell.dataset.key = key;
    if (key === deckFocusKey(state)) cell.classList.add('selected');

    const num = document.createElement('div');
    num.className = 'day-number';
    num.textContent = dayNum;
    cell.appendChild(num);

    const dayEvents = getEventsForKey(state, key, idx);
    if (dayEvents.length > 0) {
      cell.classList.add('has-events');
      const hl = document.createElement('div');
      hl.className = 'date-highlight';
      hl.style.background = safeCssColor(dayEvents[0].color);
      hl.title = dayEvents.map((ev) => ev.title).join(', ');
      cell.appendChild(hl);
    }

    setupDrop(state, cell, () => renderCalendar(state));
    cell.addEventListener('click', () => {
      if (state.selectedDate === key) {
        openPanel(state, helpers, key);
        return;
      }
      state.selectedDate = key;
      renderCalendar(state);
    });
    return cell;
  }

  /* Day shown in the deck: the selected date when it is in this month, otherwise today, otherwise the 1st. */
  function deckFocusKey(state) {
    const year = state.currentDate.getFullYear();
    const month = state.currentDate.getMonth();
    if (state.selectedDate) {
      const picked = parseDateKey(state.selectedDate);
      if (picked.getFullYear() === year && picked.getMonth() === month) return state.selectedDate;
    }
    const today = parseDateKey(getTodayKey());
    if (today.getFullYear() === year && today.getMonth() === month) return getTodayKey();
    return dateKey(year, month, 1);
  }

  function deckNextLine(state, key, idx) {
    const events = getEventsForKey(state, key, idx).slice().sort((a, b) => {
      if (a.holiday && !b.holiday) return -1;
      if (!a.holiday && b.holiday) return 1;
      return timeToMinutes(a.time) - timeToMinutes(b.time);
    });
    if (!events.length) return 'Nothing on, time to relax';
    let ev = events[0];
    if (key === getTodayKey()) {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const upcoming = events.find((item) => item.time && timeToMinutes(item.time) >= nowMin);
      if (upcoming) ev = upcoming;
    }
    let when = '';
    if (key === getTodayKey() && ev.time) {
      const now = new Date();
      const mins = timeToMinutes(ev.time) - (now.getHours() * 60 + now.getMinutes());
      if (mins > 0 && mins < 60) when = 'in ' + mins + ' min';
      else if (mins >= 60) {
        const hours = Math.round(mins / 60);
        when = 'in ' + hours + (hours === 1 ? ' hour' : ' hours');
      }
    }
    if (!when && ev.time) when = formatTimeRange(ev.time, ev.endTime);
    else if (!when && ev.holiday) when = 'Public holiday';
    else if (!when && ev.important) when = 'Important';
    const title = ev.title || 'Event';
    const more = events.length > 1 ? '  +' + (events.length - 1) : '';
    return when ? title + ' · ' + when + more : title + more;
  }

  function renderMonthDeck(state, helpers, idx) {
    const key = deckFocusKey(state);
    const d = parseDateKey(key);
    const deck = document.getElementById('month-deck');
    const weekday = document.getElementById('month-deck-weekday');
    const num = document.getElementById('month-deck-num');
    const next = document.getElementById('month-deck-next');
    if (!deck || !weekday || !num || !next) return;
    const locales = { en: 'en-GB', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT', nl: 'nl-NL', pt: 'pt-PT', tr: 'tr-TR', sr: 'sr', 'sr-lat': 'sr-Latn' };
    const weekdayName = d.toLocaleDateString(locales[state.lang] || 'en-GB', { weekday: 'long' });
    weekday.textContent = weekdayName;
    num.textContent = d.getDate();
    const line = deckNextLine(state, key, idx);
    next.textContent = line;
    deck.setAttribute('aria-label', weekdayName + ' ' + d.getDate() + '. ' + line + '. Open day');
    deck.dataset.key = key;
    fitMonthDeck(deck, num);
    if (!deckResizeObserver && typeof ResizeObserver === 'function') {
      deckResizeObserver = new ResizeObserver(() => fitMonthDeck(deck, num));
      deckResizeObserver.observe(deck);
    }
  }

  /* Large system font sizes enlarge the day number too and push the status line
     out of the card. Shrink only the number until everything fits. */
  let deckResizeObserver = null;
  function fitMonthDeck(deck, num) {
    num.style.fontSize = '';
    let size = parseFloat(getComputedStyle(num).fontSize);
    while (deck.scrollHeight > deck.clientHeight + 1 && size > 24) {
      size *= 0.9;
      num.style.fontSize = size + 'px';
    }
  }

  function renderWeekView(state, helpers) {
    const { dayName, startOfWeek } = helpers;
    document.getElementById('weekday-header').classList.add('hidden');
    document.getElementById('days-grid').classList.add('hidden');
    document.getElementById('month-view').classList.add('hidden');
    document.getElementById('year-view').classList.add('hidden');
    const weekList = document.getElementById('month-events-list');
    weekList.classList.add('hidden');
    const wk = document.getElementById('week-view');
    wk.classList.remove('hidden');
    wk.textContent = '';

    const idx = buildEventIndex(state);
    const todayKey = getTodayKey();
    const start = startOfWeek(state.currentDate);
    const hourPx = parseFloat(getComputedStyle(document.getElementById('pane-calendar') || document.documentElement).getPropertyValue('--week-hour')) || 48;

    const body = document.createElement('div');
    body.className = 'week-body';

    const gutter = document.createElement('div');
    gutter.className = 'week-gutter';
    for (let h = 0; h < 24; h++) {
      const lab = document.createElement('div');
      lab.className = 'week-gutter-label';
      lab.textContent = `${String(h).padStart(2, '0')}:00`;
      gutter.appendChild(lab);
    }
    body.appendChild(gutter);

    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      const key = dateKey(d.getFullYear(), d.getMonth(), d.getDate());
      const isToday = key === todayKey;
      const isOther = d.getMonth() !== state.currentDate.getMonth();

      const col = document.createElement('div');
      col.className = 'week-col';
      col.dataset.key = key;
      const head = document.createElement('div');
      head.className = 'week-day-head' + (isToday ? ' today' : '') + (isOther ? ' other-month' : '');
      const wdSpan = document.createElement('span');
      wdSpan.textContent = dayName(d.getDay());
      const numSpan = document.createElement('span');
      numSpan.className = 'week-day-num';
      numSpan.textContent = d.getDate();
      head.appendChild(wdSpan);
      head.appendChild(numSpan);
      col.appendChild(head);

      const slots = document.createElement('div');
      slots.className = 'week-slots';

      for (let h = 0; h < 24; h++) {
        const s = document.createElement('div');
        s.className = 'week-slot' + (h < 23 ? ' half' : '');
        slots.appendChild(s);
      }

      const evs = getEventsForKey(state, key, idx);
      assignWeekLanes(evs, key).forEach((item) => {
        const ev = item.ev;
        const pill = document.createElement('div');
        pill.className = 'week-event';
        pill.style.background = safeCssColor(ev.color);
        if (ev.holiday) pill.classList.add('holiday');
        pill.style.top = (item.minutes / 60) * hourPx + 'px';
        pill.style.height = Math.max(((item.endMin - item.minutes) / 60) * hourPx, 22) + 'px';
        pill.style.left = `calc(${(item.lane / item.cols) * 100}% + 2px)`;
        pill.style.width = `calc(${100 / item.cols}% - 4px)`;
        pill.style.right = 'auto';
        pill.textContent = (ev.time ? ev.time.slice(0, 5) + ' ' : '') + ev.title;
        pill.title = ev.title;
        if (!ev.holiday && !ev.important) {
          makeDraggable(state, pill, ev.originalDate || key, ev.id);
          pill.addEventListener('click', (e) => {
            e.stopPropagation();
            openModal(state, helpers, ev.originalDate || key, ev.id);
          });
        }
        slots.appendChild(pill);
      });

      col.appendChild(slots);
      setupDrop(state, col, () => renderCalendar(state));
      col.addEventListener('click', (e) => {
        if (e.target.closest('.week-event')) return;
        openPanel(state, helpers, key);
      });
      body.appendChild(col);
    }
    wk.appendChild(body);

    const todayArr = new Date();
    const weekStartDate = startOfWeek(state.currentDate);
    const scrollRange = new Date(weekStartDate);
    scrollRange.setDate(scrollRange.getDate() + 7);
    if (todayArr >= weekStartDate && todayArr < scrollRange) {
      const nowMin = todayArr.getHours() * 60 + todayArr.getMinutes();
      requestAnimationFrame(() => {
        const wkBody = wk.querySelector('.week-body');
        if (wkBody) wkBody.scrollTop = Math.max(0, (nowMin / 60) * hourPx - 120);
      });
    }
  }

  function renderYearView(state, helpers) {
    const { monthName, dayName } = helpers;
    document.getElementById('weekday-header').classList.add('hidden');
    document.getElementById('days-grid').classList.add('hidden');
    document.getElementById('month-view').classList.add('hidden');
    document.getElementById('week-view').classList.add('hidden');
    const yearList = document.getElementById('month-events-list');
    yearList.classList.add('hidden');
    const yv = document.getElementById('year-view');
    yv.classList.remove('hidden');
    yv.textContent = '';

    const idx = buildEventIndex(state);
    const year = state.currentDate.getFullYear();
    const todayKey = getTodayKey();

    for (let m = 0; m < 12; m++) {
      const box = document.createElement('div');
      box.className = 'year-month';
      const title = document.createElement('div');
      title.className = 'year-month-title';
      title.textContent = `${monthName(m)} ${year}`;
      title.addEventListener('click', () => {
        state.currentDate = new Date(year, m, 1);
        setView(state, 'month');
      });
      box.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'year-grid';
      for (let i = 0; i < 7; i++) {
        const w = document.createElement('div');
        w.className = 'wk';
        w.textContent = dayName((state.weekStart + i) % 7).slice(0, 1);
        grid.appendChild(w);
      }
      const first = new Date(year, m, 1);
      const fow = (first.getDay() - state.weekStart + 7) % 7;
      for (let i = 0; i < fow; i++) {
        const c = document.createElement('div');
        c.className = 'year-day other-month';
        grid.appendChild(c);
      }
      const dim = new Date(year, m + 1, 0).getDate();
      for (let day = 1; day <= dim; day++) {
        const key = dateKey(year, m, day);
        const cell = document.createElement('div');
        cell.className = 'year-day';
        if (key === todayKey) cell.classList.add('today');
        if (getEventsForKey(state, key, idx).length) cell.classList.add('has-events');
        cell.textContent = day;
        cell.addEventListener('click', () => {
          state.currentDate = new Date(year, m, day);
          setView(state, 'month');
        });
        grid.appendChild(cell);
      }
      box.appendChild(grid);
      yv.appendChild(box);
    }
  }

  function setView(state, view) {
    state.currentView = view;
    updateViewButtons(state);
    renderCalendar(state);
  }

  function renderMonthEventsList(state, helpers) {
    const { monthName, dayName, formatShortDate } = helpers;
    const el = document.getElementById('month-events-list');
    el.textContent = '';

    const idx = buildEventIndex(state);
    const year = state.currentDate.getFullYear();
    const month = state.currentDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const rows = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const key = dateKey(year, month, day);
      getEventsForKey(state, key, idx).forEach((ev) => rows.push({ key, day, ev }));
    }

    el.classList.remove('hidden');
    if (rows.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'month-list-title';
      empty.textContent = 'No events this month';
      el.appendChild(empty);
      return;
    }

    rows.sort((a, b) => {
      if (a.day !== b.day) return a.day - b.day;
      if (a.ev.holiday && !b.ev.holiday) return -1;
      if (!a.ev.holiday && b.ev.holiday) return 1;
      if (a.ev.important && !b.ev.important) return -1;
      if (!a.ev.important && b.ev.important) return 1;
      return timeToMinutes(a.ev.time) - timeToMinutes(b.ev.time);
    });

    const title = document.createElement('div');
    title.className = 'month-list-title';
    title.textContent = `${monthName(month)} ${year} · ${rows.length} ${rows.length === 1 ? 'event' : 'events'}`;
    el.appendChild(title);

    rows.forEach(({ key, day, ev }) => {
      const item = document.createElement('div');
      item.className = 'event-item';

      const date = document.createElement('div');
      date.className = 'month-ev-date';
      const dayNum = document.createElement('div');
      dayNum.className = 'month-ev-day';
      dayNum.textContent = day;
      const wd = document.createElement('div');
      wd.className = 'month-ev-wd';
      wd.textContent = dayName(new Date(year, month, day).getDay()).slice(0, 3);
      date.appendChild(dayNum);
      date.appendChild(wd);
      item.appendChild(date);

      const bar = document.createElement('div');
      bar.className = 'event-color-bar';
      bar.style.background = safeCssColor(ev.color);
      item.appendChild(bar);

      const info = document.createElement('div');
      info.className = 'event-info';

      const name = document.createElement('div');
      name.className = 'event-name';
      name.appendChild(document.createTextNode(ev.title || ''));
      if (ev.holiday) {
        const tag = document.createElement('span');
        tag.className = 'holiday-tag';
        tag.textContent = ev.country || 'Holiday';
        name.appendChild(tag);
      } else if (ev.important) {
        const tag = document.createElement('span');
        tag.className = 'important-tag';
        tag.textContent = 'Important';
        name.appendChild(tag);
      }
      info.appendChild(name);

      const time = document.createElement('div');
      time.className = 'event-time-display';
      if (ev.holiday) time.textContent = 'Public Holiday';
      else if (ev.important) time.textContent = 'Important Date';
      else {
        time.textContent = formatTimeRange(ev.time, ev.endTime);
        if (ev.endDate && ev.endDate !== key && /^\d{4}-\d{2}-\d{2}$/.test(ev.endDate)) {
          time.textContent += ' · ends ' + formatShortDate(parseDateKey(ev.endDate));
        }
      }
      info.appendChild(time);

      item.appendChild(info);
      if (!ev.holiday && !ev.important) {
        item.addEventListener('click', () => openModal(state, helpers, ev.originalDate || key, ev.id));
      } else {
        item.addEventListener('click', () => openPanel(state, helpers, key));
      }
      el.appendChild(item);
    });

    el.classList.remove('hidden');
  }

  function openPanel(state, helpers, key) {
    state.selectedDate = key;
    const d = parseDateKey(key);
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    const locales = { en: 'en-GB', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT', nl: 'nl-NL', pt: 'pt-PT', tr: 'tr-TR', sr: 'sr', 'sr-lat': 'sr-Latn' };
    const panelDate = document.getElementById('panel-date');
    panelDate.textContent = d.toLocaleDateString(locales[state.lang] || 'en-GB', options);

    const eventsList = document.getElementById('events-list');
    const dayEvents = getEventsForKey(state, key);
    eventsList.textContent = '';

    if (dayEvents.length === 0) {
      const p = document.createElement('p');
      p.style.color = 'var(--text-muted)';
      p.style.fontSize = '0.85rem';
      p.style.textAlign = 'center';
      p.style.padding = '16px 0';
      p.textContent = 'No events';
      eventsList.appendChild(p);
    } else {
      dayEvents
        .sort((a, b) => {
          if (a.holiday && !b.holiday) return -1;
          if (!a.holiday && b.holiday) return 1;
          if (a.important && !b.important) return -1;
          if (!a.important && b.important) return 1;
          return timeToMinutes(a.time) - timeToMinutes(b.time);
        })
        .forEach((ev) => {
          const item = document.createElement('div');
          item.className = 'event-item';
          if (ev.holiday) item.classList.add('holiday-item');

          const bar = document.createElement('div');
          bar.className = 'event-color-bar';
          bar.style.background = safeCssColor(ev.color);
          item.appendChild(bar);

          const info = document.createElement('div');
          info.className = 'event-info';

          const name = document.createElement('div');
          name.className = 'event-name';
          name.appendChild(document.createTextNode(ev.title || ''));
          if (ev.holiday) {
            const tag = document.createElement('span');
            tag.className = 'holiday-tag';
            tag.textContent = ev.country || 'Holiday';
            name.appendChild(tag);
          } else if (ev.important) {
            const tag = document.createElement('span');
            tag.className = 'important-tag';
            tag.textContent = 'Important';
            name.appendChild(tag);
          }
          if (ev.recurrence && ev.recurrence.frequency !== 'none') {
            const badge = document.createElement('span');
            badge.className = 'recurrence-badge';
            badge.textContent = '\u21B4 ' + ev.recurrence.frequency;
            name.appendChild(badge);
          }
          info.appendChild(name);

          const time = document.createElement('div');
          time.className = 'event-time-display';
          let timeText;
          if (ev.holiday) timeText = 'Public Holiday';
          else if (ev.important) timeText = 'Important Date';
          else {
            timeText = formatTimeRange(ev.time, ev.endTime);
            if (ev.endDate && ev.endDate !== key && /^\d{4}-\d{2}-\d{2}$/.test(ev.endDate)) {
              timeText += ' \u00B7 ends ' + helpers.formatShortDate(parseDateKey(ev.endDate));
            }
          }
          time.textContent = timeText;
          info.appendChild(time);

          item.appendChild(info);
          if (!ev.holiday && !ev.important) {
            item.addEventListener('click', () => openModal(state, helpers, ev.originalDate || key, ev.id));
          }
          eventsList.appendChild(item);
        });
    }

    closeHolidaysPanel();
    document.getElementById('event-panel').classList.remove('hidden');
    renderCalendar(state);
  }

  const timeValues = {};

  function setupTimePicker() {
    ['event-time', 'event-end-time'].forEach((prefix) => {
      const hourEl = document.getElementById(prefix + '-hour');
      const minEl = document.getElementById(prefix + '-minute');
      const hidden = document.getElementById(prefix);
      if (!hourEl || !minEl || !hidden) return;
      const sync = () => {
        const val = hourEl.value && minEl.value ? hourEl.value + ':' + minEl.value : '';
        hidden.value = val;
        timeValues[prefix] = val;
      };
      hourEl.addEventListener('change', sync);
      minEl.addEventListener('change', sync);
    });
  }

  function setTimePicker(prefix, timeStr) {
    const hourEl = document.getElementById(prefix + '-hour');
    const minEl = document.getElementById(prefix + '-minute');
    const hidden = document.getElementById(prefix);
    if (minEl) {
      minEl.querySelectorAll('option[data-custom-minute="true"]').forEach((opt) => opt.remove());
    }
    if (timeStr && timeStr.includes(':')) {
      const [h, m] = timeStr.split(':');
      if (hourEl) hourEl.value = h;
      if (minEl) {
        if (!Array.from(minEl.options).some((o) => o.value === m) && /^[0-5]\d$/.test(m)) {
          const opt = document.createElement('option');
          opt.value = m;
          opt.textContent = m;
          opt.dataset.customMinute = 'true';
          minEl.appendChild(opt);
        }
        minEl.value = m;
      }
      if (hidden) hidden.value = timeStr;
    } else {
      if (hourEl) hourEl.value = '';
      if (minEl) minEl.value = '';
      if (hidden) hidden.value = '';
    }
    timeValues[prefix] = hidden ? hidden.value : '';
  }

  function openModal(state, helpers, dateKey, eventId) {
    const eventModal = document.getElementById('event-modal');
    eventModal.classList.remove('hidden');
    state.editingKey = null;
    document.getElementById('event-id').value = eventId || '';
    document.getElementById('event-title').value = '';
    setTimePicker('event-time', '');
    setTimePicker('event-end-time', '');
    document.getElementById('event-end-date').value = '';
    document.getElementById('event-reminder').value = '';
    document.getElementById('event-desc').value = '';
    document.getElementById('event-recurrence').value = 'none';
    document.getElementById('recurrence-interval').value = '1';
    document.getElementById('recurrence-end').value = '';
    hideRecurrenceOptions();
    setEventColor('#1b5e9e');
    timeValues['event-time'] = '';
    timeValues['event-end-time'] = '';
    document.getElementById('event-birthday').checked = false;

    if (eventId) {
      document.getElementById('modal-title').textContent = 'Edit Event';
      const deleteBtn = document.getElementById('delete-event-btn');
      deleteBtn.classList.remove('hidden');
      const sourceKey = (state.events[dateKey] || []).some((e) => e.id === eventId)
        ? dateKey
        : findEventKey(state, eventId) || dateKey;
      state.editingKey = sourceKey;
      const ev = (state.events[sourceKey] || []).find((e) => e.id === eventId);
      if (ev) {
        document.getElementById('event-title').value = ev.title;
        setTimePicker('event-time', ev.time || '');
        setTimePicker('event-end-time', ev.endTime || '');
        document.getElementById('event-end-date').value = ev.endDate || '';
        document.getElementById('event-reminder').value = ev.reminder != null ? String(ev.reminder) : '';
        document.getElementById('event-desc').value = ev.desc || '';
        setEventColor(ev.color || '#6cb5e6');
        timeValues['event-time'] = ev.time || '';
        timeValues['event-end-time'] = ev.endTime || '';
        if (ev.recurrence && ev.recurrence.frequency !== 'none') {
          document.getElementById('event-recurrence').value = ev.recurrence.frequency;
          document.getElementById('recurrence-interval').value = ev.recurrence.interval || 1;
          document.getElementById('recurrence-end').value = ev.recurrence.endDate || '';
          showRecurrenceOptions(ev.recurrence.frequency);
        }
        document.getElementById('event-birthday').checked = ev.birthday === true;
      }
    } else {
      document.getElementById('modal-title').textContent = 'New Event';
      document.getElementById('delete-event-btn').classList.add('hidden');
    }
    setTimeout(() => {
      const titleInput = document.getElementById('event-title');
      if (titleInput && !eventModal.classList.contains('hidden') && titleInput.focus) titleInput.focus();
    }, 50);
  }

  function findEventKey(state, evId) {
    for (const [k, evs] of Object.entries(state.events)) {
      if (evs.some((e) => e.id === evId)) return k;
    }
    return null;
  }

  function closeModal(_state) {
    document.getElementById('event-modal').classList.add('hidden');
  }

  function setEventColor(color) {
    const safe = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#1b5e9e';
    document.getElementById('event-color').value = safe;
    document.querySelectorAll('.color-dot').forEach((dot) => {
      const active = dot.dataset.color === safe;
      dot.classList.toggle('active', active);
      dot.setAttribute('aria-pressed', String(active));
    });
  }

  function showRecurrenceOptions(frequency) {
    const container = document.getElementById('recurrence-options');
    const unitSpan = document.getElementById('recurrence-unit');
    const units = { daily: 'day(s)', weekly: 'week(s)', monthly: 'month(s)', yearly: 'year(s)' };
    unitSpan.textContent = units[frequency] || '';
    container.classList.remove('hidden');
  }

  function hideRecurrenceOptions() {
    document.getElementById('recurrence-options').classList.add('hidden');
  }

  function handleSubmit(state, helpers, e) {
    e.preventDefault();
    const id = document.getElementById('event-id').value || safeId();
    const title = document.getElementById('event-title').value.trim();
    if (!title) return;

    const storeKey = state.editingKey || state.selectedDate;
    if (!storeKey) return;

    const time = timeValues['event-time'] || document.getElementById('event-time').value;
    const endTime = timeValues['event-end-time'] || document.getElementById('event-end-time').value;
    let endDate = document.getElementById('event-end-date').value || null;
    if (endDate && endDate < storeKey) {
      alert('End date cannot be before the event start date.');
      return;
    }
    if (endDate === storeKey) endDate = null;
    const reminderRaw = document.getElementById('event-reminder').value;
    const reminder = reminderRaw ? parseInt(reminderRaw, 10) : null;

    const recurrenceValue = document.getElementById('event-recurrence').value;
    let recurrence = null;
    if (recurrenceValue !== 'none') {
      recurrence = {
        frequency: recurrenceValue,
        interval: parseInt(document.getElementById('recurrence-interval').value, 10) || 1,
        endDate: document.getElementById('recurrence-end').value || null,
      };
    }

    const ev = sanitizeEvent({
      id,
      title,
      time,
      endTime,
      endDate,
      reminder,
      desc: document.getElementById('event-desc').value.trim(),
      color: document.getElementById('event-color').value,
      recurrence,
      birthday: document.getElementById('event-birthday').checked || undefined,
    });
    if (!ev) return;

    const prevDay = state.events[storeKey] ? state.events[storeKey].slice() : null;
    if (!state.events[storeKey]) state.events[storeKey] = [];
    const existing = state.events[storeKey].findIndex((x) => x.id === id);
    if (existing >= 0) {
      state.events[storeKey][existing] = ev;
    } else {
      state.events[storeKey].push(ev);
    }

    if (!saveEvents(state)) {
      if (prevDay) state.events[storeKey] = prevDay;
      else delete state.events[storeKey];
      return;
    }
    closeModal(state);
    openPanel(state, helpers, storeKey);
  }

  function handleDelete(state, helpers) {
    const id = document.getElementById('event-id').value;
    const storeKey = state.editingKey || state.selectedDate;
    if (!id || !storeKey) return;
    const prevDay = state.events[storeKey] ? state.events[storeKey].slice() : null;
    state.events[storeKey] = (state.events[storeKey] || []).filter((x) => x.id !== id);
    if (state.events[storeKey].length === 0) delete state.events[storeKey];
    if (!saveEvents(state)) {
      if (prevDay) state.events[storeKey] = prevDay;
      return;
    }
    closeModal(state);
    openPanel(state, helpers, storeKey);
  }

  function openHolidaysPanel(state, helpers) {
    document.getElementById('event-panel').classList.add('hidden');
    document.getElementById('event-modal').classList.add('hidden');
    renderCountryList(state, helpers);
    renderImportantDatesList(state, helpers);
    document.getElementById('holidays-panel').classList.remove('hidden');
    document.getElementById('holidays-btn').classList.add('active');
  }

  function closeHolidaysPanel() {
    document.getElementById('holidays-panel').classList.add('hidden');
    document.getElementById('holidays-btn').classList.remove('active');
  }

  function renderCountryList(state, helpers) {
    const container = document.getElementById('holidays-country-list');
    container.textContent = '';
    for (const [code, meta] of Object.entries(COUNTRY_META)) {
      const item = document.createElement('label');
      item.className = 'country-item';
      const flag = document.createElement('span');
      flag.className = 'country-flag';
      flag.textContent = meta.flag;
      const name = document.createElement('span');
      name.className = 'country-name';
      name.textContent = meta.name;
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'country-toggle';
      checkbox.dataset.country = code;
      checkbox.checked = state.selectedCountries.includes(code);
      item.appendChild(flag);
      item.appendChild(name);
      item.appendChild(checkbox);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) {
          if (!state.selectedCountries.includes(code)) state.selectedCountries.push(code);
        } else {
          state.selectedCountries = state.selectedCountries.filter((c) => c !== code);
        }
        saveHolidayPreference(state);
        renderCalendar(state);
      });
      container.appendChild(item);
    }
  }

  function renderImportantDatesList(state, _helpers) {
    const container = document.getElementById('important-dates-toggles');
    container.textContent = '';
    for (const [id, meta] of Object.entries(IMPORTANT_DATES_META)) {
      const item = document.createElement('label');
      item.className = 'important-date-item';
      const icon = document.createElement('span');
      icon.className = 'date-icon';
      icon.textContent = meta.icon;
      const name = document.createElement('span');
      name.className = 'date-name';
      name.textContent = meta.name;
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'country-toggle';
      checkbox.dataset.important = id;
      checkbox.checked = state.enabledImportantDates.includes(id);
      item.appendChild(icon);
      item.appendChild(name);
      item.appendChild(checkbox);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) {
          if (!state.enabledImportantDates.includes(id)) state.enabledImportantDates.push(id);
        } else {
          state.enabledImportantDates = state.enabledImportantDates.filter((d) => d !== id);
        }
        saveHolidayPreference(state);
        renderCalendar(state);
      });
      container.appendChild(item);
    }
  }

  // ===== COUNTDOWNS PANEL =====
  function renderCountdownsPanel(state, helpers) {
    const { monthName } = helpers;
    const todayKey = getTodayKey();
    const presets = document.getElementById('countdown-presets-list');
    const customs = document.getElementById('countdown-custom-list');
    presets.textContent = '';
    customs.textContent = '';

    for (const preset of PRESET_COUNTDOWNS) {
      const next = resolvePresetNextDate(preset, todayKey);
      if (!next) continue;
      const d = parseDateKey(next);
      const item = document.createElement('div');
      item.className = 'countdown-item';
      const info = document.createElement('div');
      info.className = 'countdown-info';
      const name = document.createElement('div');
      name.className = 'countdown-name';
      name.textContent = preset.name;
      info.appendChild(name);
      const date = document.createElement('div');
      date.className = 'countdown-date';
      date.textContent = `${d.getDate()} ${monthName(d.getMonth())} ${d.getFullYear()}`;
      info.appendChild(date);
      item.appendChild(info);
      const badge = countdownBadge(dayOffset(todayKey, next));
      const badgeEl = document.createElement('div');
      badgeEl.className = 'countdown-days' + badge.cls;
      badgeEl.textContent = badge.text;
      item.appendChild(badgeEl);
      presets.appendChild(item);
    }

    const sorted = state.countdowns
      .map((cd) => ({ cd, target: countdownTargetDate(cd, todayKey) }))
      .sort((a, b) => dayOffset(todayKey, a.target) - dayOffset(todayKey, b.target));
    if (!sorted.length) {
      const hint = document.createElement('div');
      hint.className = 'section-hint';
      hint.textContent = 'Add your own occasions below — trips, deadlines, holidays.';
      customs.appendChild(hint);
    }
    for (const { cd, target } of sorted) {
      const d = parseDateKey(target);
      const days = dayOffset(todayKey, target);
      const item = document.createElement('div');
      item.className = 'countdown-item';
      const info = document.createElement('div');
      info.className = 'countdown-info';
      const name = document.createElement('div');
      name.className = 'countdown-name';
      name.textContent = cd.name;
      info.appendChild(name);
      const date = document.createElement('div');
      date.className = 'countdown-date';
      date.textContent = `${d.getDate()} ${monthName(d.getMonth())} ${d.getFullYear()}`;
      info.appendChild(date);
      item.appendChild(info);
      const badge = countdownBadge(days);
      const badgeEl = document.createElement('div');
      badgeEl.className = 'countdown-days' + badge.cls;
      badgeEl.textContent = badge.text;
      item.appendChild(badgeEl);
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'countdown-delete';
      del.dataset.id = cd.id;
      del.setAttribute('aria-label', `Delete ${cd.name}`);
      del.textContent = '\u00d7';
      item.appendChild(del);
      customs.appendChild(item);
    }
  }

  function openCountdownsPanel(state, helpers) {
    document.getElementById('event-panel').classList.add('hidden');
    document.getElementById('event-modal').classList.add('hidden');
    renderCountdownsPanel(state, helpers);
    document.getElementById('countdowns-panel').classList.remove('hidden');
    document.getElementById('countdowns-btn').classList.add('active');
  }

  function closeCountdownsPanel() {
    document.getElementById('countdowns-panel').classList.add('hidden');
    document.getElementById('countdowns-btn').classList.remove('active');
  }

  // ===== BIRTHDAYS PANEL =====
  function renderBirthdaysPanel(state, helpers) {
    const { monthName } = helpers;
    const todayKey = getTodayKey();
    const list = document.getElementById('birthdays-list');
    const emptyEl = document.getElementById('birthdays-empty');
    list.textContent = '';
    const bdays = collectBirthdays(state, todayKey);
    emptyEl.textContent = bdays.length
      ? ''
      : 'No birthdays yet. Check "This is a birthday" when adding an event.';
    for (const { ev, next, days } of bdays) {
      const d = parseDateKey(next);
      const item = document.createElement('div');
      item.className = 'birthday-item';
      const bar = document.createElement('div');
      bar.className = 'event-color-bar';
      bar.style.background = safeCssColor(ev.color);
      item.appendChild(bar);
      const info = document.createElement('div');
      info.className = 'birthday-info';
      const name = document.createElement('div');
      name.className = 'birthday-name';
      name.textContent = ev.title;
      info.appendChild(name);
      const date = document.createElement('div');
      date.className = 'countdown-date';
      date.textContent = `${d.getDate()} ${monthName(d.getMonth())}`;
      info.appendChild(date);
      item.appendChild(info);
      const badge = countdownBadge(days);
      const badgeEl = document.createElement('div');
      badgeEl.className = 'countdown-days' + badge.cls;
      badgeEl.textContent = badge.text;
      item.appendChild(badgeEl);
      item.addEventListener('click', () => {
        closeBirthdaysPanel();
        openModal(state, helpers, next, ev.id);
      });
      list.appendChild(item);
    }
  }

  function openBirthdaysPanel(state, helpers) {
    document.getElementById('event-panel').classList.add('hidden');
    document.getElementById('event-modal').classList.add('hidden');
    renderBirthdaysPanel(state, helpers);
    document.getElementById('birthdays-panel').classList.remove('hidden');
    document.getElementById('birthdays-btn').classList.add('active');
  }

  function closeBirthdaysPanel() {
    document.getElementById('birthdays-panel').classList.add('hidden');
    document.getElementById('birthdays-btn').classList.remove('active');
  }

  function loadCountdowns(state) {
    try {
      const raw = safeGet(COUNTDOWN_STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      state.countdowns = Array.isArray(arr)
        ? arr
            .filter((x) => x && typeof x === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date || '')))
            .map((x) => ({
              id: String(x.id || safeId()).replace(/[\r\n]/g, '').slice(0, 100),
              name: String(x.name || '').replace(/[\r\n]/g, '').slice(0, 40),
              date: x.date,
              yearly: x.yearly !== false,
            }))
            .slice(0, 50)
        : [];
    } catch {
      state.countdowns = [];
    }
  }

  function saveCountdowns(state) {
    safeSet(COUNTDOWN_STORAGE_KEY, JSON.stringify(state.countdowns));
  }

  function countdownTargetDate(cd, todayKey) {
    if (!cd.yearly) return cd.date;
    const d = parseDateKey(cd.date);
    return nextAnnualDate(d.getMonth() + 1, d.getDate(), todayKey);
  }

  function collectBirthdays(state, todayKey) {
    const out = [];
    const seen = new Set();
    for (const [key, evs] of Object.entries(state.events)) {
      for (const ev of evs) {
        if (seen.has(ev.id)) continue;
        if (ev.birthday !== true) continue;
        seen.add(ev.id);
        const d = parseDateKey(key);
        const next = nextAnnualDate(d.getMonth() + 1, d.getDate(), todayKey);
        if (!next) continue;
        out.push({ ev, key, next, days: dayOffset(todayKey, next) });
      }
    }
    out.sort((a, b) => a.days - b.days);
    return out;
  }

  function countdownBadge(days) {
    const cls = days === 0 ? ' today' : days === 1 ? ' tomorrow' : days < 0 ? ' passed' : '';
    return { text: daysToGoLabel(days), cls };
  }

  function openSettings(_state) {
    document.getElementById('event-panel').classList.add('hidden');
    syncReminderBtn();
    document.getElementById('settings-modal').classList.remove('hidden');
  }

  function closeSettings() {
    document.getElementById('settings-modal').classList.add('hidden');
  }

  const DATA_KEYS = [
    STORAGE_KEY,
    HOLIDAYS_STORAGE_KEY,
    SETTINGS_KEY,
    APP_NAME_KEY,
    COUNTDOWN_STORAGE_KEY,
    NOTIFIED_STORAGE_KEY,
    STORAGE_KEY + '_unreadable',
    LAST_BACKUP_KEY,
    'ambr3_calendar_accent',
    'privacy_calendar_theme',
    'ssc.pref_key_night_mode',
  ];

  function clearAllData() {
    if (
      !confirm(
        'Permanently delete ALL data on this device (events, holidays, countdowns, settings, theme, app name)?\n\nThis cannot be undone. Export a backup first if you need one.',
      )
    ) {
      return;
    }
    for (const k of DATA_KEYS) {
      try {
        localStorage.removeItem(k);
      } catch {
        /* key already gone or storage unavailable */
      }
    }
    window.location.reload();
  }

  // ===== SEARCH =====
  function openSearch() {
    document.getElementById('event-panel').classList.add('hidden');
    document.getElementById('search-overlay').classList.remove('hidden');
    const inp = document.getElementById('cal-search-input');
    inp.value = '';
    const res = document.getElementById('search-results');
    const empty = document.createElement('div');
    empty.className = 'search-empty';
    empty.textContent = 'Type to search your events';
    res.textContent = '';
    res.appendChild(empty);
    setTimeout(() => inp.focus(), 50);
  }

  function closeSearch() {
    document.getElementById('search-overlay').classList.add('hidden');
  }

  function runSearch(state, helpers, q) {
    const { monthName } = helpers;
    const res = document.getElementById('search-results');
    const needle = q.trim().toLowerCase();
    const empty = document.createElement('div');
    empty.className = 'search-empty';
    if (!needle) {
      res.textContent = '';
      empty.textContent = 'Type to search your events';
      res.appendChild(empty);
      return;
    }
    const matches = [];
    const todayKey = getTodayKey();
    for (const [key, evs] of Object.entries(state.events)) {
      for (const ev of evs) {
        if ((ev.title || '').toLowerCase().includes(needle) || (ev.desc || '').toLowerCase().includes(needle)) {
          if (ev.recurrence && ev.recurrence.frequency) {
            matches.push({ key: nextRecurringKey(key, ev.recurrence, todayKey), ev });
          } else {
            matches.push({ key, ev });
          }
        }
      }
    }
    const seenHolidayKeys = new Set();
    for (const code of state.selectedCountries) {
      const table = state.allCountryHolidays && state.allCountryHolidays[code];
      if (!table) continue;
      for (const [key, name] of Object.entries(table)) {
        if (!name.toLowerCase().includes(needle)) continue;
        const dedupe = code + ':' + key;
        if (seenHolidayKeys.has(dedupe)) continue;
        seenHolidayKeys.add(dedupe);
        matches.push({ key, ev: { title: name, color: HOLIDAY_COLOR, holiday: true } });
      }
    }
    if (state.importantDatesData) {
      for (const id of state.enabledImportantDates) {
        const table = state.importantDatesData[id];
        if (!table) continue;
        for (const [key, name] of Object.entries(table)) {
          if (!name.toLowerCase().includes(needle)) continue;
          matches.push({ key, ev: { title: name, color: IMPORTANT_COLOR, important: true } });
        }
      }
    }
    matches.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    if (matches.length === 0) {
      res.textContent = '';
      empty.textContent = 'No matching events';
      res.appendChild(empty);
      return;
    }
    res.textContent = '';
    matches.slice(0, 50).forEach(({ key, ev }) => {
      const d = parseDateKey(key);
      const item = document.createElement('div');
      item.className = 'search-result-item';
      const bar = document.createElement('div');
      bar.className = 'event-color-bar';
      bar.style.background = safeCssColor(ev.color);
      const info = document.createElement('div');
      info.className = 'search-result-info';
      const title = document.createElement('div');
      title.className = 'search-result-title';
      title.textContent = ev.title;
      const meta = document.createElement('div');
      meta.className = 'search-result-meta';
      meta.textContent = `${d.getDate()} ${monthName(d.getMonth())}`;
      info.appendChild(title);
      info.appendChild(meta);
      item.appendChild(bar);
      item.appendChild(info);
      item.addEventListener('click', () => {
        closeSearch();
        state.currentDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        setView(state, 'month');
        openPanel(state, helpers, key);
      });
      res.appendChild(item);
    });
  }

  // ===== QUICK JUMP =====
  function buildJumpOptions(state, helpers) {
    const { monthName } = helpers;
    const m = document.getElementById('jump-month');
    m.textContent = '';
    for (let i = 0; i < 12; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = monthName(i);
      m.appendChild(opt);
    }
    const y = document.getElementById('jump-year');
    const yr = state.currentDate.getFullYear();
    y.textContent = '';
    for (let i = yr - 10; i <= yr + 10; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = String(i);
      y.appendChild(opt);
    }
  }

  function toggleJump(state) {
    const pop = document.getElementById('jump-pop');
    if (pop.classList.contains('hidden')) {
      buildJumpOptions(state, makeHelpers(state));
      document.getElementById('jump-month').value = String(state.currentDate.getMonth());
      document.getElementById('jump-year').value = String(state.currentDate.getFullYear());
      pop.classList.remove('hidden');
    } else {
      pop.classList.add('hidden');
    }
  }

  function applyJump(state) {
    const m = parseInt(document.getElementById('jump-month').value, 10);
    const y = parseInt(document.getElementById('jump-year').value, 10);
    if (Number.isNaN(m) || Number.isNaN(y)) return;
    state.currentDate = new Date(y, m, 1);
    document.getElementById('jump-pop').classList.add('hidden');
    setView(state, 'month');
  }

  function prevPeriod(state) {
    if (state.currentView === 'week') state.currentDate.setDate(state.currentDate.getDate() - 7);
    else if (state.currentView === 'year') state.currentDate = new Date(state.currentDate.getFullYear() - 1, 0, 1);
    else state.currentDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth() - 1, 1);
    renderCalendar(state);
  }

  function nextPeriod(state) {
    if (state.currentView === 'week') state.currentDate.setDate(state.currentDate.getDate() + 7);
    else if (state.currentView === 'year') state.currentDate = new Date(state.currentDate.getFullYear() + 1, 0, 1);
    else state.currentDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth() + 1, 1);
    renderCalendar(state);
  }

  function goToday(state) {
    state.currentDate = new Date();
    renderCalendar(state);
    if (state.currentView !== 'year') {
      const key = `${state.currentDate.getFullYear()}-${String(state.currentDate.getMonth() + 1).padStart(2, '0')}-${String(state.currentDate.getDate()).padStart(2, '0')}`;
      const helpers = makeHelpers(state);
      openPanel(state, helpers, key);
    }
  }

  function scrollInputIntoView(input) {
    const scroll = input.closest('.form-scroll');
    if (!scroll) return;
    const focus = () => {
      if (!input.closest('#event-modal:not(.hidden)')) return;
      const inputBottom = input.offsetTop + input.offsetHeight;
      const scrollTop = scroll.scrollTop;
      const scrollVisible = scroll.clientHeight;
      if (inputBottom - scrollTop > scrollVisible - 70) {
        input.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    };
    setTimeout(focus, 300);
    setTimeout(focus, 700);
  }

  function populateSettings(state) {
    const ls = document.getElementById('lang-select');
    const langNames = {
      en: 'English',
      fr: 'Fran\u00e7ais',
      de: 'Deutsch',
      es: 'Espa\u00f1ol',
      it: 'Italiano',
      nl: 'Nederlands',
      pt: 'Portugu\u00eas',
      tr: 'T\u00fcrk\u00e7e',
      sr: '\u0421\u0440\u043f\u0441\u043a\u0438',
      'sr-lat': 'Srpski',
    };
    ls.textContent = '';
    Object.keys(LANGS).forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = langNames[c] || c;
      ls.appendChild(opt);
    });
    ls.value = state.lang;
    document.getElementById('app-name-input').value = state.appName;
  }

  function bindEvents(state) {
    const eventPanel = document.getElementById('event-panel');
    const eventModal = document.getElementById('event-modal');
    const settingsModal = document.getElementById('settings-modal');
    const searchOverlay = document.getElementById('search-overlay');
    const holidaysPanel = document.getElementById('holidays-panel');
    const countdownsPanel = document.getElementById('countdowns-panel');
    const birthdaysPanel = document.getElementById('birthdays-panel');
    const deleteBtn = document.getElementById('delete-event-btn');
    const eventForm = document.getElementById('event-form');
    const todayBtn = document.getElementById('today-btn');
    const jumpPop = document.getElementById('jump-pop');

    const calMenuBtn = document.getElementById('btn-cal-menu');
    const calScrim = document.getElementById('cal-scrim');
    const calSheet = document.getElementById('sheet-cal');
    function openCalMenu() {
      if (!calSheet || !calScrim) return;
      calScrim.classList.add('open');
      calSheet.classList.add('open');
      calSheet.setAttribute('aria-hidden', 'false');
      if (calMenuBtn) calMenuBtn.setAttribute('aria-expanded', 'true');
    }
    function closeCalMenu() {
      if (!calSheet || !calScrim) return;
      calScrim.classList.remove('open');
      calSheet.classList.remove('open');
      calSheet.setAttribute('aria-hidden', 'true');
      if (calMenuBtn) calMenuBtn.setAttribute('aria-expanded', 'false');
    }
    if (calMenuBtn) calMenuBtn.addEventListener('click', () => {
      if (calSheet.classList.contains('open')) closeCalMenu();
      else openCalMenu();
    });
    if (calScrim) calScrim.addEventListener('click', closeCalMenu);
    if (calSheet) {
      calSheet.querySelectorAll('button.row').forEach((row) => {
        row.addEventListener('click', () => {
          // Let the action open first, then dismiss the sheet.
          setTimeout(closeCalMenu, 0);
        });
      });
    }

    document.getElementById('prev-month').addEventListener('click', () => prevPeriod(state));
    document.getElementById('next-month').addEventListener('click', () => nextPeriod(state));
    todayBtn.addEventListener('click', () => goToday(state));
    todayBtn.textContent = makeHelpers(state).L().today;
    document.getElementById('current-month').addEventListener('click', () => toggleJump(state));
    document.getElementById('jump-month').addEventListener('change', () => applyJump(state));
    document.getElementById('jump-year').addEventListener('change', () => applyJump(state));
    document.getElementById('jump-close').addEventListener('click', () => {
      jumpPop.classList.add('hidden');
    });

    const monthDeck = document.getElementById('month-deck');
    if (monthDeck) {
      monthDeck.addEventListener('click', () => {
        const key = monthDeck.dataset.key;
        if (key) openPanel(state, makeHelpers(state), key);
      });
    }

    document.querySelectorAll('#pane-calendar .view-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        setView(state, btn.dataset.view);
      });
    });

    document.getElementById('close-panel').addEventListener('click', () => {
      eventPanel.classList.add('hidden');
      state.selectedDate = null;
      renderCalendar(state);
    });

    document
      .getElementById('add-event-btn')
      .addEventListener('click', () => openModal(state, makeHelpers(state), state.selectedDate));
    document.getElementById('close-modal').addEventListener('click', () => closeModal(state));
    eventForm.addEventListener('submit', (e) => handleSubmit(state, makeHelpers(state), e));
    deleteBtn.addEventListener('click', () => handleDelete(state, makeHelpers(state)));

    eventForm.querySelectorAll('input, textarea, select').forEach((el) => {
      el.addEventListener('focus', () => scrollInputIntoView(el));
    });

    document.querySelectorAll('.color-dot').forEach((dot) => {
      dot.addEventListener('click', () => setEventColor(dot.dataset.color));
    });

    eventModal.addEventListener('click', (e) => {
      if (e.target === eventModal) closeModal(state);
    });

    document.getElementById('holidays-btn').addEventListener('click', () => {
      closeSettings();
      openHolidaysPanel(state, makeHelpers(state));
    });
    document.getElementById('close-holidays-panel').addEventListener('click', closeHolidaysPanel);
    holidaysPanel.addEventListener('click', (e) => {
      if (e.target === holidaysPanel) closeHolidaysPanel();
    });

    document.getElementById('countdowns-btn').addEventListener('click', () => {
      if (countdownsPanel.classList.contains('hidden')) {
        openCountdownsPanel(state, makeHelpers(state));
      } else {
        closeCountdownsPanel();
      }
    });
    document.getElementById('close-countdowns-panel').addEventListener('click', closeCountdownsPanel);
    countdownsPanel.addEventListener('click', (e) => {
      if (e.target === countdownsPanel) closeCountdownsPanel();
    });
    document.getElementById('countdown-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const nameInput = document.getElementById('countdown-name');
      const dateInput = document.getElementById('countdown-date');
      const name = nameInput.value.trim();
      const date = dateInput.value;
      if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      if (state.countdowns.length >= 50) {
        alert('Maximum of 50 countdowns reached');
        return;
      }
      state.countdowns.push({
        id: safeId(),
        name: name.slice(0, 40),
        date,
        yearly: document.getElementById('countdown-yearly').checked,
      });
      saveCountdowns(state);
      nameInput.value = '';
      dateInput.value = '';
      renderCountdownsPanel(state, makeHelpers(state));
    });
    document.getElementById('countdown-custom-list').addEventListener('click', (e) => {
      const btn = e.target.closest('.countdown-delete');
      if (!btn) return;
      state.countdowns = state.countdowns.filter((c) => c.id !== btn.dataset.id);
      saveCountdowns(state);
      renderCountdownsPanel(state, makeHelpers(state));
    });

    document.getElementById('birthdays-btn').addEventListener('click', () => {
      if (birthdaysPanel.classList.contains('hidden')) {
        openBirthdaysPanel(state, makeHelpers(state));
      } else {
        closeBirthdaysPanel();
      }
    });
    document.getElementById('close-birthdays-panel').addEventListener('click', closeBirthdaysPanel);
    birthdaysPanel.addEventListener('click', (e) => {
      if (e.target === birthdaysPanel) closeBirthdaysPanel();
    });

    document.getElementById('event-birthday').addEventListener('change', (e) => {
      const recurrence = document.getElementById('event-recurrence');
      if (e.target.checked && recurrence.value !== 'yearly') {
        recurrence.value = 'yearly';
        document.getElementById('recurrence-interval').value = '1';
        showRecurrenceOptions('yearly');
      }
    });

    document.getElementById('event-recurrence').addEventListener('change', (e) => {
      if (e.target.value !== 'none') showRecurrenceOptions(e.target.value);
      else hideRecurrenceOptions();
    });

    document.getElementById('search-btn').addEventListener('click', openSearch);
    document.getElementById('close-search').addEventListener('click', closeSearch);
    document.getElementById('cal-search-input').addEventListener('input', (e) => runSearch(state, makeHelpers(state), e.target.value));
    document.getElementById('cal-search-input').addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSearch();
    });
    document.getElementById('search-overlay').addEventListener('click', (e) => {
      if (e.target.id === 'search-overlay') closeSearch();
    });

    document.getElementById('settings-btn').addEventListener('click', () => openSettings(state));
    const backupRow = document.getElementById('nav-backup');
    const aboutRow = document.getElementById('nav-about');
    if (backupRow) backupRow.addEventListener('click', closeSettings);
    if (aboutRow) aboutRow.addEventListener('click', closeSettings);
    document.getElementById('close-settings').addEventListener('click', closeSettings);
    document.getElementById('settings-modal').addEventListener('click', (e) => {
      if (e.target.id === 'settings-modal') closeSettings();
    });
    document.getElementById('lang-select').addEventListener('change', (e) => {
      if (!hasOwn(LANGS, e.target.value)) return;
      state.lang = e.target.value;
      saveSettings(state);
      const h = makeHelpers(state);
      document.getElementById('today-btn').textContent = h.L().today;
      buildJumpOptions(state, h);
      renderCalendar(state);
    });
    document.getElementById('app-name-input').addEventListener('input', (e) => {
      applyAppName(state, e.target.value.trim());
    });
    const clearAllBtn = document.getElementById('clear-all-data-btn');
    if (clearAllBtn) clearAllBtn.addEventListener('click', clearAllData);

    refreshBackupMeta();
    const encOk = !!(typeof cryptoBox !== 'undefined' && cryptoBox && cryptoBox.supported);
    const shareJsonBtn = document.getElementById('bu-share-json');
    const exportJsonBtn = document.getElementById('bu-export-json');
    const shareJsonEncBtn = document.getElementById('bu-share-json-enc');
    const exportJsonEncBtn = document.getElementById('bu-export-json-enc');
    const shareIcsBtn = document.getElementById('bu-share-ics');
    const exportIcsBtn = document.getElementById('bu-export-ics');
    let exportBusy = false;
    const runExport = (fn) => {
      if (exportBusy) return;
      exportBusy = true;
      fn()
        .then((ok) => {
          if (ok && typeof closeSheet === 'function') closeSheet();
        })
        .catch((err) => showBackupToast(err && err.message ? err.message : 'Backup failed.'))
        .finally(() => {
          exportBusy = false;
        });
    };
    if (shareJsonBtn) shareJsonBtn.addEventListener('click', () => runExport(() => shareJson(state, false)));
    if (exportJsonBtn) exportJsonBtn.addEventListener('click', () => runExport(() => exportJson(state, false)));
    if (shareJsonEncBtn) {
      shareJsonEncBtn.hidden = !encOk;
      shareJsonEncBtn.addEventListener('click', () => runExport(() => shareJson(state, true)));
    }
    if (exportJsonEncBtn) {
      exportJsonEncBtn.hidden = !encOk;
      exportJsonEncBtn.addEventListener('click', () => runExport(() => exportJson(state, true)));
    }
    if (shareIcsBtn) shareIcsBtn.addEventListener('click', () => runExport(() => shareIcs(state)));
    if (exportIcsBtn) exportIcsBtn.addEventListener('click', () => runExport(() => exportIcs(state)));
    const importBtn = document.getElementById('bu-import');
    const fileInput = document.getElementById('backup-file-input');
    if (importBtn && fileInput) {
      importBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', () => {
        const file = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (!file) return;
        handleImportFile(state, () => {
          renderCalendar(state);
          if (state.selectedDate) openPanel(state, makeHelpers(state), state.selectedDate);
          if (typeof closeSheet === 'function') closeSheet();
        }, file);
      });
    }
    window.refreshCalendarBackupMeta = refreshBackupMeta;

    document.addEventListener('click', (e) => {
      const pop = document.getElementById('jump-pop');
      if (!pop.classList.contains('hidden') && !pop.contains(e.target) && e.target.id !== 'current-month') {
        pop.classList.add('hidden');
      }
    });

    let touchStartX = 0;
    let touchStartY = 0;
    let touchActive = false;
    document.getElementById('calendar').addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) {
          touchActive = false;
          return;
        }
        touchActive = true;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      },
      { passive: true },
    );

    document.getElementById('calendar').addEventListener(
      'touchend',
      (e) => {
        if (!touchActive || !e.changedTouches.length) return;
        touchActive = false;
        const dx = touchStartX - e.changedTouches[0].clientX;
        const dy = touchStartY - e.changedTouches[0].clientY;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          if (dx > 0) nextPeriod(state);
          else prevPeriod(state);
        }
      },
      { passive: true },
    );

    document.addEventListener('keydown', (e) => {
      if (document.querySelector('dialog[open]')) return;
      if (document.querySelector('.sheet.open')) return;
      if (calSheet && calSheet.classList.contains('open')) {
        if (e.key === 'Escape') closeCalMenu();
        return;
      }
      if (!jumpPop.classList.contains('hidden')) {
        if (e.key === 'Escape') jumpPop.classList.add('hidden');
        return;
      }
      if (!eventModal.classList.contains('hidden')) {
        if (e.key === 'Escape') closeModal(state);
        return;
      }
      if (!settingsModal.classList.contains('hidden')) {
        if (e.key === 'Escape') closeSettings();
        return;
      }
      if (!searchOverlay.classList.contains('hidden')) {
        if (e.key === 'Escape') closeSearch();
        return;
      }
      if (!holidaysPanel.classList.contains('hidden')) {
        if (e.key === 'Escape') closeHolidaysPanel();
        return;
      }
      if (!countdownsPanel.classList.contains('hidden')) {
        if (e.key === 'Escape') closeCountdownsPanel();
        return;
      }
      if (!birthdaysPanel.classList.contains('hidden')) {
        if (e.key === 'Escape') closeBirthdaysPanel();
        return;
      }
      if (!eventPanel.classList.contains('hidden')) {
        if (e.key === 'Escape') {
          eventPanel.classList.add('hidden');
          state.selectedDate = null;
          renderCalendar(state);
        }
        return;
      }
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') prevPeriod(state);
      else if (e.key === 'ArrowRight') nextPeriod(state);
    });
  }

  function init() {
    const state = createInitialState();
    ensureHolidayCoverage(state);

    loadAppName(state);
    loadSettings(state, LANGS);
    loadEvents(state);
    loadCountdowns(state);
    loadNotified(state);
    loadHolidayPreference(state, COUNTRY_META, IMPORTANT_DATES_META);
    buildJumpOptions(state, makeHelpers(state));
    populateSettings(state);
    renderCalendar(state);
    bindEvents(state);
    setupTimePicker();
    initReminders(state);
    return state;
  }

  if (typeof document !== 'undefined') {
    const calState = init();
    window.SeclusaCalendar = {
      exportObject() {
        return JSON.parse(jsonExportContent(calState));
      },
      validateImportObject(data) {
        return validateCalendarImport(data);
      },
      importObject(data, opts) {
        const result = applyCalendarImport(calState, data, opts || {});
        renderCalendar(calState);
        if (calState.selectedDate) {
          openPanel(calState, makeHelpers(calState), calState.selectedDate);
        }
        return result;
      },
    };
  }

  if (typeof window === 'undefined') {
    globalThis.__SECLUSA_CORE__ = Object.freeze({
      dateKey,
      parseDateKey,
      addDaysKey,
      dayOffset,
      timeToMinutes,
      weekEventMinutes,
      assignWeekLanes,
      collectBirthdays,
      formatTime,
      formatTimeRange,
      isRecurringOnDate,
      nextRecurringKey,
      sanitizeEvent,
      safeCssColor,
      reminderOccurrenceKeys,
      importIcs,
      createInitialState,
      applyCalendarImport,
      parseIcsDateTime,
      getSpanningEventsForKey,
      getEventsForKey,
      buildEventIndex,
      loadEvents,
      loadHolidayPreference,
      loadSettings,
      getLangData,
      precomputeAllHolidays,
      precomputeImportantDates,
      WORLD_HOLIDAYS_DATA,
      COUNTRY_META,
      IMPORTANT_DATES_META,
      LANGS,
      icsEscape,
      icsUnescape,
      jsonExportContent,
      icsExportContent,
      validateCalendarImport,
      defaultExportName,
      PRESET_COUNTDOWNS,
      getEasterKey,
      nextAnnualDate,
      resolvePresetNextDate,
      daysToGoLabel,
      DEFAULT_COUNTRIES,
      DEFAULT_IMPORTANT_DATES,
    });
  }
})();
