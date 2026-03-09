// Global state
let currentUser = null;
let currentUserId = null;
const API_URL = "http://localhost:3000/api/";
// DOM Elements
const authModal = document.getElementById('authModal');
const app = document.getElementById('app');
const currentUserSpan = document.getElementById('currentUser');
const feedPostsContainer = document.getElementById('feedPosts');
const usersListContainer = document.getElementById('usersList');
const profilePostsContainer = document.getElementById('profilePosts');

// Initialize app
document.addEventListener('DOMContentLoaded', () => {

    // Check if user is already logged in
    const savedUser = localStorage.getItem('currentUser');

    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        currentUserId = currentUser.id;

        // ⭐ show edit profile button
        document.getElementById("editProfileBtn").style.display = "block";

        showApp();
        loadFeed();
    }

    // Event Listeners
    document.getElementById('loginForm').addEventListener('submit', handleLogin);
    document.getElementById('registerForm').addEventListener('submit', handleRegister);
    document.getElementById('editProfileForm').addEventListener('submit', handleEditProfile);

    document.getElementById("cancelEditBtn").addEventListener("click", closeEditProfile);
    document.getElementById("editProfileBtn").addEventListener("click", openEditProfile);

});

// Authentication Functions
async function handleLogin(e) {
    e.preventDefault();

    const username = document.getElementById("loginUsername").value;
    const password = document.getElementById("loginPassword").value;

    const response = await fetch("/api/login", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ username, password })
    });

    const data = await response.json();

    if (response.ok) {

        currentUser = data.user;

        // ⭐ VERY IMPORTANT
        currentUserId = currentUser.id;

        localStorage.setItem("currentUser", JSON.stringify(currentUser));

        // show edit button
        document.getElementById("editProfileBtn").addEventListener("click", openEditProfile);

        showApp();
        loadFeed();

    } else {
        alert(data.error);
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const username = document.getElementById('registerUsername').value;
    const email = document.getElementById('registerEmail').value;
    const password = document.getElementById('registerPassword').value;

    try {
        const response = await fetch('/api/register', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ username, email, password })
        });

        const data = await response.json();

        if (response.ok) {
            alert('Registration successful! Please login.');
            showTab('login');
        } else {
            alert(data.error || 'Registration failed');
        }
    } catch (error) {
        console.error('Registration error:', error);
        alert('An error occurred during registration');
    }
}

function logout() {
    currentUser = null;
    currentUserId = null;
    localStorage.removeItem('currentUser');
    showAuth();
    feedPostsContainer.innerHTML = '';
    usersListContainer.innerHTML = '';
    profilePostsContainer.innerHTML = '';
}

// UI Functions
function showTab(tabName) {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const loginBtn = document.querySelector('.tab-btn:nth-child(1)');
    const registerBtn = document.querySelector('.tab-btn:nth-child(2)');

    if (tabName === 'login') {
        loginForm.classList.add('active');
        registerForm.classList.remove('active');
        loginBtn.classList.add('active');
        registerBtn.classList.remove('active');
    } else {
        loginForm.classList.remove('active');
        registerForm.classList.add('active');
        loginBtn.classList.remove('active');
        registerBtn.classList.add('active');
    }
}

function showApp() {
    authModal.classList.remove('active');
    app.classList.remove('hidden');
    currentUserSpan.textContent = currentUser.username;
}

function showAuth() {
    authModal.classList.add('active');
    app.classList.add('hidden');
}

function showSection(sectionName) {
    // Update nav buttons
    document.querySelectorAll('nav button').forEach(btn => {
        btn.classList.remove('active');
    });
    event.target.classList.add('active');

    // Show/hide sections
    document.querySelectorAll('.section').forEach(section => {
        section.classList.remove('active');
    });
    document.getElementById(sectionName).classList.add('active');

    // Load section data
    if (sectionName === 'feed') {
        loadFeed();
    } else if (sectionName === 'explore') {
        loadUsers();
    } else if (sectionName === 'profile') {
        loadProfile();
    }
}

// API Functions
async function apiCall(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...options.headers
        }
    });
    return response.json();
}

// Feed Functions
async function loadFeed() {
    try {
        const posts = await apiCall(`/api/users/${currentUserId}/feed`);
        renderPosts(posts, feedPostsContainer);
    } catch (error) {
        console.error('Error loading feed:', error);
    }
}

async function createPost() {
    const content = document.getElementById('postContent').value;

    if (!content.trim()) {
        alert('Please enter some content');
        return;
    }

    try {
        await apiCall('/api/posts', {
            method: 'POST',
            body: JSON.stringify({
                user_id: currentUserId,
                content: content
            })
        });

        document.getElementById('postContent').value = '';
        loadFeed();
    } catch (error) {
        console.error('Error creating post:', error);
        alert('Failed to create post');
    }
}

// Explore Functions
async function loadUsers() {
    try {
        const users = await apiCall('/api/users');
        renderUsers(users);
    } catch (error) {
        console.error('Error loading users:', error);
    }
}

function renderUsers(users) {
    usersListContainer.innerHTML = '';

    users.forEach(user => {
        if (user.id === currentUserId) return; // Don't show current user

        const userCard = document.createElement('div');
        userCard.className = 'user-card';

        userCard.innerHTML = `
            <div class="user-card-header">
                <div class="avatar-placeholder">${user.username.charAt(0).toUpperCase()}</div>
                <div>
                    <h3>${user.username}</h3>
                    <p>${user.bio || 'No bio yet'}</p>
                </div>
            </div>
            <div class="user-card-actions">
                <button onclick="viewUserProfile(${user.id})">View Profile</button>
                <button onclick="toggleFollow(${user.id}, this)" id="follow-btn-${user.id}">
                    ${user.isFollowing ? 'Following' : 'Follow'}
                </button>
            </div>
        `;

        usersListContainer.appendChild(userCard);
    });
}

// Profile Functions
async function loadProfile() {
    try {
        const user = await apiCall(`/api/users/${currentUserId}`);
        const posts = await apiCall(`/api/users/${currentUserId}/posts`);

        // Update profile header
        document.getElementById('profileUsername').textContent = user.username;
        document.getElementById('profileBio').textContent = user.bio || 'No bio yet';
        document.querySelector('.avatar-placeholder').textContent = user.username.charAt(0).toUpperCase();

        // Update stats
        const followerCount = await apiCall(`/api/users/${currentUserId}/followers`);
        const followingCount = await apiCall(`/api/users/${currentUserId}/following`);

        document.getElementById('postCount').textContent = `${posts.length} posts`;
        document.getElementById('followerCount').textContent = `${followerCount.follower_count} followers`;
        document.getElementById('followingCount').textContent = `${followingCount.following_count} following`;

        // Render posts
        renderPosts(posts, profilePostsContainer);
    } catch (error) {
        console.error('Error loading profile:', error);
    }
}

function editProfile() {
    const modal = document.getElementById('editProfileModal');
    modal.classList.add('active');

    // Pre-fill form
    document.getElementById('editBio').value = document.getElementById('profileBio').textContent;
}

function closeEditProfile() {
    const modal = document.getElementById('editProfileModal');
    modal.classList.remove('active');
}

async function handleEditProfile(e) {
    e.preventDefault();

    if (!currentUserId) {
        alert("User not logged in!");
        return;
    }

    const bio = document.getElementById("editBio").value;
    const avatar = document.getElementById("editAvatar").value;

    try {
        const response = await fetch(`/api/users/${currentUserId}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ bio, avatar })
        });

        const data = await response.json();

        if (response.ok) {
            alert("Profile updated successfully");
            closeEditProfile();
            loadProfile();
        } else {
            alert(data.error);
        }

    } catch (error) {
        console.error("Error updating profile:", error);
    }
}async function handleEditProfile(e) {
    e.preventDefault();

    if (!currentUserId) {
        alert("User not logged in!");
        return;
    }

    const bio = document.getElementById("editBio").value;
    const avatar = document.getElementById("editAvatar").value;

    try {

        const response = await fetch(`/api/users/${currentUserId}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ bio, avatar })
        });

        const data = await response.json();

        if (response.ok) {

            alert("Profile updated successfully");

            closeEditProfile();
            loadProfile();

        } else {
            alert(data.error);
        }

    } catch (error) {
        console.error("Update error:", error);
    }
}

// Post Rendering
function renderPosts(posts, container) {
    container.innerHTML = '';

    posts.forEach(async post => {
        const postElement = document.createElement('div');
        postElement.className = 'post';

        // Get comments for this post
        const comments = await apiCall(`/api/posts/${post.id}/comments`);

        // Check if user has liked this post
        const likeCount = await apiCall(`/api/posts/${post.id}/likes`);

        postElement.innerHTML = `
            <div class="post-header">
                <div class="avatar-placeholder">${post.username.charAt(0).toUpperCase()}</div>
                <div>
                    <div class="post-user">${post.username}</div>
                    <div class="post-time">${new Date(post.created_at).toLocaleString()}</div>
                </div>
            </div>
            <div class="post-content">${post.content}</div>
            <div class="post-actions">
                <button class="post-action-btn" onclick="toggleLike(${post.id}, this)" id="like-btn-${post.id}">
                    ❤️ Like <span id="like-count-${post.id}">${likeCount.like_count}</span>
                </button>
                <button class="post-action-btn" onclick="addComment(${post.id})">💬 Comment</button>
            </div>
            <div class="comments" id="comments-${post.id}">
                ${comments.map(comment => `
                    <div class="comment">
                        <div class="comment-header">${comment.username} - ${new Date(comment.created_at).toLocaleString()}</div>
                        <div>${comment.content}</div>
                    </div>
                `).join('')}
            </div>
            <div style="margin-top: 1rem;">
                <input type="text" id="comment-input-${post.id}" placeholder="Write a comment..." style="width: 100%; padding: 8px; margin-bottom: 0.5rem;">
                <button onclick="submitComment(${post.id})" style="width: 100%;">Add Comment</button>
            </div>
        `;

        container.appendChild(postElement);
    });
}

// Interaction Functions
async function toggleLike(postId, button) {
    const isLiked = button.classList.contains('liked');

    try {
        if (isLiked) {
            // Unlike
            await apiCall(`/api/posts/${postId}/like`, {
                method: 'DELETE',
                body: JSON.stringify({ user_id: currentUserId })
            });
            button.classList.remove('liked');
        } else {
            // Like
            await apiCall(`/api/posts/${postId}/like`, {
                method: 'POST',
                body: JSON.stringify({ user_id: currentUserId })
            });
            button.classList.add('liked');
        }

        // Update like count
        const likeCount = await apiCall(`/api/posts/${postId}/likes`);
        document.getElementById(`like-count-${postId}`).textContent = likeCount.like_count;
    } catch (error) {
        console.error('Error toggling like:', error);
    }
}

async function addComment(postId) {
    const input = document.getElementById(`comment-input-${postId}`);
    const content = input.value.trim();

    if (!content) {
        alert('Please enter a comment');
        return;
    }

    try {
        await apiCall(`/api/posts/${postId}/comments`, {
            method: 'POST',
            body: JSON.stringify({
                user_id: currentUserId,
                content: content
            })
        });

        input.value = '';
        // Reload comments for this post
        const comments = await apiCall(`/api/posts/${postId}/comments`);
        const commentsContainer = document.getElementById(`comments-${postId}`);
        commentsContainer.innerHTML = comments.map(comment => `
            <div class="comment">
                <div class="comment-header">${comment.username} - ${new Date(comment.created_at).toLocaleString()}</div>
                <div>${comment.content}</div>
            </div>
        `).join('');
    } catch (error) {
        console.error('Error adding comment:', error);
        alert('Failed to add comment');
    }
}

function submitComment(postId) {
    addComment(postId);
}

async function toggleFollow(userId, button) {
    try {
        if (button.textContent === 'Following') {
            // Unfollow
            await apiCall(`/api/users/${userId}/unfollow`, {
                method: 'DELETE',
                body: JSON.stringify({ follower_id: currentUserId })
            });
            button.textContent = 'Follow';
            button.classList.remove('following');
        } else {
            // Follow
            await apiCall(`/api/users/${userId}/follow`, {
                method: 'POST',
                body: JSON.stringify({ follower_id: currentUserId })
            });
            button.textContent = 'Following';
            button.classList.add('following');
        }
    } catch (error) {
        console.error('Error toggling follow:', error);
        alert('Failed to follow/unfollow user');
    }
}

async function viewUserProfile(userId) {
    // This would navigate to the user's profile
    // For now, just alert the user ID
    alert(`Viewing profile for user ${userId}`);
}
async function saveProfile() {

    const bio = document.getElementById("editBio").value;
    const avatar = document.getElementById("editAvatar").value;

    const response = await fetch(API_URL + "profile/update/", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            bio: bio,
            avatar: avatar
        })
    });

    const data = await response.json();
    console.log(data);

    alert("Profile Updated!");
}