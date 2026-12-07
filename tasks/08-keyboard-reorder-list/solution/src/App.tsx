import { useRef, useState, type KeyboardEvent } from 'react';
import { INITIAL_TASKS, type PriorityTask } from './tasks';

export default function App() {
  const [tasks, setTasks] = useState<PriorityTask[]>(INITIAL_TASKS);
  const [history, setHistory] = useState<PriorityTask[][]>([]);
  const [announcement, setAnnouncement] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const handleRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());

  const moveItem = (fromIndex: number, toIndex: number, keepHandleFocus = false) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= tasks.length ||
      toIndex >= tasks.length
    ) {
      return;
    }

    const moved = tasks[fromIndex];
    const next = [...tasks];
    next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    setHistory((prev) => [...prev, tasks]);
    setTasks(next);
    setAnnouncement(
      `Moved "${moved.title}" to position ${toIndex + 1} of ${next.length}.`,
    );

    if (keepHandleFocus) {
      requestAnimationFrame(() => {
        handleRefs.current.get(moved.id)?.focus();
      });
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveItem(index, index - 1, true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveItem(index, index + 1, true);
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setTasks(previous);
    setAnnouncement('Reverted last reorder.');
  };

  return (
    <main className="page">
      <header className="header">
        <div>
          <h1>Priority Queue</h1>
          <p className="subtitle">
            Reorder tasks using Up/Down buttons, drag-and-drop, or Arrow keys on the reorder handle.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={history.length === 0}
          onClick={handleUndo}
        >
          Undo
        </button>
      </header>

      <p role="status" aria-live="polite" className="announcement">
        {announcement || 'Ready to reorder tasks.'}
      </p>

      <ol className="task-list">
        {tasks.map((task, idx) => (
          <li
            key={task.id}
            className="task-item"
            draggable
            onDragStart={() => setDragIndex(idx)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragIndex !== null) {
                moveItem(dragIndex, idx);
                setDragIndex(null);
              }
            }}
          >
            <div className="task-left">
              <button
                ref={(el) => {
                  handleRefs.current.set(task.id, el);
                }}
                type="button"
                className="handle-btn"
                aria-label={`#${idx + 1} Reorder ${task.title}`}
                onKeyDown={(e) => handleKeyDown(e, idx)}
              >
                #{idx + 1}
              </button>
              <div className="task-meta">
                <h2 className="task-title">{task.title}</h2>
                <span className="task-owner">Owner: {task.owner}</span>
              </div>
            </div>

            <div className="task-actions">
              <button
                type="button"
                className="btn btn-move"
                aria-label={`Move ${task.title} up`}
                disabled={idx === 0}
                onClick={() => moveItem(idx, idx - 1)}
              >
                Up
              </button>
              <button
                type="button"
                className="btn btn-move"
                aria-label={`Move ${task.title} down`}
                disabled={idx === tasks.length - 1}
                onClick={() => moveItem(idx, idx + 1)}
              >
                Down
              </button>
            </div>
          </li>
        ))}
      </ol>
    </main>
  );
}
