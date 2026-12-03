const CONFIG = {
  MODEL: 'gemini-3.8-flash',
  QUESTIONS: 20,
  RUNS_PER_QUESTION: 3,
  DAILY_CAP: 3,
  REPEAT_DAYS: 30,
  OWNER_EMAIL: 'avimalhotra28@gmail.com',
  OWNER_NAME: 'Avi Malhotra',
  OWNER_SITE: 'avimalhotra.com',
  SEND_TO_REQUESTER: true,
  JOB_SECRET: '__JOB_SECRET__'
};

const raw = $input.first().json || {};
const b = raw.body && typeof raw.body === 'object' ? raw.body : {};
const clean = s => String(s ?? '').trim().slice(0, 200);
const fail = (status, message) => [{ json: { ok: false, status, message } }];

const company = clean(b.company);
const email = clean(b.email).toLowerCase();
let website = clean(b.website);
const customQuestions = String(b.questions ?? '').split(/\r?\n/).map(q => q.trim().slice(0, 200)).filter(q => q.length >= 8).slice(0, 10);
const competitors = clean(b.competitors).split(',').map(s => s.trim()).filter(Boolean).slice(0, 3);

if (clean(b.nickname)) return fail(400, 'Request rejected.');
if (company.length < 2) return fail(400, 'Enter the company name.');
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, 'Enter a valid email address.');
if (website && !/^https?:\/\//i.test(website)) website = 'https://' + website;
if (website) {
  const m = website.match(/^https?:\/\/([^\/?#:@\s]+)/i);
  if (!m || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(m[1])) return fail(400, 'That website address does not look right.');
}

const isOwner = email === CONFIG.OWNER_EMAIL;
const key = company.toLowerCase().replace(/[^a-z0-9]/g, '');
let store = null;
try { store = $getWorkflowStaticData('global'); } catch (e) { store = null; }
let limitPatch = null;
const now = Date.now();

// One report runs at a time. Reports are saved in this workflow's stored data,
// and two jobs finishing together could overwrite each other's report.
if (store && store.busy && store.busy.until > now) {
  return fail(429, 'Another report is being made right now. Please try again in about 5 minutes.');
}

if (store && !isOwner) {
  const today = new Date().toISOString().slice(0, 10);
  store.runs = store.runs || {};
  store.daily = store.daily || {};
  const last = store.runs[key];
  if (last && now - last < CONFIG.REPEAT_DAYS * 86400000) {
    const prev = (store.latest || {})[key];
    if (prev && store.reports && store.reports[prev]) {
      return [{ json: { ok: false, status: 200, message: 'A report for this company was made recently. Opening it now.', id: prev } }];
    }
    // No finished report to open (the last run failed): let them try again; the daily cap still applies.
  }
  const count = store.daily[today] || 0;
  if (count >= CONFIG.DAILY_CAP) return fail(429, "Today's free reports are used up. Please try again tomorrow.");
  store.runs[key] = now;
  store.daily = { [today]: count + 1 };
  limitPatch = { key, now, today, count: count + 1 };
}

const id = (Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10) + now.toString(36)).slice(0, 20);
if (store) {
  store.reports = store.reports || {};
  store.reports[id] = { status: 'running', company, at: now };
  store.busy = { id, until: now + 15 * 60000 };
}

return [{
  json: {
    ok: true,
    status: 202,
    message: 'Got it. Your report is being made. This takes about 4 minutes.',
    id, key, company, email, website, competitors, customQuestions, isOwner, limitPatch,
    startedAt: new Date().toISOString(),
    config: CONFIG
  }
}];
