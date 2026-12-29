
/* Manages tasks using the backend API, including CRUD operations, filtering, and task views. */

import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  List,
  LayoutGrid,
  Pencil,
  Trash2,
  CalendarDays,
  User,
  X,
  CheckCircle2,
  Clock3,
  AlertCircle,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import api from "../services/api";

const STATUSES = ["To Do", "In Progress", "Review", "Completed"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

const EMPTY_FORM = {
  title: "",
  description: "",
  assignee: "",
  priority: "Medium",
  status: "To Do",
  dueDate: "",
};

function formatTask(task) {
  return {
    ...task,
    id: task.id,
    title: task.title || "",
    description: task.description || "",
    assignee: task.assignee || "",
    status: task.status || "To Do",
    priority: task.priority || "Medium",
    dueDate: task.due_date
      ? String(task.due_date).slice(0, 10)
      : task.dueDate || "",
  };
}

function formatPayload(form) {
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    assignee: form.assignee.trim(),
    priority: form.priority,
    status: form.status,
    due_date: form.dueDate || null,
  };
}

function getErrorMessage(error) {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    "Something went wrong. Please try again."
  );
}

async function requestTasks() {
  const response = await api.get("/tasks");
  const data = response.data?.tasks || response.data;

  if (!Array.isArray(data)) {
    throw new Error("Invalid tasks response from server.");
  }

  return data.map(formatTask);
}

export default function Tasks() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [view, setView] = useState("list");

  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  // Fetch tasks belonging to the logged-in user.
  const fetchTasks = async () => {
    try {
      setLoading(true);
      setError("");
      setTasks(await requestTasks());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    requestTasks()
      .then((loadedTasks) => {
        if (active) {
          setTasks(loadedTasks);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Filter tasks using search, status, and priority.
  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const searchText = search.toLowerCase();

      const matchesSearch =
        task.title.toLowerCase().includes(searchText) ||
        task.description.toLowerCase().includes(searchText) ||
        task.assignee.toLowerCase().includes(searchText);

      const matchesStatus =
        statusFilter === "All" || task.status === statusFilter;

      const matchesPriority =
        priorityFilter === "All" || task.priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [tasks, search, statusFilter, priorityFilter]);

  const stats = {
    total: tasks.length,
    completed: tasks.filter((task) => task.status === "Completed").length,
    inProgress: tasks.filter((task) => task.status === "In Progress").length,
    pending: tasks.filter((task) => task.status === "To Do").length,
  };

  const openCreateForm = () => {
    setEditingTask(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditForm = (task) => {
    setEditingTask(task);
    setForm({
      title: task.title,
      description: task.description,
      assignee: task.assignee,
      priority: task.priority,
      status: task.status,
      dueDate: task.dueDate,
    });
    setSelectedTask(null);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingTask(null);
    setForm(EMPTY_FORM);
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  // Create or update a task in MySQL through the backend API.
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.title.trim()) {
      alert("Please enter a task title.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const payload = formatPayload(form);

      if (editingTask) {
        await api.put(`/tasks/${editingTask.id}`, payload);
      } else {
        await api.post("/tasks", payload);
      }

      closeForm();
      await fetchTasks();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // Delete a task from the database.
  const handleDelete = async (taskId) => {
    if (!window.confirm("Are you sure you want to delete this task?")) {
      return;
    }

    try {
      setError("");
      await api.delete(`/tasks/${taskId}`);

      setSelectedTask(null);
      await fetchTasks();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  // Update task status.
  const handleStatusChange = async (task, newStatus) => {
    try {
      setError("");

      await api.put(`/tasks/${task.id}`, {
        title: task.title,
        description: task.description,
        assignee: task.assignee,
        priority: task.priority,
        status: newStatus,
        due_date: task.dueDate || null,
      });

      setSelectedTask(null);
      await fetchTasks();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const getPriorityClass = (priority) => {
    const classes = {
      Low: "bg-slate-100 text-slate-600",
      Medium: "bg-blue-50 text-blue-700",
      High: "bg-orange-50 text-orange-700",
      Urgent: "bg-red-50 text-red-700",
    };

    return classes[priority] || classes.Medium;
  };

  const getStatusClass = (status) => {
    const classes = {
      "To Do": "bg-slate-100 text-slate-600",
      "In Progress": "bg-blue-50 text-blue-700",
      Review: "bg-purple-50 text-purple-700",
      Completed: "bg-emerald-50 text-emerald-700",
    };

    return classes[status] || classes["To Do"];
  };

  const isOverdue = (task) => {
    if (!task.dueDate || task.status === "Completed") return false;

    const due = new Date(`${task.dueDate}T23:59:59`);
    return due < new Date();
  };

  const TaskCard = ({ task }) => (
    <div
      className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => setSelectedTask(task)}
          className="min-w-0 flex-1 text-left"
        >
          <h3 className="font-semibold text-slate-800 hover:text-indigo-600">
            {task.title}
          </h3>
          {task.description && (
            <p className="mt-2 line-clamp-2 text-sm text-slate-500">
              {task.description}
            </p>
          )}
        </button>

        <button
          type="button"
          onClick={() => openEditForm(task)}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          title="Edit task"
        >
          <Pencil size={16} />
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${getPriorityClass(task.priority)}`}>
          {task.priority}
        </span>

        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${getStatusClass(task.status)}`}>
          {task.status}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <User size={14} />
          {task.assignee || "Unassigned"}
        </span>

        {task.dueDate && (
          <span className={`flex items-center gap-1.5 ${isOverdue(task) ? "font-medium text-red-600" : ""}`}>
            <CalendarDays size={14} />
            {task.dueDate}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6 p-1">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Task Management</h1>
          <p className="mt-1 text-sm text-slate-500">
            Organize, track, and manage your workspace tasks.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus size={18} />
          Create Task
        </button>
      </div>

      {/* Error message */}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={fetchTasks} title="Retry">
            <RefreshCw size={16} />
          </button>
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total Tasks", value: stats.total, icon: List },
          { label: "To Do", value: stats.pending, icon: Clock3 },
          { label: "In Progress", value: stats.inProgress, icon: AlertCircle },
          { label: "Completed", value: stats.completed, icon: CheckCircle2 },
        ].map((item) => {
          const Icon = item.icon;

          return (
            <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">{item.label}</p>
                <Icon size={18} className="text-indigo-500" />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{item.value}</p>
            </div>
          );
        })}
      </div>

      {/* Search and filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search tasks..."
            className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-indigo-400"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
        >
          <option value="All">All statuses</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(event) => setPriorityFilter(event.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
        >
          <option value="All">All priorities</option>
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>{priority}</option>
          ))}
        </select>

        <div className="flex rounded-lg border border-slate-200 p-1">
          <button
            type="button"
            onClick={() => setView("list")}
            className={`rounded-md p-2 ${view === "list" ? "bg-indigo-50 text-indigo-600" : "text-slate-400"}`}
            title="List view"
          >
            <List size={18} />
          </button>
          <button
            type="button"
            onClick={() => setView("board")}
            className={`rounded-md p-2 ${view === "board" ? "bg-indigo-50 text-indigo-600" : "text-slate-400"}`}
            title="Board view"
          >
            <LayoutGrid size={18} />
          </button>
        </div>
      </div>

      {/* Task content */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
          <LoaderCircle size={20} className="animate-spin" />
          Loading tasks...
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <CheckCircle2 size={35} className="mx-auto text-slate-300" />
          <h3 className="mt-3 font-semibold text-slate-700">No tasks found</h3>
          <p className="mt-1 text-sm text-slate-500">
            Create a task or change your search filters.
          </p>
          <button
            type="button"
            onClick={openCreateForm}
            className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-700"
          >
            Create your first task
          </button>
        </div>
      ) : view === "list" ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredTasks.map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-4">
          {STATUSES.map((status) => (
            <div key={status} className="min-w-0 rounded-xl bg-slate-50 p-3">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-700">{status}</h3>
                <span className="rounded-full bg-white px-2 py-1 text-xs text-slate-500">
                  {filteredTasks.filter((task) => task.status === status).length}
                </span>
              </div>

              <div className="space-y-3">
                {filteredTasks
                  .filter((task) => task.status === status)
                  .map((task) => (
                    <TaskCard key={task.id} task={task} />
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit task modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingTask ? "Edit Task" : "Create Task"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter the task details below.
                </p>
              </div>

              <button type="button" onClick={closeForm} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="task-title" className="mb-1.5 block text-sm font-medium text-slate-700">Task title *</label>
                <input
                  id="task-title"
                  name="title"
                  value={form.title}
                  onChange={handleFormChange}
                  required
                  placeholder="Enter task title"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label htmlFor="task-description" className="mb-1.5 block text-sm font-medium text-slate-700">Description</label>
                <textarea
                  id="task-description"
                  name="description"
                  value={form.description}
                  onChange={handleFormChange}
                  rows={3}
                  placeholder="Describe the task..."
                  className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label htmlFor="task-assignee" className="mb-1.5 block text-sm font-medium text-slate-700">Assignee</label>
                <input
                  id="task-assignee"
                  name="assignee"
                  value={form.assignee}
                  onChange={handleFormChange}
                  placeholder="Person responsible"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="task-priority" className="mb-1.5 block text-sm font-medium text-slate-700">Priority</label>
                  <select
                    id="task-priority"
                    name="priority"
                    value={form.priority}
                    onChange={handleFormChange}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                  >
                    {PRIORITIES.map((priority) => (
                      <option key={priority} value={priority}>{priority}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="task-status" className="mb-1.5 block text-sm font-medium text-slate-700">Status</label>
                  <select
                    id="task-status"
                    name="status"
                    value={form.status}
                    onChange={handleFormChange}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                  >
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="task-due-date" className="mb-1.5 block text-sm font-medium text-slate-700">Due date</label>
                <input
                  id="task-due-date"
                  type="date"
                  name="dueDate"
                  value={form.dueDate}
                  onChange={handleFormChange}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving && <LoaderCircle size={16} className="animate-spin" />}
                  {editingTask ? "Save Changes" : "Create Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task details modal */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{selectedTask.title}</h2>
                <p className="mt-1 text-sm text-slate-500">Task details</p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <p className="mt-5 whitespace-pre-wrap text-sm text-slate-600">
              {selectedTask.description || "No description provided."}
            </p>

            <div className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm">
              <p><strong>Assignee:</strong> {selectedTask.assignee || "Unassigned"}</p>
              <p><strong>Priority:</strong> {selectedTask.priority}</p>
              <p><strong>Due date:</strong> {selectedTask.dueDate || "Not set"}</p>
              <div className="flex flex-wrap items-center gap-2">
                <strong>Status:</strong>
                <select
                  value={selectedTask.status}
                  onChange={(event) => handleStatusChange(selectedTask, event.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-6 flex justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => handleDelete(selectedTask.id)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 size={16} />
                Delete
              </button>

              <button
                type="button"
                onClick={() => openEditForm(selectedTask)}
                className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <Pencil size={16} />
                Edit Task
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
