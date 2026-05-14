const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

const PORT = process.env.PORT || 8000;

// State to hold rooms and users
const rooms = {
  'Band 1 (VHF)': { id: 'band-1', users: [], type: 'public' },
  'Band 2 (UHF)': { id: 'band-2', users: [], type: 'public' },
  'Band 3 (CB)': { id: 'band-3', users: [], type: 'public' },
};

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Send available rooms to newly connected user
  socket.emit('available_rooms', rooms);

  socket.on('join_room', ({ roomId, username }) => {
    socket.join(roomId);
    console.log(`${username} (${socket.id}) joined room: ${roomId}`);
    
    // Find room name from ID if possible
    let roomObj = Object.values(rooms).find(r => r.id === roomId);
    if (!roomObj) {
      // It's a custom room
      roomObj = { id: roomId, users: [], type: 'custom' };
      rooms[roomId] = roomObj;
    }
    
    // Add user to room state
    if (!roomObj.users.find(u => u.id === socket.id)) {
      roomObj.users.push({ id: socket.id, username });
    }

    // Notify others in the room
    socket.to(roomId).emit('user_joined', { id: socket.id, username });
    
    // Send all current users in the room to the newly joined user
    const otherUsers = roomObj.users.filter(u => u.id !== socket.id);
    socket.emit('room_users', otherUsers);
    
    // Broadcast updated rooms list to everyone
    io.emit('available_rooms', rooms);
  });

  socket.on('leave_room', ({ roomId, username }) => {
    socket.leave(roomId);
    console.log(`${username} (${socket.id}) left room: ${roomId}`);
    
    let roomObj = Object.values(rooms).find(r => r.id === roomId);
    if (roomObj) {
      roomObj.users = roomObj.users.filter(u => u.id !== socket.id);
      
      // If custom room is empty, we can delete it
      if (roomObj.type === 'custom' && roomObj.users.length === 0) {
        // Find key and delete
        const key = Object.keys(rooms).find(k => rooms[k].id === roomId);
        if (key) delete rooms[key];
      }
    }

    socket.to(roomId).emit('user_left', socket.id);
    io.emit('available_rooms', rooms);
  });

  // WebRTC Signaling
  socket.on('offer', (payload) => {
    io.to(payload.target).emit('offer', payload);
  });

  socket.on('answer', (payload) => {
    io.to(payload.target).emit('answer', payload);
  });

  socket.on('ice-candidate', (payload) => {
    io.to(payload.target).emit('ice-candidate', payload);
  });

  socket.on('send_emoji', (payload) => {
    io.to(payload.roomId).emit('receive_emoji', {
      emoji: payload.emoji,
      senderId: socket.id,
      senderName: payload.username,
      id: Math.random().toString(36).substring(7)
    });
  });

  socket.on('disconnecting', () => {
    // Handle user leaving all rooms they were in
    for (const roomId of socket.rooms) {
      if (roomId !== socket.id) {
        socket.to(roomId).emit('user_left', socket.id);
        
        // Remove from state
        let roomObj = Object.values(rooms).find(r => r.id === roomId);
        if (roomObj) {
          roomObj.users = roomObj.users.filter(u => u.id !== socket.id);
          if (roomObj.type === 'custom' && roomObj.users.length === 0) {
             const key = Object.keys(rooms).find(k => rooms[k].id === roomId);
             if (key) delete rooms[key];
          }
        }
      }
    }
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    io.emit('available_rooms', rooms);
  });
});

server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
