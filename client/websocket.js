// wrapper around socket.io client
const SocketClient = (function(){
  let socket;
  function connect(opts){
    socket = io();
    socket.on('connect', () => console.log('connected', socket.id));
    return socket;
  }
  return { connect };
})();

window.SocketClient = SocketClient;