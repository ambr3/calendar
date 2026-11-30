/* Tests for the pure logic in ../calendar/app.js.
   No dependencies, no test framework: run with `node test/calendar.test.mjs`.

   The calendar script exports its date and recurrence helpers on
   globalThis.__SECLUSA_CORE__ when it is loaded without a document, so the
   tests exercise the real source rather than a copy. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { runInNewContext } from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const context = {
  localStorage: { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } },
  alert() {},
};
runInNewContext(readFileSync(join(here, "..", "calendar", "app.js"), "utf8"), context);
const core = context.__SECLUSA_CORE__;

let passed = 0;
const failures = [];

function check(name, ok, detail) {
  if (ok) {
    passed++;
    return;
  }
  failures.push(name + (detail ? " — " + detail : ""));
}

function eq(name, got, want) {
  check(name, JSON.stringify(got) === JSON.stringify(want), "got " + JSON.stringify(got) + ", want " + JSON.stringify(want));
}

/* ------------------------------------------------------------ date helpers */
{
  eq("dateKey pads month and day", core.dateKey(2026, 0, 5), "2026-01-05");
  const parsed = core.parseDateKey("2026-11-01");
  eq("parseDateKey gives the right day", [parsed.getFullYear(), parsed.getMonth(), parsed.getDate()], [2026, 10, 1]);
  eq("addDaysKey crosses a month boundary", core.addDaysKey("2026-01-31", 1), "2026-02-01");
  eq("addDaysKey handles leap day", core.addDaysKey("2024-02-28", 1), "2024-02-29");
  eq("addDaysKey goes backwards", core.addDaysKey("2026-03-01", -1), "2026-02-28");
  eq("dayOffset counts whole days",
    core.dayOffset("2026-01-01", "2026-01-31"), 30);
  eq("dayOffset is calendar-based (not local ms)",
    core.dayOffset("2026-03-08", "2026-03-09"), 1);
  eq("timeToMinutes reads HH:MM", core.timeToMinutes("09:30"), 570);
  eq("timeToMinutes treats an empty time as midnight", core.timeToMinutes(""), 0);
  eq("week pill runs an overnight start through midnight",
    core.weekEventMinutes({ time: "22:00", endTime: "09:00", endDate: "2026-11-07" }, "2026-11-06"),
    { minutes: 22 * 60, endMin: 1440 });
  eq("week pill runs an overnight end from midnight",
    core.weekEventMinutes(
      { time: "22:00", endTime: "09:00", endDate: "2026-11-07", originalDate: "2026-11-06" },
      "2026-11-07",
    ),
    { minutes: 0, endMin: 9 * 60 });
  eq("week pill fills a middle day",
    core.weekEventMinutes(
      { time: "22:00", endTime: "09:00", endDate: "2026-11-08", originalDate: "2026-11-06" },
      "2026-11-07",
    ),
    { minutes: 0, endMin: 1440 });
  eq("week pill keeps a same-day range",
    core.weekEventMinutes({ time: "09:00", endTime: "10:30" }, "2026-11-06"),
    { minutes: 9 * 60, endMin: 10 * 60 + 30 });
  eq("week pill fills an all-day event",
    core.weekEventMinutes({ title: "Off" }, "2026-11-06"),
    { minutes: 0, endMin: 1440 });
}

/* ------------------------------------------------------------- recurrence */
{
  const start = core.parseDateKey("2026-11-02");
  const weekly = { frequency: "weekly", interval: 1 };
  check("a weekly rule matches the day after it starts",
    core.isRecurringOnDate(start, core.parseDateKey("2026-11-09"), weekly));
  check("a weekly rule skips the week between",
    !core.isRecurringOnDate(start, core.parseDateKey("2026-11-08"), weekly));
  check("a rule never matches on its own start date",
    !core.isRecurringOnDate(start, start, weekly));
  check("a daily rule matches the next day",
    core.isRecurringOnDate(start, core.parseDateKey("2026-11-03"),
      { frequency: "daily", interval: 1 }));

  const jan31 = core.parseDateKey("2026-01-31");
  check("monthly from Jan 31 lands on Feb 28",
    core.isRecurringOnDate(jan31, core.parseDateKey("2026-02-28"),
      { frequency: "monthly", interval: 1 }));
  check("monthly from Jan 31 lands on Mar 31",
    core.isRecurringOnDate(jan31, core.parseDateKey("2026-03-31"),
      { frequency: "monthly", interval: 1 }));
  check("yearly matches the anniversary",
    core.isRecurringOnDate(core.parseDateKey("2024-02-29"),
      core.parseDateKey("2028-02-29"), { frequency: "yearly", interval: 1 }));

  eq("nextRecurringKey jumps a week ahead",
    core.nextRecurringKey("2026-01-06", weekly, "2026-01-20"), "2026-01-20");
  eq("nextRecurringKey keeps a future start",
    core.nextRecurringKey("2026-12-01", weekly, "2026-01-01"), "2026-12-01");
}

/* ------------------------------------------------------- spanning events */
{
  const state = {
    events: {
      "2026-11-02": [{
        id: "trip",
        title: "Trip",
        time: "09:00",
        endDate: "2026-11-06",
        color: "#6cb5e6",
      }],
    },
  };
  const mid = core.getSpanningEventsForKey(state, "2026-11-04");
  check("spanning event appears on a middle day",
    mid.length === 1 && mid[0].id === "trip");
  check("spanning event is absent after endDate",
    core.getSpanningEventsForKey(state, "2026-11-07").length === 0);
}

/* ------------------------------------------------------------ import guard */
{
  const validate = core.validateCalendarImport;
  eq("import validation counts event days",
    validate({ events: { "2026-01-01": [{ title: "New Year" }] } }).eventDays, 1);

  let msg = "";
  try { validate({ events: null }); } catch (e) { msg = e.message; }
  check("import rejects a missing events object", /Invalid calendar file/.test(msg), msg);

  msg = "";
  try { validate({ events: [] }); } catch (e) { msg = e.message; }
  check("import rejects an events array", /Invalid calendar file/.test(msg), msg);

  msg = "";
  try { validate({ events: { "2026-01-01": Array(10001).fill({}) } }); }
  catch (e) { msg = e.message; }
  check("import rejects oversized event collections", /Too many events/.test(msg), msg);

  const state = core.createInitialState();
  state.countdowns = [{ id: "keep-me", name: "Trip", date: "2026-12-01", yearly: false }];
  state.lang = "fr";
  state.selectedCountries = ["us"];
  core.applyCalendarImport(state, { events: {} }, { merge: false });
  eq("replace with events-only clears countdowns", state.countdowns, []);
  eq("replace with events-only resets language", state.lang, "en");
  eq("replace with events-only resets countries", state.selectedCountries, core.DEFAULT_COUNTRIES);

  const mergeState = core.createInitialState();
  mergeState.countdowns = [{ id: "old", name: "Old", date: "2026-06-01", yearly: false }];
  core.applyCalendarImport(mergeState, {
    events: { "2026-01-01": [{ id: "e1", title: "Hi", time: "10:00" }] },
  }, { merge: true });
  eq("merge keeps existing countdowns when omitted", mergeState.countdowns.length, 1);
  check("merge adds events", (mergeState.events["2026-01-01"] || []).length === 1);

  const crowded = core.createInitialState();
  crowded.events = {
    "2026-01-01": Array.from({ length: 6000 }, (_, i) => ({ id: "old-" + i, title: "Old" })),
  };
  const incoming = {
    "2026-01-02": Array.from({ length: 5000 }, (_, i) => ({ id: "new-" + i, title: "New" })),
  };
  let mergeMsg = "";
  try { core.applyCalendarImport(crowded, { events: incoming }, { merge: true }); }
  catch (e) { mergeMsg = e.message; }
  check("merge rejects a total over 10000", /Too many events after merge/.test(mergeMsg), mergeMsg);
  eq("rejected merge keeps the original events", crowded.events["2026-01-01"].length, 6000);
  check("rejected merge does not add the new day", crowded.events["2026-01-02"] == null);
}

/* -------------------------------------------------------------- sanitising */
{
  const ev = core.sanitizeEvent({ title: "Dentist", time: "08:05" });
  eq("sanitizeEvent keeps a valid time", ev.time, "08:05");
  eq("sanitizeEvent drops a malformed time",
    core.sanitizeEvent({ title: "x", time: "8:05" }).time, null);
  check("sanitizeEvent refuses a non-object", core.sanitizeEvent(null) === null);
  eq("sanitizeEvent caps a huge title",
    core.sanitizeEvent({ title: "x".repeat(400) }).title.length, 300);
  eq("sanitizeEvent drops same-day end before start",
    core.sanitizeEvent({ title: "x", time: "10:00", endTime: "09:00" }).endTime, null);
  eq("sanitizeEvent keeps endTime on a multi-day span",
    core.sanitizeEvent({ title: "x", time: "10:00", endTime: "09:00", endDate: "2026-11-05" }).endTime, "09:00");
  eq("sanitizeEvent keeps an explicit no-reminder as null",
    core.sanitizeEvent({ title: "x", reminder: null }).reminder, null);
  eq("sanitizeEvent keeps at-time reminder",
    core.sanitizeEvent({ title: "x", reminder: 0 }).reminder, 0);
  eq("sanitizeEvent drops a reminder outside the choices",
    core.sanitizeEvent({ title: "x", reminder: 15 }).reminder, null);
  eq("sanitizeEvent caps a huge repeat interval",
    core.sanitizeEvent({ title: "x", recurrence: { frequency: "daily", interval: 100000 } }).recurrence.interval, 99);
  eq("safeCssColor rejects a non-hex colour", core.safeCssColor("red;color:blue"), "#6cb5e6");
  eq("safeCssColor keeps a hex colour", core.safeCssColor("#10b981"), "#10b981");
}

/* ------------------------------------------------- reminder occurrences */
{
  const weekly = { frequency: "weekly", interval: 1 };
  eq("1-day reminder sees the next occurrence when today is not it",
    core.reminderOccurrenceKeys("2026-11-02", weekly, "2026-11-08", 1440),
    ["2026-11-09"]);
  eq("a future start inside the horizon is included",
    core.reminderOccurrenceKeys("2026-11-09", weekly, "2026-11-08", 1440),
    ["2026-11-09"]);
}

/* ---------------------------------------------------------- ics replace */
{
  const state = core.createInitialState();
  state.events = { "2026-01-01": [{ id: "keep", title: "Keep", time: "09:00" }] };
  core.importIcs(state, () => {}, "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n", { merge: false });
  eq("empty ics replace leaves existing events", Object.keys(state.events), ["2026-01-01"]);

  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "UID:dentist@example",
    "DTSTART:20261106T090000",
    "SUMMARY;LANGUAGE=en:Dentist",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const imported = core.createInitialState();
  core.importIcs(imported, () => {}, ics, { merge: false });
  const day = imported.events["2026-11-06"] || [];
  check("ics import reads SUMMARY with parameters", day.length === 1 && day[0].title === "Dentist",
    JSON.stringify(day));

  const spanState = core.createInitialState();
  spanState.events = {
    "2026-11-02": [{
      id: "trip",
      title: "Trip",
      time: "09:00",
      endTime: "17:00",
      endDate: "2026-11-06",
    }],
  };
  const spanIcs = core.icsExportContent(spanState);
  check("timed span exports the end day and time", /DTEND:20261106T170000/.test(spanIcs), spanIcs);
  check("timed span exports the start", /DTSTART:20261102T090000/.test(spanIcs), spanIcs);
  const round = core.createInitialState();
  core.importIcs(round, () => {}, spanIcs, { merge: false });
  const trip = (round.events["2026-11-02"] || [])[0] || {};
  eq("timed span round-trips endDate", trip.endDate, "2026-11-06");
  eq("timed span round-trips endTime", trip.endTime, "17:00");

  const icsCrowded = core.createInitialState();
  icsCrowded.events = {
    "2026-02-01": Array.from({ length: 6000 }, (_, i) => ({ id: "keep-" + i, title: "Keep" })),
  };
  const extra = ["BEGIN:VCALENDAR"];
  for (let i = 0; i < 5000; i++) {
    extra.push(
      "BEGIN:VEVENT",
      "UID:add-" + i + "@seclusacalendar",
      "DTSTART:20260301T090000",
      "SUMMARY:Add " + i,
      "END:VEVENT",
    );
  }
  extra.push("END:VCALENDAR");
  core.importIcs(icsCrowded, () => {}, extra.join("\r\n"), { merge: true });
  eq("ics merge over the cap leaves existing events", icsCrowded.events["2026-02-01"].length, 6000);
  check("ics merge over the cap adds nothing", icsCrowded.events["2026-03-01"] == null);
}

/* --------------------------------------------------------------- week lanes */
{
  const laid = core.assignWeekLanes([
    { title: "A", time: "09:00", endTime: "11:00" },
    { title: "B", time: "10:00", endTime: "12:00" },
    { title: "C", time: "13:00", endTime: "14:00" },
  ], "2026-11-06");
  const byTitle = Object.fromEntries(laid.map((item) => [item.ev.title, item]));
  eq("overlapping week events take two lanes", [byTitle.A.lane, byTitle.A.cols, byTitle.B.lane, byTitle.B.cols], [0, 2, 1, 2]);
  eq("a later week event keeps the full column", [byTitle.C.lane, byTitle.C.cols], [0, 1]);
}

/* -------------------------------------------------------------- birthdays */
{
  const found = core.collectBirthdays({
    events: {
      "2026-03-01": [
        { id: "rent", title: "Rent", recurrence: { frequency: "yearly", interval: 1 } },
        { id: "ada", title: "Ada", birthday: true },
      ],
    },
  }, "2026-11-21");
  eq("birthdays list only marked birthdays", found.map((row) => row.ev.id), ["ada"]);
}

/* ----------------------------------------------------------- ICS datetime */
{
  const local = core.parseIcsDateTime("20261102T150000");
  eq("ICS floating time keeps the written day", local.key, "2026-11-02");
  eq("ICS floating time keeps the written clock", local.time, "15:00");

  const utc = core.parseIcsDateTime("20261102T000000Z");
  check("ICS Z instant yields a local key", /^\d{4}-\d{2}-\d{2}$/.test(utc.key), utc.key);
  check("ICS Z instant yields HH:MM", /^\d{2}:\d{2}$/.test(utc.time), utc.time);
  /* Midnight UTC is the previous local calendar day west of UTC. */
  const westish = new Date(Date.UTC(2026, 10, 2, 0, 0, 0));
  eq("ICS Z midnight UTC matches Date local conversion",
    [utc.key, utc.time],
    [
      core.dateKey(westish.getFullYear(), westish.getMonth(), westish.getDate()),
      `${String(westish.getHours()).padStart(2, "0")}:${String(westish.getMinutes()).padStart(2, "0")}`,
    ]);
}

/* ----------------------------------------------------- holiday year range */
{
  const far = core.precomputeAllHolidays(core.WORLD_HOLIDAYS_DATA, 2030, 2031);
  check("holiday precompute covers a far year when asked",
    !!(far.uk && far.uk["2030-01-01"]), "missing 2030-01-01 for uk");
  const important = core.precomputeImportantDates(core.IMPORTANT_DATES_META, 2030, 2030);
  check("important dates precompute covers a far year when asked",
    !!(important.halloween && important.halloween["2030-10-31"]));

  const h2026 = core.precomputeAllHolidays(core.WORLD_HOLIDAYS_DATA, 2026, 2027);
  eq("AU 2026 Easter Saturday is Apr 4 (before Easter Sunday Apr 5)",
    h2026.au["2026-04-04"], "Easter Saturday");
  eq("AU 2026 Easter Monday is preserved on Apr 6",
    h2026.au["2026-04-06"], "Easter Monday");
  eq("PH 2026 Maundy Thursday is Apr 2",
    h2026.ph["2026-04-02"], "Maundy Thursday");
  eq("PH 2026 Good Friday is preserved on Apr 3",
    h2026.ph["2026-04-03"], "Good Friday");
  eq("CA 2027 Victoria Day is Monday May 24",
    h2027Victoria(h2026), "Victoria Day");
  eq("DK Grundlovsdag is June 5",
    h2026.dk["2026-06-05"], "Grundlovsdag");
  eq("SE 2026 Pingstdagen is Pentecost Sunday May 24 (+49)",
    h2026.se["2026-05-24"], "Pingstdagen");
  eq("NO 2026 Første pinsedag is May 24 (+49)",
    h2026.no["2026-05-24"], "Første pinsedag");
  eq("DK 2026 Første pinsedag is May 24 (+49)",
    h2026.dk["2026-05-24"], "Første pinsedag");
  eq("FI 2026 Helluntaipäivä is May 24 (+49)",
    h2026.fi["2026-05-24"], "Helluntaipäivä");
  eq("JP Constitution Day uses Japanese kanji",
    h2026.jp["2026-05-03"], "憲法記念日");
}

function h2027Victoria(tables) {
  return tables.ca["2027-05-24"];
}

/* ------------------------------------------- hardening & audit regressions */
{
  /* Prototype key guards */
  eq("getLangData rejects prototype keys like toString",
    core.getLangData("toString").today, "Today");
  const protoState = core.createInitialState();
  core.applyCalendarImport(protoState, {
    events: {},
    settings: { lang: "toString", countries: ["constructor", "uk"], important: ["__proto__", "halloween"] },
  }, { merge: false });
  eq("import rejects prototype lang key", protoState.lang, "en");
  eq("import filters prototype country keys", protoState.selectedCountries, ["uk"]);
  eq("import filters prototype important keys", protoState.enabledImportantDates, ["halloween"]);

  /* Merge does not overwrite user settings */
  const keepSettings = core.createInitialState();
  keepSettings.lang = "fr";
  keepSettings.selectedCountries = ["fr"];
  core.applyCalendarImport(keepSettings, {
    events: { "2026-11-10": [{ id: "m1", title: "Merged" }] },
    settings: { lang: "de", countries: ["de"] },
  }, { merge: true });
  eq("merge keeps existing lang", keepSettings.lang, "fr");
  eq("merge keeps existing countries", keepSettings.selectedCountries, ["fr"]);

  /* sanitizeEvent strips holiday/important/country and fixes CR-only id */
  const cleanEv = core.sanitizeEvent({
    id: "\r\n",
    title: "Injected\r\nLine",
    holiday: true,
    important: true,
    country: "UK",
  });
  check("sanitizeEvent replaces newline-only id with generated id", cleanEv.id.length > 0);
  check("sanitizeEvent strips forged holiday flag", cleanEv.holiday === undefined);
  check("sanitizeEvent strips forged important flag", cleanEv.important === undefined);
  check("sanitizeEvent strips forged country field", cleanEv.country === undefined);
  check("sanitizeEvent removes newlines from title", !/[\r\n]/.test(cleanEv.title));

  /* Empty holiday preferences persist instead of snapping back to defaults */
  context.localStorage.setItem("privacy_calendar_holidays_v2", JSON.stringify({ countries: [], important: [] }));
  const emptyHolState = core.createInitialState();
  core.loadHolidayPreference(emptyHolState, core.COUNTRY_META, core.IMPORTANT_DATES_META);
  eq("loadHolidayPreference preserves empty countries []", emptyHolState.selectedCountries, []);
  eq("loadHolidayPreference preserves empty important []", emptyHolState.enabledImportantDates, []);

  /* loadEvents rejects JSON array "[]" */
  context.localStorage.setItem("privacy_calendar_events", "[]");
  const arrState = core.createInitialState();
  core.loadEvents(arrState);
  check("loadEvents resets JSON array to plain object", !Array.isArray(arrState.events) && typeof arrState.events === "object");

  /* Lone CR in icsEscape */
  eq("icsEscape escapes lone CR", core.icsEscape("a\rb\nc\r\nd"), "a\\nb\\nc\\nd");

  /* Single-day all-day ICS export & round-trip */
  const allDayState = core.createInitialState();
  allDayState.events = {
    "2026-11-15": [{ id: "allday1", title: "Day Off" }],
  };
  const allDayIcs = core.icsExportContent(allDayState);
  check("all-day ICS DTEND is exclusive (+1 day)",
    /DTSTART;VALUE=DATE:20261115/.test(allDayIcs) && /DTEND;VALUE=DATE:20261116/.test(allDayIcs), allDayIcs);
  check("ICS DTSTAMP ends with Z (UTC)", /DTSTAMP:\d{8}T\d{6}Z/.test(allDayIcs), allDayIcs);
  const allDayBack = core.createInitialState();
  core.importIcs(allDayBack, () => {}, allDayIcs, { merge: false });
  eq("single-day all-day ICS round-trips with endDate null (not yesterday)",
    (allDayBack.events["2026-11-15"] || [])[0].endDate, null);

  /* Nested VALARM in ICS does not pollute VEVENT SUMMARY/DESCRIPTION */
  const alarmIcs = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "UID:evt-1@work.example",
    "DTSTART:20261120",
    "SUMMARY:Flight",
    "DESCRIPTION:Gate B2",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "SUMMARY:Alarm Summary",
    "DESCRIPTION:Alarm Desc",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const alarmState = core.createInitialState();
  core.importIcs(alarmState, () => {}, alarmIcs, { merge: false });
  const flight = (alarmState.events["2026-11-20"] || [])[0] || {};
  eq("ICS ignores VALARM SUMMARY", flight.title, "Flight");
  eq("ICS ignores VALARM DESCRIPTION", flight.desc, "Gate B2");
  eq("ICS preserves non-local UID domain", flight.id, "evt-1@work.example");

  /* Multi-day recurring event spans on subsequent occurrences */
  const recSpanState = core.createInitialState();
  recSpanState.events = {
    "2026-11-02": [{
      id: "conf",
      title: "Weekly 2-Day Sprint",
      endDate: "2026-11-03",
      recurrence: { frequency: "weekly", interval: 1, endDate: null },
    }],
  };
  const idx = core.buildEventIndex(recSpanState);
  check("multi-day recurring appears on initial span day 2",
    core.getSpanningEventsForKey(recSpanState, "2026-11-03", idx).length === 1);
  check("multi-day recurring appears on next week's span day 2",
    core.getSpanningEventsForKey(recSpanState, "2026-11-10", idx).length === 1);
  check("multi-day recurring does not appear on day 3",
    core.getSpanningEventsForKey(recSpanState, "2026-11-11", idx).length === 0);
}

/* ------------------------------------------------------------------ report */
if (failures.length) {
  console.error("FAILED " + failures.length + " of " + (passed + failures.length) + " checks:\n");
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log("all " + passed + " checks passed");
