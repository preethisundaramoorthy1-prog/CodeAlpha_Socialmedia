const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

// Database setup
const db = new sqlite3.Database('./socialmedia.db');

// Initialize database
db.serialize(() => {
  // Users table
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    bio TEXT,
    avatar TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Posts table
  db.run(`CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    content TEXT NOT NULL,
    image_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // Comments table
  db.run(`CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER,
    user_id INTEGER,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (post_id) REFERENCES posts(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // Likes table
  db.run(`CREATE TABLE IF NOT EXISTS likes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER,
    user_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(post_id, user_id),
    FOREIGN KEY (post_id) REFERENCES posts(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // Followers table
  db.run(`CREATE TABLE IF NOT EXISTS followers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    follower_id INTEGER,
    following_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(follower_id, following_id),
    FOREIGN KEY (follower_id) REFERENCES users(id),
    FOREIGN KEY (following_id) REFERENCES users(id)
  )`);
});

// Routes
app.use(express.static('public'));

// User registration
app.post('/api/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    db.run(
      'INSERT INTO users (username, email, password) VALUES (?, ?, ?)',
      [username, email, hashedPassword],
      function(err) {
        if (err) {
          return res.status(400).json({ error: 'Username or email already exists' });
        }
        res.json({ message: 'User registered successfully', userId: this.lastID });
      }
    );
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// User login
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  db.get('SELECT * FROM users WHERE username = ?', [username], async (err, user) => {
    if (err) {
      return res.status(500).json({ error: 'Internal server error' });
    }
    if (!user) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    res.json({ 
      message: 'Login successful', 
      user: { id: user.id, username: user.username, email: user.email }
    });
  });
});

// Get all users
app.get('/api/users', (req, res) => {
  db.all('SELECT id, username, email, bio, avatar, created_at FROM users', [], (err, users) => {
    if (err) {
      return res.status(500).json({ error: 'Internal server error' });
    }
    res.json(users);
  });
});

// Get user by ID
app.get('/api/users/:id', (req, res) => {
  const userId = req.params.id;
  
  db.get('SELECT id, username, email, bio, avatar, created_at FROM users WHERE id = ?', [userId], (err, user) => {
    if (err) {
      return res.status(500).json({ error: 'Internal server error' });
    }
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
  });
});

// Update user profile
app.put('/api/users/:id', (req, res) => {
  const userId = req.params.id;
  const { bio, avatar } = req.body;
  
  db.run(
    'UPDATE users SET bio = ?, avatar = ? WHERE id = ?',
    [bio, avatar, userId],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Internal server error' });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: 'User not found' });
      }
      res.json({ message: 'Profile updated successfully' });
    }
  );
});

// Create post
app.post('/api/posts', (req, res) => {
  const { user_id, content, image_url } = req.body;
  
  if (!user_id || !content) {
    return res.status(400).json({ error: 'User ID and content are required' });
  }

  db.run(
    'INSERT INTO posts (user_id, content, image_url) VALUES (?, ?, ?)',
    [user_id, content, image_url],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Internal server error' });
      }
      res.json({ message: 'Post created successfully', postId: this.lastID });
    }
  );
});

// Get all posts
app.get('/api/posts', (req, res) => {
  db.all(`
    SELECT p.*, u.username, u.avatar 
    FROM posts p 
    JOIN users u ON p.user_id = u.id 
    ORDER BY p.created_at DESC
  `, [], (err, posts) => {
    if (err) {
      return res.status(500).json({ error: 'Internal server error' });
    }
    res.json(posts);
  });
});

// Get posts by user
app.get('/api/users/:id/posts', (req, res) => {
  const userId = req.params.id;
  
  db.all(`
    SELECT p.*, u.username, u.avatar 
    FROM posts p 
    JOIN users u ON p.user_id = u.id 
    WHERE p.user_id = ? 
    ORDER BY p.created_at DESC
  `, [userId], (err, posts) => {
    if (err) {
      return res.status(500).json({ error: 'Internal server error' });
    }
    res.json(posts);
  });
});

// Add comment
app.post('/api/posts/:id/comments', (req, res) => {
  const postId = req.params.id;
  const { user_id, content } = req.body;
  
  if (!user_id || !content) {
    return res.status(400).json({ error: 'User ID and content are required' });
  }

  db.run(
    'INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)',
    [postId, user_id, content],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Internal server error' });
      }
      res.json({ message: 'Comment added successfully', commentId: this.lastID });
    }
  );
});

// Get comments for a post
app.get('/api/posts/:id/comments', (req, res) => {
  const postId = req.params.id;
  
  db.all(`
    SELECT c.*, u.username, u.avatar 
    FROM comments c 
    JOIN users u ON c.user_id = u.id 
    WHERE c.post_id = ? 
    ORDER BY c.created_at ASC
  `, [postId], (err, comments) => {
    if (err) {
      return res.status(500).json({ error: 'Internal server error' });
    }
    res.json(comments);
  });
});

// Like a post
app.post('/api/posts/:id/like', (req, res) => {
  const postId = req.params.id;
  const { user_id } = req.body;
  
  if (!user_id) {
    return res.status(400).json({ error: 'User ID is required' });
  }

  db.run(
    'INSERT OR IGNORE INTO likes (post_id, user_id) VALUES (?, ?)',
    [postId, user_id],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Internal server error' });
      }
      res.json({ message: 'Post liked successfully' });
    }
  );
});

// Unlike a post
app.delete('/api/posts/:id/like', (req, res) => {
  const postId = req.params.id;
  const { user_id } = req.body;
  
  if (!user_id) {
    return res.status(400).json({ error: 'User ID is required' });
  }

  db.run(
    'DELETE FROM likes WHERE post_id = ? AND user_id = ?',
    [postId, user_id],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Internal server error' });
      }
      res.json({ message: 'Post unliked successfully' });
    }
  );
});

// Get like count for a post
app.get('/api/posts/:id/likes', (req, res) => {
  const postId = req.params.id;
  
  db.get('SELECT COUNT(*) as like_count FROM likes WHERE post_id = ?', [postId], (err, result) => {
    if (err) {
      return res.status(500).json({ error: 'Internal server error' });
    }
    res.json(result);
  });
});

// Follow a user
app.post('/api/users/:id/follow', (req, res) => {
  const followingId = req.params.id;
  const { follower_id } = req.body;
  
  if (!follower_id) {
    return res.status(400).json({ error: 'Follower ID is required' });
  }

  if (follower_id == followingId) {
    return res.status(400).json({ error: 'You cannot follow yourself' });
  }

  db.run(
    'INSERT OR IGNORE INTO followers (follower_id, following_id) VALUES (?, ?)',
    [follower_id, followingId],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Internal server error' });
      }
      res.json({ message: 'User followed successfully' });
    }
  );
});

// Unfollow a user
app.delete('/api/users/:id/unfollow', (req, res) => {
  const followingId = req.params.id;
  const { follower_id } = req.body;
  
  if (!follower_id) {
    return res.status(400).json({ error: 'Follower ID is required' });
  }

  db.run(
    'DELETE FROM followers WHERE follower_id = ? AND following_id = ?',
    [follower_id, followingId],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Internal server error' });
      }
      res.json({ message: 'User unfollowed successfully' });
    }
  );
});

// Get followers count for a user
app.get('/api/users/:id/followers', (req, res) => {
  const userId = req.params.id;
  
  db.get('SELECT COUNT(*) as follower_count FROM followers WHERE following_id = ?', [userId], (err, result) => {
    if (err) {
      return res.status(500).json({ error: 'Internal server error' });
    }
    res.json(result);
  });
});

// Get following count for a user
app.get('/api/users/:id/following', (req, res) => {
  const userId = req.params.id;
  
  db.get('SELECT COUNT(*) as following_count FROM followers WHERE follower_id = ?', [userId], (err, result) => {
    if (err) {
      return res.status(500).json({ error: 'Internal server error' });
    }
    res.json(result);
  });
});

// Get feed for a user (posts from users they follow)
app.get('/api/users/:id/feed', (req, res) => {
  const userId = req.params.id;
  
  db.all(`
    SELECT p.*, u.username, u.avatar 
    FROM posts p 
    JOIN users u ON p.user_id = u.id 
    WHERE p.user_id IN (SELECT following_id FROM followers WHERE follower_id = ?)
    OR p.user_id = ?
    ORDER BY p.created_at DESC
  `, [userId, userId], (err, posts) => {
    if (err) {
      return res.status(500).json({ error: 'Internal server error' });
    }
    res.json(posts);
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});