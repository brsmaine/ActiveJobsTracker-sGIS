const notesDialog = document.getElementById("notes-dialog");
const notesForm = document.getElementById("notes-form");
const notesText = document.getElementById("notes-text");
const newNote = document.getElementById("new-note");
const notesTitle = document.getElementById("notes-title");
const notesError = document.getElementById("notes-error");
const notesStatus = document.getElementById("notes-status");
const notesClose = document.getElementById("notes-close");
const notesSave = document.getElementById("notes-save");
let currentNotesButton = null;
let notesSaving = false;
const priorityTable = document.getElementById("priority-table");
let sortColumn = 1;
let sortAscending = true;
let invoicingFilterMode = "all";
const dbName = document.body.dataset.dbName || "";
let serverClock = Number(document.body.dataset.serverTime) * 1000;
let clockReference = Date.now();
const noteRecencyLabels = {
	empty: "no notes",
	unknown: "note age unknown",
	older: "older notes, 7 days or more",
	recent: "recent notes, 1 to 7 days old",
	fresh: "fresh notes, less than 24 hours old"
};

function updateNotesRecency(button) {
	const notes = JSON.parse(button.dataset.notes);
	const timestamp = button.dataset.noteTimestamp;
	let recency = "empty";
	if (notes.trim()) {
		recency = "unknown";
		if (timestamp && Number.isFinite(Number(timestamp)) && serverClock) {
			const age = serverClock + (Date.now() - clockReference) - Number(timestamp) * 1000;
			if (age >= 0) recency = age < 86400000 ? "fresh" : age < 604800000 ? "recent" : "older";
		}
	}
	button.dataset.recency = recency;
	const description = noteRecencyLabels[recency];
	button.setAttribute("aria-label", `Notes for job ${button.dataset.jobNo}: ${description}`);
	button.setAttribute("title", description);
}

function toggleInvoicingFilter() {
	const modes = ["all", "hide", "only"];
	invoicingFilterMode = modes[(modes.indexOf(invoicingFilterMode) + 1) % modes.length];

	const button = document.getElementById("invoicing-filter-btn");
	const labels = {
		all: "Hide Invoicing",
		only: "Show All",
		hide: "Invoicing ONLY"
	};
	const headings = {
		all: "Priority Jobs - All Active",
		only: "Priority Jobs - Invoicing ONLY",
		hide: "Priority Jobs - NO INVOICING"
	};
	document.getElementById("priority-heading").textContent = headings[invoicingFilterMode];
	button.textContent = labels[invoicingFilterMode];
	button.classList.toggle("active", invoicingFilterMode !== "all");
	button.setAttribute("aria-pressed", String(invoicingFilterMode !== "all"));
	button.title = invoicingFilterMode === "only"
		? "Showing only invoicing-highlighted jobs; click to show all jobs"
		: invoicingFilterMode === "hide"
			? "Hiding invoicing-highlighted jobs; click to show only invoicing-highlighted jobs"
			: "Showing all jobs; click to hide invoicing-highlighted jobs";

	if (!priorityTable) return;
	priorityTable.querySelectorAll("tbody tr").forEach(row => {
		const invoicingHighlighted = row.cells[2].dataset.sortValue === "invoicing";
		row.style.display = invoicingFilterMode === "only"
			? (invoicingHighlighted ? "" : "none")
			: invoicingFilterMode === "hide" && invoicingHighlighted ? "none" : "";
	});
	updatePriorityRowCounter();
}

function updatePriorityRowCounter() {
	const counter = document.getElementById("priority-row-counter");
	if (!counter || !priorityTable) return;

	const rows = Array.from(priorityTable.querySelectorAll("tbody tr"));
	const visibleCount = rows.filter(row => row.style.display !== "none").length;
	counter.innerHTML = `Showing ${visibleCount} of ${rows.length} active jobs &bull; ${dbName}`;
}

function sortPriorityRows() {
	if (!priorityTable || sortColumn === null) return;
	const tbody = priorityTable.querySelector("tbody");
	const rows = Array.from(tbody.rows);
	const valueFor = row => {
		const cell = row.cells[sortColumn];
		if (sortColumn === 1) return cell.querySelector("select").value;
		if (sortColumn === 2) return cell.querySelector(".status-badge")?.textContent.trim() || "";
		if (sortColumn === 5) return cell.querySelector(".notes-button").dataset.noteTimestamp || "";
		if (sortColumn === 6) return cell.querySelector('input[type="date"]').value;
		return cell.textContent.trim();
	};
	rows.sort((a, b) => {
		const left = valueFor(a);
		const right = valueFor(b);
		if (sortColumn === 5) {
			const leftValid = left !== "" && Number.isFinite(Number(left));
			const rightValid = right !== "" && Number.isFinite(Number(right));
			if (!leftValid || !rightValid) return leftValid ? -1 : rightValid ? 1 : 0;
			const comparison = Number(left) - Number(right);
			return sortAscending ? comparison : -comparison;
		}
		if (!left || !right) return left ? -1 : right ? 1 : 0;
		let comparison;
		if (sortColumn === 1) {
			const leftPriority = Number(left);
			const rightPriority = Number(right);
			const leftGroup = leftPriority >= 1 && leftPriority <= 20 ? 0 : 1;
			const rightGroup = rightPriority >= 1 && rightPriority <= 20 ? 0 : 1;
			if (leftGroup !== rightGroup) return leftGroup - rightGroup;
			comparison = leftPriority - rightPriority;
		} else {
			comparison = left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
		}
		return sortAscending ? comparison : -comparison;
	});
	rows.forEach(row => tbody.appendChild(row));
}

if (priorityTable) {
	const tbody = priorityTable.querySelector("tbody");
	const selectRow = event => {
		const row = event.target.closest("tr");
		if (!row || !tbody.contains(row)) return;
		tbody.querySelectorAll("tr.row-selected").forEach(selected => selected.classList.remove("row-selected"));
		row.classList.add("row-selected");
	};
	tbody.addEventListener("click", selectRow);
	tbody.addEventListener("focusin", selectRow);
	const sortButtons = priorityTable.querySelectorAll(".sort-button");
	sortButtons.forEach(button => {
		button.addEventListener("click", () => {
			const column = Number(button.dataset.sortColumn);
			sortAscending = sortColumn === column ? !sortAscending : column !== 5;
			sortColumn = column;
			priorityTable.querySelectorAll("thead th").forEach(header => {
				header.classList.remove("sort-asc", "sort-desc");
				header.removeAttribute("aria-sort");
			});
			const header = button.closest("th");
			header.classList.add(sortAscending ? "sort-asc" : "sort-desc");
			header.setAttribute("aria-sort", sortAscending ? "ascending" : "descending");
			sortPriorityRows();
		});
	});
	const priorityButton = Array.from(sortButtons).find(button => Number(button.dataset.sortColumn) === sortColumn);
	if (priorityButton) {
		const header = priorityButton.closest("th");
		header.classList.add("sort-asc");
		header.setAttribute("aria-sort", "ascending");
		sortPriorityRows();
	}
}

const linkedJobId = new URLSearchParams(window.location.search).get("job");
if (linkedJobId !== null) {
	const linkedRow = priorityTable && Array.from(priorityTable.querySelector("tbody").rows)
		.find(row => row.dataset.sid === linkedJobId);
	if (linkedRow) {
		linkedRow.classList.add("row-selected");
		linkedRow.scrollIntoView({ block: "center", inline: "nearest" });
	} else {
		const error = document.getElementById("linked-job-error");
		error.textContent = "The linked job is not available on the Priority page.";
		error.hidden = false;
	}
}

document.querySelectorAll(".priority-select").forEach(select => {
	select.addEventListener("change", async () => {
		const message = select.parentElement.querySelector(".priority-message");
		const value = select.value === "" ? null : Number(select.value);
		const original = select.dataset.original === "" ? null : Number(select.dataset.original);
		if (value === original) return;
		select.disabled = true;
		message.textContent = "Saving...";
		let conflicted = false;
		try {
			const response = await fetch("priority/update", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ sid: select.dataset.sid, value, original })
			});
			const result = await response.json();
			if (!response.ok || !result.success) {
				conflicted = response.status === 409;
				throw new Error(result.error || `Save failed (HTTP ${response.status})`);
			}
			select.dataset.original = select.value;
			select.dataset.level = select.value;
			const oldOption = select.querySelector("option[data-legacy]");
			if (oldOption) oldOption.remove();
			message.textContent = "Saved";
			if (sortColumn === 1) sortPriorityRows();
		} catch (error) {
			select.value = select.dataset.original;
			message.textContent = `Unable to save: ${error.message}`;
		} finally {
			select.disabled = conflicted;
		}
	});
});

document.querySelectorAll('input[data-field="is_there_a_deadline"]').forEach(input => {
	classifyDeadlineInput(input);
	input.addEventListener("change", async () => {
		if (input.value === input.dataset.original) return;
		const message = input.parentElement.querySelector(".priority-message");
		const value = input.value;
		input.disabled = true;
		message.textContent = "Saving...";
		classifyDeadlineInput(input);
		try {
			const response = await fetch("update", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					sid: input.closest("tr").dataset.sid,
					field: "is_there_a_deadline",
					value
				})
			});
			const result = await response.json();
			if (!response.ok || !result.success) {
				throw new Error(result.error || `Save failed (HTTP ${response.status})`);
			}
			input.dataset.original = value;
			message.textContent = "Saved";
			if (sortColumn === 6) sortPriorityRows();
		} catch (error) {
			input.value = input.dataset.original;
			classifyDeadlineInput(input);
			message.textContent = `Unable to save deadline: ${error.message}`;
		} finally {
			input.disabled = false;
		}
	});
});

const notesButtons = document.querySelectorAll(".notes-button");
notesButtons.forEach(button => {
	updateNotesRecency(button);
	button.addEventListener("click", () => {
		currentNotesButton = button;
		notesTitle.textContent = `Notes for job ${button.dataset.jobNo}`;
		notesText.value = JSON.parse(button.dataset.notes);
		newNote.value = "";
		notesError.hidden = true;
		notesStatus.textContent = "";
		notesDialog.showModal();
		newNote.focus();
	});
});
setInterval(() => notesButtons.forEach(updateNotesRecency), 60000);

function closeNotes() {
	const original = JSON.parse(currentNotesButton.dataset.notes);
	if ((notesText.value !== original || newNote.value.trim()) &&
		!window.confirm("Discard unsaved changes to notes?")) return false;
	notesDialog.close();
	return true;
}

notesClose.addEventListener("click", closeNotes);
notesDialog.addEventListener("cancel", event => {
	event.preventDefault();
	if (!notesSaving) closeNotes();
});

notesForm.addEventListener("submit", async event => {
	event.preventDefault();
	if (notesSaving || !currentNotesButton) return;

	notesSaving = true;
	notesSave.disabled = true;
	notesClose.disabled = true;
	newNote.readOnly = true;
	notesError.hidden = true;
	notesStatus.textContent = "Saving...";
	try {
		const response = await fetch("notes", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				sid: currentNotesButton.dataset.sid,
				original: JSON.parse(currentNotesButton.dataset.notes),
				existing: notesText.value,
				new_note: newNote.value
			})
		});
		const result = await response.json();
		if (!response.ok || !result.success) {
			throw new Error(result.error || `Save failed (HTTP ${response.status})`);
		}
		currentNotesButton.dataset.notes = JSON.stringify(result.notes);
		currentNotesButton.dataset.noteTimestamp = result.note_timestamp == null ? "" : String(result.note_timestamp);
		serverClock = result.server_time * 1000;
		clockReference = Date.now();
		notesButtons.forEach(updateNotesRecency);
		notesText.value = result.notes;
		newNote.value = "";
		notesStatus.textContent = "Saved";
		if (sortColumn === 5) sortPriorityRows();
	} catch (error) {
		notesStatus.textContent = "";
		notesError.textContent = `Unable to save notes: ${error.message}`;
		notesError.hidden = false;
	} finally {
		notesSaving = false;
		notesSave.disabled = false;
		notesClose.disabled = false;
		newNote.readOnly = false;
	}
});
