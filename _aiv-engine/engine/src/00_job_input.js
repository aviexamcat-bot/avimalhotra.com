const raw = $input.first().json || {};
const b = raw.body && typeof raw.body === 'object' ? raw.body : {};
if (b.secret !== '__JOB_SECRET__' || !b.job || !b.job.ok) {
  return [];
}
// This execution saves static data when it ends and may have loaded it before the
// front execution saved its limit update, so re-apply that update here.
const lp = b.job.limitPatch;
if (lp) {
  try {
    const store = $getWorkflowStaticData('global');
    store.runs = store.runs || {};
    store.runs[lp.key] = Math.max(store.runs[lp.key] || 0, lp.now);
    const cur = (store.daily || {})[lp.today] || 0;
    store.daily = { [lp.today]: Math.max(cur, lp.count) };
  } catch (e) {}
}
// If another job holds the lock, stop: two jobs saving at once would lose a report.
try {
  const store = $getWorkflowStaticData('global');
  const busy = store.busy;
  if (busy && busy.id && b.job.id && busy.id !== b.job.id && busy.until > Date.now()) return [];
} catch (e) {}
return [{ json: b.job }];
