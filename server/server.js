const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { DrawingState } = require('./drawing-state');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const io = new Server(server,
  { cors: { origin: '*' } }
);

// Create one global room state
const room = new DrawingState();

app.use(express.static(path.join(__dirname, '..', 'client')));

io.on('connection', socket => {
  console.log('socket connected', socket.id);

  // Client joins, sets username, and gets room state
  // We ignore the 'roomId' from the client
  socket.on('join_room', ({ username }) => {
    socket.data.userId = socket.id;
    socket.data.username = username || 'Anon';

    room.users[socket.id] = { username: socket.data.username, color: assignColor(socket.id) };

    // Send full room state (only to the new user)
    socket.emit('room_state', { users: room.users, operations: room.getVisibleOperations() });

    // Broadcast user joined (to everyone else)
    socket.broadcast.emit('user_joined', { userId: socket.id, username: socket.data.username, color: room.users[socket.id].color });
  });

  // cursor updates
  socket.on('cursor_move', data => {
    // Broadcast to everyone else
    socket.broadcast.emit('cursor', { userId: socket.id, x: data.x, y: data.y });
  });

  // stroke events
  socket.on('begin_stroke', op => {
    const id = op.id || uuidv4();
    const fullOp = Object.assign({ id, userId: socket.id, points: [], visible: true }, op);
    room.pushOperation(fullOp);
    // broadcast to everyone else
    socket.broadcast.emit('stroke', fullOp);
    // acknowledge
    socket.emit('stroke_ack', { id });
  });

  socket.on('stroke_chunk', ({ id, points, final }) => {
    const op = room.operations.find(o => o.id === id);
    if (op) {
      op.points.push(...points);
    }
    // broadcast chunk to everyone else
    socket.broadcast.emit('stroke_chunk', { id, points, final, userId: socket.id });
  });

  socket.on('end_stroke', ({ id }) => {
    // broadcast to everyone else
    socket.broadcast.emit('stroke_end', { id, userId: socket.id });
  });

  socket.on('undo', () => {
    const removedId = room.undo();
    // Broadcast to everyone
    if (removedId) io.emit('remove_op', { opId: removedId });
  });

  socket.on('redo', () => {
    const restoredId = room.redo();
    // Broadcast to everyone
    if (restoredId) io.emit('restore_op', { opId: restoredId });
  });

  socket.on('disconnect', () => {
    console.log('socket disconnected', socket.id);
    // Remove user from the global room
    delete room.users[socket.id];
    // Broadcast to everyone
    io.emit('user_left', { userId: socket.id });
  });
});

function assignColor(id) {
  // deterministic simple palette by hashing id
  const palette = ['#e6194b','#3cb44b','#ffe119','#4363d8','#f58231','#911eb4','#46f0f0','#f032e6','#bcf60c','#fabebe'];
  let n = 0;
  for (let i = 0; i < id.length; ++i) n += id.charCodeAt(i);
  return palette[n % palette.length];
}

// ==========================================================
//
// ONLY CHANGE THIS LINE IF YOU GET A "port 3000" ERROR
//
// const PORT = process.env.PORT || 3000;
//
// Change it to this:
// const PORT = process.env.PORT || 3001;
//
// ==========================================================

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log('Server listening on', PORT));