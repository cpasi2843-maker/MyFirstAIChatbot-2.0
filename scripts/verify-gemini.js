import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY?.trim();
if (!apiKey) {
  console.error("ERROR: GEMINI_API_KEY is not set in the current environment.");
  process.exit(1);
}

const model = process.env.GEMINI_MODEL || "gemini-helium";
const ai = new GoogleGenAI({ apiKey });

console.log(`Testing live Gemini API connection using model "${model}"...`);
const start = Date.now();
const interaction = await ai.interactions.create({
  model,
  input: "Reply with exactly: MyFirstAIChatbot 2.0 connected.",
  system_instruction: "Reply with the exact requested text.",
  ...(model === "gemini-helium"
    ? { generation_config: { thinking_level: "low" } }
    : {}),
});
const elapsed = Date.now() - start;

console.log(`SUCCESS (${elapsed} ms)`);
console.log(`Response: ${(interaction.output_text || "").trim()}`);
if (interaction.usage) {
  console.log(`Tokens used: ${interaction.usage.total_tokens ?? "n/a"}`);
}
