// client-side chat logic
const socket = io();

// UI nodes
const loginOverlay = document.getElementById("login-overlay");
const joinBtn = document.getElementById("joinBtn");
const nameInput = document.getElementById("nameInput");

const chatWrapper = document.getElementById("chat-wrapper");
const messagesEl = document.getElementById("messages");
const form = document.getElementById("form");
const input = document.getElementById("input");
const userListEl = document.getElementById("userList");
const typingIndicator = document.getElementById("typingIndicator");

const emojiBtn = document.getElementById("emojiBtn");
const emojiPicker = document.getElementById("emojiPicker");

// local username
let username = localStorage.getItem("chat_username") || "";

// if username saved, auto-join
if (username) {
  nameInput.value = username;
  joinChat(username);
}

// join button handler
joinBtn.addEventListener("click", () => {
  const name = (nameInput.value || "").trim();
  if (!name) return alert("Please enter a name to join");
  localStorage.setItem("chat_username", name);
  username = name;
  joinChat(name);
});

function joinChat(name) {
  loginOverlay.classList.add("hidden");
  chatWrapper.classList.remove("hidden");
  socket.emit("join", name);
}

// initialize UI after server sends initial data
socket.on("init", (data) => {
  // messages (array)
  if (Array.isArray(data.messages)) {
    data.messages.forEach((m) => renderMessage(m));
  }
  // users
  if (Array.isArray(data.users)) updateUsers(data.users);
});

// update online users
socket.on("user list", (users) => {
  updateUsers(users);
});

function updateUsers(users) {
  userListEl.innerHTML = "";
  users.forEach((u) => {
    const li = document.createElement("li");
    li.textContent = u;
    userListEl.appendChild(li);
  });
}

// system messages (join/leave)
socket.on("system message", (obj) => {
  renderMessage({ system: true, text: obj.text, time: obj.time });
});

// incoming chat message
socket.on("chat message", (data) => {
  renderMessage(data);
});

// rate limit notice
socket.on("rate limit", (info) => {
  // optional: brief UI feedback
  console.warn("Rate limit:", info);
});

// typing indicators
let typingUsers = new Set();
socket.on("typing", (who) => {
  typingUsers.add(who);
  updateTyping();
});
socket.on("stop typing", (who) => {
  typingUsers.delete(who);
  updateTyping();
});
function updateTyping() {
  const arr = Array.from(typingUsers).filter(n => n !== username);
  typingIndicator.textContent = arr.length ? `${arr.join(", ")} is typing...` : "";
}

// send message
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = (input.value || "").trim();
  if (!text) return;
  socket.emit("chat message", text);
  input.value = "";
  socket.emit("stop typing");
});

// typing events (debounced)
let typingTimeout = null;
input.addEventListener("input", () => {
  socket.emit("typing");
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    socket.emit("stop typing");
  }, 800);
});

// render a message object { username, text, time, system }
function renderMessage(msg) {
  const li = document.createElement("li");
  if (msg.system) {
    li.className = "message system";
    li.textContent = msg.text;
  } else {
    const isMe = (msg.username === username);
    li.className = "message " + (isMe ? "self" : "other");
    // message content
    const content = document.createElement("div");
    content.innerHTML = `<strong>${escapeHtml(msg.username)}</strong><div>${escapeHtml(msg.text)}</div>`;
    // meta (time)
    const timeSpan = document.createElement("span");
    timeSpan.className = "meta";
    timeSpan.textContent = formatTime(msg.time);
    content.appendChild(timeSpan);
    li.appendChild(content);
  }
  messagesEl.appendChild(li);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

// helpers
function formatTime(ts) {
  try {
    const d = new Date(ts || Date.now());
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch (e) {
    return "";
  }
}
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// emoji picker toggle & insert
emojiBtn.addEventListener("click", () => {
  emojiPicker.style.display = emojiPicker.style.display === "none" ? "block" : "none";
});
emojiPicker.addEventListener("emoji-click", (ev) => {
  input.value = (input.value || "") + ev.detail.unicode;
  input.focus();
});

// allow logout (clear saved name) by double-clicking header (optional)
document.querySelector(".chat-header h2").addEventListener("dblclick", () => {
  if (confirm("Clear saved name and return to login?")) {
    localStorage.removeItem("chat_username");
    location.reload();
  }
});
