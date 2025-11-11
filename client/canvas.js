/*
  Responsibilities:
  - local drawing, batching points
  - render strokes and replay operations
  - cursor display for other users
*/

function createCanvas(container, socket) {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');

  // STATE
  const state = {
    drawing: false,
    currentOp: null,
    opsById: {}, // local mirror of server ops
    order: [],
    cursors: {},
    users: {}, 
  };

  // Resize
  function resize(){
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * devicePixelRatio;
    canvas.height = rect.height * devicePixelRatio;
    ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);
    replayAll();
  }
  window.addEventListener('resize', resize);
  resize();

  // draw helper
  function drawStroke(op) {
    if (!op || !op.points || op.points.length===0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = op.width;
    if (op.mode === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = op.color || '#000';
    }
    ctx.beginPath();
    const p0 = op.points[0];
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < op.points.length; ++i) {
      const p = op.points[i];
      const midx = (p.x + op.points[i-1].x) / 2;
      const midy = (p.y + op.points[i-1].y) / 2;
      ctx.quadraticCurveTo(op.points[i-1].x, op.points[i-1].y, midx, midy);
    }
    ctx.stroke();
    ctx.restore();
  }

  function clearCanvas() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
  }

  function replayAll() {
    clearCanvas();
    // draw in order
    for (const id of state.order) {
      const op = state.opsById[id];
      if (op && op.visible !== false) drawStroke(op);
    }
  }

  // pointer event handling
  function toCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left);
    const y = (e.clientY - rect.top);
    return { x, y };
  }

  // batching
  let sendTimer = null;
  function scheduleSend(opId) {
    if (sendTimer) return;
    sendTimer = setTimeout(() => {
      const op = state.opsById[opId];
      if (op && op._unsent && op._unsent.length) {
        socket.emit('stroke_chunk', { id: opId, points: op._unsent.splice(0, op._unsent.length), final: false });
      }
      sendTimer = null;
    }, 60);
  }

  // API for toolbar to start a stroke
  function beginStroke({ id, color, width, mode }){
    const op = { id, userId: socket.id, color, width, mode, points: [], visible:true, _unsent: [] };
    state.opsById[id] = op;
    state.order.push(id);
    socket.emit('begin_stroke', op);
    return op;
  }

  function endStroke(id) {
    const op = state.opsById[id];
    if (!op) return;
    // flush
    if (op._unsent && op._unsent.length) socket.emit('stroke_chunk', { id, points: op._unsent.splice(0, op._unsent.length), final: true });
    socket.emit('end_stroke', { id });
  }

  // mouse handling
  let pointerId = null;
  function pointerDown(e){
    if (e.button !== 0) return;
    state.drawing = true;
    const coords = toCanvasCoords(e);
    const tool = window.AppState.tool;
    const id = 'op-' + Date.now() + '-' + Math.random().toString(36).slice(2,8);
    state.currentOp = beginStroke({ id, color: window.AppState.color, width: parseInt(window.AppState.width), mode: tool ? 'brush' : 'eraser' });
    state.currentOp.points.push(coords);
    state.currentOp._unsent.push(coords);
    drawStroke(state.currentOp);
    scheduleSend(state.currentOp.id);
  }
  function pointerMove(e){
    const coords = toCanvasCoords(e);
    // send cursor
    socket.emit('cursor_move', { x: coords.x, y: coords.y });
    if (!state.drawing) return;
    const op = state.currentOp;
    if (!op) return;
    op.points.push(coords);
    op._unsent.push(coords);
    drawStroke({ ...op, points: op.points.slice(-4) }); // incremental draw optimization
    scheduleSend(op.id);
  }
  function pointerUp(e){
    if (!state.drawing) return;
    state.drawing = false;
    endStroke(state.currentOp.id);
    state.currentOp = null;
  }

  canvas.addEventListener('pointerdown', pointerDown);
  window.addEventListener('pointermove', pointerMove);
  window.addEventListener('pointerup', pointerUp);

  // remote event handlers
  socket.on('room_state', ({ users, operations }) => {
    // load operations
    for (const op of operations) {
      state.opsById[op.id] = op;
      if (!state.order.includes(op.id)) state.order.push(op.id);
    }
    state.users = users; 
    replayAll();
    updateUserList(state.users); 
  });

  socket.on('user_joined', ({ userId, username, color }) => {
    state.users[userId] = { username, color }; 
    createCursor(userId, username, color);
    updateUserList(state.users); 
  });
  socket.on('user_left', ({ userId }) => {
    delete state.users[userId]; 
    removeCursor(userId);
    updateUserList(state.users); 
  });

  socket.on('stroke', op => {
    // add shell op
    state.opsById[op.id] = op;
    if (!state.order.includes(op.id)) state.order.push(op.id);
    // don't replay until we receive chunks, but for simplicity we call replay
    replayAll();
  });

  socket.on('stroke_chunk', ({ id, points, final, userId }) => {
    const op = state.opsById[id];
    if (!op) return;
    op.points.push(...points);
    if (final) {
      // nothing extra
    }
    replayAll();
  });

  socket.on('remove_op', ({ opId }) => {
    const op = state.opsById[opId];
    if (op) op.visible = false;
    replayAll();
  });

  socket.on('restore_op', ({ opId }) => {
    const op = state.opsById[opId];
    if (op) op.visible = true;
    replayAll();
  });

  socket.on('cursor', ({ userId, x, y }) => {
    moveCursor(userId, x, y);
  });

  // cursor DOM
  function createCursor(userId, name, color) {
    if (state.cursors[userId]) return;
    const el = document.createElement('div');
    el.className = 'cursor';
    el.style.background = color || '#000';
    el.title = name || userId;
    document.getElementById('canvasWrap').appendChild(el);
    state.cursors[userId] = el;
  }
  function moveCursor(userId, x, y) {
    const el = state.cursors[userId];
    if (!el) return;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
  }
  function removeCursor(userId) {
    const el = state.cursors[userId];
    if (!el) return;
    el.remove();
    delete state.cursors[userId];
  }

  // === MODIFIED SECTION START ===
  function updateUserList(users) {
    const el = document.getElementById('userList');
    const parts = [];
    for (const uid in users) {
        parts.push(`<span style="color:${users[uid].color}">${users[uid].username}</span>`);
    }
    // Added the "Online Users: " prefix with <strong> for bold text
    el.innerHTML = `<strong>Online Users:</strong> ${parts.join(' | ')}`;
  }
  // === MODIFIED SECTION END ===

  // expose undo/redo
  return {
    undo: () => socket.emit('undo'),
    redo: () => socket.emit('redo'),
    createCursor,
    removeCursor,
  };
}

window.createCanvas = createCanvas;