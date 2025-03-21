document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const errorMessage = document.getElementById('error-message');
    
    // Check if user is already logged in
    checkAuth();
    
    // Handle login form submission
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;
            
            if (!email || !password) {
                showError('Te rugăm să completezi toate câmpurile');
                return;
            }
            
            try {
                const response = await fetch('http://localhost:3000/api/login', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    credentials: 'include',
                    body: JSON.stringify({ email, password })
                });
                
                const data = await response.json();
                
                if (!response.ok) {
                    showError(data.error || 'Eroare la autentificare');
                    return;
                }
                
                localStorage.setItem('user', JSON.stringify({
                    id: data.user.id,
                    name: data.user.name,
                    email: data.user.email,
                    isAdmin: data.user.isAdmin
                }));
                
                // Redirect based on user role
                if (data.user.isAdmin) {
                    // Redirect admin directly to Streamlit port 8501
                    window.location.href = 'http://localhost:8501';
                } else {
                    window.location.href = '/dashboard';
                }
                
            } catch (error) {
                showError('Eroare la conectarea cu serverul');
            }
        });
    }
    
    // Handle register form submission
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const name = document.getElementById('name').value;
            const email = document.getElementById('email').value;
            const phone = document.getElementById('phone').value;
            const password = document.getElementById('password').value;
            const confirmPassword = document.getElementById('confirm-password').value;
            
            if (!name || !email || !password || !confirmPassword) {
                showError('Te rugăm să completezi câmpurile obligatorii');
                return;
            }
            
            if (password !== confirmPassword) {
                showError('Parolele nu coincid');
                return;
            }
            
            try {
                const response = await fetch('http://localhost:3000/api/register', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    credentials: 'include',
                    body: JSON.stringify({ name, email, password, phone })
                });
                
                const data = await response.json();
                
                if (!response.ok) {
                    showError(data.error || 'Eroare la înregistrare');
                    return;
                }
                
                localStorage.setItem('user', JSON.stringify({
                    id: data.user.id,
                    name: data.user.name,
                    email: data.user.email,
                    isAdmin: false
                }));
                
                window.location.href = '/dashboard';
                
            } catch (error) {
                showError('Eroare la conectarea cu serverul');
            }
        });
    }
    
    // Check if user is authenticated
    async function checkAuth() {
        try {
            const response = await fetch('http://localhost:3000/api/user', {
                credentials: 'include'
            });
            
            if (response.ok) {
                const data = await response.json();
                
                localStorage.setItem('user', JSON.stringify({
                    id: data.id,
                    name: data.name,
                    email: data.email,
                    isAdmin: data.isAdmin
                }));
                
                // Redirect to appropriate page if already logged in
                if (window.location.pathname === '/login' || window.location.pathname === '/register') {
                    if (data.isAdmin) {
                        // Redirect admin directly to Streamlit port 8501
                        window.location.href = 'http://localhost:8501';
                    } else {
                        window.location.href = '/dashboard';
                    }
                }
            }
        } catch (error) {
            // Not authenticated, stay on login page
        }
    }
    
    // Show error message
    function showError(message) {
        errorMessage.textContent = message;
        errorMessage.style.display = 'block';
        
        setTimeout(() => {
            errorMessage.style.display = 'none';
        }, 5000);
    }
});
