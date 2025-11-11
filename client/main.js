// App wiring
window.AppState = { tool: true, color: '#000', width: 4 }; // true = brush, false = eraser
const socket = SocketClient.connect();

socket.on('connect', () => {
  // join main room with a prompt username
  const username = prompt('Enter your name') || ('User-' + socket.id.slice(0,4));
  // The server will just ignore 'roomId' and only use the username
  socket.emit('join_room', { roomId: 'main', username });
});

const canvasApp = createCanvas(document.getElementById('canvasWrap'), socket);

// toolbar wiring
const colorEl = document.getElementById('color');
colorEl.addEventListener('input', e => { window.AppState.color = e.target.value; });
const widthEl = document.getElementById('width');
widthEl.addEventListener('input', e => { window.AppState.width = e.target.value; });

// === MODIFIED SECTION START ===
const canvasEl = document.getElementById('c');
const brushBtn = document.getElementById('brushBtn');
const eraserBtn = document.getElementById('eraserBtn');

brushBtn.addEventListener('click', () => {
  window.AppState.tool = true; // true = brush
  brushBtn.classList.add('active');
  eraserBtn.classList.remove('active');
  canvasEl.classList.remove('eraser-mode');
});

eraserBtn.addEventListener('click', () => {
  window.AppState.tool = false; // false = eraser
  eraserBtn.classList.add('active');
  brushBtn.classList.remove('active');
  canvasEl.classList.add('eraser-mode');
});
// === MODIFIED SECTION END ===

document.getElementById('undo').addEventListener('click', () => canvasApp.undo());
document.getElementById('redo').addEventListener('click', () => canvasApp.redo());

// show cursors for existing users when room_state arrives
socket.on('room_state', ({ users }) => {
  for (const uid in users) {
    canvasApp.createCursor(uid, users[uid].username, users[uid].color);
  }
});