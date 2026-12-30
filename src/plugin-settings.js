import { Notice, PluginSettingTab, Platform } from "obsidian";
import { DEFAULT_THOUGHT_COLOR, SHAPE_COLORS } from "./appearance.js";
export class BoardSettings extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  getSettingDefinitions() {
    return [
      {
        name: "Character counter",
        desc: "Show a soft character target while editing; typing is never blocked.",
        control: { type: "toggle", key: "counterEnabled", defaultValue: false },
      },
      {
        name: "Character target",
        desc: "A personal writing target from 1 to 10000 characters.",
        control: { type: "text", key: "characterTarget", defaultValue: "280" },
      },
      {
        name: "Color palette",
        desc: "Styles board controls and selections in both modes. Box and background choices stay independent.",
        control: {
          type: "dropdown",
          key: "palette",
          defaultValue: "studio",
          options: {
            studio: "Teenage Engineering",
            bucks: "OSU Bucks",
            michigan: "Michigan",
          },
        },
      },
      {
        name: "Board theme",
        control: {
          type: "dropdown",
          key: "theme",
          defaultValue: "system",
          options: { system: "System", light: "Light", dark: "Dark" },
        },
      },
      {
        name: "Snap to grid",
        control: { type: "toggle", key: "snap", defaultValue: true },
      },
      {
        name: "Default box color",
        desc: "Used for new boxes and new connected ideas. Existing boxes keep their colors.",
        control: {
          type: "dropdown",
          key: "defaultBoxColor",
          defaultValue: DEFAULT_THOUGHT_COLOR.fill,
          options: Object.fromEntries(
            SHAPE_COLORS.map(([fill], index) => [
              fill,
              [
                "White",
                "Warm white",
                "Gray",
                "Orange",
                "Mint",
                "Yellow",
                "Pink",
                "Blue",
              ][index],
            ]),
          ),
        },
      },
      {
        name: "Dark background",
        control: {
          type: "dropdown",
          key: "darkBackground",
          defaultValue: "#1c1c1e",
          options: {
            [this.plugin.settings.darkBackground]:
              "Custom (" + this.plugin.settings.darkBackground + ")",
            "#1c1c1e": "Charcoal",
            "#121d2b": "Midnight",
            "#14251f": "Forest",
          },
        },
      },
      {
        name: "Light background",

        control: {
          type: "dropdown",
          options: {
            [this.plugin.settings.background]:
              "Custom (" + this.plugin.settings.background + ")",
            "#f4f2eb": "Warm white",
            "#fffdf5": "Ivory",
            "#f5fbff": "Ice",
            "#f5faf3": "Sage",
            "#ffffff": "White",
          },
          key: "background",
          defaultValue: "#f4f2eb",
        },
      },
      {
        name: "Show grid dots",
        desc: "Hide visual dots without disabling snapping or alignment guides.",
        control: { type: "toggle", key: "showGrid", defaultValue: true },
      },
      {
        name: "Show minimap",
        desc: "Show a map above the zoom controls when the board is larger than the view. The map button there does the same.",
        control: { type: "toggle", key: "showMinimap", defaultValue: true },
      },
      {
        name: "External MCP bridge",
        desc: "Off by default. A local authenticated listener lets configured assistants read and edit Board files. No embedded AI or provider keys.",
        control: {
          type: "toggle",
          key: "bridgeEnabled",
          defaultValue: false,
          disabled: !Platform.isDesktopApp,
        },
      },
      {
        name: "MCP pairing key",
        desc: "Enable the bridge, then copy the private key to your MCP client's environment. Keep it out of notes and chats.",
        render: (setting) => {
          setting.addButton((button) =>
            button.setButtonText("Copy pairing key").onClick(async () => {
              if (!this.plugin.bridge) {
                new Notice("Enable the external MCP bridge first.");
                return;
              }
              try {
                await this.plugin.bridge.copyPairingKey();
                new Notice(
                  "Pairing key copied. Clear your clipboard after setup.",
                );
              } catch {
                new Notice("Could not copy the pairing key.");
              }
            }),
          );
        },
      },
      {
        name: "Allow MCP note reading",
        desc: "Let configured assistants search Markdown titles and read requested excerpts. External assistants may send this content to their model provider. Board editing does not require note access.",
        control: {
          type: "toggle",
          key: "bridgeReadNotes",
          defaultValue: false,
        },
      },
      {
        name: "Support development",
        desc: "Board remains free; donations are optional.",
        action: () =>
          window.open(
            "https://ko-fi.com/theprasanjitsahoo",
            "_blank",
            "noopener,noreferrer",
          ),
      },
      ...Object.entries(this.plugin.recovery).map(([path, draft]) => ({
        name: "Recover unsaved Board",
        desc: path,
        render: (setting) => {
          setting.addButton((button) =>
            button.setButtonText("Restore as new board").onClick(async () => {
              await this.plugin.restoreDraft(path, draft.source);
              this.update();
            }),
          );
        },
      })),
    ];
  }
  getControlValue(key) {
    if (Object.hasOwn(this.plugin.settings, key) && key !== "characterTarget")
      return this.plugin.settings[key];
    return key === "characterTarget"
      ? String(this.plugin.settings.characterTarget || 280)
      : super.getControlValue(key);
  }
  async setControlValue(key, value) {
    if (["counterEnabled", "characterTarget"].includes(key)) {
      await this.plugin.setTextPreferences({ [key]: value });
      return;
    }
    if (key === "palette") return this.plugin.setAppearance({ palette: value });
    if (key === "theme") return this.plugin.setTheme(value);
    if (key === "snap") return this.plugin.setSnap(value);
    if (key === "showMinimap") return this.plugin.setMinimap(value);
    if (key === "defaultBoxColor") return this.plugin.setDefaultBoxColor(value);
    if (key === "darkBackground")
      return this.plugin.setAppearance({ darkBackground: value });
    if (key === "background") {
      await this.plugin.setAppearance({ background: value });
      return;
    }
    if (key === "showGrid") {
      await this.plugin.setAppearance({ showGrid: value });
      return;
    }
    if (typeof value !== "boolean") throw new Error("Expected a toggle value");
    if (key === "bridgeEnabled") {
      await this.plugin.setBridgeEnabled(value);
      return;
    }
    if (key !== "bridgeReadNotes") throw new Error("Unknown Board preference");
    this.plugin.settings[key] = value;
    await this.plugin.saveSettings();
  }
}
