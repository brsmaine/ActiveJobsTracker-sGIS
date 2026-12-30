const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const listeners = {};
const tbody = {
	rows: [],
	addEventListener(name, callback) { listeners[name] = callback; },
	contains(row) { return this.rows.includes(row); },
	querySelectorAll() { return this.rows.filter(row => row.classes.has("row-selected")); }
};
function makeRow(sid) {
	const row = { dataset: { sid }, classes: new Set(), closest: () => tbody };
	row.classList = {
		add: name => row.classes.add(name),
		remove: name => row.classes.delete(name)
	};
	row.scrollIntoView = options => { row.scrollOptions = options; };
	return row;
}
const first = makeRow("1");
const second = makeRow("2");
tbody.rows.push(first, second);
const status = { className: "", textContent: "" };
const document = {
	body: { dataset: {} },
	querySelector: selector => selector === "#jobs-table tbody" ? tbody : null,
	querySelectorAll: selector => selector === "#jobs-table tbody tr" ? tbody.rows : [],
	getElementById: id => id === "status-msg" ? status : null,
	addEventListener() {}
};
const window = { location: { search: "" } };
const context = vm.createContext({ document, window, URLSearchParams, clearTimeout, console });
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "jobs", "static", "app.js"), "utf8"), context);
vm.runInContext("initRowSelection()", context);

listeners.click({ target: { closest: () => first } });
assert(first.classes.has("row-selected"));
assert.strictEqual(vm.runInContext("selectedRowSid", context), "1");
listeners.focusin({ target: { closest: () => second } });
assert(!first.classes.has("row-selected"));
assert(second.classes.has("row-selected"));
assert.strictEqual(vm.runInContext("selectedRowSid", context), "2");
listeners.click({ target: { closest: () => null } });
assert(second.classes.has("row-selected"));

vm.runInContext("selectLinkedJob()", context);
assert(second.classes.has("row-selected"));
window.location.search = "?job=1";
vm.runInContext("selectLinkedJob()", context);
assert(first.classes.has("row-selected"));
assert(!second.classes.has("row-selected"));
assert.strictEqual(vm.runInContext("selectedRowSid", context), "1");
assert.strictEqual(first.scrollOptions.block, "center");
assert.strictEqual(first.scrollOptions.inline, "nearest");
window.location.search = "?job=99";
vm.runInContext("selectLinkedJob()", context);
assert.strictEqual(status.className, "visible error-toast");
assert.match(status.textContent, /not available/);
assert(first.classes.has("row-selected"));
const link = {};
const cells = Array.from({ length: 8 }, () => ({ textContent: "" }));
const badge = { textContent: "", dataset: {} };
cells[0].querySelector = () => link;
cells[1].querySelector = () => badge;
context.testRow = { children: cells };
context.testJob = { sid: 42, job_no: "123", priority: 0, primary_contact: "Contact", folder_name: "Folder A", client_name: "Different client", rev_no: "R", locus_addr: "Address", town: "Town" };
vm.runInContext("updateTrackerRowDisplay(testRow, testJob)", context);
assert.strictEqual(link.href, "priority?job=42");
assert.strictEqual(new URL(link.href, "http://example.test/jobs.dev/").href, "http://example.test/jobs.dev/priority?job=42");
assert.strictEqual(link.textContent, "123");
assert.strictEqual(badge.textContent, "0");
assert.strictEqual(badge.dataset.level, "");
assert.strictEqual(cells[2].textContent, "Folder A");
assert.strictEqual(cells[4].textContent, "R");
assert.strictEqual(cells[5].textContent, "Contact");
assert.strictEqual(cells[6].textContent, "Address");
assert.strictEqual(cells[7].textContent, "Town");
context.testRow.dataset = {};
context.testRow.querySelector = selector => selector === ".job-col" ? { textContent: "123" } : selector === ".client-col" ? cells[5] : selector === ".folder-col" ? cells[2] : null;
vm.runInContext("rebuildRowSearchText(testRow)", context);
assert.strictEqual(context.testRow.dataset.search, "123 Contact R Folder A Address Town");
context.testJob.priority = 1;
vm.runInContext("updateTrackerRowDisplay(testRow, testJob)", context);
assert.strictEqual(badge.textContent, "1");
assert.strictEqual(badge.dataset.level, "1");
context.testJob.priority = 20;
vm.runInContext("updateTrackerRowDisplay(testRow, testJob)", context);
assert.strictEqual(badge.dataset.level, "20");
context.testJob.priority = null;
vm.runInContext("updateTrackerRowDisplay(testRow, testJob)", context);
assert.strictEqual(badge.textContent, "");
assert.strictEqual(badge.dataset.level, "");

function sortingRow(sid, priority, jobNo) {
	const row = makeRow(sid);
	row.children = [jobNo, priority].map(value => ({ textContent: value, querySelector: () => null }));
	return row;
}
const priorityRows = [sortingRow("a", "", "10"), sortingRow("b", "10", "2"),
	sortingRow("c", "1", "3"), sortingRow("d", "0", "4"), sortingRow("e", "2", "1")];
tbody.rows = priorityRows;
priorityRows[2].classList.add("row-selected");
tbody.querySelectorAll = selector => selector === "tr" ? tbody.rows : tbody.rows.filter(row => row.classes.has("row-selected"));
document.createDocumentFragment = () => ({ rows: [], appendChild(row) { this.rows.push(row); } });
tbody.appendChild = fragment => { tbody.rows = fragment.rows; };
vm.runInContext("sortTrackerRows()", context);
assert.strictEqual(tbody.rows.map(row => row.dataset.sid).join(","), "c,e,b,d,a");
assert(priorityRows[2].classes.has("row-selected"));
vm.runInContext("sortAsc = false; sortTrackerRows()", context);
assert.strictEqual(tbody.rows.map(row => row.dataset.sid).join(","), "b,e,c,d,a");
priorityRows[1].children[1].textContent = "1";
vm.runInContext("sortAsc = true; sortTrackerRows()", context);
assert.strictEqual(tbody.rows.map(row => row.dataset.sid).join(","), "b,c,e,d,a");
vm.runInContext("currentSortCol = 0; sortTrackerRows()", context);
assert.strictEqual(tbody.rows.map(row => row.dataset.sid).join(","), "e,b,c,d,a");
console.log("Active tracker selection, navigation, refresh and sorting checks passed");
