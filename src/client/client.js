const readline = require('readline');
const axios = require('axios');
const io = require('socket.io-client');
const socket = io('http://localhost:3000');
let rl;
let currentUsername = null;

//helper functions

// display list of users
function showUserList(callback) {
    axios.get('http://localhost:3000/users')
    .then(response => {
        if (response.data.success) {
            const users = response.data.users;

            // sort users alphabetically
            users.sort((a, b) => a.username.localeCompare(b.username));
            const offlineUsers = users.filter(user => !user.online);
            const onlineUsers = users.filter(user => user.online);

            //group offline and online users
            console.log('Offline');
            offlineUsers.forEach(user => console.log(user.username));
            console.log('\nOnline');
            onlineUsers.forEach(user => console.log(user.username));
        } else {
            console.log('Failed to fetch users:', response.data.message);
        }
        if (callback) callback();
    })
    .catch(error => {
        console.error('Error connecting to server:', error.message);
        if (callback) callback();
    });
}

// user logout logic
function logout(username) {
    axios.post('http://localhost:3000/logout', { username })
        .then(response => {
            if (response.data.success) {
                console.log('Logout successful!');
            } else {
                console.log('Logout failed:', response.data.message);
            }
        })
        .catch(error => {
            console.error('Error connecting to server:', error.message);
        });
}

// users can reply without entering the username
function directMessageLoop(rl, senderUsername, recipientUsername) {
    rl.question('Type your message or "RETURN" to go back: ', (message) => {
        if (message === 'RETURN') {
            showMainMenu();
            return;
        }
        socket.emit('directMessage', { sender: senderUsername, recipient: recipientUsername, message });
        // Wait for reply or send another message
        directMessageLoop(rl, senderUsername, recipientUsername);
    });
}

// real-time messaging
function directMessage(rl, senderUsername) {
    rl.question('Type the exact username to message or "RETURN" to return to previous menu: ', (recipientUsername) => {
        if (recipientUsername === 'RETURN') {
            showMainMenu();
            return;
        }
        directMessageLoop(rl, senderUsername, recipientUsername);
    });
}

socket.on('receiveMessage', ({ sender, message }) => {
    // Only show "Message received!" if the sender is not the current user
    if (sender !== currentUsername) {
        console.log(`\nMessage received!\n${sender}> ${message}`);
    } else {
        // Just show the message prompt for your own sent messages
        console.log(`${sender}> ${message}`);
    }

    // ...existing reply loop logic...
    if (rl) {
        rl.close();
    }
    rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    const replyLoop = () => {
        rl.question('Type your reply or "RETURN" to go back: ', (reply) => {
            if (reply.trim().toLowerCase() === 'return') {
                rl.close();
                showMainMenu();
                return;
            }
            socket.emit('directMessage', { sender: currentUsername, recipient: sender, message: reply });
            replyLoop();
        });
    };
    replyLoop();
});

//menu functions

function messagingOptions(rl, username) {
    // offer messaging option
    rl.question('1) Send a message 2) Quit: ', (choice) => {
        if (choice === '1') {
            directMessage(rl, username);

        } else if (choice === '2') {
            logout(username);
            console.log(`Logging out ${username}, goodbye!`);
            rl.close();
            process.exit(0);

        } else {
            console.log('You have chosen an invalid option, please try again.\n');
            messagingOptions(rl, username);
        }
    });
}

//user login logic
function promptLogin(rl) {
    rl.question('To log in, please enter your username: ', (username) => {
        rl.question('Please enter your password: ', (password) => {
            axios.post('http://localhost:3000/login', { username, password })
                .then(response => {
                    if (response.data.success) {
                        console.log('Login successful!');
                        socket.emit('login', username);
                        currentUsername = username;
                        showUserList(() => messagingOptions(rl, username));

                    } else {
                        console.log('Login failed:', response.data.message);
                        // offer user another attempt
                        promptLogin(rl);
                    }
                })
                .catch(error => {
                    console.error('Error connecting to server:', error.message);
                    rl.close();
                });
        });
    });
}

//user registration logic
function promptRegistration(rl) {
    rl.question('To register, please choose a username.\nYour username must be between 5 and 30 characters and\ncan contain uppercase and lowercase letters, numbers and underscores: ', (username) => {
        rl.question('Please choose a password between 8 and 50 characters.\nYour password must contain at least one uppercase and one\nlowercase letter, one number, and one special character: ', (password) => {
            rl.question('Please enter your email address: ', (email) => {
                axios.post('http://localhost:3000/register', { username, password, email })
                    .then(response => {
                        if (response.data.success) {
                            console.log('Registration successful!');
                            rl.close();
                            showMainMenu();
                        } else {
                            console.log('Registration failed:', response.data.message);
                            promptRegistration(rl);
                        }
                    })
                    .catch(error => {
                        console.error('Error connecting to server:', error.message);
                        rl.close();
                    });
            });
        });
    });
}

//displaying main menu options
function showMainMenu() {
    console.log("Please choose an option");

    rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    rl.question('1) Login 2) Register 3) Quit: ', (choice) => {
        if (choice === '1') {
            promptLogin(rl);

        } else if (choice === '2') {
            promptRegistration(rl);

        } else if (choice === '3') {
            // logout if user is logged in
            if (currentUsername) {
                logout(currentUsername);
                console.log(`Logging out ${currentUsername}, goodbye!`);
            } else {
                console.log('Goodbye!');
            }
            rl.close();
            process.exit(0);

        } else {
            console.log('You have chosen an invalid option, please try again.\n');
            showMainMenu();
        }
    });
}

// Entry point
function startChat() {

    console.log("*".repeat(40));
    console.log("       Welcome to Console Chat!");
    console.log("*".repeat(40));

    showMainMenu();
}

startChat();