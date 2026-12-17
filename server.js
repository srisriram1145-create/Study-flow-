
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;

const ALLOWED_ORIGIN =
  "https://srisriram1145-create.github.io";

const DATA_DIR = path.join(__dirname, "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const TASKS_FILE = path.join(DATA_DIR, "tasks.json");

const COOKIE = "studyflow_session";
const SESSION_AGE = 7 * 24 * 60 * 60 * 1000;

const sessions = new Map();

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function initializeFile(file) {
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, "[]", "utf8");
  }
}

initializeFile(USERS_FILE);
initializeFile(TASKS_FILE);

function readJSON(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return [];
  }
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  });

  res.end(JSON.stringify(data));
}

function cors(req, res) {
  const origin = req.headers.origin;

  if (origin === ALLOWED_ORIGIN) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, DELETE, OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type"
    );
    res.setHeader("Vary", "Origin");
  }
}

function cookie(token, maxAge = SESSION_AGE) {
  return `${COOKIE}=${token}; HttpOnly; SameSite=None; Secure; Path=/; Max-Age=${Math.floor(maxAge / 1000)}`;
}

function getCookie(req) {
  const header = req.headers.cookie || "";

  const item = header
    .split(";")
    .map(value => value.trim())
    .find(value => value.startsWith(COOKIE + "="));

  return item ? item.slice(COOKIE.length + 1) : null;
}

function getUser(req) {
  const token = getCookie(req);

  if (!token) return null;

  const session = sessions.get(token);

  if (!session) return null;

  if (session.expires < Date.now()) {
    sessions.delete(token);
    return null;
  }

  return readJSON(USERS_FILE).find(
    user => user.id === session.userId
  ) || null;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";

    req.on("data", chunk => {
      body += chunk;

      if (body.length > 1000000) {
        reject(new Error("Request too large"));
        req.destroy();
      }
    });

    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });

    req.on("error", reject);
  });
}

function hashPassword(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (error, key) => {
      if (error) reject(error);
      else resolve(key.toString("hex"));
    });
  });
}

async function verifyPassword(password, salt, storedHash) {
  const hash = await hashPassword(password, salt);

  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(storedHash, "hex");

  return a.length === b.length &&
    crypto.timingSafeEqual(a, b);
}

function createSession(userId, res) {
  const token = crypto.randomBytes(32).toString("hex");

  sessions.set(token, {
    userId,
    expires: Date.now() + SESSION_AGE
  });

  res.setHeader("Set-Cookie", cookie(token));
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email
  };
}

async function api(req, res, url) {
  const route = url.pathname;
  const method = req.method;

  if (route === "/api/health" && method === "GET") {
    return send(res, 200, { ok: true });
  }

  if (route === "/api/register" && method === "POST") {
    const body = await readBody(req);

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!name || !email || password.length < 8) {
      return send(res, 400, {
        error: "Enter name, valid email and password (minimum 8 characters)."
      });
    }

    const users = readJSON(USERS_FILE);

    if (users.some(user => user.email === email)) {
      return send(res, 409, {
        error: "Email already registered."
      });
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = await hashPassword(password, salt);

    const user = {
      id: crypto.randomUUID(),
      name,
      email,
      salt,
      passwordHash,
      createdAt: new Date().toISOString()
    };

    users.push(user);
    writeJSON(USERS_FILE, users);

    createSession(user.id, res);

    return send(res, 201, {
      ok: true,
      user: publicUser(user)
    });
  }

  if (route === "/api/login" && method === "POST") {
    const body = await readBody(req);

    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    const user = readJSON(USERS_FILE).find(
      item => item.email === email
    );

    if (!user || !(await verifyPassword(
      password,
      user.salt,
      user.passwordHash
    ))) {
      return send(res, 401, {
        error: "Invalid email or password."
      });
    }

    createSession(user.id, res);

    return send(res, 200, {
      ok: true,
      user: publicUser(user)
    });
  }

  if (route === "/api/logout" && method === "POST") {
    const token = getCookie(req);

    if (token) sessions.delete(token);

    res.setHeader(
      "Set-Cookie",
      cookie("", 0)
    );

    return send(res, 200, { ok: true });
  }

  if (route === "/api/auth/me" && method === "GET") {
    const user = getUser(req);

    if (!user) {
      return send(res, 401, {
        error: "Not logged in."
      });
    }

    return send(res, 200, {
      ok: true,
      user: publicUser(user)
    });
  }

  const user = getUser(req);

  if (!user) {
    return send(res, 401, {
      error: "Please login first."
    });
  }

  const tasks = readJSON(TASKS_FILE);

  if (route === "/api/tasks" && method === "GET") {
    return send(res, 200, {
      tasks: tasks.filter(task => task.userId === user.id)
    });
  }

  if (route === "/api/tasks" && method === "POST") {
    const body = await readBody(req);

    const task = {
      id: crypto.randomUUID(),
      userId: user.id,
      title: String(body.title || "").trim(),
      description: String(body.description || ""),
      category: String(body.category || "General"),
      priority: String(body.priority || "Medium"),
      dueDate: body.dueDate || null,
      completed: false,
      createdAt: new Date().toISOString()
    };

    if (!task.title) {
      return send(res, 400, {
        error: "Task title is required."
      });
    }

    tasks.push(task);
    writeJSON(TASKS_FILE, tasks);

    return send(res, 201, {
      ok: true,
      task
    });
  }

  const match = route.match(/^\/api\/tasks\/([^/]+)$/);

  if (match) {
    const taskId = match[1];
    const index = tasks.findIndex(
      task => task.id === taskId && task.userId === user.id
    );

    if (index === -1) {
      return send(res, 404, {
        error: "Task not found."
      });
    }

    if (method === "PUT") {
      const body = await readBody(req);

      const oldTask = tasks[index];

      tasks[index] = {
        ...oldTask,
        title: body.title !== undefined
          ? String(body.title).trim()
          : oldTask.title,
        description: body.description !== undefined
          ? String(body.description)
          : oldTask.description,
        category: body.category !== undefined
          ? String(body.category)
          : oldTask.category,
        priority: body.priority !== undefined
          ? String(body.priority)
          : oldTask.priority,
        dueDate: body.dueDate !== undefined
          ? body.dueDate
          : oldTask.dueDate,
        completed: body.completed !== undefined
          ? Boolean(body.completed)
          : oldTask.completed
      };

      if (!tasks[index].title) {
        return send(res, 400, {
          error: "Task title is required."
        });
      }

      writeJSON(TASKS_FILE, tasks);

      return send(res, 200, {
        ok: true,
        task: tasks[index]
      });
    }

    if (method === "DELETE") {
      tasks.splice(index, 1);
      writeJSON(TASKS_FILE, tasks);

      return send(res, 200, {
        ok: true
      });
    }
  }

  return send(res, 404, {
    error: "API route not found."
  });
}

const server = http.createServer(async (req, res) => {
  cors(req, res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(
    req.url,
    `http://${req.headers.host || "localhost"}`
  );

  try {
    if (url.pathname.startsWith("/api/")) {
      return await api(req, res, url);
    }

    return send(res, 404, {
      error: "Not found."
    });

  } catch (error) {
    console.error(error);

    if (!res.headersSent) {
      return send(res, 500, {
        error: "Server error."
      });
    }

    res.end();
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`StudyFlow Pro 2.0 running on port ${PORT}`);
});
