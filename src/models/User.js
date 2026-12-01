/**
 * src/models/User.js
 *
 * Mongoose schema for the User document.
 * We store hashed passwords only — never plaintext.
 * refreshTokenHash stores a bcrypt hash of the refresh token so we can
 * verify on /refresh and invalidate on /logout without storing the raw token.
 */

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },

    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,           // creates a MongoDB unique index
      lowercase: true,        // always store emails in lower-case
      trim: true,
    },

    passwordHash: {
      type: String,
      required: true,
      select: false,          // never returned in queries by default (must opt-in with .select('+passwordHash'))
    },

    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },

    // We store a HASH of the refresh token (bcrypt, cost 8).
    // On /refresh we bcrypt.compare(incoming, hash).
    // On /logout we set this to null so old tokens can't be reused.
    refreshTokenHash: {
      type: String,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true, // adds createdAt and updatedAt automatically
  }
);

/**
 * Instance method: compare a plain-text password against the stored hash.
 * Called after explicitly selecting passwordHash: User.findOne().select('+passwordHash')
 */
userSchema.methods.comparePassword = async function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

export const User = mongoose.model('User', userSchema);
