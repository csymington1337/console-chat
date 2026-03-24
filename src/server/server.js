const express = require('express');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const http = require('http');
const socketio = require('socket.io');

const app = express();
const PORT = 3000;

const server = http.createServer(app);
const io = socketio(server);

// Middleware
app.use(bodyParser.json());

// MongoDB connection
mongoose.connect('mongodb://localhost:27017/consolechat', {
});

const db = mongoose.connection;
db.on('error', console.error.bind(console, 'MongoDB connection error:'));
db.once('open', () => {
    console.log('Connected to MongoDB');
});

// User schema
const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    online: { type: Boolean, default: false }
});

const User = mongoose.model('User', userSchema);

// Login endpoint
app.post('/login', async (req, res) => {
    const { username, password } = req.body;
    const usernamePattern = /^[a-zA-Z0-9_]{5,30}$/;
    const passwordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,50}$/;

    // input validation
    if (!username || typeof username !== 'string' || username.trim().length < 5 || username.trim().length > 30) {
        return res.json({ success: false, message: 'Username must be between 5 and 30 characters.' });
    } else if (!usernamePattern.test(username)) {
        return res.json({ success: false, message: 'Username may only contain uppercase and lowercase letters, numbers and underscores.' });
    }
    if (!password || typeof password !== 'string' || password.length < 8 || password.length > 50) {
        return res.json({ success: false, message: 'Invalid password format.' });
    } else if (!passwordPattern.test(password)) {
        return res.json({ success: false, message: 'Invalid password format.' });
    }
    try {
        // find user in DB
        const user = await User.findOne({ username });
        if (user) {
            const isMatch = await bcrypt.compare(password, user.password);
            if (isMatch) {
                await User.updateOne({ username }, { $set: { online: true } });
                res.json({ success: true, message: 'Login successful!' });
            } else {
                res.json({ success: false, message: 'Invalid username or password.' });
            }
        } else {
            res.json({ success: false, message: 'Invalid username or password.' });
        }
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error.' });
    }
});

// registration endpoint
app.post('/register', async (req, res) => {
    const { username, password, email } = req.body;
    const usernamePattern = /^[a-zA-Z0-9_]{5,30}$/;
    const passwordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,50}$/;
    const emailPattern = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

    // input validation
    if (!username || typeof username !== 'string' || username.trim().length < 5 || username.trim().length > 30) {
        return res.json({ success: false, message: 'Username must be between 5 and 30 characters.' });
    } else if (!usernamePattern.test(username)) {
        return res.json({ success: false, message: 'Username may only contain uppercase and lowercase letters, numbers and underscores.' });
    }

    if (!password || typeof password !== 'string' || password.length < 8 || password.length > 50) {
        return res.json({ success: false, message: 'Password must be between 8 and 50 characters.' });
    } else if (!passwordPattern.test(password)) {
        return res.json({ success: false, message: 'Invalid format. Password must contain at least one uppercase\nand one lowercase letter, one number, and one special character.' });
    }

    if (!email || typeof email !== 'string' || email.length < 2) {
        return res.json({ success: false, message: 'Email must be at least 2 characters.' });
    } else if (!emailPattern.test(email)) {
        return res.json({ success: false, message: 'Please enter a valid email address.' });
    }

    try {
        // Check if username or email already exists
        const existingUser = await User.findOne({ $or: [{ username }, { email }] });
        if (existingUser) {
            return res.json({ success: false, message: 'Username or email already exists. Please try again.' });
        }

        // hash the password
        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(password, saltRounds);

        // create and save the new user
        const newUser = new User({
            username,
            password: hashedPassword,
            email
        });

        await newUser.save();

        res.json({ success: true, message: 'Registration successful!' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error.' });
    }
});

// get users list
app.get('/users', async (req, res) => {
    try {
        const users = await User.find({}, 'username online').sort({ username: 1 }); // return usernames in alphabetical order and online status
        res.json({ success: true, users });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error.' });
    }
});

// logout endpoint
app.post('/logout', async (req, res) => {
    const { username } = req.body;
    try {
        await User.updateOne({ username }, { $set: { online: false } });
        res.json({ success: true, message: 'Logout successful!' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error.' });
    }
});

// message display in real-time "chat room" appearance
io.on('connection', (socket) => {
    socket.on('login', (username) => {
        socket.join(username); // Join room for this user
    });

    socket.on('directMessage', ({ sender, recipient, message }) => {
        io.to(recipient).emit('receiveMessage', { sender, message });
        io.to(sender).emit('receiveMessage', { sender, message }); // Optionally echo to sender
    });
});

server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
