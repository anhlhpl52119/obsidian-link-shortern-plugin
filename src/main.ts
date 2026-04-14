import {Notice, Plugin, TFile} from 'obsidian';
import {DEFAULT_SETTINGS, BrimLinkPlugin, SampleSettingTab} from "./settings";
import {createLinkEditorExtension} from "./link-editor";

function replaceOutsideCode(content: string, regex: RegExp, replacer: (...args: string[]) => string): string {
	// Split into code and non-code segments, apply replacer only to non-code
	const segments: Array<{text: string; isCode: boolean}> = [];
	const codeRe = /```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`/g;
	let last = 0;
	let m: RegExpExecArray | null;
	while ((m = codeRe.exec(content)) !== null) {
		if (m.index > last) segments.push({text: content.slice(last, m.index), isCode: false});
		segments.push({text: m[0], isCode: true});
		last = m.index + m[0].length;
	}
	if (last < content.length) segments.push({text: content.slice(last), isCode: false});
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return segments.map(seg => seg.isCode ? seg.text : seg.text.replace(regex, replacer as any)).join('');
}

export default class LinkFormatterPlugin extends Plugin {
	settings: BrimLinkPlugin;

	async onload() {
		await this.loadSettings();

		this.addSettingTab(new SampleSettingTab(this.app, this));

		this.registerEditorExtension(createLinkEditorExtension(this.app));

		this.registerDomEvent(document, 'click', (evt: MouseEvent) => {
			if (!this.settings.overrideLinkClick) return;
			const target = evt.target as HTMLElement;
			const link = target.closest('a');
			if (!link) return;
			const href = link.getAttribute('href');
			if (!href || !/^https?:\/\//.test(href)) return;

			evt.preventDefault();
			evt.stopPropagation();

			if (evt.metaKey || evt.ctrlKey) {
				window.open(href, '_blank');
			} else {
				navigator.clipboard.writeText(href);
				new Notice('Link copied to clipboard');
			}
		}, true);

		this.registerEvent(
			this.app.vault.on('modify', async (file) => {
				if (!(file instanceof TFile) || file.extension !== 'md') return;
				let content = await this.app.vault.read(file);
				let changed = false;

				for (const pattern of this.settings.patterns) {
					if (!pattern.enabled || !pattern.urlPrefix) continue;
					const escaped = pattern.urlPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
					// Group 1: angle-bracket form <prefix...rest>; Group 2: bare form prefix...rest
					const regex = new RegExp(`<${escaped}(\\S+?)>|(?<!\\()${escaped}(\\S+)`, 'g');
					const next = replaceOutsideCode(content, regex, (match, rest1, rest2) => {
						const rest = rest1 ?? rest2 ?? '';
						const url = rest1 ? `${pattern.urlPrefix}${rest1}` : match;
						const label = pattern.label || rest.split(/[/?#]/)[0];
						return `[${label}](${url})`;
					});
					if (next !== content) {
						content = next;
						changed = true;
					}
				}

				if (this.settings.catchAllEnabled) {
					const label = this.settings.catchAllLabel || '*link*';
					// Also match <https://...> autolink syntax
					const next = replaceOutsideCode(content, /<https?:\/\/[^>]+>|(?<!\()https?:\/\/\S+/g, (match) => {
						const url = match.startsWith('<') ? match.slice(1, -1) : match;
						return `[${label}](${url})`;
					});
					if (next !== content) {
						content = next;
						changed = true;
					}
				}

				if (changed) {
					await this.app.vault.modify(file, content);
				}
			})
		);
	}

	onunload() {}

	async loadSettings() {
		const saved = (await this.loadData() ?? {}) as Partial<BrimLinkPlugin> & {jiraBaseUrl?: string};
		if (saved.patterns) {
			this.settings = Object.assign({}, DEFAULT_SETTINGS, saved);
		} else {
			// Migrate from old single-jiraBaseUrl format
			const patterns = DEFAULT_SETTINGS.patterns.map(p => ({...p}));
			if (saved.jiraBaseUrl) {
				patterns[0]!.urlPrefix = saved.jiraBaseUrl + '/browse/';
			}
			this.settings = {
				patterns,
				overrideLinkClick: DEFAULT_SETTINGS.overrideLinkClick,
				catchAllEnabled: DEFAULT_SETTINGS.catchAllEnabled,
				catchAllLabel: DEFAULT_SETTINGS.catchAllLabel,
			};
		}
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
