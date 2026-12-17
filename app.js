const API = "/api";
let tasks = [];
let activeView = "all";
let editingId = null;
let toastTimer;

const $ = id => document.getElementById(id);
const form = $("taskForm");
const modal = $("modalBackdrop");

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}
async function api(path, options = {}) {
  const response = await fetch(API + path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
function setServerStatus(online) {
  $("statusDot").classList.toggle("online", online);
  $("apiStatus").textContent = online ? "Backend connected" : "Backend offline";
}
async function loadTasks() {
  try {
    const data = await api("/tasks");
    tasks = data.tasks || [];
    setServerStatus(true);
    render();
  } catch (error) {
    setServerStatus(false);
    showToast("Cannot reach backend. Start the server using npm start.");
    $("taskList").innerHTML = "";
    $("emptyState").classList.remove("hidden");
    $("emptyState").querySelector("h3").textContent = "Backend connection needed";
    $("emptyState").querySelector("p").textContent = "Open the project terminal and run npm start.";
  }
}
function updateDashboard() {
  const total = tasks.length;
  const completed = tasks.filter(t => t.done).length;
  const pending = total - completed;
  const rate = total ? Math.round(completed / total * 100) : 0;
  $("totalCount").textContent = total;
  $("pendingCount").textContent = pending;
  $("completedCount").textContent = completed;
  $("completionRate").textContent = rate + "%";
  $("progressText").textContent = `${completed} / ${total} done`;
  $("progressBar").style.width = rate + "%";
}
function getVisibleTasks() {
  const search = $("searchInput").value.trim().toLowerCase();
  const category = $("categoryFilter").value;
  let list = tasks.filter(task => {
    const matchesSearch = task.title.toLowerCase().includes(search) || (task.description || "").toLowerCase().includes(search);
    const matchesCategory = category === "all" || task.category === category;
    const matchesView = activeView === "all" ||
      (activeView === "today" && task.dueDate === new Date().toISOString().slice(0,10) && !task.done) ||
      (activeView === "completed" && task.done);
    return matchesSearch && matchesCategory && matchesView;
  });
  const sort = $("sortFilter").value;
  if (sort === "due") list.sort((a,b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  if (sort === "priority") {
    const rank = {High:0, Medium:1, Low:2};
    list.sort((a,b) => rank[a.priority] - rank[b.priority]);
  }
  if (sort === "newest") list.sort((a,b) => b.createdAt - a.createdAt);
  return list;
}
function dateLabel(date) {
  if (!date) return "No due date";
  const parsed = new Date(date + "T00:00:00");
  const label = parsed.toLocaleDateString("en-IN", {day:"numeric", month:"short", year:"numeric"});
  const today = new Date(); today.setHours(0,0,0,0);
  return parsed < today ? `Overdue · ${label}` : `Due ${label}`;
}
function render() {
  updateDashboard();
  const list = getVisibleTasks();
  const headings = {all:"Your tasks",today:"Due today",completed:"Completed tasks"};
  $("listHeading").textContent = headings[activeView];
  $("taskList").innerHTML = "";
  $("emptyState").classList.toggle("hidden", list.length > 0);
  if (!list.length) {
    $("emptyState").querySelector("h3").textContent = activeView === "completed" ? "No completed tasks yet" : "Nothing on your list yet";
    $("emptyState").querySelector("p").textContent = activeView === "today" ? "No pending tasks are due today." : "Add a task and take the first step.";
  }
  list.forEach(task => {
    const card = document.createElement("article");
    card.className = `task-card ${task.done ? "done" : ""}`;
    const check = document.createElement("input");
    check.type = "checkbox"; check.className = "check"; check.checked = task.done;
    check.setAttribute("aria-label", "Mark task completed");
    check.addEventListener("change", () => updateTask(task.id, {done:check.checked}));
    const main = document.createElement("div"); main.className = "task-main";
    const title = document.createElement("div"); title.className = "task-title"; title.textContent = task.title;
    main.appendChild(title);
    if (task.description) { const desc = document.createElement("div"); desc.className = "task-description"; desc.textContent = task.description; main.appendChild(desc); }
    const meta = document.createElement("div"); meta.className = "task-meta";
    const cat = document.createElement("span"); cat.className = "chip"; cat.textContent = task.category;
    const priority = document.createElement("span"); priority.className = `chip priority-${task.priority.toLowerCase()}`; priority.textContent = task.priority + " priority";
    const due = document.createElement("span"); due.className = "due-label";
    due.textContent = dateLabel(task.dueDate);
    if (task.dueDate && task.dueDate < new Date().toISOString().slice(0,10) && !task.done) due.classList.add("overdue");
    meta.append(cat, priority, due); main.appendChild(meta);
    const actions = document.createElement("div"); actions.className = "task-actions";
    const edit = document.createElement("button"); edit.className = "icon-btn"; edit.textContent = "✎"; edit.title = "Edit task"; edit.setAttribute("aria-label","Edit task"); edit.addEventListener("click", () => openModal(task));
    const del = document.createElement("button"); del.className = "icon-btn"; del.textContent = "⌫"; del.title = "Delete task"; del.setAttribute("aria-label","Delete task"); del.addEventListener("click", () => deleteTask(task.id));
    actions.append(edit,del); card.append(check,main,actions); $("taskList").appendChild(card);
  });
}
function openModal(task = null) {
  editingId = task ? task.id : null;
  $("modalTitle").textContent = task ? "Edit task" : "Create a new task";
  $("saveBtn").textContent = task ? "Update task" : "Save task";
  $("titleInput").value = task?.title || "";
  $("descriptionInput").value = task?.description || "";
  $("categoryInput").value = task?.category || "Assignment";
  $("priorityInput").value = task?.priority || "Medium";
  $("dueInput").value = task?.dueDate || "";
  modal.classList.add("show");
  setTimeout(() => $("titleInput").focus(), 50);
}
function closeModal() { modal.classList.remove("show"); form.reset(); editingId = null; }
async function updateTask(id, changes) {
  try { await api("/tasks/" + id, {method:"PUT", body:JSON.stringify(changes)}); await loadTasks(); showToast("Task updated."); }
  catch (error) { showToast(error.message); }
}
async function deleteTask(id) {
  if (!confirm("Delete this task?")) return;
  try { await api("/tasks/" + id, {method:"DELETE"}); await loadTasks(); showToast("Task deleted."); }
  catch (error) { showToast(error.message); }
}
form.addEventListener("submit", async event => {
  event.preventDefault();
  const payload = {
    title:$("titleInput").value.trim(),
    description:$("descriptionInput").value.trim(),
    category:$("categoryInput").value,
    priority:$("priorityInput").value,
    dueDate:$("dueInput").value
  };
  if (!payload.title) return;
  const button = $("saveBtn"); button.disabled = true; button.textContent = "Saving…";
  try {
    if (editingId) await api("/tasks/" + editingId, {method:"PUT",body:JSON.stringify(payload)});
    else await api("/tasks", {method:"POST",body:JSON.stringify(payload)});
    closeModal(); await loadTasks(); showToast(editingId ? "Task updated successfully." : "New task added successfully.");
  } catch (error) { showToast(error.message); }
  finally { button.disabled = false; button.textContent = editingId ? "Update task" : "Save task"; }
});
$("openAdd").addEventListener("click", () => openModal());
$("emptyAdd").addEventListener("click", () => openModal());
$("closeModal").addEventListener("click", closeModal);
$("cancelModal").addEventListener("click", closeModal);
modal.addEventListener("click", event => { if (event.target === modal) closeModal(); });
document.addEventListener("keydown", event => { if (event.key === "Escape") closeModal(); });
["searchInput","categoryFilter","sortFilter"].forEach(id => $(id).addEventListener(id === "searchInput" ? "input" : "change", render));
document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => {
  activeView = button.dataset.view;
  document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("selected", item === button));
  render();
}));
$("dayName").textContent = new Date().toLocaleDateString("en-IN",{weekday:"long"});
$("fullDate").textContent = new Date().toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});
const hour = new Date().getHours();
$("greeting").textContent = hour < 12 ? "Good morning. Let's get focused." : hour < 17 ? "Good afternoon. Keep the momentum." : "Good evening. Finish strong.";
loadTasks();
