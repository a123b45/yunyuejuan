#!/usr/bin/env node
"use strict";

// Persist the handoff safely. The chat host, not this process, schedules
// and resumes the conversation using the checkpoint returned here.
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const file = path.resolve(__dirname, "../data/agent-wait/checkpoint.json");
const intervalMs = 10 * 60 * 1000;
function read() {
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
function write(state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = path.join(path.dirname(file), randomUUID() + ".tmp");
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + "\n", { flag: "wx" });
  fs.renameSync(tmp, file);
  return state;
}
function requiredText(value, field) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(field + " must be non-empty text");
  }
  return value.trim();
}
try {
  const command = process.argv[2] || "status";
  const previous = read();
  let result;
  if (command === "wait") {
    const input = JSON.parse(fs.readFileSync(0, "utf8"));
    const objective = requiredText(input.objective, "objective");
    const same = previous?.state === "waiting" && previous.objective === objective;
    const now = new Date();
    result = write({
      state: "waiting",
      objective,
      pending: requiredText(input.pending, "pending"),
      nextAction: requiredText(input.nextAction, "nextAction"),
      startedAt: same ? previous.startedAt : now.toISOString(),
      attempt: same ? previous.attempt + 1 : 1,
      updatedAt: now.toISOString(),
      resumeAt: new Date(now.getTime() + intervalMs).toISOString(),
    });
  } else if (command === "status") {
    result = previous ? {
      ...previous,
      due: previous.state === "waiting" && Date.parse(previous.resumeAt) <= Date.now(),
    } : { state: "idle" };
  } else if (command === "complete") {
    result = write({
      ...(previous || {}),
      state: "complete",
      resumeAt: null,
      completedAt: new Date().toISOString(),
    });
  } else {
    throw new Error("Usage: node scripts/agent-wait.js wait|status|complete");
  }
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
