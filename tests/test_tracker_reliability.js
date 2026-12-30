const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const status = { className: "", textContent: "", classList: { remove() {} } };
const syncClasses = new Set();
const sync = { textContent: "Updated just now", dataset: {}, classList: {
	add: name => syncClasses.add(name), remove: name => syncClasses.delete(name)
} };
const row = { dataset: { sid: "1" }, querySelector: () => null };
const tbody = {
	rows: [row],
	querySelectorAll: () => tbody.rows,
	querySelector: () => row
};
const document = {
	body: { dataset: {} },
	activeElement: null,
	getElementById: id => id === "status-msg" ? status : id === "last-sync" ? sync : null,
	querySelector: selector => selector === "#jobs-table tbody" ? tbody : null,
	querySelectorAll: () => [],
	addEventListener() {}
};
const context = vm.createContext({ document, window: {}, URLSearchParams, clearTimeout,
	setTimeout: () => 1, console: { error() {} } });
for (const file of ["deadline.js", "app.js"]) {
	vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "jobs", "static", file), "utf8"), context);
}
vm.runInContext("applyFilters = () => { filterCalls++; }; sortTrackerRows = () => {}; updateTrackerRowDisplay = () => {}; rebuildRowSearchText = () => {};", context);
context.filterCalls = 0;

function dateInput(field, original) {
	const classes = new Set();
	const input = {
		type: "date", value: original, disabled: false, dataset: { original },
		classList: { add: name => classes.add(name), remove: (...names) => names.forEach(name => classes.delete(name)) },
		closest: () => row, classes
	};
	if (field === "start_date") row.start = input;
	else row.deadline = input;
	return input;
}
row.querySelector = selector => selector === 'input[data-field="start_date"]' ? row.start :
	selector === 'input[data-field="is_there_a_deadline"]' ? row.deadline : null;
function response(data, ok = true, statusCode = 200) {
	return { ok, status: statusCode, json: async () => data };
}
function deferred() {
	let resolve;
	const promise = new Promise(done => { resolve = done; });
	return { promise, resolve };
}
async function run() {
	const start = dateInput("start_date", "2026-01-01");
	const deadline = dateInput("is_there_a_deadline", "2000-01-02");
	context.start = start;
	context.deadline = deadline;
	context.fetch = async () => response({ success: true });
	start.value = "2026-02-01";
	await vm.runInContext('updateField(start, 1, "start_date", start.value)', context);
	assert.strictEqual(start.dataset.original, "2026-02-01");
	assert.strictEqual(start.disabled, false);

	start.value = "";
	context.fetch = async () => response({ success: false, error: "denied" }, false, 500);
	await vm.runInContext('updateField(start, 1, "start_date", start.value)', context);
	assert.strictEqual(start.value, "2026-02-01");
	assert.match(status.textContent, /denied/);
	assert.strictEqual(start.disabled, false);

	deadline.value = "";
	context.fetch = async () => { throw new Error("offline"); };
	await vm.runInContext('updateDeadline(deadline, 1, deadline.value)', context);
	assert.strictEqual(deadline.value, "2000-01-02");
	assert.strictEqual(row.dataset.hasDeadline, "1");
	assert(deadline.classes.has("overdue-deadline"));
	assert(context.filterCalls >= 2);
	assert.match(status.textContent, /offline/);

	deadline.value = "";
	context.fetch = async () => response({ success: true });
	await vm.runInContext('updateDeadline(deadline, 1, deadline.value)', context);
	assert.strictEqual(deadline.dataset.original, "");
	assert.strictEqual(row.dataset.hasDeadline, "0");
	deadline.value = "2000-01-02";
	context.fetch = async () => response({ success: false }, false, 500);
	await vm.runInContext('updateDeadline(deadline, 1, deadline.value)', context);
	assert.strictEqual(deadline.value, "");
	assert.strictEqual(row.dataset.hasDeadline, "0");

	const pending = deferred();
	context.fetch = () => pending.promise;
	deadline.value = "2026-03-04";
	const save = vm.runInContext('updateDeadline(deadline, 1, deadline.value)', context);
	assert.strictEqual(deadline.disabled, true);
	pending.resolve(response({ success: true }));
	await save;
	assert.strictEqual(deadline.dataset.original, "2026-03-04");
	assert.strictEqual(deadline.disabled, false);

	const pendingSave = deferred();
	context.fetch = () => pendingSave.promise;
	deadline.value = "2026-07-01";
	const saving = vm.runInContext('updateDeadline(deadline, 1, deadline.value)', context);
	context.fetch = async () => response({ success: true, rows: [{ sid: 1, start_date: "2026-01-01", is_there_a_deadline: "2026-03-04" }] });
	await vm.runInContext('syncJobsFromServer(false)', context);
	assert.strictEqual(deadline.value, "2026-07-01");
	assert.strictEqual(deadline.dataset.original, "2026-03-04");
	pendingSave.resolve(response({ success: true }));
	await saving;
	assert.strictEqual(deadline.dataset.original, "2026-07-01");

	const lastSuccess = sync.textContent;
	vm.runInContext('pendingDeactivatedSids.add("1")', context);
	context.fetch = async () => response({ success: false, error: "database error" }, false, 500);
	await vm.runInContext('syncJobsFromServer(true)', context);
	assert.strictEqual(sync.textContent, `Refresh failed; ${lastSuccess}. Retry with Refresh.`);
	assert(syncClasses.has("sync-error"));
	assert.match(status.textContent, /Failed to refresh/);
	assert(vm.runInContext('pendingDeactivatedSids.has("1")', context));
	context.fetch = async () => response({ success: true, rows: {} });
	await vm.runInContext('syncJobsFromServer(false)', context);
	assert.strictEqual(sync.textContent, `Refresh failed; ${lastSuccess}. Retry with Refresh.`);
	context.fetch = async () => { throw new Error("offline"); };
	await vm.runInContext('syncJobsFromServer(false)', context);
	assert.match(sync.textContent, /Refresh failed/);

	const job = { sid: 1, start_date: "2026-04-01", is_there_a_deadline: "2026-05-01" };
	context.fetch = async () => response({ success: true, rows: [job] });
	await vm.runInContext('syncJobsFromServer(true)', context);
	assert.match(sync.textContent, /^Updated /);
	assert(!syncClasses.has("sync-error"));
	assert.strictEqual(start.value, "2026-04-01");
	assert.strictEqual(start.dataset.original, "2026-04-01");
	assert.strictEqual(deadline.dataset.original, "2026-05-01");
	assert(!vm.runInContext('pendingDeactivatedSids.has("1")', context));

	const stale = deferred();
	context.fetch = () => stale.promise;
	const refresh = vm.runInContext('syncJobsFromServer(false)', context);
	start.value = "2026-06-01";
	context.fetch = async () => response({ success: true });
	await vm.runInContext('updateField(start, 1, "start_date", start.value)', context);
	stale.resolve(response({ success: true, rows: [job] }));
	await refresh;
	assert.strictEqual(start.value, "2026-06-01");
	assert.strictEqual(start.dataset.original, "2026-06-01");

	const old = deferred();
	context.fetch = () => old.promise;
	const oldRefresh = vm.runInContext('syncJobsFromServer(false)', context);
	context.fetch = async () => response({ success: true, rows: [job] });
	await vm.runInContext('syncJobsFromServer(false)', context);
	old.resolve(response({ success: false }, false, 500));
	await oldRefresh;
	assert.match(sync.textContent, /^Updated /);
	console.log("Active tracker date rollback and refresh reliability checks passed");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
