const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// serve static files from /public
app.use(express.static(path.join(__dirname, "public")));

// In-memory storage (MVP)
const MAX_MESSAGES = 500;
let messages = []; // { username, text, time }
const online = {}; // socket.id -> username

// simple HTML-escape to avoid injection
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

io.on("connection", (socket) => {
  console.log("🔌 Socket connected:", socket.id);

  // send initial data: recent messages + online list
  socket.emit("init", {
    messages,
    users: Object.values(online)
  });

  // Join action (client sends username)
  socket.on("join", (rawName) => {
    const name = escapeHtml(rawName || "").trim().slice(0, 50) || "Anonymous";
    online[socket.id] = name;

    // broadcast updated user list and system message
    io.emit("user list", Object.values(online));
    const sys = { system: true, text: `${name} joined the chat`, time: Date.now() };
    io.emit("system message", sys);
    console.log(`👤 ${name} joined (socket ${socket.id})`);
  });

  // Rate limiting: minimum interval between messages (ms)
  const MIN_MS_BETWEEN = 700;

  socket.lastMsgTime = 0;

  // When a chat message is received
  socket.on("chat message", (rawText) => {
    const now = Date.now();
    if (now - socket.lastMsgTime < MIN_MS_BETWEEN) {
      socket.emit("rate limit", { wait: MIN_MS_BETWEEN - (now - socket.lastMsgTime) });
      return;
    }
    socket.lastMsgTime = now;

    const text = escapeHtml(String(rawText || "")).slice(0, 500).trim();
    if (!text) return;

    const username = online[socket.id] || "Anonymous";
    const data = { username, text, time: Date.now() };

    // add to memory
    messages.push(data);
    if (messages.length > MAX_MESSAGES) messages.shift();

    // broadcast to everyone
    io.emit("chat message", data);
  });

  // Typing indicators
  socket.on("typing", () => {
    const name = online[socket.id];
    if (name) socket.broadcast.emit("typing", name);
  });
  socket.on("stop typing", () => {
    const name = online[socket.id];
    if (name) socket.broadcast.emit("stop typing", name);
  });

  socket.on("disconnect", () => {
    const name = online[socket.id];
    delete online[socket.id];
    io.emit("user list", Object.values(online));
    if (name) {
      io.emit("system message", { system: true, text: `${name} left the chat`, time: Date.now() });
      console.log(`👋 ${name} disconnected`);
    } else {
      console.log("🔌 socket disconnected:", socket.id);
    }
  });
});

// start
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Chat server running at http://localhost:${PORT}`);
});
