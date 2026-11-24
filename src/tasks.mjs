// Parse and print task lists in tasks.md (design: "Task line format").

const TASK_LINE = /^(\s*)- \[( |x|~|-)\]\s+(\d+(?:\.\d+)*)[.\s]\s*(.*)$/;

/**
 * @param {string} text
 * @returns {{id: string, text: string, ticked: boolean, line: number}[]}
 */
export function parseTasks(text) {
  if (typeof text !== "string" || text.length === 0) return [];
  const tasks = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = TASK_LINE.exec(lines[i]);
    if (!m) continue;
    tasks.push({ id: m[3], text: m[4], ticked: m[2] === "x", line: i + 1 });
  }
  return tasks;
}

/**
 * @param {{id: string, text: string, ticked: boolean}[]} tasks
 * @returns {string}
 */
export function printTasks(tasks) {
  return tasks
    .map((t) => {
      const depth = t.id.split(".").length - 1;
      return `${"  ".repeat(depth)}- [${t.ticked ? "x" : " "}] ${t.id} ${t.text}`;
    })
    .join("\n");
}
