const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { jwtSecret } = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');

const generateToken = (userId) =>
  jwt.sign({ id: String(userId) }, jwtSecret, {
    expiresIn: '7d',
  });

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
});

// Anyone can register, but always as a participant.
// Volunteer, core and admin roles are granted later (see adminController).
const registerUser = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(400).json({ message: 'User already exists' });
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const user = await User.create({
    name,
    email,
    password: hashedPassword,
    role: 'participant',
  });

  return res.status(201).json({
    message: 'User registered successfully',
    user: publicUser(user),
  });
});

const loginUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email });
  if (!user) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  return res.status(200).json({
    token: generateToken(user._id),
    user: publicUser(user),
  });
});

const getMe = asyncHandler(async (req, res) => {
  return res.status(200).json(publicUser(req.user));
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id);
  const matches = await bcrypt.compare(currentPassword, user.password);
  if (!matches) {
    return res.status(400).json({ message: 'Current password is incorrect' });
  }

  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();

  return res.status(200).json({ message: 'Password updated' });
});

module.exports = {
  registerUser,
  loginUser,
  getMe,
  changePassword,
};
