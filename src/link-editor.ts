import {
	Decoration,
	DecorationSet,
	EditorView,
	ViewPlugin,
	ViewUpdate,
	WidgetType,
} from "@codemirror/view";
import { Range } from "@codemirror/state";
import { App, Modal, Notice, Setting } from "obsidian"; // Modal used by EditLinkModal

const LINK_RE = /\[([^\]]*)\]\((https?:\/\/[^)]+)\)/g;

// ── Tooltip singleton ────────────────────────────────────────────────────────

let activeTooltip: HTMLElement | null = null;

function removeActiveTooltip() {
	activeTooltip?.remove();
	activeTooltip = null;
}

// ── Edit modal ───────────────────────────────────────────────────────────────

class EditLinkModal extends Modal {
	private label: string;
	private url: string;

	constructor(
		app: App,
		label: string,
		url: string,
		private onSave: (l: string, u: string) => void,
	) {
		super(app);
		this.label = label;
		this.url = url;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.createEl("h3", { text: "Edit link" });

		new Setting(contentEl).setName("Label").addText((t) =>
			t.setValue(this.label).onChange((v) => {
				this.label = v;
			}),
		);

		new Setting(contentEl).setName("URL").addText((t) => {
			t.setValue(this.url).onChange((v) => {
				this.url = v;
			});
			t.inputEl.style.width = "100%";
		});

		new Setting(contentEl)
			.addButton((b) =>
				b
					.setButtonText("Save")
					.setCta()
					.onClick(() => {
						this.onSave(this.label, this.url);
						this.close();
					}),
			)
			.addButton((b) =>
				b.setButtonText("Cancel").onClick(() => this.close()),
			);
	}

	onClose() {
		this.contentEl.empty();
	}
}

// ── Link widget ──────────────────────────────────────────────────────────────

class LinkWidget extends WidgetType {
	constructor(
		readonly label: string,
		readonly url: string,
		readonly from: number,
		readonly to: number,
		readonly app: App,
	) {
		super();
	}

	eq(other: LinkWidget): boolean {
		return (
			this.label === other.label &&
			this.url === other.url &&
			this.from === other.from
		);
	}

	toDOM(view: EditorView): HTMLElement {
		const wrap = document.createElement("span");
		wrap.className = "lf-link";
		wrap.textContent = this.label || this.url;

		wrap.addEventListener("mouseenter", () => {
			removeActiveTooltip();

			const tooltip = document.createElement("div");
			tooltip.className = "lf-tooltip";
			activeTooltip = tooltip;

			const urlEl = document.createElement("div");
			urlEl.className = "lf-tooltip-url";
			urlEl.textContent = this.url;
			tooltip.appendChild(urlEl);

			const actions = document.createElement("div");
			actions.className = "lf-tooltip-actions";

			const copyBtn = document.createElement("button");
			copyBtn.className = "lf-tooltip-btn";
			copyBtn.textContent = "Copy";
			copyBtn.addEventListener("mousedown", (e) => {
				e.preventDefault();
				e.stopPropagation();
				navigator.clipboard.writeText(this.url);
				new Notice("Link copied");
				removeActiveTooltip();
			});

			const editBtn = document.createElement("button");
			editBtn.className = "lf-tooltip-btn";
			editBtn.textContent = "Edit";
			editBtn.addEventListener("mousedown", (e) => {
				e.preventDefault();
				e.stopPropagation();
				removeActiveTooltip();
				new EditLinkModal(
					this.app,
					this.label,
					this.url,
					(newLabel, newUrl) => {
						view.dispatch({
							changes: {
								from: this.from,
								to: this.to,
								insert: `[${newLabel}](${newUrl})`,
							},
						});
					},
				).open();
			});

			const openBtn = document.createElement("button");
			openBtn.className = "lf-tooltip-btn";
			openBtn.textContent = "Open";
			openBtn.addEventListener("mousedown", (e) => {
				e.preventDefault();
				e.stopPropagation();
				removeActiveTooltip();
				window.open(this.url, "_blank");
			});

			actions.appendChild(openBtn);
			actions.appendChild(copyBtn);
			actions.appendChild(editBtn);
			tooltip.appendChild(actions);
			document.body.appendChild(tooltip);

			// Position below element, flip above if near bottom of viewport
			const rect = wrap.getBoundingClientRect();
			const spaceBelow = window.innerHeight - rect.bottom;
			if (spaceBelow < 100) {
				tooltip.style.bottom = `${window.innerHeight - rect.top + 4}px`;
			} else {
				tooltip.style.top = `${rect.bottom + 4}px`;
			}
			tooltip.style.left = `${Math.min(rect.left, window.innerWidth - 320)}px`;

			const maybeRemove = () => {
				setTimeout(() => {
					if (!wrap.matches(":hover") && !tooltip.matches(":hover")) {
						tooltip.remove();
						if (activeTooltip === tooltip) activeTooltip = null;
					}
				}, 100);
			};
			wrap.addEventListener("mouseleave", maybeRemove);
			tooltip.addEventListener("mouseleave", maybeRemove);
		});

		return wrap;
	}

	// Let the widget handle all its own mouse events; don't pass them to the editor
	ignoreEvent(): boolean {
		return true;
	}
}

// ── ViewPlugin ───────────────────────────────────────────────────────────────

function buildDecorations(view: EditorView, app: App): DecorationSet {
	const decorations: Range<Decoration>[] = [];
	const cursorPos = view.state.selection.main.head;

	for (const { from, to } of view.visibleRanges) {
		const text = view.state.doc.sliceString(from, to);
		LINK_RE.lastIndex = 0;
		let match: RegExpExecArray | null;

		while ((match = LINK_RE.exec(text)) !== null) {
			const start = from + match.index;
			const end = start + match[0].length;

			if (cursorPos > start && cursorPos < end) {
				// Cursor inside: keep raw text but style it so it's visually contained
				decorations.push(
					Decoration.mark({ class: "lf-link-raw" }).range(start, end),
				);
			} else {
				// Cursor outside: replace the raw markdown with a clean widget
				decorations.push(
					Decoration.replace({
						widget: new LinkWidget(
							match[1] ?? "",
							match[2] ?? "",
							start,
							end,
							app,
						),
					}).range(start, end),
				);
			}
		}
	}

	return Decoration.set(decorations, true);
}

export function createLinkEditorExtension(app: App) {
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;

			constructor(view: EditorView) {
				this.decorations = buildDecorations(view, app);
			}

			update(update: ViewUpdate) {
				if (update.docChanged) removeActiveTooltip();
				if (
					update.docChanged ||
					update.selectionSet ||
					update.viewportChanged
				) {
					this.decorations = buildDecorations(update.view, app);
				}
			}

			destroy() {
				removeActiveTooltip();
			}
		},
		{ decorations: (v) => v.decorations },
	);
}
