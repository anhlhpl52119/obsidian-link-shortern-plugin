import {Notice, Plugin, TFile} from 'obsidian';
import {DEFAULT_SETTINGS, BrimLinkPlugin, SampleSettingTab} from "./settings";
import {createLinkEditorExtension} from "./link-editor";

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
					const regex = new RegExp(`(?<!\\()${escaped}(\\S+)`, 'g');
					const next = content.replace(regex, (match, rest) => {
						const label = pattern.label || rest.split(/[/?#]/)[0];
						return `[${label}](${match})`;
					});
					if (next !== content) {
						content = next;
						changed = true;
					}
				}

				if (this.settings.catchAllEnabled) {
					const label = this.settings.catchAllLabel || '*link*';
					const next = content.replace(/(?<!\()https?:\/\/\S+/g, (match) => `[${label}](${match})`);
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
