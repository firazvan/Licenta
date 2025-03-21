document.addEventListener('DOMContentLoaded', () => {
    const loginLink = document.getElementById('login-link');
    const dashboardLink = document.getElementById('dashboard-link');
    const logoutBtn = document.getElementById('logout-btn');
    
    // Check if user is logged in
    checkAuth();
    
    // Add logout functionality
    if (logoutBtn) {
        logoutBtn.addEventListener('click', logout);
    }
    
    // Function to check authentication status
    async function checkAuth() {
        try {
            const response = await fetch('/api/user', {
                credentials: 'include'  // Important for sending cookies
            });
            
            if (response.ok) {
                // User is authenticated
                const userData = await response.json();
                
                // Store user data in localStorage for easy access
                localStorage.setItem('user', JSON.stringify(userData));
                
                // Update UI
                updateUIForAuthenticatedUser(userData);
                
            } else {
                // User is not authenticated
                updateUIForGuest();
                
                // If we're on a protected route, redirect to login
                const currentPath = window.location.pathname;
                if (currentPath !== '/' && 
                    currentPath !== '/login' && 
                    currentPath !== '/register' && 
                    currentPath !== '/assistant') {
                    window.location.href = '/login';
                }
            }
        } catch (error) {
            console.error('Error checking auth:', error);
            updateUIForGuest();
        }
    }
    
    // Update UI for authenticated users
    function updateUIForAuthenticatedUser(user) {
        if (loginLink) loginLink.style.display = 'none';
        if (document.querySelector('a[href="/register"]')) 
            document.querySelector('a[href="/register"]').style.display = 'none';
        if (dashboardLink) dashboardLink.style.display = 'inline-block';
        if (logoutBtn) logoutBtn.style.display = 'inline-block';
        
        // Enable reservation form
        const reservationForm = document.getElementById('reservation-form');
        if (reservationForm) {
            // Only add the event listener if it hasn't been added yet
            if (!reservationForm.hasSubmitListener && window.submitReservation) {
                reservationForm.addEventListener('submit', window.submitReservation);
                reservationForm.hasSubmitListener = true;
            }
            
            // Do NOT call loadFields here - we already loaded fields in app.js
            // and calling it again would potentially create duplicate entries
        }
    }
    
    // Update UI for guests
    function updateUIForGuest() {
        localStorage.removeItem('user');
        if (loginLink) loginLink.style.display = 'inline-block';
        if (document.querySelector('a[href="/register"]'))
            document.querySelector('a[href="/register"]').style.display = 'inline-block';
        if (dashboardLink) dashboardLink.style.display = 'none';
        if (logoutBtn) logoutBtn.style.display = 'none';
        
        // Disable reservation form for guests
        const reservationForm = document.getElementById('reservation-form');
        if (reservationForm) {
            // Remove any existing listeners to avoid duplicates
            const newForm = reservationForm.cloneNode(true);
            reservationForm.parentNode.replaceChild(newForm, reservationForm);
            
            // Add the guest listener
            newForm.addEventListener('submit', function(e) {
                e.preventDefault();
                const notification = document.getElementById('notification');
                notification.textContent = 'Trebuie să vă conectați pentru a face o rezervare!';
                notification.className = 'notification';
                notification.style.display = 'block';
                
                setTimeout(() => {
                    notification.style.display = 'none';
                }, 3000);
                
                // Optional redirect after a small delay
                setTimeout(() => {
                    window.location.href = '/login';
                }, 1500);
            });
        }
    }
    
    // Logout function
    async function logout() {
        try {
            await fetch('/api/logout', {
                method: 'POST',
                credentials: 'include'
            });
            
            localStorage.removeItem('user');
            updateUIForGuest();
            window.location.href = '/login';
        } catch (error) {
            console.error('Error logging out:', error);
        }
    }
});
