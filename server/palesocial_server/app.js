// cPanel/Passenger startup entrypoint. The application listens on the PORT assigned by the host.
module.exports = require('./src/server').server;
