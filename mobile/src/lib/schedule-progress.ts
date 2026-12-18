import type { Task } from "../types";

function taskProgressOf(task: Pick<Task, "progress" | "completed">) {
  if (task.completed) return 100;
  return Math.max(0, Math.min(100, task.progress ?? 0));
}

function leafTasks(tasks: Pick<Task, "id" | "parentId" | "completed" | "durationDays" | "progress">[]) {
  const parentsWithChildren = new Set(tasks.map((task) => task.parentId).filter(Boolean));
  const leaves = tasks.filter((task) => !parentsWithChildren.has(task.id));
  return leaves.length ? leaves : tasks;
}

export function scheduleProgress(
  tasks: Pick<Task, "id" | "parentId" | "completed" | "durationDays" | "progress">[],
) {
  const pool = leafTasks(tasks);
  if (!pool.length) return 0;
  const weight = (task: (typeof pool)[number]) => Math.max(1, task.durationDays || 1);
  const total = pool.reduce((sum, task) => sum + weight(task), 0);
  const earned = pool.reduce((sum, task) => sum + weight(task) * (taskProgressOf(task) / 100), 0);
  return Math.round((earned / total) * 100);
}
