const { port } = require('./config/env');
const connectDB = require('./config/db');
const { server } = require('./app');

connectDB();

server.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
