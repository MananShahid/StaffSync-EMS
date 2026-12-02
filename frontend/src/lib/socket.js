import { io } from "socket.io-client";

// One shared Socket.io connection for the signed-in session. The server
// authenticates the handshake with the same httpOnly cookie as the REST API,
// so the browser never handles a token.
let socket = null;

export const getSocket = () => {
  if (!socket) {
    socket = io({
      autoConnect: false,
      withCredentials: true,
    });
  }
  return socket;
};

export const connectSocket = () => {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
};

export const disconnectSocket = () => {
  if (socket) socket.disconnect();
};
