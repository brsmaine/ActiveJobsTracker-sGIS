function classifyDeadlineInput(inputEl) {
	const val = inputEl.value;
	inputEl.classList.remove("has-deadline", "soon-deadline", "overdue-deadline", "future-deadline");
	const tr = inputEl.closest("tr");
	if (tr) {
		tr.dataset.hasDeadline = val ? "1" : "0";
		tr.dataset.isOverdue = "0";
	}
	if (!val) return;

	inputEl.classList.add("has-deadline");
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const parts = val.split("-").map(Number);
	const due = new Date(parts[0], parts[1] - 1, parts[2]);
	const diffDays = Math.round((due - today) / 86400000);

	if (diffDays < 0) {
		inputEl.classList.add("overdue-deadline");
		if (tr) tr.dataset.isOverdue = "1";
	} else if (diffDays > 14) {
		inputEl.classList.add("future-deadline");
	} else {
		inputEl.classList.add("soon-deadline");
	}
}
