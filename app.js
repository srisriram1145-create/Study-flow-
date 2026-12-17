
const $=id=>document.getElementById(id),API="https://studyflow-pro-2.onrender.com/api";

// RENDER BACKEND API
const API = "https://studyflow-pro-2.onrender.com/api";

let user = null;
let tasks = [];
let view = "all";
let editId = null;
let mode = "login";
let toastTimer = null;

// API REQUEST
async function request(path, opts = {}) {
  const response = await fetch(API + path, {
    ...opts,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(opts.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }

  return data;
}

// TOAST MESSAGE
function toast(message) {
  const element = $("toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    element.classList.remove("show");
  }, 2300);
}

// AUTH MODE
function authMode(selectedMode) {
  mode = selectedMode;

  document.querySelectorAll(".tab").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.mode === selectedMode
    );
  });

  $("nameField").classList.toggle(
    "hide",
    selectedMode !== "register"
  );

  $("name").required = selectedMode === "register";

  $("authEyebrow").textContent =
    selectedMode === "login" ? "WELCOME BACK" : "GET STARTED";

  $("authTitle").textContent =
    selectedMode === "login"
      ? "Sign in to StudyFlow"
      : "Create your account";

  $("authDesc").textContent =
    selectedMode === "login"
      ? "Your personal study space is waiting."
      : "Create your personal space and get organised.";

  $("authSubmit").innerHTML =
    selectedMode === "login"
      ? 'Sign in <span>→</span>'
      : 'Create account <span>→</span>';

  $("password").autocomplete =
    selectedMode === "login"
      ? "current-password"
      : "new-password";

  $("authMessage").textContent = "";
}

// AUTH TABS
document.querySelectorAll(".tab").forEach(button => {
  button.onclick = () => authMode(button.dataset.mode);
});

// SHOW APP
function showApp() {
  $("authScreen").classList.add("hide");
  $("appScreen").classList.remove("hide");

  $("userName").textContent = user.name;
  $("userEmail").textContent = user.email;

  $("avatar").textContent =
    user.name.charAt(0).toUpperCase();

  $("greeting").textContent =
    "Welcome back, " + user.name.split(" ")[0] + ".";

  const today = new Date();

  $("day").textContent =
    today.toLocaleDateString("en-IN", {
      weekday: "long"
    });

  $("date").textContent =
    today.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });

  loadTasks();
}

// SHOW LOGIN
function showAuth() {
  $("appScreen").classList.add("hide");
  $("authScreen").classList.remove("hide");

  user = null;
  tasks = [];
}

// REGISTER AND LOGIN
$("authForm").onsubmit = async event => {
  event.preventDefault();

  $("authMessage").textContent = "";

  const payload = {
    email: $("email").value.trim(),
    password: $("password").value
  };

  if (mode === "register") {
    payload.name = $("name").value.trim();
  }

  const button = $("authSubmit");
  button.disabled = true;

  try {
    // Correct backend routes
    const endpoint =
      mode === "login" ? "/login" : "/register";

    const result = await request(endpoint, {
      method: "POST",
      body: JSON.stringify(payload)
    });

    user = result.user;

    showApp();

  } catch (error) {
    $("authMessage").textContent = error.message;

  } finally {
    button.disabled = false;
  }
};

// LOGOUT
$("logout").onclick = async () => {
  try {
    await request("/logout", {
      method: "POST"
    });
  } catch (error) {
    console.error(error);
  }

  showAuth();
  $("authForm").reset();
  authMode("login");
};

// LOAD TASKS
async function loadTasks() {
  try {
    const result = await request("/tasks");

    tasks = result.tasks || [];

    $("backendStatus").textContent =
      "● Backend connected";

    render();

  } catch (error) {
    $("backendStatus").textContent =
      "● Backend unavailable";

    toast(error.message);
  }
}

// UPDATE STATISTICS
function updateStats() {
  const total = tasks.length;

  const completed = tasks.filter(
    task => task.completed
  ).length;

  const pending = total - completed;

  const percentage = total
    ? Math.round(completed / total * 100)
    : 0;

  $("total").textContent = total;
  $("pending").textContent = pending;
  $("completed").textContent = completed;
  $("rate").textContent = percentage + "%";

  $("progressText").textContent =
    `${completed} of ${total} completed`;

  $("bar").style.width = percentage + "%";
}

// FILTER TASKS
function visible() {
  const search = $("search").value.toLowerCase();
  const category = $("categoryFilter").value;

  let result = tasks.filter(task => {
    const matchesSearch =
      (task.title + " " + (task.description || ""))
        .toLowerCase()
        .includes(search);

    const matchesCategory =
      category === "all" ||
      task.category === category;

    return matchesSearch && matchesCategory;
  });

  const today = new Date().toISOString().slice(0, 10);

  if (view === "today") {
    result = result.filter(
      task => !task.completed && task.dueDate === today
    );
  }

  if (view === "upcoming") {
    result = result.filter(
      task =>
        !task.completed &&
        task.dueDate &&
        task.dueDate > today
    );
  }

  if (view === "completed") {
    result = result.filter(task => task.completed);
  }

  const sort = $("sort").value;

  if (sort === "due") {
    result.sort((a, b) =>
      (a.dueDate || "9999").localeCompare(
        b.dueDate || "9999"
      )
    );
  }

  if (sort === "priority") {
    const rank = {
      High: 0,
      Medium: 1,
      Low: 2
    };

    result.sort(
      (a, b) => rank[a.priority] - rank[b.priority]
    );
  }

  if (sort === "newest") {
    result.sort(
      (a, b) =>
        new Date(b.createdAt || 0) -
        new Date(a.createdAt || 0)
    );
  }

  return result;
}

// RENDER TASKS
function render() {
  updateStats();

  const list = visible();

  const labels = {
    all: "Your tasks",
    today: "Due today",
    upcoming: "Upcoming tasks",
    completed: "Completed tasks"
  };

  $("heading").textContent = labels[view];

  $("taskList").innerHTML = "";

  $("empty").style.display =
    list.length ? "none" : "block";

  list.forEach(task => {
    const row = document.createElement("article");

    row.className =
      "task " + (task.completed ? "done" : "");

    const checkbox = document.createElement("input");

    checkbox.type = "checkbox";
    checkbox.checked = task.completed;

    checkbox.onchange = () => {
      update(task.id, {
        completed: checkbox.checked
      });
    };

    const main = document.createElement("div");
    main.className = "taskmain";

    const title = document.createElement("div");
    title.className = "tasktitle";
    title.textContent = task.title;

    main.append(title);

    if (task.description) {
      const description = document.createElement("div");

      description.className = "desc";
      description.textContent = task.description;

      main.append(description);
    }

    const meta = document.createElement("div");
    meta.className = "meta";

    const category = document.createElement("span");
    category.className = "chip";
    category.textContent = task.category;

    const priority = document.createElement("span");

    priority.className =
      "chip " + task.priority.toLowerCase();

    priority.textContent =
      task.priority + " priority";

    const due = document.createElement("span");
    due.className = "due";

    due.textContent = task.dueDate
      ? "Due " + new Date(
          task.dueDate + "T00:00:00"
        ).toLocaleDateString("en-IN")
      : "No due date";

    const today = new Date().toISOString().slice(0, 10);

    if (
      task.dueDate &&
      task.dueDate < today &&
      !task.completed
    ) {
      due.classList.add("overdue");
      due.textContent = "Overdue · " + due.textContent;
    }

    meta.append(category, priority, due);
    main.append(meta);

    const actions = document.createElement("div");
    actions.className = "taskactions";

    const edit = document.createElement("button");
    edit.textContent = "✎";
    edit.title = "Edit";
    edit.onclick = () => openModal(task);

    const removeButton = document.createElement("button");
    removeButton.textContent = "⌫";
    removeButton.title = "Delete";
    removeButton.onclick = () => remove(task.id);

    actions.append(edit, removeButton);

    row.append(checkbox, main, actions);

    $("taskList").append(row);
  });
}

// OPEN TASK MODAL
function openModal(task = null) {
  editId = task ? task.id : null;

  $("modalTitle").textContent =
    task ? "Edit task" : "Create a task";

  $("save").textContent =
    task ? "Update task" : "Save task";

  $("title").value = task?.title || "";
  $("description").value = task?.description || "";
  $("cat").value = task?.category || "Assignment";
  $("priority").value = task?.priority || "Medium";
  $("due").value = task?.dueDate || "";

  $("modal").classList.add("show");
  $("title").focus();
}

// CLOSE MODAL
function closeModal() {
  $("modal").classList.remove("show");
  $("taskForm").reset();
  editId = null;
}

// UPDATE TASK
async function update(id, data) {
  try {
    await request("/tasks/" + encodeURIComponent(id), {
      method: "PUT",
      body: JSON.stringify(data)
    });

    await loadTasks();
    toast("Task updated.");

  } catch (error) {
    toast(error.message);
  }
}

// DELETE TASK
async function remove(id) {
  if (!confirm("Delete this task?")) return;

  try {
    await request("/tasks/" + encodeURIComponent(id), {
      method: "DELETE"
    });

    await loadTasks();
    toast("Task deleted.");

  } catch (error) {
    toast(error.message);
  }
}

// SAVE TASK
$("taskForm").onsubmit = async event => {
  event.preventDefault();

  const data = {
    title: $("title").value.trim(),
    description: $("description").value.trim(),
    category: $("cat").value,
    priority: $("priority").value,
    dueDate: $("due").value
  };

  const wasEdit = Boolean(editId);

  try {
    const endpoint = wasEdit
      ? "/tasks/" + encodeURIComponent(editId)
      : "/tasks";

    await request(endpoint, {
      method: wasEdit ? "PUT" : "POST",
      body: JSON.stringify(data)
    });

    closeModal();
    await loadTasks();

    toast(
      wasEdit ? "Task updated." : "Task created."
    );

  } catch (error) {
    toast(error.message);
  }
};

// BUTTON EVENTS
$("newTask").onclick = () => openModal();
$("emptyAdd").onclick = () => openModal();
$("close").onclick = closeModal;
$("cancel").onclick = closeModal;

$("modal").onclick = event => {
  if (event.target === $("modal")) {
    closeModal();
  }
};

// ESCAPE KEY
document.onkeydown = event => {
  if (event.key === "Escape") {
    closeModal();
  }
};

// SEARCH AND FILTER
["search", "categoryFilter", "sort"].forEach(id => {
  $(id).addEventListener(
    id === "search" ? "input" : "change",
    render
  );
});

// NAVIGATION
document.querySelectorAll(".nav").forEach(button => {
  button.onclick = () => {
    view = button.dataset.view;

    document.querySelectorAll(".nav").forEach(item => {
      item.classList.toggle("active", item === button);
    });

    render();
  };
});

// INITIAL SESSION CHECK
(async function initialize() {
  try {
    const result = await request("/auth/me");

    if (result.user) {
      user = result.user;
      showApp();
    } else {
      showAuth();
    }

  } catch (error) {
    showAuth();
  }
})();


