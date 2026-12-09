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
            const command = runbook.match(/```sh\n([\s\S]*?)```/)?.[1].trim();
            const message = [
              "From the project root. See README.md for prerequisites.",
              `Run on Apple Silicon:\n${command}`,
              "Keep this terminal open. Ctrl+C stops MedGemma; docker compose down stops WebUI.",
              "Open the URL printed by the launcher.",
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
