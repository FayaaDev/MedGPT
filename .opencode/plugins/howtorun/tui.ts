import { Plugin } from "@opencode/plugin/tui";
import { readFile } from "node:fs/promises";

export default Plugin.define({
  id: "medgpt.howtorun",
  setup(context) {
    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "medgpt.howtorun",
          title: "Show MedGPT setup and run commands",
          palette: true,
          slash: { name: "howtorun" },
          run: async () => {
            const runbook = await readFile(new URL("../../../README.md", import.meta.url), "utf8");
            const commands = Array.from(runbook.matchAll(/```sh\n([\s\S]*?)```/g), ([, block]) => block.trim());
            const url = runbook.match(/\[MedGPT\]\(([^)]+)\)/)?.[1];
            const message = [
              "From the project root. See README.md for prerequisites.",
              `One-time setup:\n${commands[0]}`,
              `Start the model in one terminal:\n${commands[1]}`,
              `Start Open WebUI and Portless in a second terminal:\n${commands[2]}`,
              `Open ${url}.`,
            ].join("\n\n");
            const dismiss = context.ui.dialog.alert({ title: "Run MedGPT", message });
            context.ui.dialog.set({ size: "large", centered: true });
            await dismiss;
          },
        },
      ],
    }));
  },
});
