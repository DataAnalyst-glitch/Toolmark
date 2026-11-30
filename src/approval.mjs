// The one place that reads YES. Never approves when stdin is not a terminal.
import { createInterface } from "node:readline";

/** Writes the prompt, reads one line, returns true only for exactly YES (after trim). Closed input gives false. */
export async function askApproval({ stdin, isTTY, write, prompt }) {
  if (!isTTY) return false;
  write(prompt);
  const rl = createInterface({ input: stdin });
  const answer = await new Promise((done) => {
    rl.once("line", done);
    rl.once("close", () => done(""));
  });
  rl.close();
  return answer.trim() === "YES";
}
