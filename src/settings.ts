import {App, PluginSettingTab, Setting} from "obsidian";
import MyPlugin from "./main";

export interface LinkPattern {
	urlPrefix: string;
	label: string;    // static label; empty = extract first path segment after prefix
	enabled: boolean;
}

export interface BrimLinkPlugin {
	patterns: LinkPattern[];
	overrideLinkClick: boolean;
	catchAllEnabled: boolean;
	catchAllLabel: string;
}

export const DEFAULT_SETTINGS: BrimLinkPlugin = {
	overrideLinkClick: true,
	catchAllEnabled: true,
	catchAllLabel: '*link*',
	patterns: [
		{ urlPrefix: 'https://jira.smilegate.net/browse/', label: '', enabled: true },
		{ urlPrefix: 'https://www.figma.com/design/', label: 'Figma link', enabled: true },
		{ urlPrefix: 'https://sgp-internal.slack.com/archives/', label: 'Slack thread', enabled: true },
	]
}

export class SampleSettingTab extends PluginSettingTab {
	plugin: MyPlugin;

	constructor(app: App, plugin: MyPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const {containerEl} = this;
		containerEl.empty();

		containerEl.createEl('h2', {text: 'Link Formatter'});

		new Setting(containerEl)
			.setName('Override link click behavior')
			.setDesc('Click copies link to clipboard. Cmd/Ctrl+click opens in browser.')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.overrideLinkClick)
				.onChange(async (value) => {
					this.plugin.settings.overrideLinkClick = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Catch unhandled links')
			.setDesc('Any bare URL not matched by a pattern below will be formatted using this label.')
			.addText(text => text
				.setPlaceholder('*link*')
				.setValue(this.plugin.settings.catchAllLabel)
				.onChange(async (value) => {
					this.plugin.settings.catchAllLabel = value;
					await this.plugin.saveSettings();
				}))
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.catchAllEnabled)
				.onChange(async (value) => {
					this.plugin.settings.catchAllEnabled = value;
					await this.plugin.saveSettings();
				}));

		containerEl.createEl('h3', {text: 'URL patterns'});
		containerEl.createEl('p', {
			text: 'Bare URLs matching a prefix are auto-formatted as markdown links on save. Leave Label empty to use the first path segment after the prefix (e.g. Jira ticket ID).',
			cls: 'setting-item-description'
		});

		this.plugin.settings.patterns.forEach((pattern, index) => {
			const patterns = this.plugin.settings.patterns;
			new Setting(containerEl)
				.setName(`Pattern ${index + 1}`)
				.addText(text => text
					.setPlaceholder('URL prefix')
					.setValue(pattern.urlPrefix)
					.onChange(async (value) => {
						pattern.urlPrefix = value;
						await this.plugin.saveSettings();
					}))
				.addText(text => text
					.setPlaceholder('Label (empty = from URL)')
					.setValue(pattern.label)
					.onChange(async (value) => {
						pattern.label = value;
						await this.plugin.saveSettings();
					}))
				.addToggle(toggle => toggle
					.setValue(pattern.enabled)
					.onChange(async (value) => {
						pattern.enabled = value;
						await this.plugin.saveSettings();
					}))
				.addExtraButton(btn => btn
					.setIcon('trash')
					.setTooltip('Delete pattern')
					.onClick(async () => {
						patterns.splice(index, 1);
						await this.plugin.saveSettings();
						this.display();
					}));
		});

		new Setting(containerEl)
			.addButton(btn => btn
				.setButtonText('Add pattern')
				.setCta()
				.onClick(async () => {
					this.plugin.settings.patterns.push({urlPrefix: '', label: '', enabled: true});
					await this.plugin.saveSettings();
					this.display();
				}));
	}
}
