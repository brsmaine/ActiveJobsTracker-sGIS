const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

class Element {
	constructor() {
		this.listeners = {};
		this.dataset = {};
		this.attributes = {};
		this.classes = new Set();
		this.classList = {
			add: (...names) => names.forEach(name => this.classes.add(name)),
			remove: (...names) => names.forEach(name => this.classes.delete(name)),
			toggle: (name, force) => force ? this.classes.add(name) : this.classes.delete(name)
		};
	}
	addEventListener(name, callback) { this.listeners[name] = callback; }
	setAttribute(name, value) { this.attributes[name] = value; }
	removeAttribute(name) { delete this.attributes[name]; }
	closest(selector) { return selector === "th" ? this.header : this.row; }
}

const tbody = new Element();
tbody.rows = [];
tbody.contains = row => tbody.rows.includes(row);
tbody.querySelectorAll = () => tbody.rows.filter(row => row.classes.has("row-selected"));
tbody.appendChild = row => {
	tbody.rows.splice(tbody.rows.indexOf(row), 1);
	tbody.rows.push(row);
};

const buttons = Array.from({ length: 6 }, (_, index) => {
	const button = new Element();
	button.dataset.sortColumn = String(index);
	button.header = new Element();
	return button;
});
const table = {
	querySelector: () => tbody,
	querySelectorAll: selector => selector === ".sort-button" ? buttons : buttons.map(button => button.header)
};

function makeRow(job, priority, status, client, folder, notes) {
	const row = new Element();
	row.row = row;
	row.dataset.sid = job;
	row.scrollIntoView = options => { row.scrollOptions = options; };
	const select = new Element();
	select.dataset.original = priority;
	select.dataset.level = Number(priority) >= 1 && Number(priority) <= 20 ? priority : "";
	select.dataset.sid = job;
	select.value = priority;
	const message = { textContent: "" };
	select.parentElement = { querySelector: () => message };
	select.querySelector = () => null;
	select.row = row;
	const noteButton = new Element();
	noteButton.dataset.notes = JSON.stringify(notes);
	noteButton.dataset.jobNo = job;
	noteButton.row = row;
	row.select = select;
	row.noteButton = noteButton;
	row.cells = [
		{ textContent: job, dataset: {} },
		{ querySelector: () => select },
		{ textContent: status || "—", dataset: { sortValue: status },
			querySelector: () => status ? { textContent: status.toUpperCase() } : null },
		{ textContent: folder, dataset: {} },
		{ textContent: client, dataset: {} },
		{ querySelector: () => noteButton }
	];
	return row;
}

const rowA = makeRow("10", "", "", "Zulu", "", "");
const rowB = makeRow("2", "1", "cad", "Alpha", "Folder 10", "Zebra");
const rowC = makeRow("3", "10", "field", "Beta", "Folder 2", "Apple");
tbody.rows.push(rowA, rowB, rowC);
const elements = {};
for (const id of ["notes-dialog", "notes-form", "notes-text", "new-note", "notes-title", "notes-error", "notes-status", "notes-close", "notes-save"]) {
	elements[id] = new Element();
}
elements["notes-dialog"].close = () => { elements["notes-dialog"].open = false; };
elements["notes-dialog"].showModal = () => { elements["notes-dialog"].open = true; };
elements["notes-text"].readOnly = true;
elements["new-note"].focus = () => {};
let response = { ok: true, status: 200, json: async () => ({ success: true }) };
let lastRequest;
let confirmDiscard = false;
let now = 1800000000000;
let refreshRecency;
const document = {
	body: { dataset: { serverTime: String(now / 1000) } },
	getElementById: id => id === "priority-table" ? table : elements[id],
	querySelectorAll: selector => {
		if (selector === ".priority-select") return tbody.rows.map(row => row.select);
		if (selector === ".notes-button") return tbody.rows.map(row => row.noteButton);
		return [];
	}
};
const context = vm.createContext({
	document, fetch: async (url, options) => { lastRequest = { url, body: JSON.parse(options.body) }; return response; },
	window: { location: { search: "?job=10" }, confirm: () => confirmDiscard }, URLSearchParams, console,
	Date: { now: () => now }, setInterval: callback => { refreshRecency = callback; }
});
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "jobs", "static", "priority.js"), "utf8"), context);
const jobs = () => tbody.rows.map(row => row.cells[0].textContent).join(",");

async function run() {
	assert.strictEqual(jobs(), "2,3,10");
	assert.strictEqual(buttons[1].header.attributes["aria-sort"], "ascending");
	assert.strictEqual(rowA.noteButton.dataset.recency, "empty");
	assert.strictEqual(rowB.noteButton.dataset.recency, "unknown");
	rowB.noteButton.dataset.noteTimestamp = String((now - 86400000 + 1) / 1000);
	refreshRecency();
	assert.strictEqual(rowB.noteButton.dataset.recency, "fresh");
	now += 1;
	refreshRecency();
	assert.strictEqual(rowB.noteButton.dataset.recency, "recent");
	now += 6 * 86400000 - 1;
	refreshRecency();
	assert.strictEqual(rowB.noteButton.dataset.recency, "recent");
	now += 1;
	refreshRecency();
	assert.strictEqual(rowB.noteButton.dataset.recency, "older");
	rowB.noteButton.dataset.noteTimestamp = String((now + 1000) / 1000);
	refreshRecency();
	assert.strictEqual(rowB.noteButton.dataset.recency, "unknown");
	assert(rowA.classes.has("row-selected"));
	assert.strictEqual(rowA.scrollOptions.block, "center");
	tbody.listeners.click({ target: rowB.select });
	assert(rowB.classes.has("row-selected"));
	tbody.listeners.focusin({ target: rowA.select });
	assert(rowA.classes.has("row-selected"));
	assert(!rowB.classes.has("row-selected"));

	buttons[0].listeners.click();
	assert.strictEqual(jobs(), "2,3,10");
	assert.strictEqual(buttons[0].header.attributes["aria-sort"], "ascending");
	buttons[0].listeners.click();
	assert.strictEqual(jobs(), "10,3,2");
	assert.strictEqual(buttons[0].header.attributes["aria-sort"], "descending");
	assert(rowA.classes.has("row-selected"));

	buttons[1].listeners.click();
	assert.strictEqual(jobs(), "2,3,10");
	assert.strictEqual(buttons[0].header.attributes["aria-sort"], undefined);
	buttons[1].listeners.click();
	assert.strictEqual(jobs(), "3,2,10");
	rowB.select.value = "5";
	await rowB.select.listeners.change();
	assert.strictEqual(rowB.select.dataset.original, "5");
	assert.strictEqual(rowB.select.dataset.level, "5");
	assert.strictEqual(jobs(), "3,2,10");
	rowB.select.value = "1";
	response = { ok: false, status: 500, json: async () => ({ success: false, error: "failure" }) };
	await rowB.select.listeners.change();
	assert.strictEqual(rowB.select.value, "5");
	assert.strictEqual(rowB.select.dataset.level, "5");
	assert.strictEqual(jobs(), "3,2,10");
	response = { ok: true, status: 200, json: async () => ({ success: true }) };
	rowC.select.value = "1";
	await rowC.select.listeners.change();
	assert.strictEqual(jobs(), "2,3,10");
	rowA.select.value = "20";
	await rowA.select.listeners.change();
	assert.strictEqual(rowA.select.dataset.level, "20");
	assert.strictEqual(jobs(), "10,2,3");
	rowA.select.value = "";
	await rowA.select.listeners.change();
	assert.strictEqual(rowA.select.dataset.level, "");
	assert.strictEqual(jobs(), "2,3,10");

	buttons[2].listeners.click();
	assert.strictEqual(jobs(), "2,3,10");
	buttons[3].listeners.click();
	assert.strictEqual(jobs(), "3,2,10");
	buttons[3].listeners.click();
	assert.strictEqual(jobs(), "2,3,10");
	buttons[4].listeners.click();
	assert.strictEqual(jobs(), "2,3,10");
	rowB.noteButton.dataset.noteTimestamp = String((now - 10 * 86400000) / 1000);
	rowC.noteButton.dataset.noteTimestamp = String((now - 2 * 86400000) / 1000);
	const undated = makeRow("4", "", "", "", "", "Legacy note");
	const invalid = makeRow("5", "", "", "", "", "Invalid timestamp");
	invalid.noteButton.dataset.noteTimestamp = "invalid";
	tbody.rows.push(undated, invalid);
	buttons[5].listeners.click();
	assert.strictEqual(jobs(), "3,2,10,4,5");
	assert.strictEqual(buttons[5].header.attributes["aria-sort"], "descending");
	buttons[5].listeners.click();
	assert.strictEqual(jobs(), "2,3,10,4,5");
	assert.strictEqual(buttons[5].header.attributes["aria-sort"], "ascending");
	tbody.rows.splice(tbody.rows.indexOf(undated), 1);
	tbody.rows.splice(tbody.rows.indexOf(invalid), 1);

	rowB.noteButton.dataset.sid = "2";
	rowB.noteButton.listeners.click();
	assert.strictEqual(elements["notes-dialog"].open, true);
	assert.strictEqual(elements["notes-text"].value, "Zebra");
	elements["new-note"].value = "First";
	response = { ok: true, status: 200, json: async () => ({ success: true, notes: "[time] First\n\nZebra", note_timestamp: now / 1000, server_time: now / 1000 }) };
	await elements["notes-form"].listeners.submit({ preventDefault() {} });
	assert.strictEqual(lastRequest.body.original, "Zebra");
	assert.strictEqual(elements["notes-dialog"].open, true);
	assert.strictEqual(elements["notes-text"].value, "[time] First\n\nZebra");
	assert.strictEqual(elements["notes-text"].readOnly, true);
	assert.strictEqual(elements["new-note"].readOnly, false);
	assert.strictEqual(elements["new-note"].value, "");
	assert.strictEqual(elements["notes-status"].textContent, "Saved");
	assert.strictEqual(jobs(), "3,2,10");

	elements["new-note"].value = "Second";
	response = { ok: false, status: 500, json: async () => ({ success: false, error: "failure" }) };
	await elements["notes-form"].listeners.submit({ preventDefault() {} });
	assert.strictEqual(elements["new-note"].value, "Second");
	assert.strictEqual(elements["notes-dialog"].open, true);
	assert.strictEqual(elements["notes-text"].readOnly, true);
	assert.strictEqual(elements["new-note"].readOnly, false);
	assert.match(elements["notes-error"].textContent, /failure/);
	response = { ok: true, status: 200, json: async () => ({ success: true, notes: "[time] Second\n\n[time] First\n\nZebra", note_timestamp: now / 1000, server_time: now / 1000 }) };
	await elements["notes-form"].listeners.submit({ preventDefault() {} });
	assert.strictEqual(lastRequest.body.original, "[time] First\n\nZebra");
	assert.strictEqual(elements["notes-text"].value, "[time] Second\n\n[time] First\n\nZebra");
	assert.strictEqual(elements["new-note"].value, "");
	elements["new-note"].value = "Unsaved";
	elements["notes-close"].listeners.click();
	assert.strictEqual(elements["notes-dialog"].open, true);
	confirmDiscard = true;
	elements["notes-close"].listeners.click();
	assert.strictEqual(elements["notes-dialog"].open, false);

	rowA.noteButton.dataset.sid = "10";
	rowA.noteButton.listeners.click();
	assert.strictEqual(rowA.noteButton.dataset.recency, "empty");
	elements["new-note"].value = "First note";
	response = { ok: false, status: 500, json: async () => ({ success: false, error: "failure" }) };
	await elements["notes-form"].listeners.submit({ preventDefault() {} });
	assert.strictEqual(rowA.noteButton.dataset.recency, "empty");
	response = { ok: true, status: 200, json: async () => ({ success: true, notes: "[time] First note", note_timestamp: now / 1000, server_time: now / 1000 }) };
	await elements["notes-form"].listeners.submit({ preventDefault() {} });
	assert.strictEqual(rowA.noteButton.dataset.recency, "fresh");
	assert.strictEqual(rowA.noteButton.attributes["aria-label"], "Notes for job 10: fresh notes, less than 24 hours old");
	response = { ok: true, status: 200, json: async () => ({ success: true, notes: "  ", note_timestamp: null, server_time: now / 1000 }) };
	await elements["notes-form"].listeners.submit({ preventDefault() {} });
	assert.strictEqual(rowA.noteButton.dataset.recency, "empty");
	assert.strictEqual(rowA.noteButton.attributes["aria-label"], "Notes for job 10: no notes");

	elements["linked-job-error"] = new Element();
	vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "jobs", "static", "priority.js"), "utf8"), {
		document, fetch: async () => response,
		window: { location: { search: "?job=999" }, confirm: () => true }, URLSearchParams, console,
		Date: { now: () => now }, setInterval: () => {}
	});
	assert.strictEqual(elements["linked-job-error"].hidden, false);
	assert.match(elements["linked-job-error"].textContent, /not available/);
	console.log("Priority UI selection, sorting, and notes save/close checks passed");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
